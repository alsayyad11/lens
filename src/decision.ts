/**
 * LENS Decision Engine.
 *
 * LENS uses operations research to turn collected mentions into a plan the user can act on.
 * Four problems are solved here, each as a small, deterministic, dependency-free function:
 *
 *   1. forecastTopics      Which tracked topics are about to rise (least-squares trend + R² confidence).
 *   2. rankMentions        Which mentions need attention first (weighted additive score).
 *   3. selectActions       Which actions to take under a time and budget limit (exact 0/1 knapsack,
 *                          two constraints, branch and bound), with rules the plan cannot break.
 *   4. allocateCollection  Where to spend limited collection calls (concave separable allocation,
 *                          greedy marginal gain, optimal for this structure).
 *
 * All weights, limits and cost figures are design values, calibrated during the pilot (see docs/decision-engine.md).
 */
import { fmt, matchesAny } from './nlp'
import type { Goal, Peer, Post, Profile } from './types'

const DAY = 864e5

/* ------------------------------------------------------------------ 1. Forecast */

export interface TopicForecast {
  topic: string
  history: number[] // daily mention counts, oldest first
  forecast: number[] // predicted daily counts for the horizon
  slope: number // change in daily mentions per day
  growth: number // mean forecast / mean of the last `horizon` days (1 = flat)
  confidence: number // R² of the fit, 0..1
  rising: boolean
}

export interface ForecastOptions { lookback?: number; horizon?: number; minVolume?: number; minGrowth?: number }

/** Ordinary least squares on (0..n-1, y). Returns slope, intercept and R². */
export function linearFit(y: number[]): { slope: number; intercept: number; r2: number } {
  const n = y.length
  if (n < 2) return { slope: 0, intercept: y[0] ?? 0, r2: 0 }
  const mx = (n - 1) / 2, my = y.reduce((a, b) => a + b, 0) / n
  let sxx = 0, sxy = 0, syy = 0
  for (let i = 0; i < n; i++) { sxx += (i - mx) ** 2; sxy += (i - mx) * (y[i] - my); syy += (y[i] - my) ** 2 }
  const slope = sxx ? sxy / sxx : 0, intercept = my - slope * mx
  const r2 = syy ? Math.min(1, (sxy * sxy) / (sxx * syy)) : 0
  return { slope, intercept, r2 }
}

/** Daily counts of posts that match a topic, over the last `days` days (oldest first). */
export function dailyCounts(posts: Post[], topic: string, now: number, days: number): number[] {
  const out = new Array(days).fill(0)
  for (const p of posts) {
    const back = Math.floor((now - p.ts) / DAY)
    if (back < 0 || back >= days) continue
    if (matchesAny(p.text, [topic])) out[days - 1 - back]++
  }
  return out
}

export function forecastTopics(posts: Post[], topics: string[], now = Date.now(), opts: ForecastOptions = {}): TopicForecast[] {
  const { lookback = 14, horizon = 7, minVolume = 3, minGrowth = 1.25 } = opts
  const field = posts.filter((p) => p.lens === 'field')
  return topics.filter(Boolean).map((topic) => {
    const history = dailyCounts(field, topic, now, lookback)
    const { slope, intercept, r2 } = linearFit(history)
    const forecast = Array.from({ length: horizon }, (_, i) => Math.max(0, intercept + slope * (lookback + i)))
    const recent = history.slice(-horizon), recentMean = recent.reduce((a, b) => a + b, 0) / (recent.length || 1)
    const fMean = forecast.reduce((a, b) => a + b, 0) / horizon
    const growth = (fMean + 0.5) / (recentMean + 0.5) // 0.5 smoothing keeps empty topics from exploding
    const total = history.reduce((a, b) => a + b, 0)
    return { topic, history, forecast, slope, growth, confidence: r2, rising: slope > 0 && growth >= minGrowth && total >= minVolume }
  }).sort((a, b) => Number(b.rising) - Number(a.rising) || b.growth - a.growth)
}

/* ------------------------------------------------------------------ 2. Prioritization */

export const PRIORITY_WEIGHTS = { urgent: 0.35, negative: 0.25, reach: 0.25, recency: 0.15 } as const
const LENS_FACTOR = { name: 1, peer: 0.5, field: 0.6 } as const
const REACH_CEIL = 1e6, RECENCY_HALF_LIFE_H = 48

export interface RankedMention { post: Post; score: number }

/** 0..100. Handled mentions drop to 10 % of their score so they sink without disappearing. */
export function priorityScore(p: Post, now = Date.now()): number {
  const reach = Math.min(1, Math.log10(1 + Math.max(0, p.reach)) / Math.log10(1 + REACH_CEIL))
  const ageH = Math.max(0, (now - p.ts) / 36e5), recency = Math.exp((-Math.LN2 * ageH) / RECENCY_HALF_LIFE_H)
  const w = PRIORITY_WEIGHTS
  const raw = w.urgent * (p.urgent ? 1 : 0) + w.negative * (p.sentiment === 'negative' ? 1 : 0) + w.reach * reach + w.recency * recency
  return Math.round(100 * raw * LENS_FACTOR[p.lens] * (p.handled ? 0.1 : 1) * 10) / 10
}

export function rankMentions(posts: Post[], now = Date.now(), limit = 10): RankedMention[] {
  return posts.map((post) => ({ post, score: priorityScore(post, now) })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score || b.post.reach - a.post.reach).slice(0, limit)
}

/* ------------------------------------------------------------------ 3. Action selection */

export type ActionKind = 'reply' | 'content' | 'amplify' | 'boost' | 'watch'
export interface Candidate {
  id: string; kind: ActionKind; title: string; why: string; value: number; minutes: number; cost: number
  /** An urgent mention that is still open. It goes in before anything else. */
  must?: boolean
  /** Actions about the same post share a group, and the plan takes one of them at most. */
  group?: string
}
export interface Limits { minutes: number; budget: number }
export interface Selection { chosen: Candidate[]; value: number; minutes: number; cost: number; greedyValue: number; considered: number; /** a paid boost was left out because something urgent is still open */ boostHeld: boolean }
export const MAX_MINUTES = 240, MAX_BUDGET = 500

const MAX_EXACT = 32 // candidates beyond this are cut by value density; the bound below keeps the search short
const byDensity = (a: Candidate, b: Candidate) => b.value / (b.minutes + 1) - a.value / (a.minutes + 1)

/**
 * Pick the subset of candidates with the highest total value whose total time and cost stay within the limits.
 * Three rules come before the value:
 *   - urgent mentions go in first: the plan covers as many as the limits allow, then looks at the rest,
 *   - no paid boost while something urgent is open,
 *   - one post, one action.
 * Exact (branch and bound with a fractional upper bound on the time axis), so the result is optimal, not a heuristic.
 * `greedyValue` is the value of the naive "highest value first" plan under the same rules, to show what the optimisation adds.
 */
export function selectActions(all: Candidate[], limits: Limits): Selection {
  const urgent = all.some((c) => c.must)
  const allowed = all.filter((c) => c.value > 0 && !(urgent && c.kind === 'boost'))
  const fit = allowed.filter((c) => c.minutes <= limits.minutes && c.cost <= limits.budget)
  // one urgent mention weighs more than everything else together, so no other action can push it out
  const heavy = 1 + fit.reduce((n, c) => n + c.value, 0), weight = (c: Candidate) => c.value + (c.must ? heavy : 0)
  const rate = (c: Candidate) => weight(c) / Math.max(c.minutes, 1e-6)
  const pool = [...fit].sort((a, b) => Number(!!b.must) - Number(!!a.must) || byDensity(a, b)).slice(0, MAX_EXACT).sort((a, b) => rate(b) - rate(a))

  let greedyValue = 0, gm = 0, gc = 0
  const used = new Set<string>()
  for (const c of [...fit].sort((a, b) => weight(b) - weight(a))) if (gm + c.minutes <= limits.minutes && gc + c.cost <= limits.budget && !(c.group && used.has(c.group))) { gm += c.minutes; gc += c.cost; greedyValue += c.value; if (c.group) used.add(c.group) }

  /** What the items from `i` on could add at most if the last one could be cut to fit the time. */
  const bound = (i: number, left: number) => {
    let v = 0
    for (; i < pool.length; i++) { const it = pool[i]; if (it.minutes > left) return v + rate(it) * left; v += weight(it); left -= it.minutes }
    return v
  }
  let best = { weight: 0, set: [] as Candidate[] }
  const walk = (i: number, m: number, c: number, v: number, set: Candidate[]) => {
    if (v > best.weight + 1e-9) best = { weight: v, set: [...set] }
    if (i === pool.length || v + bound(i, limits.minutes - m) <= best.weight + 1e-9) return
    const it = pool[i]
    if (m + it.minutes <= limits.minutes && c + it.cost <= limits.budget && !(it.group && set.some((x) => x.group === it.group))) { set.push(it); walk(i + 1, m + it.minutes, c + it.cost, v + weight(it), set); set.pop() }
    walk(i + 1, m, c, v, set)
  }
  walk(0, 0, 0, 0, [])

  const chosen = best.set.sort((a, b) => Number(!!b.must) - Number(!!a.must) || byDensity(a, b)), sum = (f: (c: Candidate) => number) => chosen.reduce((n, c) => n + f(c), 0)
  return { chosen, value: round(sum((c) => c.value)), minutes: sum((c) => c.minutes), cost: sum((c) => c.cost), greedyValue: round(greedyValue), considered: all.length, boostHeld: urgent && all.some((c) => c.kind === 'boost') }
}

/** What the plan gains from 30 more minutes, or from 60 or 90 when 30 add nothing, found by solving it again with the longer limit. Null when more time adds nothing. */
export function moreTime(all: Candidate[], limits: Limits, now: Selection): { extra: number; added: Candidate[]; dropped: Candidate[] } | null {
  const has = (s: Selection, c: Candidate) => s.chosen.some((x) => x.id === c.id)
  for (const extra of [30, 60, 90]) {
    const minutes = Math.min(MAX_MINUTES, limits.minutes + extra), next = selectActions(all, { ...limits, minutes })
    const added = next.chosen.filter((c) => !has(now, c)), dropped = now.chosen.filter((c) => !has(next, c))
    if (added.length) return { extra: minutes - limits.minutes, added, dropped }
  }
  return null
}

/** The shortest time, in steps of the slider, whose plan holds all of `ids`. Found by solving the plan at each step, so it is what the person gets after moving the slider. Null when no time on the slider does it. */
export function minutesFor(all: Candidate[], limits: Limits, ids: string[], step = 5): number | null {
  for (let minutes = limits.minutes; minutes <= MAX_MINUTES; minutes += step) {
    const got = new Set(selectActions(all, { ...limits, minutes }).chosen.map((c) => c.id))
    if (ids.every((id) => got.has(id))) return minutes
  }
  return null
}

/** There are ideas, but none of them fits: the smallest limits that would let one in. Null when something fits, or when there is nothing to plan. */
export function nothingFits(all: Candidate[], limits: Limits): Limits | null {
  const urgent = all.some((c) => c.must), ideas = all.filter((c) => c.value > 0 && !(urgent && c.kind === 'boost'))
  if (!ideas.length || ideas.some((c) => c.minutes <= limits.minutes && c.cost <= limits.budget)) return null
  const extra = (c: Candidate) => Math.max(0, c.cost - limits.budget)
  const near = [...ideas].sort((a, b) => extra(a) - extra(b) || a.minutes - b.minutes)[0]
  return { minutes: near.minutes, budget: near.cost }
}

export interface ActionText { en: (s: string) => string; ar: (s: string) => string }

/* What the workspace wants most from today. A goal scales the value of each kind of action; it never changes the rules above.
   "balanced" is 1 everywhere, so its order is the plain one. Design values, to be tuned in the pilot. */
export const GOALS: Goal[] = ['balanced', 'reputation', 'growth', 'rivals']
export const GOAL_WEIGHTS: Record<Goal, Record<ActionKind, number>> = {
  balanced: { reply: 1, content: 1, amplify: 1, boost: 1, watch: 1 },
  reputation: { reply: 1.5, content: 0.7, amplify: 1.2, boost: 0.6, watch: 0.7 },
  growth: { reply: 0.8, content: 1.6, amplify: 1.4, boost: 1.6, watch: 0.8 },
  rivals: { reply: 0.8, content: 1.2, amplify: 0.8, boost: 0.8, watch: 2.5 },
}
/** What an action is still worth once the team has said its kind is not relevant to them. A design value. */
export const LESS_WEIGHT = 0.6
export const goalOf = (profile: Profile | null): Goal => (profile?.goal && GOALS.includes(profile.goal) ? profile.goal : 'balanced')

/** Mentions of you that still wait for someone: negative or urgent, and not marked handled. */
export const isWaiting = (p: Post) => p.lens === 'name' && !p.handled && (p.sentiment === 'negative' || !!p.urgent)
/** How many have waited longer than a day, and how many people they reached. */
export function overdue(posts: Post[], now = Date.now(), hours = 24): { n: number; reach: number } {
  const late = posts.filter((p) => isWaiting(p) && now - p.ts > hours * 36e5)
  return { n: late.length, reach: late.reduce((a, p) => a + Math.max(0, p.reach), 0) }
}

/** Replies the plan looks at, urgent ones first. The cap keeps the solve quick; the plan says when more are waiting. */
export const REPLY_MINUTES = 5, MAX_REPLIES = 20

/** Candidate actions with a value, a time cost in minutes and a money cost. Text is built by the caller's language function. */
export function buildCandidates(profile: Profile | null, posts: Post[], peers: Peer[], forecasts: TopicForecast[], now = Date.now(), ar = false): Candidate[] {
  const L = (en: string, a: string) => (ar ? a : en)
  const out: Candidate[] = []
  const ranked = rankMentions(posts.filter(isWaiting), now, Infinity)
  const hot = ranked.filter((r) => r.post.urgent).slice(0, MAX_REPLIES), calm = ranked.filter((r) => !r.post.urgent).slice(0, MAX_REPLIES - hot.length)
  for (const { post, score } of [...hot, ...calm]) {
    out.push({ id: `reply-${post.id}`, kind: 'reply', value: score, minutes: REPLY_MINUTES, cost: 0, group: post.id, ...(post.urgent ? { must: true } : {}), title: L(`Reply to ${post.author} on ${post.source}`, `رد على ${post.author} على ${post.source}`),
      why: L(`${post.urgent ? 'High priority' : 'Needs a reply'}: ${[post.urgent && 'urgent', post.sentiment === 'negative' && 'negative', post.reach > 0 && `reach ${fmt(post.reach)}`].filter(Boolean).join(', ')}.`, `${post.urgent ? 'أولوية عالية' : 'محتاج رد'}: ${[post.urgent && 'عاجلة', post.sentiment === 'negative' && 'سلبية', post.reach > 0 && `وصول ${fmt(post.reach)}`].filter(Boolean).join('، ')}.`) })
  }
  for (const f of forecasts.filter((x) => x.rising).slice(0, 3)) {
    const v = Math.round(30 + 40 * Math.min(1, f.growth - 1) * (0.5 + f.confidence / 2))
    out.push({ id: `content-${f.topic}`, kind: 'content', value: v, minutes: 45, cost: 0, title: L(`Publish something about ${f.topic}`, `انشر محتوى عن ${f.topic}`),
      why: L(`Forecast: mentions grow ${Math.round((f.growth - 1) * 100)}% over the next days (fit R² ${f.confidence.toFixed(2)}).`, `التوقع: الإشارات هتزيد ${Math.round((f.growth - 1) * 100)}% في الأيام الجاية (دقة النموذج ${f.confidence.toFixed(2)}).`) })
  }
  const star = posts.filter((p) => p.lens === 'name' && p.sentiment === 'positive').sort((a, b) => b.reach - a.reach)[0]
  if (star) {
    const v = Math.round(15 + 35 * Math.min(1, Math.log10(1 + star.reach) / Math.log10(1 + REACH_CEIL)))
    out.push({ id: `amplify-${star.id}`, group: star.id, kind: 'amplify', value: v, minutes: 10, cost: 0, title: L(`Thank and share what ${star.author} said`, `اشكر ${star.author} وشارك كلامه`), why: L(`Your best positive mention, reach ${Math.round(star.reach / 1000)}K.`, `أحسن إشارة إيجابية، وصول ${Math.round(star.reach / 1000)}K.`) })
    out.push({ id: `boost-${star.id}`, group: star.id, kind: 'boost', value: Math.round(v * 1.6), minutes: 10, cost: 50, title: L(`Boost the post by ${star.author} with a small spend`, `روّج لمنشور ${star.author} بميزانية صغيرة`), why: L('Paid reach on a post that already works.', 'وصول مدفوع لمنشور شغّال أصلاً.') })
  }
  const mine = posts.filter((p) => p.lens === 'name' && p.ts >= now - 7 * DAY).length
  const rival = peers.map((x) => ({ x, n: posts.filter((p) => p.peerId === x.id && p.ts >= now - 7 * DAY).length })).sort((a, b) => b.n - a.n)[0]
  const goal = goalOf(profile), w = GOAL_WEIGHTS[goal]
  // normally only a rival who is talked about more than you is worth the time; a team that chose to watch rivals gets the busiest one either way
  if (rival && (rival.n > mine || (goal === 'rivals' && rival.n > 0))) out.push({ id: `watch-${rival.x.id}`, kind: 'watch', value: Math.round(10 + 30 * Math.min(1, Math.max(0, rival.n - mine) / Math.max(1, rival.n))), minutes: 20, cost: 0, title: L(`Study what ${rival.x.name} is doing`, `ادرس بيعمل إيه ${rival.x.name}`), why: L(`${rival.n} mentions against your ${mine} in 7 days.`, `${rival.n} إشارة مقابل ${mine} ليك في 7 أيام.`) })
  return out.map((c) => ({ ...c, value: round(c.value * w[c.kind] * (profile?.lessOf?.includes(c.kind) ? LESS_WEIGHT : 1)) }))
}

/* ------------------------------------------------------------------ 4. Collection allocation */

export interface Target { id: string; label: string; weight: number }
export interface Allocation { id: string; label: string; calls: number; share: number }

/**
 * Split `budget` collection calls across targets to maximise sum(weight * (1 - exp(-calls / scale))).
 * The objective is concave and separable, so giving each call to the target with the largest marginal gain is optimal.
 * Every target with a positive weight gets at least `minEach` calls so nothing goes completely blind.
 */
export function allocateCollection(targets: Target[], budget: number, opts: { scale?: number; minEach?: number } = {}): Allocation[] {
  const { scale = 4, minEach = 1 } = opts
  const ts = targets.filter((t) => t.weight > 0)
  if (!ts.length || budget <= 0) return []
  const x = new Map(ts.map((t) => [t.id, 0]))
  let left = Math.floor(budget)
  for (const t of ts) { const g = Math.min(minEach, left); x.set(t.id, g); left -= g }
  const gain = (t: Target) => t.weight * (Math.exp(-(x.get(t.id) as number) / scale) - Math.exp(-((x.get(t.id) as number) + 1) / scale))
  while (left > 0) { let b = ts[0]; for (const t of ts) if (gain(t) > gain(b)) b = t; x.set(b.id, (x.get(b.id) as number) + 1); left-- }
  const total = [...x.values()].reduce((a, b) => a + b, 0) || 1
  return ts.map((t) => ({ id: t.id, label: t.label, calls: x.get(t.id) as number, share: Math.round(((x.get(t.id) as number) / total) * 100) })).sort((a, b) => b.calls - a.calls)
}

/** Targets for collection: your names, each topic and each rival, weighted by what is happening there. */
export function buildTargets(profile: Profile | null, peers: Peer[], posts: Post[], forecasts: TopicForecast[], now = Date.now()): Target[] {
  const week = posts.filter((p) => p.ts >= now - 7 * DAY)
  const open = week.filter((p) => p.lens === 'name' && (p.sentiment === 'negative' || p.urgent) && !p.handled).length
  const out: Target[] = []
  const names = (profile?.handles?.length ? profile.handles : [profile?.orgName || '']).filter(Boolean)
  names.forEach((n) => out.push({ id: `name:${n}`, label: n, weight: 3 + Math.min(4, open) }))
  for (const f of forecasts) out.push({ id: `topic:${f.topic}`, label: f.topic, weight: 1 + (f.rising ? Math.min(3, f.growth - 1) * 2 : 0) + Math.min(2, f.history.reduce((a, b) => a + b, 0) / 10) })
  for (const p of peers) out.push({ id: `peer:${p.id}`, label: p.name, weight: 1 + Math.min(2, week.filter((x) => x.peerId === p.id).length / 5) })
  return out
}

/* ------------------------------------------------------------------ Orchestration */

export interface DecisionPlan {
  forecasts: TopicForecast[]
  ranked: RankedMention[]
  selection: Selection
  allocation: Allocation[]
  candidates: Candidate[]
  /** Mentions waiting for a reply, and how many of them this plan answers. */
  waiting: { all: number; planned: number; offered: number; urgent: number; urgentPlanned: number }
}

export function planDecision(profile: Profile | null, posts: Post[], peers: Peer[], limits: Limits, callBudget = 40, now = Date.now(), ar = false): DecisionPlan {
  const forecasts = forecastTopics(posts, profile?.topics || [], now)
  const ranked = rankMentions(posts, now, 8)
  const candidates = buildCandidates(profile, posts, peers, forecasts, now, ar)
  const selection = selectActions(candidates, limits)
  const allocation = allocateCollection(buildTargets(profile, peers, posts, forecasts, now), callBudget)
  const open = posts.filter(isWaiting), replies = selection.chosen.filter((c) => c.kind === 'reply')
  const waiting = { all: open.length, planned: replies.length, offered: candidates.filter((c) => c.kind === 'reply').length, urgent: open.filter((p) => p.urgent).length, urgentPlanned: replies.filter((c) => c.must).length }
  return { forecasts, ranked, selection, allocation, candidates, waiting }
}

const round = (n: number) => Math.round(n * 10) / 10
