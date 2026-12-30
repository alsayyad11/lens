import data from './plans.json'
import type { Plan } from './types'

export const PLAN_ORDER: Plan[] = ['basic', 'pro', 'business']
export interface PlanDef { id: Plan; name: string; price: number; badge: string; tag: string; button: string; peers: number; topics: number; features: string[] }
/** Names, prices, limits and what each plan includes, shared with the landing page through plans.json. The limits and gates below are enforced in the app. */
export const PLANS = data.plans as PlanDef[]
export const planName = Object.fromEntries(PLANS.map((p) => [p.id, p.name])) as Record<Plan, string>
/** Twelve months for the price of ten. */
export const yearly = (p: PlanDef) => p.price * 10
/** Free pilot: every feature is open and nothing is billed. Flip to false when billing exists. */
export const PILOT = true
export const planOf = (p?: Plan): PlanDef => PILOT ? PLANS[2] : PLANS.find((x) => x.id === p) || PLANS[0]
export const atLeast = (have: Plan | undefined, need: Plan) => PLAN_ORDER.indexOf(have || 'basic') >= PLAN_ORDER.indexOf(need)
export const can = {
  suggestPeers: (p?: Plan) => PILOT || atLeast(p, 'pro'),
  pdf: (p?: Plan) => PILOT || atLeast(p, 'pro'),
  growth: (p?: Plan) => PILOT || atLeast(p, 'business'),
  decision: (p?: Plan) => PILOT || atLeast(p, 'business'),
}
