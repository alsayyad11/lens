// Server-side collection for the Supabase backend. Bundled into ../functions/collect/index.ts by `npm run build:collector`.
import { collectItems, freshRows, mergeStatus, relevant, searchWords, targets, type Item, type Target } from '../../src/collect'
import { EMPTY_SOURCES, type Peer, type Post, type Profile, type SourcesConfig, type SourceStatus } from '../../src/types'
import { publicFeed } from './safe'
import { appReviews, sendAlerts, worthAlerting, type Notify } from './outbound'
import { bingNews, googleNews, rssFeed, type Item as FeedItem } from '../../functions/src/sources'

type F = typeof fetch
export const KEEP_MS = 90 * 86400000
export interface Env { url: string; serviceKey: string; youtubeKey?: string }
export type Stored = Post & { note?: string; starred?: boolean }
export { publicFeed }

/** The few PostgREST calls the collector needs. The service key bypasses row security, so every query names the workspace. */
export function database(env: Env, f: F) {
  const call = async (path: string, init: RequestInit = {}) => {
    const r = await f(`${env.url}/rest/v1/${path}`, { ...init, headers: { apikey: env.serviceKey, authorization: `Bearer ${env.serviceKey}`, 'content-type': 'application/json', ...(init.headers || {}) } })
    if (!r.ok) throw new Error(`database answered ${r.status}: ${(await r.text()).slice(0, 160)}`)
    const body = await r.text()
    return body ? JSON.parse(body) : null
  }
  const all = async (path: string) => {
    const out: any[] = []
    for (let from = 0; ; from += 1000) {
      const page = await call(`${path}&limit=1000&offset=${from}`)
      out.push(...page)
      if (page.length < 1000) return out
    }
  }
  return {
    workspaces: () => all('lens_profiles?select=ws,data&order=ws'),
    sources: async (ws: string) => (await call(`lens_private?select=data&ws=eq.${ws}&name=eq.sources`))[0]?.data ?? null,
    notify: async (ws: string): Promise<Notify> => (await call(`lens_private?select=data&ws=eq.${ws}&name=eq.notify`))[0]?.data ?? {},
    saveSources: (ws: string, data: object) => call('lens_private?on_conflict=ws,name', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ ws, name: 'sources', data }) }),
    docs: async <T>(ws: string, coll: string): Promise<T[]> => (await all(`lens_docs?select=id,data&ws=eq.${ws}&coll=eq.${coll}&order=created_at,id`)).map((r) => ({ ...r.data, id: r.id })),
    insert: async (ws: string, rows: object[]) => { for (let i = 0; i < rows.length; i += 500) await call('lens_docs', { method: 'POST', body: JSON.stringify(rows.slice(i, i + 500).map((data) => ({ ws, coll: 'posts', data }))) }) },
    remove: async (ws: string, ids: string[]) => { for (let i = 0; i < ids.length; i += 100) await call(`lens_docs?ws=eq.${ws}&id=in.(${ids.slice(i, i + 100).join(',')})`, { method: 'DELETE' }) },
  }
}

/** Collected mentions past 90 days. Anything the user typed in, starred or wrote a note on stays. */
export const expired = (posts: Stored[], now: number) => posts.filter((p) => p.origin === 'collector' && p.ts < now - KEEP_MS && !p.starred && !p.note).map((p) => p.id)

export async function youtube(f: F, key: string, list: Target[]): Promise<Item[]> {
  // one search for all terms: each search costs 100 of the 10,000 free units a day
  const q = list.map((t) => searchWords(t.term)).join('|')
  const r = await f(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&maxResults=25&publishedAfter=${new Date(Date.now() - 7 * 86400000).toISOString()}&q=${encodeURIComponent(q)}&key=${key}`)
  if (!r.ok) throw new Error(`YouTube answered ${r.status}`)
  const j: any = await r.json()
  return (j.items || []).flatMap((v: any): Item[] => {
    const text = `${v.snippet?.title || ''}. ${v.snippet?.description || ''}`.slice(0, 600)
    const t = list.find((x) => relevant(text, x.term))
    return t && v.id?.videoId ? [{ lens: t.lens, peerId: t.peerId, source: 'Web', author: 'YouTube · ' + (v.snippet.channelTitle || ''), text, url: `https://www.youtube.com/watch?v=${v.id.videoId}`, ts: Date.parse(v.snippet.publishedAt) || Date.now(), reach: 0, reactions: 0, externalId: 'yt:' + v.id.videoId }] : []
  })
}

/** The sources a browser is not allowed to read: news search feeds, blog feeds and YouTube. */
export async function feedItems(cfg: SourcesConfig, list: Target[], f: F, youtubeKey = '') {
  const items: Item[] = [], status: Record<string, SourceStatus> = {}
  const of = (t: Target) => (i: FeedItem): Item => ({ ...i, lens: t.lens, peerId: t.peerId })
  const arabic = (t: Target) => /[\u0600-\u06FF]/.test(t.term)
  const run = async (key: string, jobs: (() => Promise<Item[]>)[]) => {
    if (!jobs.length) return
    let count = 0, ok = 0, error = ''
    for (const job of jobs) {
      try { const got = await job(); items.push(...got); count += got.length; ok++ } catch (e: any) { error = String(e?.message || e).slice(0, 180) }
    }
    status[key] = ok || !error ? { state: 'ok', last: Date.now(), count, ...(error ? { message: error } : {}) } : { state: 'failed', last: Date.now(), count: 0, message: error }
  }
  await Promise.all([
    run('news', cfg.news.enabled ? list.map((t) => async () => (await googleNews(f, searchWords(t.term), arabic(t))).map(of(t))) : []),
    run('bing', cfg.bing.enabled ? list.map((t) => async () => (await bingNews(f, searchWords(t.term), arabic(t))).map(of(t))) : []),
    run('blogs', cfg.blogs.enabled ? cfg.blogs.feeds.filter(publicFeed).slice(0, 10).map((url) => async () =>
      (await rssFeed(f, url)).flatMap((i) => { const t = list.find((x) => relevant(i.text, x.term)); return t ? [of(t)(i)] : [] })) : []),
    run('reviews', cfg.reviews?.enabled ? cfg.reviews.apps.slice(0, 5).map((app) => () => appReviews(f, app)) : []),
    run('youtube', youtubeKey ? [() => youtube(f, youtubeKey, list)] : []),
  ])
  return { items, status }
}

export async function collectWorkspace(db: ReturnType<typeof database>, ws: string, profile: Profile, env: Env, f: F, pause?: (ms: number) => Promise<void>) {
  const cfg: SourcesConfig = { ...EMPTY_SOURCES, ...((await db.sources(ws)) || {}) }
  const peers = await db.docs<Peer>(ws, 'peers'), list = targets(profile, peers)
  const [free, feeds] = await Promise.all([collectItems(cfg, profile, peers, f, pause), feedItems(cfg, list, f, env.youtubeKey)])
  const posts = await db.docs<Stored>(ws, 'posts')
  const old = expired(posts, Date.now())
  const rows = freshRows([...free.items, ...feeds.items], posts, profile.muted)
  // star ratings are a better reading of a review than its words
  const rated = new Map(feeds.items.flatMap((i) => ('sentiment' in i ? [[i.externalId, (i as any).sentiment] as const] : [])))
  for (const r of rows) { const s = rated.get(r.externalId!); if (s) r.sentiment = s }
  if (rows.length) await db.insert(ws, rows)
  const alerts = await sendAlerts(f, await db.notify(ws), worthAlerting(rows), rows, profile.lang)
  if (alerts.sent || alerts.failed.length) feeds.status.alerts = alerts.failed.length ? { state: 'failed', last: Date.now(), message: alerts.failed.join(', ') } : { state: 'ok', last: Date.now(), count: alerts.sent }
  if (old.length) await db.remove(ws, old)
  // read again so settings saved while collecting are not overwritten
  const latest = (await db.sources(ws)) || {}
  await db.saveSources(ws, { ...latest, status: mergeStatus(latest.status, { ...free.status, ...feeds.status }), server: Date.now() })
  return { added: rows.length, removed: old.length }
}

/** Every finished workspace, longest-waiting first, until the time budget is spent. The next run picks up the rest. */
export async function collectAll(env: Env, f: F = fetch.bind(globalThis), budgetMs = 100000, pause?: (ms: number) => Promise<void>) {
  const db = database(env, f), started = Date.now()
  const ready = (await db.workspaces()).filter((w: any) => w.data?.setupDone)
  const queue = await Promise.all(ready.map(async (w: any) => ({ ...w, last: (await db.sources(w.ws))?.server || 0 })))
  queue.sort((a, b) => a.last - b.last)
  let done = 0, added = 0, removed = 0, failed = 0
  for (const w of queue) {
    if (Date.now() - started > budgetMs) break
    try { const r = await collectWorkspace(db, w.ws, w.data, env, f, pause); done++; added += r.added; removed += r.removed }
    catch (e) { failed++; console.error(w.ws, e) }
  }
  return { workspaces: ready.length, done, failed, added, removed }
}
