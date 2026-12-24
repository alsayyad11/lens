import { matchesAny } from './nlp'
import type { Post, Profile, SourceStatus } from './types'

const HOUR = 3600000, DAY = 24 * HOUR

/* ---------- baseline: compare like with like ---------- */
// A window is always the same length and always ends "now", so 3pm is compared with 3pm,
// never a half day with a full day. The baseline is the median of the last `weeks` windows.
export interface Baseline { now: number; base: number | null; windows: number[]; usable: number }
export function windowCounts(posts: Post[], pred: (p: Post) => boolean, now = Date.now(), len = DAY, back = 7): number[] {
  const out = new Array(back + 1).fill(0)
  for (const p of posts) {
    if (!pred(p)) continue
    const age = now - p.ts
    if (age < 0) continue
    const i = Math.floor(age / len)
    if (i <= back) out[i]++
  }
  return out
}
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
/** `base` is null until at least 3 earlier windows hold data, so a new workspace never shows invented trends. */
export function baseline(posts: Post[], pred: (p: Post) => boolean, now = Date.now(), len = DAY, back = 7): Baseline {
  const w = windowCounts(posts, pred, now, len, back), prev = w.slice(1), usable = prev.filter((n) => n > 0).length
  return { now: w[0], base: usable >= 3 ? median(prev) : null, windows: w, usable }
}
/** How far above normal, in units of normal noise. Poisson-ish: sqrt of the baseline, never below 1. */
export const surprise = (now: number, base: number) => (now - base) / Math.max(1, Math.sqrt(base))

/* ---------- repeats ---------- */
export const textKey = (s: string) => s.toLowerCase().replace(/https?:\/\/\S+/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 140)
/** One row per distinct text. `repeats` counts the copies that were folded in. Page changes are kept apart. */
export function dedupe(posts: Post[]): { items: (Post & { repeats: number })[]; folded: number } {
  const seen = new Map<string, Post & { repeats: number }>()
  for (const p of [...posts].sort((a, b) => b.ts - a.ts)) {
    const k = p.kind === 'page_change' ? 'pc:' + (p.url || p.id) : textKey(p.text) || p.id
    const o = seen.get(k)
    if (o) o.repeats++
    else seen.set(k, { ...p, repeats: 0 })
  }
  const items = [...seen.values()]
  return { items, folded: posts.length - items.length }
}
/** Real signal only: collected or typed-in mentions, without automated page changes and without demo rows. */
export const isSignal = (p: Post) => p.kind !== 'page_change' && p.origin !== 'demo'

/* ---------- match boundaries ---------- */
const AMBIGUOUS = new Set(['ba', 'po', 'cx', 'pm', 'ux', 'ui', 'ai', 'hr', 'it', 'pr', 'qa', 'ar', 'vr'])
export const isAmbiguousTerm = (term: string) => AMBIGUOUS.has(term.trim().toLowerCase().replace(/^#/, ''))
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Short Latin terms must match as whole words (so "po" does not match "policy"). Longer terms and Arabic keep the forgiving match. */
export function matchTerm(text: string, term: string): boolean {
  const t = term.trim().replace(/^#/, '')
  if (!t) return false
  if (/^[a-z0-9]{1,3}$/i.test(t)) return new RegExp(`(^|[^\\p{L}\\p{N}])${esc(t)}($|[^\\p{L}\\p{N}])`, 'iu').test(text)
  return matchesAny(text, [t])
}
/** A term with a leading "-" is an exclusion: "growth -hacking" keeps posts that say growth but not hacking. */
export function matchRule(text: string, rule: string): boolean {
  const parts = rule.split(/\s+/).filter(Boolean), neg = parts.filter((x) => x.startsWith('-') && x.length > 1).map((x) => x.slice(1))
  const pos = parts.filter((x) => !(x.startsWith('-') && x.length > 1)).join(' ')
  if (!pos || !matchTerm(text, pos)) return false
  return !neg.some((n) => matchTerm(text, n))
}

/* ---------- topic status: say why a number is zero ---------- */
export type TopicState = 'active' | 'quiet' | 'empty_workspace' | 'sources_stale'
export interface TopicStatus { state: TopicState; n: number; last?: number; seen: number }
export function topicStatus(rule: string, posts: Post[], days: number, sourcesStale = false, now = Date.now()): TopicStatus {
  const live = posts.filter(isSignal), inWin = live.filter((p) => p.ts >= now - days * DAY && p.ts <= now)
  const hits = inWin.filter((p) => matchRule(p.text, rule))
  const last = live.filter((p) => matchRule(p.text, rule)).sort((a, b) => b.ts - a.ts)[0]?.ts
  const state: TopicState = hits.length ? 'active' : !live.length ? 'empty_workspace' : sourcesStale ? 'sources_stale' : 'quiet'
  return { state, n: hits.length, last, seen: inWin.length }
}
export function topicStatusText(s: TopicStatus, ar: boolean): string {
  if (s.state === 'active') return ar ? `${s.n} إشارة` : `${s.n} mentions`
  if (s.state === 'empty_workspace') return ar ? 'صفر لأن مفيش بيانات اتجمعت لسه' : 'Zero because nothing has been collected yet'
  if (s.state === 'sources_stale') return ar ? 'صفر، والمصادر واقفة فمش دليل إن الموضوع هادي' : 'Zero, but sources are stalled, so this does not mean it is quiet'
  return ar ? `صفر بين ${s.seen} إشارة اتجمعت في الفترة، يعني الموضوع هادي فعلًا` : `Zero out of ${s.seen} collected in this period, so it really is quiet`
}
/** Starter topics by industry, so the first screen is never empty. They are suggestions, not data. */
export const STARTERS: Record<string, { en: string[]; ar: string[] }> = {
  default: { en: ['customer experience', 'pricing', 'support', 'delivery'], ar: ['تجربة العميل', 'الأسعار', 'خدمة العملاء', 'التوصيل'] },
  retail: { en: ['delivery', 'refund', 'quality', 'offers'], ar: ['التوصيل', 'استرجاع', 'الجودة', 'العروض'] },
  food: { en: ['taste', 'service', 'price', 'delivery'], ar: ['الطعم', 'الخدمة', 'السعر', 'التوصيل'] },
  tech: { en: ['onboarding', 'bugs', 'pricing', 'integrations'], ar: ['البداية مع المنتج', 'أعطال', 'التسعير', 'التكاملات'] },
}
export const startersFor = (industry?: string) => STARTERS[(industry || '').toLowerCase()] || STARTERS.default

/* ---------- source health ---------- */
export type Health = 'never' | 'ok' | 'quiet' | 'stopped' | 'failed'
export const COLLECT_EVERY = 30 * 60000
/** "quiet" means collection ran recently but found nothing new. "stopped" means collection itself has not run for six intervals. */
export function sourceHealth(s: SourceStatus | undefined, now = Date.now()): Health {
  if (!s) return 'never'
  if (s.state === 'failed') return 'failed'
  if (!s.last) return 'never'
  if (now - s.last > 6 * COLLECT_EVERY) return 'stopped'
  return (s.count ?? 0) === 0 ? 'quiet' : 'ok'
}

/* ---------- cap disclosure ---------- */
export const capNote = (shown: number, total: number, ar: boolean) => shown >= total ? '' : ar ? `معروض ${shown} من ${total}` : `Showing ${shown} of ${total}`

/* ---------- what changed ---------- */
export type Severity = 'high' | 'medium' | 'low'
export interface Change { id: string; label: string; kind: 'topic' | 'source' | 'peer' | 'negative'; now: number; base: number; score: number; severity: Severity; why: string; evidence: Post[]; filter: { source?: string; sentiment?: string } }
const sev = (score: number, now: number): Severity => (score >= 3 && now >= 5 ? 'high' : score >= 2 ? 'medium' : 'low')
/** Things that moved against their own normal, biggest surprise first. Nothing is ranked by raw volume. */
export function computeChanges(posts: Post[], profile: Profile | null, peers: { id: string; name: string }[], ar: boolean, now = Date.now()): { items: Change[]; enough: boolean; folded: number } {
  const live = posts.filter(isSignal)
  const { items: uniq, folded } = dedupe(live)
  const cands: Change[] = []
  const push = (id: string, label: string, kind: Change['kind'], pred: (p: Post) => boolean, filter: Change['filter']) => {
    const b = baseline(uniq, pred, now)
    if (b.base === null) return
    const score = surprise(b.now, b.base)
    if (Math.abs(score) < 1 || (b.now < 3 && b.base < 3)) return
    const evidence = uniq.filter((p) => pred(p) && p.ts >= now - DAY).sort((a, b2) => b2.reach - a.reach).slice(0, 5)
    const dir = b.now >= b.base
    const why = ar
      ? `${b.now} في آخر ٢٤ ساعة مقابل ${b.base} المعتاد (وسيط ${b.usable} فترات سابقة). ${dir ? 'أعلى' : 'أقل'} من الطبيعي.`
      : `${b.now} in the last 24h versus a usual ${b.base} (median of ${b.usable} earlier days). ${dir ? 'Above' : 'Below'} normal.`
    cands.push({ id, label, kind, now: b.now, base: b.base, score, severity: sev(Math.abs(score), b.now), why, evidence, filter })
  }
  push('neg', ar ? 'إشارات سلبية' : 'Negative mentions', 'negative', (p) => p.lens === 'name' && p.sentiment === 'negative', { sentiment: 'negative' })
  for (const tp of profile?.topics || []) push('t:' + tp, tp, 'topic', (p) => matchRule(p.text, tp), {})
  for (const pr of peers) push('p:' + pr.id, pr.name, 'peer', (p) => p.peerId === pr.id, {})
  for (const s of new Set(uniq.map((p) => p.source))) push('s:' + s, s, 'source', (p) => p.source === s, { source: s })
  const items = cands.sort((a, b) => Math.abs(b.score) - Math.abs(a.score)).slice(0, 5)
  return { items, enough: uniq.some((p) => p.ts < now - 3 * DAY), folded }
}

/* ---------- peer board ---------- */
export type PeerLevel = 'hot' | 'active' | 'light' | 'quiet' | 'new'
export interface PeerRow { id: string; name: string; today: number; week: number; base: number | null; change: number | null; level: PeerLevel; last?: Post; sources: string[]; earlier: number }
/** Per peer: today against its own usual day, never against a stranger's. Level is relative to the peer itself. */
export function peerRows(posts: Post[], peers: { id: string; name: string }[], now = Date.now()): PeerRow[] {
  const live = dedupe(posts.filter(isSignal)).items
  return peers.map((pr) => {
    const mine = live.filter((p) => p.peerId === pr.id)
    const b = baseline(mine, () => true, now)
    const week = mine.filter((p) => p.ts >= now - 7 * DAY).length
    const base = b.base
    const change = base !== null && base >= 1 ? Math.round(((b.now - base) / base) * 100) : null
    const level: PeerLevel = base === null ? (week > 0 ? 'light' : 'new') : b.now >= 3 && b.now >= 2 * base ? 'hot' : b.now > 0 && b.now >= base ? 'active' : week > 0 ? 'light' : 'quiet'
    const last = [...mine].sort((a, c) => c.ts - a.ts)[0]
    return { id: pr.id, name: pr.name, today: b.now, week, base, change, level, last, sources: [...new Set(mine.map((p) => p.source))], earlier: mine.filter((p) => p.ts < now - 7 * DAY).length }
  })
}
