// What leaves LENS: alerts to Telegram, Slack or a webhook, and the read API. Also the App Store review source.
import type { Item } from '../../src/collect'
import type { Post, Sentiment } from '../../src/types'
import { publicFeed } from './safe'

type F = typeof fetch
export interface Notify { telegramToken?: string; telegramChat?: string; slackUrl?: string; webhookUrl?: string }
type Row = Omit<Post, 'id'>

/** New mentions of the user that are urgent or negative and recent, so a first run does not send old news. */
export const worthAlerting = (rows: Row[], now = Date.now()) => rows.filter((r) => r.lens === 'name' && (r.urgent || r.sentiment === 'negative') && r.ts > now - 48 * 3600000)

export function alertText(rows: Row[], lang: 'ar' | 'en') {
  const head = lang === 'ar' ? `LENS: ${rows.length} إشارة محتاجة انتباهك` : `LENS: ${rows.length} mention(s) need your attention`
  return [head, ...rows.slice(0, 5).map((r) => `• ${r.author} (${r.source}): ${r.text.slice(0, 160)}${r.url ? `\n${r.url}` : ''}`)].join('\n\n')
}

/** Sends to every channel that is set up. One failing channel never stops the others. */
export async function sendAlerts(f: F, to: Notify, rows: Row[], fresh: Row[], lang: 'ar' | 'en') {
  const jobs: [string, () => Promise<Response>][] = []
  const post = (url: string, body: object) => f(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), redirect: 'manual', signal: AbortSignal.timeout(10000) })
  const text = rows.length ? alertText(rows, lang) : ''
  if (text && /^\d+:[\w-]{20,}$/.test(to.telegramToken || '') && to.telegramChat) jobs.push(['Telegram', () => post(`https://api.telegram.org/bot${to.telegramToken}/sendMessage`, { chat_id: to.telegramChat, text, disable_web_page_preview: true })])
  if (text && to.slackUrl?.startsWith('https://hooks.slack.com/')) jobs.push(['Slack', () => post(to.slackUrl!, { text })])
  if (fresh.length && to.webhookUrl?.startsWith('https://') && publicFeed(to.webhookUrl)) jobs.push(['Webhook', () => post(to.webhookUrl!, { event: 'mentions.new', mentions: fresh.slice(0, 100) })])
  const failed: string[] = []
  for (const [name, job] of jobs) {
    // the reason is not stored: a fetch error can carry the address, and the Telegram address holds the token
    try { const r = await job(); if (!r.ok) failed.push(`${name} ${r.status}`) } catch { failed.push(name) }
  }
  return { sent: jobs.length - failed.length, failed }
}

/** Apple's public feed of recent App Store reviews. Each app is "country/id" or just the numeric id. */
export async function appReviews(f: F, app: string): Promise<(Item & { sentiment: Sentiment })[]> {
  const m = app.trim().match(/^(?:([a-z]{2})\/)?(\d{5,12})$/i)
  if (!m) throw new Error('Use the numeric App Store id, for example eg/123456789')
  const r = await f(`https://itunes.apple.com/${(m[1] || 'us').toLowerCase()}/rss/customerreviews/id=${m[2]}/sortby=mostrecent/json`, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`App Store answered ${r.status}`)
  const j: any = await r.json()
  return [j.feed?.entry || []].flat().filter((e: any) => e['im:rating']).map((e: any) => {
    const stars = Number(e['im:rating'].label)
    return { lens: 'name' as const, source: 'Web' as const, author: 'App Store · ' + (e.author?.name?.label || ''), text: `★${stars}/5 ${e.title?.label || ''}. ${e.content?.label || ''}`.slice(0, 600), ts: Date.parse(e.updated?.label) || Date.now(), reach: 0, reactions: 0, externalId: 'as:' + e.id?.label, sentiment: (stars <= 2 ? 'negative' : stars >= 4 ? 'positive' : 'neutral') as Sentiment }
  })
}

const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0); return d === 0 }

/** GET ?ws=<workspace id> with x-api-key: the latest mentions of that workspace, newest first. */
export async function readApi(req: Request, env: { url: string; serviceKey: string }, f: F = fetch.bind(globalThis)): Promise<Response> {
  const q = new URL(req.url).searchParams, ws = q.get('ws') || '', key = req.headers.get('x-api-key') || ''
  const no = () => new Response('Forbidden', { status: 401 })
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ws) || key.length < 32) return no()
  const get = async (path: string) => { const r = await f(`${env.url}/rest/v1/${path}`, { headers: { apikey: env.serviceKey, authorization: `Bearer ${env.serviceKey}` } }); if (!r.ok) throw new Error('database ' + r.status); return r.json() }
  const stored = (await get(`lens_private?select=data&ws=eq.${ws}&name=eq.api`))[0]?.data?.key
  if (typeof stored !== 'string' || !same(stored, key)) return no()
  const limit = Math.min(500, Math.max(1, Number(q.get('limit')) || 100))
  const rows = await get(`lens_docs?select=id,data&ws=eq.${ws}&coll=eq.posts&order=created_at.desc&limit=${limit}`)
  // private notes stay private
  return Response.json({ mentions: rows.map((r: any) => { const { note, ...d } = r.data; void note; return { id: r.id, ...d } }) })
}
