/** The plan a person started, and what is left of it when they come back. Kept on their device, for each account and workspace. */
import type { ActionKind, Candidate } from './decision'
import type { Post } from './types'

export interface PlanItem { id: string; kind: ActionKind; title: string; minutes: number; postId?: string }
export interface StartedPlan {
  /** The local day it was started, as yyyy-mm-dd. */
  day: string
  items: PlanItem[]
  /** Ticked by hand, or answered "already handled". */
  done: string[]
  /** Already asked about, so not asked again. */
  answered: string[]
  /** The day the question was first shown. It is asked on that day only. */
  asked?: string
  closed?: boolean
}

export const dayOf = (now = Date.now()) => { const d = new Date(now), two = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }

export const startPlan = (chosen: Candidate[], now = Date.now()): StartedPlan => ({
  day: dayOf(now), done: [], answered: [],
  items: chosen.map((c) => ({ id: c.id, kind: c.kind, title: c.title, minutes: c.minutes, ...(c.group ? { postId: c.group } : {}) })),
})

/** A reply is done once its mention is marked handled, wherever that happened. Other actions are ticked by hand. */
export const isDone = (plan: StartedPlan, item: PlanItem, posts: Post[]) => plan.done.includes(item.id) || (item.kind === 'reply' && posts.some((p) => p.id === item.postId && !!p.handled))

export const stillOpen = (plan: StartedPlan, posts: Post[]) => plan.items.filter((i) => !isDone(plan, i, posts) && !plan.answered.includes(i.id))

/** Asked once: on the first day the person is back after the day of the plan. */
export function shouldAsk(plan: StartedPlan | null, posts: Post[], now = Date.now()): boolean {
  const today = dayOf(now)
  return !!plan && !plan.closed && plan.day < today && (!plan.asked || plan.asked === today) && stillOpen(plan, posts).length > 0
}

export function readPlan(raw: string | null): StartedPlan | null {
  try {
    const v = JSON.parse(raw || 'null')
    return v && typeof v.day === 'string' && Array.isArray(v.items) && Array.isArray(v.done) && Array.isArray(v.answered) ? v : null
  } catch { return null }
}
