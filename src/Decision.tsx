import { Num } from './kit'
import { useMemo } from 'react'
import { useApp } from './store'
import { nothingFits, planDecision, type ActionKind, type TopicForecast } from './decision'
import { useToday } from './limits'
import { GoalPick, PlanNotes } from './PlanNotes'
import { FollowUp, TodayPlan } from './FollowUp'
import { Locked } from './Pages3'
import { can } from './plans'
import { fmt } from './nlp'
import { NoFit, PostRow, TwoWeight } from './ui'

const KIND: Record<ActionKind, string> = { reply: 'Reply', content: 'Content', amplify: 'Amplify', boost: 'Boost', watch: 'Watch' }

/** Daily history (solid) followed by the forecast (dashed). */
function Spark({ f }: { f: TopicForecast }) {
  const all = [...f.history, ...f.forecast], max = Math.max(1, ...all), w = 160, h = 40, step = w / (all.length - 1)
  const pt = (v: number, i: number) => `${(i * step).toFixed(1)},${(h - 3 - (v / max) * (h - 6)).toFixed(1)}`
  const hist = f.history.map(pt).join(' '), fc = [f.history[f.history.length - 1], ...f.forecast].map((v, i) => pt(v, f.history.length - 1 + i)).join(' ')
  return <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={`${f.topic} trend`}><polyline points={hist} fill="none" stroke="var(--navy)" strokeWidth="1.6" /><polyline points={fc} fill="none" stroke="var(--coral)" strokeWidth="1.6" strokeDasharray="3 3" /></svg>
}

const Slider = ({ label, value, min, max, step, unit, set }: { label: string; value: number; min: number; max: number; step: number; unit: string; set: (n: number) => void }) => (
  <label className="field" style={{ marginBottom: 0 }}><span className="row2"><span>{label}</span><b>{unit === '$' ? <bdi>${value}</bdi> : <>{value} {unit}</>}</b></span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} style={{ padding: 0, border: 0 }} /></label>
)

export default function Decision() {
  const { t, lang, profile, posts, peers, user } = useApp()
  const [{ minutes, budget, calls }, setToday] = useToday(user?.uid || '')
  const ar = lang === 'ar'
  const plan = useMemo(() => planDecision(profile, posts, peers, { minutes, budget }, calls, Date.now(), ar), [profile, posts, peers, minutes, budget, calls, ar])
  const head = <div className="head"><div><div className="eyebrow">{t('Operations research')}</div><h1><TwoWeight text={t('Decision plan')} /></h1></div></div>
  if (!can.decision(profile?.plan)) return <>{head}<Locked need="business" title="Decision plan" text="Business uses operations research to rank what matters, forecast what is rising, and pick the actions that fit your time and budget." /></>
  const s = plan.selection, need = nothingFits(plan.candidates, { minutes, budget })
  const lift = s.greedyValue > 0 ? Math.round(((s.value - s.greedyValue) / s.greedyValue) * 100) : 0
  const level = (v: number, list: number[]) => { const top = Math.max(1, ...list); return v >= top * 0.66 ? 'High' : v >= top * 0.33 ? 'Medium' : 'Low' }
  const pct = (v: number, m: number) => (m ? Math.min(100, (v / m) * 100) : 0)
  return (<>
    {head}
    <p className="muted" style={{ maxWidth: 720, marginBottom: 20 }}>{ar ? 'أخبرنا كم وقتًا وميزانية لديك اليوم، وسنختار الإجراءات الأعلى قيمة التي تناسب حدودك.' : 'Tell LENS how much time and budget you have today. It picks the actions with the highest value that fit inside those limits.'}</p>
    <FollowUp minutes={minutes} setMinutes={(m) => setToday({ minutes: m })} />
    <div className="grid" style={{ gridTemplateColumns: '300px 1fr', marginBottom: 20 }}>
      <div className="card limits"><h2 style={{ marginBottom: 14 }}>{ar ? 'حدودك اليوم' : 'Your limits today'}</h2>
        <div className="stack" style={{ gap: 18 }}>
          <Slider label={t('Time you have today')} value={minutes} min={10} max={240} step={5} unit={t('min')} set={(n) => setToday({ minutes: n })} />
          <Slider label={t('Budget you can spend')} value={budget} min={0} max={500} step={10} unit="$" set={(n) => setToday({ budget: n })} />
          <Slider label={t('Searches per run')} value={calls} min={10} max={100} step={5} unit={t('searches')} set={(n) => setToday({ calls: n })} />
          <GoalPick />
        </div>
        {s.chosen.length > 0 && <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
          <div className="row2"><span>{t('Time used')}</span><b dir="ltr">{s.minutes} / {minutes} {t('min')}</b></div><div className="meter"><i style={{ width: `${pct(s.minutes, minutes)}%` }} /></div>
          <div className="row2"><span>{t('Budget used')}</span><b dir="ltr">${s.cost} / ${budget}</b></div><div className="meter"><i style={{ width: `${pct(s.cost, budget)}%` }} /></div></div>}
      </div>
      <div className="card"><div className="head" style={{ marginBottom: 4 }}><h2>{t('Best plan for your limits')}</h2><TodayPlan chosen={s.chosen} /></div>
        {s.chosen.length > 0 && <div className="plan-sum"><div><b><Num value={s.chosen.length} /></b> <span>{ar ? 'إجراءات' : 'actions'}</span></div><div><b dir="ltr"><Num value={s.minutes} /></b> <span>{t('min')}</span></div><div><b dir="ltr"><Num value={s.cost} prefix="$" /></b> <span>{ar ? 'تكلفة' : 'cost'}</span></div></div>}
        {s.chosen.length > 0 && lift > 0 && <p className="muted" style={{ marginBottom: 6 }}>{ar ? `الخطة دي قيمتها أعلى ${lift}% من إنك تبدأ بأكبر حاجة وخلاص.` : `Worth ${lift}% more than simply starting with the biggest actions.`}</p>}
        {s.chosen.length ? s.chosen.map((c, i) => <div className="act" key={c.id}>
          <span className="qn">{i + 1}</span>
          <div style={{ minWidth: 0 }}><span className={'tag kindtag ' + (c.kind === 'reply' ? 'negative' : c.kind === 'watch' ? '' : 'blue')}>{t(KIND[c.kind])}</span><h3>{c.title}</h3><p>{c.why}</p></div>
          <div className="nums"><span><b dir="ltr">{c.minutes}</b> {t('min')}</span><span>{c.cost ? <b dir="ltr">${c.cost}</b> : (ar ? 'مجاني' : 'Free')}</span><span>{t('Value')} <b>{t(level(c.value, s.chosen.map((x) => x.value)))}</b></span></div></div>)
          : need ? <NoFit need={need} minutes={minutes} budget={budget} onFit={(m, b) => setToday({ minutes: m, budget: b })} />
          : <div className="empty"><b>{ar ? 'لا توجد بيانات كافية بعد.' : 'Not enough data yet.'}</b><span>{ar ? 'اجمع منشورات والخطوات الجاية هتظهر هنا.' : 'Collect posts and the next steps will show up here.'}</span></div>}
        {plan.candidates.length > 0 && <PlanNotes plan={plan} limits={{ minutes, budget }} setMinutes={(m) => setToday({ minutes: m })} />}
      </div>
    </div>
    <div className="card" style={{ marginBottom: 20 }}><h2 style={{ marginBottom: 10 }}>{t('Where to collect')}</h2>
      {plan.allocation.length ? <div className="grid g2 alloc" style={{ gap: '0 32px' }}>{plan.allocation.slice(0, 8).map((a) => <div key={a.id}><div className="row2"><span>{a.label}</span><b>{a.calls} {t('searches')}</b></div><div className="meter"><i style={{ width: `${Math.min(100, a.share * 2.5)}%` }} /></div></div>)}</div> : <p className="muted">—</p>}
      <p className="muted" style={{ marginTop: 4 }}>{t('More searches go where they are likely to find more.')}</p>
    </div>
    <div className="grid g2">
      <div className="card"><h2 style={{ marginBottom: 6 }}>{t('Needs attention first')}</h2><p className="muted" style={{ fontSize: 12 }}>{t('Ranked by reach, tone, urgency and how recent it is.')}</p>
        {plan.ranked.length ? plan.ranked.slice(0, 5).map((r) => <div key={r.post.id} className="ranked"><span className="tag">{t('Priority')}: {t(level(r.score, plan.ranked.map((x) => x.score)))}</span><PostRow p={r.post} /></div>) : <p className="muted">{t('Nothing urgent.')}</p>}</div>
      <div className="card"><h2 style={{ marginBottom: 6 }}>{t('Topic forecast, next 7 days')}</h2>
        {plan.forecasts.length ? plan.forecasts.map((f) => <div className="row2" key={f.topic} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)', alignItems: 'center', gap: 12 }}>
          <div><b>{f.topic}</b><div className="muted" style={{ fontSize: 12 }}>{f.rising ? <span className="tag positive">{t('Rising')} +{Math.round((f.growth - 1) * 100)}%</span> : t('Stable')} · {fmt(f.history.reduce((a, b) => a + b, 0))} {t('mentions')}</div></div><Spark f={f} /></div>) : <p className="muted">{t('Add topics and collect posts first, or turn on AI in Settings, and suggestions will appear here.')}</p>}</div>
    </div>
  </>)
}
