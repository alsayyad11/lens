import { useState } from 'react'
import { MAX_BUDGET, MAX_MINUTES } from './decision'

/** The time, the budget and the searches a person has for today. Kept on their device, for each account, and shared by the two pages that show the plan. */
export interface Today { minutes: number; budget: number; calls: number }
export const START: Today = { minutes: 60, budget: 100, calls: 40 }

const within = (v: unknown, min: number, max: number, start: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : start)
/** What was kept, with anything missing, broken or off the sliders put right. */
export function readToday(raw: string | null): Today {
  let v: any = null
  try { v = JSON.parse(raw || 'null') } catch { /* not ours: start over */ }
  return { minutes: within(v?.minutes, 10, MAX_MINUTES, START.minutes), budget: within(v?.budget, 0, MAX_BUDGET, START.budget), calls: within(v?.calls, 10, 100, START.calls) }
}

export function useToday(uid: string): [Today, (change: Partial<Today>) => void] {
  const key = 'lens-limits:' + uid
  const [today, setToday] = useState<Today>(() => { try { return readToday(localStorage.getItem(key)) } catch { return START } })
  const change = (c: Partial<Today>) => setToday((old) => { const next = { ...old, ...c }; try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* private mode */ } return next })
  return [today, change]
}
