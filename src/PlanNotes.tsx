import { toast } from 'sonner'
import { useMemo } from 'react'
import { useApp } from './store'
import { GOALS, goalOf, minutesFor, moreTime, overdue, type Candidate, type DecisionPlan, type Limits } from './decision'
import { fmt } from './nlp'
import type { Goal } from './types'

const KIND_LABEL = { reply: 'Reply', content: 'Content', amplify: 'Amplify', boost: 'Boost', watch: 'Watch' } as const
export const GOAL_LABEL: Record<Goal, string> = { balanced: 'Balanced', reputation: 'Protect reputation', growth: 'Grow reach', rivals: 'Watch rivals' }

/** What the whole workspace wants most from the plan. The owner and admins choose it; everyone else sees it. */
export function GoalPick() {
  const { t, lang, profile, saveProfile, canAdmin } = useApp()
  const goal = goalOf(profile)
  if (!canAdmin) return <div className="goalpick"><span>{t('Goal for the team')}</span><b>{t(GOAL_LABEL[goal])}</b></div>
  const failed = () => toast.error(t('Not saved. Check your connection and try again.'))
  const less = profile?.lessOf || []
  return <><label className="goalpick"><span>{t('Goal for the team')}</span>
    <select value={goal} onChange={(e) => saveProfile({ goal: e.target.value as Goal }).catch(failed)}>{GOALS.map((g) => <option key={g} value={g}>{t(GOAL_LABEL[g])}</option>)}</select></label>
    {less.length > 0 && <p className="lessof">{lang === 'ar' ? 'بنقلل من: ' : 'Offering less of: '}{less.map((k) => t(KIND_LABEL[k])).join(lang === 'ar' ? '، ' : ', ')}. <button type="button" className="linkbtn" onClick={() => saveProfile({ lessOf: [] }).catch(failed)}>{lang === 'ar' ? 'رجّعها' : 'Undo'}</button></p>}</>
}

/** The lines under the plan, on both pages: what is waiting, what the time does not cover and what more time would add. Every number comes from solving the plan again, so it is what the slider gives. */
export function PlanNotes({ plan, limits, setMinutes }: { plan: DecisionPlan; limits: Limits; setMinutes: (n: number) => void }) {
  const { lang, posts, profile } = useApp(), ar = lang === 'ar'
  const { waiting: w, candidates, selection } = plan
  const late = useMemo(() => overdue(posts), [posts])
  const { more, urgentAt, allAt } = useMemo(() => {
    const ids = (test: (c: Candidate) => boolean) => candidates.filter(test).map((c) => c.id)
    return {
      more: selection.chosen.length ? moreTime(candidates, limits, selection) : null,
      urgentAt: w.urgentPlanned < w.urgent ? minutesFor(candidates, limits, ids((c) => !!c.must)) : null,
      allAt: w.planned < w.offered ? minutesFor(candidates, limits, ids((c) => c.kind === 'reply')) : null,
    }
  }, [plan, limits.minutes, limits.budget]) // eslint-disable-line
  // three replies or fewer are named, more are counted
  const names = (cs: Candidate[]) => {
    const replies = cs.filter((c) => c.kind === 'reply'), many = replies.length > 3
    return [...(many ? [ar ? `${replies.length} ردود` : `${replies.length} replies`] : replies.map((c) => c.title)), ...cs.filter((c) => c.kind !== 'reply').map((c) => c.title)].join(ar ? '، ' : ', ')
  }
  const to = (n: number) => <button className="btn ghost small" onClick={() => setMinutes(n)}>{ar ? `خلّيها ${n} دقيقة` : `Set to ${n} min`}</button>
  const rest = w.all - w.offered
  const notes = [
    late.n > 0 && <li key="late" className="late"><span>{ar
      ? <>{late.n} شكاوى مستنية من أكتر من ٢٤ ساعة.{late.reach > 0 && <> وصولها {fmt(late.reach)}.</>}</>
      : <><b>{late.n} {late.n === 1 ? 'complaint has' : 'complaints have'} waited more than 24 hours.</b>{late.reach > 0 && <> {late.n === 1 ? 'Its' : 'Their'} reach is {fmt(late.reach)}.</>}</>}</span></li>,
    w.urgentPlanned < w.urgent && <li key="urgent" className="late"><span>{ar
      ? <><b>الوقت ده مش مكفي كل الشكاوى العاجلة:</b> داخل منها {w.urgentPlanned} من {w.urgent}.</>
      : <><b>This time does not cover every urgent complaint:</b> {w.urgentPlanned} of {w.urgent} are in the plan.</>}</span>{urgentAt && to(urgentAt)}</li>,
    w.all > 0 && <li key="all"><span>{ar
      ? w.planned === w.offered && rest > 0 ? <>الخطة فيها أهم {w.offered} من {w.all} شكاوى مستنية. الباقي بيدخل لما دول يخلصوا.</>
        : <>وقتك بيغطي {w.planned} من {w.all} شكاوى مستنية.{allAt && <> {rest ? `أهم ${w.offered}` : 'كلها'} بتدخل من {allAt} دقيقة.</>}</>
      : w.planned === w.offered && rest > 0 ? <>The plan answers the {w.offered} most important of {w.all} waiting complaints. The rest come in as these are handled.</>
        : <>Your time covers {w.planned} of {w.all} waiting {w.all === 1 ? 'complaint' : 'complaints'}.{allAt && <> {rest ? `The ${w.offered} most important` : `All ${w.all}`} are in from {allAt} min.</>}</>}</span>{allAt && allAt !== urgentAt && to(allAt)}</li>,
    w.urgent > 0 && (selection.boostHeld || goalOf(profile) !== 'balanced') && <li key="rule"><span>{ar ? 'الشكاوى العاجلة بتدخل الأول مهما كان الهدف، ومفيش ترويج مدفوع طول ما فيه واحدة مفتوحة.' : 'Urgent complaints go in first, whatever the goal. No paid boost while one is open.'}</span></li>,
    more && <li key="more"><span dir="auto">{ar
      ? <><b>{more.extra} دقيقة كمان بتزوّد:</b> {names(more.added)}.{more.dropped.length > 0 && <> وبتشيل: {names(more.dropped)}.</>}</>
      : <><b>{more.extra} more minutes adds:</b> {names(more.added)}.{more.dropped.length > 0 && <> It takes the place of: {names(more.dropped)}.</>}</>}</span>
      <button className="btn ghost small" onClick={() => setMinutes(limits.minutes + more.extra)}>{ar ? `زوّد ${more.extra} دقيقة` : `Add ${more.extra} min`}</button></li>,
  ].filter(Boolean)
  return notes.length ? <ul className="plannotes">{notes}</ul> : null
}
