import { toast } from 'sonner'
import { useEffect, useState } from 'react'
import { useApp } from './store'
import { backend } from './backend'
import { MAX_MINUTES, type Candidate } from './decision'
import { dayOf, isDone, readPlan, shouldAsk, startPlan, stillOpen, type PlanItem, type StartedPlan } from './followup'

function useStarted(): [StartedPlan | null, (next: StartedPlan) => void] {
  const { user, wsId } = useApp()
  const key = `lens-started:${user?.uid || ''}:${wsId}`
  const read = () => { try { return readPlan(localStorage.getItem(key)) } catch { return null } }
  const [plan, setPlan] = useState<StartedPlan | null>(read)
  useEffect(() => setPlan(read()), [key]) // eslint-disable-line
  return [plan, (next) => { setPlan(next); try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* private mode */ } }]
}

const openMention = (post: unknown) => window.dispatchEvent(new CustomEvent('lens-open-post', { detail: post }))

/** "Start today's plan", and after that the list as it was when started, ticking itself as mentions are handled. */
export function TodayPlan({ chosen }: { chosen: Candidate[] }) {
  const { lang, posts } = useApp(), ar = lang === 'ar'
  const [plan, save] = useStarted()
  const today = plan && plan.day === dayOf()
  if (!today) return chosen.length ? <button className="btn small" onClick={() => save(startPlan(chosen))}>{ar ? 'ابدأ خطة النهاردة' : 'Start today’s plan'}</button> : null
  const done = plan.items.filter((i) => isDone(plan, i, posts)).length
  return <details className="started"><summary>{ar ? `خطة النهاردة: خلص ${done} من ${plan.items.length}` : `Today’s plan: ${done} of ${plan.items.length} done`}</summary>
    <ul>{plan.items.map((i) => {
      const ok = isDone(plan, i, posts), post = i.kind === 'reply' ? posts.find((p) => p.id === i.postId) : undefined
      return <li key={i.id} className={ok ? 'ok' : ''}><span dir="auto">{ok ? '✓ ' : ''}{i.title}</span>
        {!ok && (post ? <button className="btn ghost small" onClick={() => openMention(post)}>{ar ? 'افتح' : 'Open'}</button>
          : i.kind !== 'reply' && <button className="btn ghost small" onClick={() => save({ ...plan, done: [...plan.done, i.id] })}>{ar ? 'خلصت' : 'Done'}</button>)}</li>
    })}</ul>
    {chosen.length > 0 && <button className="linkbtn" onClick={() => save(startPlan(chosen))}>{ar ? 'ابدأ من جديد بالخطة الحالية' : 'Start again with the current plan'}</button>}
  </details>
}

/** On the next visit: what happened with what was left. Asked once, and it can be skipped. */
export function FollowUp({ minutes, setMinutes }: { minutes: number; setMinutes: (n: number) => void }) {
  const { lang, posts, profile, saveProfile, wsId, canWrite, canAdmin } = useApp(), ar = lang === 'ar'
  const [plan, save] = useStarted()
  const [noTime, setNoTime] = useState(false)
  const ask = shouldAsk(plan, posts)
  useEffect(() => { if (ask && plan && !plan.asked) save({ ...plan, asked: dayOf() }) }, [ask]) // eslint-disable-line
  if (!plan || plan.closed || (!ask && !noTime)) return null

  const open = ask ? stillOpen(plan, posts) : []
  const done = plan.items.filter((i) => isDone(plan, i, posts)).length
  const answer = (items: PlanItem[], handled = false) => {
    const ids = items.map((i) => i.id)
    save({ ...plan, asked: dayOf(), answered: [...plan.answered, ...ids], done: handled ? [...plan.done, ...ids] : plan.done })
  }
  const failed = () => toast.error(ar ? 'ما اتحفظش. جرّب تاني.' : 'Not saved. Check your connection and try again.')
  const handled = (i: PlanItem) => {
    // when it was really handled is not known, so it is left out of "Time to handle"
    if (i.kind === 'reply' && i.postId) backend.update(wsId, 'posts', i.postId, { handled: true, handledAt: 0 }).catch(failed)
    answer([i], true)
  }
  const irrelevant = (i: PlanItem) => {
    saveProfile({ lessOf: [...new Set([...(profile?.lessOf || []), i.kind])] }).then(() => toast.success(ar ? 'هنقلل النوع ده في الخطة.' : 'The plan will offer less of this type.'), failed)
    answer([i])
  }
  const smaller = Math.max(10, Math.round(plan.items.filter((i) => isDone(plan, i, posts)).reduce((n, i) => n + i.minutes, 0) / 5) * 5)
  const more = Math.min(MAX_MINUTES, minutes + 30)
  const close = () => { save({ ...plan, closed: true }); setNoTime(false) }
  const pick = (n: number) => { setMinutes(n); close() }
  const yesterday = plan.day === dayOf(Date.now() - 864e5)

  return <div className="card followup">
    <div className="head" style={{ marginBottom: 6 }}>
      <h2>{ar ? `${yesterday ? 'امبارح' : 'آخر خطة'}: خلص ${done} من ${plan.items.length}.` : `${yesterday ? 'Yesterday' : 'Last plan'}: ${done} of ${plan.items.length} done.`}{open.length > 0 && <> {ar ? `إيه اللي حصل في الباقي؟` : `What happened with the other ${open.length}?`}</>}</h2>
      <button className="btn ghost small" onClick={close}>{ar ? 'تخطي' : 'Skip'}</button>
    </div>
    {noTime && <div className="notime"><span>{ar ? 'خطة أصغر ولا وقت أكتر؟' : 'A smaller plan, or more time?'}</span>
      {smaller < minutes && <button className="btn ghost small" onClick={() => pick(smaller)}>{ar ? `خطة ${smaller} دقيقة` : `Plan for ${smaller} min`}</button>}
      {more > minutes && <button className="btn ghost small" onClick={() => pick(more)}>{ar ? `خلّيها ${more} دقيقة` : `Give it ${more} min`}</button>}</div>}
    {/* a few at a time: the next one comes up as each is answered */}
    <ul>{open.slice(0, 4).map((i) => {
      const post = i.postId ? posts.find((p) => p.id === i.postId) : undefined
      return <li key={i.id}><span dir="auto">{i.title}</span><div className="row">
        <button className="btn ghost small" onClick={() => { setNoTime(true); answer([i]) }}>{ar ? 'مفيش وقت' : 'No time'}</button>
        {canAdmin && <button className="btn ghost small" onClick={() => irrelevant(i)}>{ar ? 'مش مناسب' : 'Not relevant'}</button>}
        {canWrite && <button className="btn ghost small" onClick={() => handled(i)}>{ar ? 'اتعمل خلاص' : 'Already handled'}</button>}
        {canWrite && post && <button className="btn ghost small" onClick={() => { openMention(post); answer([i]) }}>{ar ? 'LENS قراها غلط' : 'LENS read it wrong'}</button>}
      </div></li>
    })}</ul>
    {open.length > 4 && <p className="muted">{ar ? `و${open.length - 4} كمان.` : `${open.length - 4} more after these.`}</p>}
    {open.length > 1 && <button className="linkbtn" onClick={() => { setNoTime(true); answer(open) }}>{ar ? 'مكانش فيه وقت للباقي كله' : 'No time for any of these'}</button>}
  </div>
}
