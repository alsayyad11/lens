// Collection that runs in the browser, for backends with no server collector (Supabase and local demo).
// Only free, keyless sources that allow cross-origin requests. Google News, Bing News and RSS feeds do not,
// so they stay with the Cloud Functions collector in functions/.
import { matchRule, textKey } from './changes'
import { classify } from './nlp'
import { isMuted } from './analyze'
import type { Lens, Peer, Post, Profile, Source, SourcesConfig, SourceStatus } from './types'

export interface Item { summary?: string; lens: Lens; peerId?: string; source: Source; author: string; text: string; url?: string; ts: number; reach: number; reactions: number; externalId: string }
export interface Target { lens: Lens; term: string; peerId?: string }
type F = typeof fetch

export const BROWSER_SOURCES = ['gdelt', 'hackernews', 'mastodon', 'reddit'] as const
export type BrowserSource = (typeof BROWSER_SOURCES)[number]

/** What to search for. Capped so one run stays polite with the free services. */
export function targets(profile: Profile | null, peers: Peer[]): Target[] {
  const uniq = (xs: string[]) => [...new Set(xs.map((x) => (x || '').trim()).filter((x) => x.length > 1))]
  return [
    ...uniq([profile?.orgName || '', ...(profile?.handles || [])]).slice(0, 3).map((term): Target => ({ lens: 'name', term })),
    ...uniq(profile?.topics || []).slice(0, 5).map((term): Target => ({ lens: 'field', term })),
    ...peers.filter((p) => p.name.trim().length > 1).slice(0, 5).map((p): Target => ({ lens: 'peer', term: p.name.trim(), peerId: p.id })),
  ]
}

const strip = (h: string) => h.replace(/<\/p>|<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&#x2F;/g, '/').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
/** The words to search for: no "#", no "-exclusions". "#ProductManagement" also reads as "Product Management". */
export const searchWords = (term: string) => term.split(/\s+/).filter((w) => !(w.startsWith('-') && w.length > 1)).join(' ').replace(/^#/, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
/** Keeps a result only when the text really contains what was asked for, and none of the exclusions. */
export const relevant = (text: string, term: string) => {
  const excl = term.split(/\s+/).filter((w) => w.startsWith('-') && w.length > 1).join(' ')
  const plain = term.split(/\s+/).filter((w) => !(w.startsWith('-') && w.length > 1)).join(' ')
  return [plain, searchWords(term), plain.replace(/\s+/g, '')].some((v) => matchRule(text, `${v} ${excl}`))
}

async function json(f: F, url: string): Promise<any> {
  const r = await f(url, { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`)
  const body = await r.text()
  try { return JSON.parse(body) } catch { throw new Error(`${new URL(url).host}: ${body.slice(0, 120)}`) }
}

/**
 * GDELT: news from around the world, one request for all the terms of one lens. It asks for at most one request every 5 seconds.
 * It searches the whole article, so a headline need not contain the term. The lens is known from the query;
 * a result is only dropped when it cannot be told which peer it belongs to.
 */
export async function gdelt(f: F, list: Target[], arabic: boolean): Promise<Item[]> {
  const words = list.map((t) => searchWords(t.term)).filter((w) => w.length >= 3 && /[\u0600-\u06FF]/.test(w) === arabic)
  if (!words.length) return []
  const or = words.map((w) => (w.includes(' ') ? `"${w}"` : w))
  const q = (or.length > 1 ? `(${or.join(' OR ')})` : or[0]) + (arabic ? ' sourcelang:arabic' : '')
  const j = await json(f, `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=artlist&format=json&maxrecords=50&timespan=7d&sort=datedesc`)
  const out: Item[] = []
  for (const a of j.articles || []) {
    const title = strip(String(a.title || '')), d = String(a.seendate || '')
    const hit = list.find((x) => relevant(title, x.term))
    const t = hit || (list.length === 1 || list[0].lens !== 'peer' ? list[0] : undefined)
    if (!t || !a.url || !title) continue
    const ts = Date.parse(d.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z')) || Date.now()
    out.push({ lens: t.lens, peerId: t.peerId, source: 'News', author: a.domain || 'News', text: title, url: a.url, ts, reach: 0, reactions: 0, externalId: 'gd:' + a.url, ...(hit ? {} : { summary: `Matched ${words.map((w) => `“${w}”`).join(' or ')} inside the article, not in the headline.` }) })
  }
  return out
}

export async function hackerNews(f: F, t: Target, now = Date.now()): Promise<Item[]> {
  const since = Math.floor(now / 1000) - 14 * 86400
  const j = await json(f, `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent('"' + searchWords(t.term) + '"')}&advancedSyntax=true&tags=(story,comment)&hitsPerPage=20&numericFilters=created_at_i>${since}`)
  return (j.hits || []).map((h: any): Item => {
    const text = strip([h.title, h.story_text, h.comment_text].filter(Boolean).join('. ')).slice(0, 600)
    return { lens: t.lens, peerId: t.peerId, source: 'Web', author: h.author || 'Hacker News', text, url: `https://news.ycombinator.com/item?id=${h.objectID}`, ts: (h.created_at_i || 0) * 1000 || now, reach: 0, reactions: (h.points || 0) + (h.num_comments || 0), externalId: 'hn:' + h.objectID }
  }).filter((i: Item) => relevant(i.text, t.term))
}

export async function mastodon(f: F, t: Target): Promise<Item[]> {
  const tag = searchWords(t.term).replace(/[^\p{L}\p{N}_]/gu, '')
  if (!tag) return []
  const j = await json(f, `https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=20`)
  return (j as any[]).filter((s) => !s.reblog).map((s): Item => ({
    lens: t.lens, peerId: t.peerId, source: 'Mastodon', author: s.account?.display_name || s.account?.acct || 'Mastodon user', text: strip(String(s.content || '')).slice(0, 600), url: s.url,
    ts: Date.parse(s.created_at) || Date.now(), reach: s.account?.followers_count || 0, reactions: (s.favourites_count || 0) + (s.reblogs_count || 0) + (s.replies_count || 0), externalId: 'mt:' + s.id,
  })).filter((i) => i.text)
}

export async function reddit(f: F, t: Target): Promise<Item[]> {
  const j = await json(f, `https://www.reddit.com/search.json?q=${encodeURIComponent('"' + searchWords(t.term) + '"')}&sort=new&t=week&limit=20`)
  return (j.data?.children || []).map(({ data: d }: any): Item => ({
    lens: t.lens, peerId: t.peerId, source: 'Reddit', author: 'u/' + (d.author || 'unknown'), text: strip(`${d.title || ''}. ${d.selftext || ''}`).slice(0, 600), url: 'https://www.reddit.com' + d.permalink,
    ts: (d.created_utc || 0) * 1000, reach: 0, reactions: (d.score || 0) + (d.num_comments || 0), externalId: 'rd:' + d.id,
  })).filter((i: Item) => relevant(i.text, t.term))
}

/** New rows only: not already stored (by id, link or text), not muted, no older than the 90 days LENS keeps. */
export function freshRows(items: Item[], existing: Post[], muted: string[] = [], now = Date.now()): Omit<Post, 'id'>[] {
  const ids = new Set(existing.map((p) => p.externalId).filter(Boolean)), urls = new Set(existing.map((p) => p.url).filter(Boolean)), texts = new Set(existing.map((p) => p.lens + textKey(p.text)))
  const out: Omit<Post, 'id'>[] = []
  for (const i of items) {
    const key = i.lens + textKey(i.text)
    if (ids.has(i.externalId) || (i.url && urls.has(i.url)) || texts.has(key) || isMuted(i, muted) || i.ts < now - 90 * 86400000) continue
    ids.add(i.externalId); texts.add(key); if (i.url) urls.add(i.url)
    const { peerId, url, ...rest } = i
    out.push({ ...rest, ...classify(i.text), ...(peerId ? { peerId } : {}), ...(url ? { url } : {}), origin: 'collector', kind: i.source === 'News' ? 'news' : 'mention', recordedAt: now })
  }
  return out
}

export const enabledSources = (cfg: SourcesConfig): BrowserSource[] => BROWSER_SOURCES.filter((k) => (k === 'gdelt' ? cfg.gdelt.enabled || cfg.news.enabled : cfg[k].enabled))

/** A browser hides why a cross-origin request failed: GDELT's "too many requests" answer looks exactly like this. */
export const UNREADABLE = 'The source did not answer the browser. It may be busy or blocking. LENS will try again.'
const GDELT_WAITS = [8000, 20000]

/** Adds a new run to the saved status. A source that failed keeps the time it last worked. */
export function mergeStatus(old: Record<string, SourceStatus> = {}, now: Record<string, SourceStatus>): Record<string, SourceStatus> {
  const out = { ...old }
  for (const [k, s] of Object.entries(now)) {
    const before = old[k], lastOk = s.state === 'failed' ? before?.lastOk ?? (before?.state === 'ok' ? before.last : undefined) : s.last
    out[k] = { ...s, ...(lastOk ? { lastOk } : {}) }
  }
  return out
}

export interface Run { items: Item[]; status: Record<string, SourceStatus> }
/** Reads every enabled source. One failing source never stops the others. */
export async function collectItems(cfg: SourcesConfig, profile: Profile | null, peers: Peer[], f: F = fetch.bind(globalThis), pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): Promise<Run> {
  const list = targets(profile, peers)
  const status: Record<string, SourceStatus> = {}
  const items: Item[] = []
  if (!list.length) return { items, status }
  await Promise.all(enabledSources(cfg).map(async (k) => {
    const jobs: (() => Promise<Item[]>)[] = k === 'gdelt'
      ? (['name', 'field', 'peer'] as const).flatMap((lens) => [false, true].map((ar) => ({ group: list.filter((t) => t.lens === lens && /[\u0600-\u06FF]/.test(t.term) === ar), ar })))
        .filter((x) => x.group.length).map((x) => async () => {
          for (let n = 0; ; n++) {
            try { return await gdelt(f, x.group, x.ar) } catch (e: any) { if (n === GDELT_WAITS.length || !/429|Failed to fetch/.test(String(e?.message))) throw e; await pause(GDELT_WAITS[n]) }
          }
        })
      : list.map((t) => () => (k === 'hackernews' ? hackerNews(f, t) : k === 'mastodon' ? mastodon(f, t) : reddit(f, t)))
    let count = 0, error = '', ok = 0
    for (let n = 0; n < jobs.length; n++) {
      if (n) await pause(k === 'gdelt' ? 5500 : 400)
      try { const got = await jobs[n](); items.push(...got); count += got.length; ok++ }
      catch (e: any) { error = /Failed to fetch|NetworkError|Load failed/.test(String(e?.message)) ? UNREADABLE : String(e?.message || e).slice(0, 180) }
    }
    status[k] = ok || !error ? { state: 'ok', last: Date.now(), count, ...(error ? { message: error } : {}) } : { state: 'failed', last: Date.now(), count: 0, message: error }
  }))
  return { items, status }
}
