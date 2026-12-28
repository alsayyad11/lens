// TEMPORARY: a general chatbot for the Ask LENS widget, running an open-weights model through free public endpoints
// that need no key. Remove this file and its call in AskWidget.tsx when the real assistant is ready.
// The question, the recent chat and a text digest of the workspace (settings, alerts, numbers and the most relevant posts) leave the browser.
import type { AlertRule, Peer, Post, Profile } from './types'

const DAY = 86400000
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s).replace(/\s+/g, ' ')
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)

/** Everything LENS knows, as compact text the model can read. Stays near 12,000 characters. */
export function lensDigest(profile: Profile | null | undefined, posts: Post[], peers: Peer[], alerts: (AlertRule & { fired?: boolean; detail?: string })[]): string {
  const now = Date.now(), ago = (p: Post) => { const d = (now - p.ts) / DAY; return d < 1 ? 'today' : Math.round(d) + 'd ago' }
  const line = (p: Post) => `- [${p.lens}${p.peerId ? ':' + (peers.find((x) => x.id === p.peerId)?.name || 'peer') : ''}] ${p.source}, ${p.author}, ${p.sentiment}${p.urgent ? ', urgent' : ''}, reach ${p.reach}, ${ago(p)}: ${cut(p.text, 150)}`
  const out: string[] = []
  out.push(`ACCOUNT: ${profile?.orgName || 'unknown'} (${profile?.accountType || 'unknown'}), industry ${profile?.industry || 'unknown'}, plan ${profile?.plan || 'basic'}. Handles: ${(profile?.handles || []).join(', ') || 'none'}. Topics: ${(profile?.topics || []).map((t) => t + (profile?.topicSources?.[t] ? ` (only ${profile.topicSources[t]})` : '')).join(', ') || 'none'}. Peers: ${peers.map((p) => p.name).join(', ') || 'none'}.`)
  out.push(`ALERT RULES: ${alerts.length ? alerts.map((a) => `${a.name} [${a.type}${a.keyword ? ' "' + a.keyword + '"' : ''}, limit ${a.threshold}, ${a.active ? 'on' : 'paused'}${a.fired ? ', TRIGGERED: ' + a.detail : ', quiet'}]`).join('; ') : 'none'}.`)
  for (const [lens, days] of [['name', 7], ['field', 7], ['peer', 7]] as const) {
    const all = posts.filter((p) => p.lens === lens), wk = all.filter((p) => p.ts >= now - days * DAY), prev = all.filter((p) => p.ts < now - days * DAY && p.ts >= now - 2 * days * DAY)
    const by = (k: 'sentiment' | 'source') => Object.entries(wk.reduce<Record<string, number>>((m, p) => ((m[p[k]] = (m[p[k]] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map(([x, n]) => `${x} ${n}`).join(', ') || 'none'
    out.push(`${lens.toUpperCase()} LENS, last 7 days: ${wk.length} posts (previous 7 days: ${prev.length}), reach ${wk.reduce((a, p) => a + p.reach, 0)}, ${pct(wk.filter((p) => p.sentiment === 'positive').length, wk.length)}% positive, ${pct(wk.filter((p) => p.sentiment === 'negative').length, wk.length)}% negative. Sentiment: ${by('sentiment')}. Sources: ${by('source')}. Total stored: ${all.length}.`)
  }
  if (peers.length) out.push('PEERS last 7 days: ' + peers.map((pe) => { const ps = posts.filter((p) => p.peerId === pe.id && p.ts >= now - 7 * DAY); return `${pe.name} ${ps.length} posts, ${pct(ps.filter((p) => p.sentiment === 'negative').length, ps.length)}% negative`.trim() }).join('; ') + '.')
  const pick = (f: (p: Post) => boolean, n: number, by: (p: Post) => number) => posts.filter(f).sort((a, b) => by(b) - by(a)).slice(0, n)
  const seen = new Set<string>(), take = (title: string, ps: Post[]) => { const rows = ps.filter((p) => !seen.has(p.id)); rows.forEach((p) => seen.add(p.id)); if (rows.length) out.push(title + ':\n' + rows.map(line).join('\n')) }
  take('URGENT OR UNANSWERED NEGATIVE (name lens)', pick((p) => p.lens === 'name' && p.sentiment === 'negative' && !p.handled, 10, (p) => p.reach))
  take('TOP MENTIONS OF THE NAME BY REACH', pick((p) => p.lens === 'name', 10, (p) => p.reach))
  take('RECENT NAME LENS POSTS', pick((p) => p.lens === 'name', 12, (p) => p.ts))
  take('RECENT FIELD LENS POSTS', pick((p) => p.lens === 'field', 12, (p) => p.ts))
  for (const pe of peers) take(`RECENT POSTS BY ${pe.name.toUpperCase()}`, pick((p) => p.peerId === pe.id, 4, (p) => p.ts))
  return out.join('\n').slice(0, 14000)
}
export type ChatTurn = { role: 'user' | 'assistant'; content: string }

const ENDPOINTS: { url: string; model: string }[] = [
  { url: 'https://api.llm7.io/v1/chat/completions', model: 'gemma4:31b' }, // Google Gemma, open weights
  { url: 'https://api.llm7.io/v1/chat/completions', model: 'mistral-Nemo-Instruct-2407' }, // Mistral, open weights
  { url: 'https://text.pollinations.ai/openai', model: 'openai' }, // gpt-oss, open weights
]

export type ChatModel = { id: string; label: string; needsKey: boolean }
/** Models offered in the chat. "auto" needs no key; the rest use the person's own LLM7 key. */
export const CHAT_MODELS: ChatModel[] = [
  { id: 'auto', label: 'Auto (free, no key)', needsKey: false },
  { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', needsKey: true },
  { id: 'gpt-6.2-sol', label: 'GPT 6.2 Sol', needsKey: true },
  { id: 'gpt-oss:120b', label: 'GPT-OSS 120B', needsKey: true },
  { id: 'glm-5.3-flash', label: 'GLM 5.3 Flash', needsKey: true },
  { id: 'llama-4-maverick', label: 'Llama 4 Maverick', needsKey: true },
  { id: 'Qwen3.8-Flash', label: 'Qwen 3.8 Flash', needsKey: true },
]
const LLM7 = 'https://api.llm7.io/v1/chat/completions'
export type ChatOpts = { model?: string; key?: string }

export async function openChat(history: ChatTurn[], context: string, lang: 'en' | 'ar', opts: ChatOpts = {}): Promise<{ text: string; model: string }> {
  const system = `You are a friendly, capable assistant inside LENS, a social listening product. You can talk about anything, like a normal chat assistant. Answer in the language the person writes in${lang === 'ar' ? ' (default to Egyptian Arabic)' : ''}. Keep answers short and clear. When the person asks about their LENS data, use only the workspace data below and say so if it is not enough. Never invent posts, numbers or names.\n\nWORKSPACE DATA\n${context}`
  const messages = [{ role: 'system', content: system }, ...history.slice(-10)]
  const key = (opts.key || '').trim()
  const chosen = opts.model && opts.model !== 'auto' && key ? [{ url: LLM7, model: opts.model, key }] : []
  const free = ENDPOINTS.map((e) => ({ ...e, key: '' }))
  let last: Error = new Error('no endpoint answered')
  for (const e of [...chosen, ...free]) {
    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (e.key) headers.authorization = 'Bearer ' + e.key
      const r = await fetch(e.url, { method: 'POST', headers, body: JSON.stringify({ model: e.model, max_tokens: 700, temperature: 0.6, messages }) })
      if (!r.ok) throw new Error(`${e.model} answered ${r.status}`)
      const j: any = await r.json()
      const out = String(j.choices?.[0]?.message?.content || '').trim()
      if (out) return { text: out, model: e.model }
      throw new Error(`${e.model} returned nothing`)
    } catch (err) { last = err as Error }
  }
  throw last
}
