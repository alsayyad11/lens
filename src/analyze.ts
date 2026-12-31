// Rule-based reading of a mention, Arabic (MSA, Egyptian, Gulf) and English. Pure functions, no network.
// These are word lists, not a model: they explain themselves and they miss sarcasm.
import { matchTerm } from './changes'
import { norm, topWords } from './nlp'
import type { Post } from './types'

const DAY = 86400000
const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s)

// the same few hundred words are looked up in every post, so each pattern is built once
const patterns = new Map<string, RegExp>()
function wordPattern(word: string): RegExp {
  let re = patterns.get(word)
  if (!re) {
    const w = norm(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pre = hasArabic(word) ? '(?:[وفبلك]?(?:ال)?)?' : ''
    re = new RegExp(`(^|[^\\p{L}\\p{N}])${pre}${w}($|[^\\p{L}\\p{N}])`, 'u'); patterns.set(word, re)
  }
  return re
}
/** Whole-word match. Arabic words may carry a short prefix (و، ف، ب، ل، ال). */
export const hasWord = (normText: string, word: string): boolean => wordPattern(word).test(normText)
const any = (t: string, words: string[]) => words.some((w) => hasWord(t, w))

export type Emotion = 'anger' | 'sadness' | 'worry' | 'joy' | 'gratitude'
export const EMOTIONS: Emotion[] = ['anger', 'sadness', 'worry', 'joy', 'gratitude']
export const EMOTION_LABEL: Record<Emotion, string> = { anger: 'Anger', sadness: 'Disappointment', worry: 'Worry', joy: 'Joy', gratitude: 'Gratitude' }
const EMO: Record<Emotion, string[]> = {
  anger: ['angry', 'furious', 'hate', 'rude', 'worst', 'scam', 'fraud', 'terrible', 'awful', 'unacceptable', 'never again', 'نصب', 'نصابين', 'زفت', 'مقرف', 'قرف', 'غضبان', 'متعصب', 'اسوأ', 'وقاحة', 'حرامية'],
  sadness: ['nobody answered', 'not great', 'slow', 'late', 'محدش رد', 'ضعيف', 'وحش', 'اتاخر', 'disappointed', 'disappointing', 'sad', 'unhappy', 'not happy', 'let down', 'poor', 'خيبة', 'زعلان', 'زعلت', 'محبط', 'للاسف', 'خايب', 'مو حلو', 'مش حلو'],
  worry: ['worried', 'concerned', 'afraid', 'risk', 'unsafe', 'is it safe', 'legal action', 'lawsuit', 'قلقان', 'خايف', 'خوف', 'قلق', 'محامي', 'قضية', 'احتيال'],
  joy: ['clear', 'clearest', 'useful', 'helpful', 'helped', 'recommend', 'مفيد', 'مفيدة', 'ممتازة', 'رائعة', 'love', 'loved', 'great', 'amazing', 'awesome', 'excellent', 'happy', 'best', 'perfect', 'delicious', 'رائع', 'ممتاز', 'تحفة', 'يجنن', 'حلو', 'جميل', 'مبسوط', 'فرحان', 'بحبه', 'مذهل', 'عظيم', 'خطير'],
  gratitude: ['congratulations', 'مبروك', 'thanks', 'thank you', 'thank', 'grateful', 'appreciate', 'شكرا', 'متشكر', 'تسلم', 'تسلموا', 'يعطيكم العافية', 'مشكورين', 'ممنون'],
}
export function emotionOf(text: string): Emotion | null {
  const t = norm(text)
  let best: Emotion | null = null, n = 0
  for (const e of EMOTIONS) {
    const hits = EMO[e].filter((w) => hasWord(t, w)).length
    if (hits > n) { best = e; n = hits }
  }
  return best
}

export type Intent = 'complaint' | 'question' | 'buying' | 'praise' | 'other'
export const INTENTS: Intent[] = ['complaint', 'question', 'buying', 'praise', 'other']
export const INTENT_LABEL: Record<Intent, string> = { complaint: 'Complaint', question: 'Question', buying: 'Looking to buy', praise: 'Praise', other: 'Other' }
const BUYING = ['looking for', 'recommend me', 'any recommendations', 'recommendations for', 'where can i buy', 'where to buy', 'how much', 'price of', 'alternative to', 'alternatives to', 'محتاج ترشيح', 'حد يرشح', 'رشحولي', 'حد جرب', 'عايز اشتري', 'عايزة اشتري', 'بكام', 'كام سعر', 'اسعاركم', 'ابغى', 'ابي اشتري', 'وين القى', 'دلوني', 'بدور على']
const ASK = ['how do i', 'how can i', 'does anyone', 'anyone know', 'can someone', 'can anyone', 'ازاي', 'ليه', 'امتى', 'فين', 'هل', 'كيف', 'متى', 'وين', 'ليش', 'ايش']
export function intentOf(p: Pick<Post, 'text' | 'sentiment'>): Intent {
  const t = norm(p.text)
  if (any(t, BUYING)) return 'buying'
  if (p.sentiment === 'negative') return 'complaint'
  if (/[?؟]/.test(p.text) || any(t, ASK)) return 'question'
  return p.sentiment === 'positive' ? 'praise' : 'other'
}

export type Lang = 'ar' | 'en'
export const langOf = (text: string): Lang => {
  const ar = (text.match(/[\u0600-\u06FF]/g) || []).length, latin = (text.match(/[A-Za-z]/g) || []).length
  return ar > latin ? 'ar' : 'en'
}

/**
 * Search query: words are ANDed, "quoted phrases" stay together, OR separates alternatives,
 * a leading "-" excludes. An empty query matches everything.
 */
export function searchMatch(text: string, query: string): boolean {
  const tokens = query.match(/-?"[^"]+"|\S+/g) || []
  const groups: string[][] = [[]], not: string[] = []
  for (const tk of tokens) {
    if (tk === 'OR' || tk === '|') { groups.push([]); continue }
    if (tk === 'AND') continue
    const neg = tk.length > 1 && tk.startsWith('-')
    const term = (neg ? tk.slice(1) : tk).replace(/"/g, '')
    if (term) (neg ? not : groups[groups.length - 1]).push(term)
  }
  if (not.some((n) => matchTerm(text, n))) return false
  const real = groups.filter((g) => g.length)
  return !real.length || real.some((g) => g.every((w) => matchTerm(text, w)))
}

/** Muted words hide a mention everywhere: the way to remove namesakes and noise. */
export const isMuted = (p: Pick<Post, 'text' | 'author'>, muted: string[] = []) => muted.some((m) => m.trim() && (matchTerm(p.text, m) || p.author.toLowerCase() === m.trim().toLowerCase()))

export interface Health { score: number; positiveShare: number; answered: number; openUrgent: number }
/**
 * 0 to 100. 60 points for the positive-against-negative balance, 25 for the share of complaints marked handled,
 * 15 lost 5 at a time for each urgent mention still open. Null under 5 mentions: too little to score.
 */
export function healthScore(posts: Post[]): Health | null {
  if (posts.length < 5) return null
  const pos = posts.filter((p) => p.sentiment === 'positive').length, neg = posts.filter((p) => p.sentiment === 'negative')
  const positiveShare = pos + neg.length ? pos / (pos + neg.length) : 0.5
  const answered = neg.length ? neg.filter((p) => p.handled).length / neg.length : 1
  const openUrgent = posts.filter((p) => p.urgent && !p.handled).length
  return { score: Math.round(positiveShare * 60 + answered * 25 + Math.max(0, 15 - openUrgent * 5)), positiveShare, answered, openUrgent }
}

/** [weekday 0=Sunday][3-hour slot] counts, in local time. */
export function heatmap(posts: Post[]): number[][] {
  const g = Array.from({ length: 7 }, () => new Array(8).fill(0))
  for (const p of posts) { const d = new Date(p.ts); g[d.getDay()][Math.floor(d.getHours() / 3)]++ }
  return g
}

export interface Voice { author: string; source: string; count: number; reach: number; reactions: number; negative: number; positive: number; score: number }
/** Influence = what they reached and what they stirred, on a log scale, raised a little by how often they post. */
export function influencers(posts: Post[], n = 10): Voice[] {
  const m = new Map<string, Voice>()
  for (const p of posts) {
    const k = p.author + '|' + p.source
    const v = m.get(k) || { author: p.author, source: p.source, count: 0, reach: 0, reactions: 0, negative: 0, positive: 0, score: 0 }
    v.count++; v.reach += p.reach; v.reactions += p.reactions
    if (p.sentiment === 'negative') v.negative++
    if (p.sentiment === 'positive') v.positive++
    m.set(k, v)
  }
  const rows = [...m.values()]
  const raw = (v: Voice) => Math.log10(1 + v.reach + v.reactions * 10) * (1 + Math.log10(v.count) / 2)
  const max = Math.max(1, ...rows.map(raw))
  return rows.map((v) => ({ ...v, score: Math.round((raw(v) / max) * 100) })).sort((a, b) => b.score - a.score || b.reach - a.reach).slice(0, n)
}

/** Whether a post uses a word from topWords(): the same rule counts it, colours it and lists its posts. */
export const usesWord = (text: string, key: string) => hasWord(norm(text), key)

/** Words that come up most: in how many posts, and how negative those posts are. The names being tracked are left out. */
export function themes(posts: Post[], ignore: string[] = [], n = 12): { word: string; label: string; count: number; negShare: number }[] {
  const texts = posts.map((p) => norm(p.text))
  return topWords(posts.map((p) => p.text), 60, ignore)
    .filter((w) => w.count >= 2 && !/^\d+$/.test(w.word))
    .slice(0, n * 2)
    .map((w) => {
      const hit = posts.filter((_, i) => hasWord(texts[i], w.word))
      return { ...w, count: hit.length, negShare: hit.length ? hit.filter((p) => p.sentiment === 'negative').length / hit.length : 0 }
    })
    .filter((w) => w.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, n)
}

export const lastDays = (posts: Post[], days: number, now = Date.now()) => posts.filter((p) => p.ts >= now - days * DAY)

/** A person changed the tone or the urgency LENS had read. */
export const isCorrected = (p: Post) => !!p.read && (p.read.sentiment !== p.sentiment || p.read.urgent !== !!p.urgent)

export interface HandleTime { n: number; median: number | null }
/**
 * How long mentions took from the first time the team opened them until they were marked handled: this week, and the week before.
 * Only mentions with both times count, so the ones handled before LENS kept them are left out. Under `least` there is no middle value.
 */
export function timeToHandle(posts: Post[], now = Date.now(), least = 5): { now: HandleTime; before: HandleTime } {
  const week = (from: number, to: number): HandleTime => {
    const took = posts.filter((p) => p.handled && p.openedAt && p.handledAt && p.handledAt >= p.openedAt && p.handledAt > from && p.handledAt <= to).map((p) => p.handledAt! - p.openedAt!).sort((a, b) => a - b)
    const mid = took.length >> 1
    return { n: took.length, median: took.length < least ? null : took.length % 2 ? took[mid] : (took[mid - 1] + took[mid]) / 2 }
  }
  return { now: week(now - 7 * DAY, now), before: week(now - 14 * DAY, now - 7 * DAY) }
}
