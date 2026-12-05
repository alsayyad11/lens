import { useMemo, useState } from 'react'
import { useApp } from './store'
import { planDecision, type ActionKind, type TopicForecast } from './decision'
import { Locked } from './Pages3'
import { can } from './plans'
import { fmt } from './nlp'
import { PostRow, TwoWeight } from './ui'

const KIND: Record<ActionKind, string> = { reply: 'Reply', content: 'Content', amplify: 'Amplify', boost: 'Boost', watch: 'Watch' }

/** Daily history (solid) followed by the forecast (dashed). */
function Spark({ f }: { f: TopicForecast }) {
  const all = [...f.history, ...f.forecast], max = Math.max(1, ...all), w = 160, h = 40, step = w / (all.length - 1)
  const pt = (v: number, i: number) => `${(i * step).toFixed(1)},${(h - 3 - (v / max) * (h - 6)).toFixed(1)}`
  const hist = f.history.map(pt).join(' '), fc = [f.history[f.history.length - 1], ...f.forecast].map((v, i) => pt(v, f.history.length - 1 + i)).join(' ')
  return <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={`${f.topic} trend`}><polyline points={hist} fill="none" stroke="var(--navy)" strokeWidth="1.6" /><polyline points={fc} fill="none" stroke="var(--coral)" strokeWidth="1.6" strokeDasharray="3 3" /></svg>
}

const Slider = ({ label, value, min, max, step, unit, set }: { label: string; value: number; min: number; max: number; step: number; unit: string; set: (n: number) => void }) => (
  <label className="field" style={{ marginBottom: 0 }}><span className="row2"><span>{label}</span><b>{value} {unit}</b></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} style={{ padding: 0, border: 0 }} /></label>
)

export default function Decision() {
  const { t, lang, profile, posts, peers } = useApp()
  const [minutes, setMinutes] = useState(60), [budget, setBudget] = useState(100), [calls, setCalls] = useState(40)
  const ar = lang === 'ar'
  const plan = useMemo(() => planDecision(profile, posts, peers, { minutes, budget }, calls, Date.now(), ar), [profile, posts, peers, minutes, budget, calls, ar])
  const head = <div className="head"><div><div className="eyebrow">{t('Operations research')}</div><h1><TwoWeight text={t('Decision plan')} /></h1></div></div>
  if (!can.decision(profile?.plan)) return <>{head}<Locked need="business" title="Decision plan" text="Business uses operations research to rank what matters, forecast what is rising, and pick the actions that fit your time and budget." /></>
  const s = plan.selection, lift = s.greedyValue > 0 ? Math.round(((s.value - s.greedyValue) / s.greedyValue) * 100) : 0
  return (<>
    {head}
    <p className="muted" style={{ maxWidth: 720, marginBottom: 18 }}>{t('LENS works out the best way to use the data it collects: which topics are about to rise, which mentions need attention first, which actions fit your time and budget, and where collection effort should go.')}</p>
    <div className="card" style={{ marginBottom: 18 }}>
      <div className="grid g3" style={{ alignItems: 'end' }}>
        <Slider label={t('Time you have today')} value={minutes} min={10} max={240} step={5} unit={t('min')} set={setMinutes} />
        <Slider label={t('Budget you can spend')} value={budget} min={0} max={500} step={10} unit="$" set={setBudget} />
        <Slider label={t('Collection calls per run')} value={calls} min={10} max={100} step={5} unit={t('calls')} set={setCalls} />
      </div>
    </div>
    <div className="grid g2" style={{ marginBottom: 18 }}>
      <div className="card"><div className="head" style={{ marginBottom: 8 }}><h2>{t('Best plan for your limits')}</h2>
        <span className="tag positive">{t('Value')} {s.value}{lift > 0 ? ` · +${lift}% ${t('over picking by value')}` : ''}</span></div>
        {s.chosen.length ? s.chosen.map((c) => <div className="next" key={c.id} style={{ margin: '8px 0', width: '100%' }}>
          <div className="row2" style={{ width: '100%', gap: 12 }}><span className="eyebrow">{t(KIND[c.kind]).toUpperCase()}</span><span className="muted">{c.minutes} {t('min')}{c.cost ? ` · $${c.cost}` : ''} · {t('Value')} {Math.round(c.value)}</span></div>
          <b>{c.title}</b><div className="muted" style={{ fontSize: 14 }}>{c.why}</div></div>)
          : <p className="muted">{t('Not enough data yet. Collect posts and the next steps will show up here.')}</p>}
        {s.chosen.length > 0 && <div style={{ marginTop: 14 }}>
          <div className="row2"><span>{t('Time used')}</span><b dir="ltr">{s.minutes} / {minutes} {t('min')}</b></div><div className="meter"><i style={{ width: `${Math.min(100, (s.minutes / minutes) * 100)}%` }} /></div>
          <div className="row2"><span>{t('Budget used')}</span><b dir="ltr">${s.cost} / ${budget}</b></div><div className="meter"><i style={{ width: `${budget ? Math.min(100, (s.cost / budget) * 100) : 0}%` }} /></div></div>}
      </div>
      <div className="card"><h2 style={{ marginBottom: 10 }}>{t('Where to collect')}</h2>
        {plan.allocation.length ? plan.allocation.slice(0, 8).map((a) => <div key={a.id}><div className="row2"><span>{a.label}</span><b>{a.calls} {t('calls')}</b></div><div className="meter"><i style={{ width: `${a.share * 2.5}%`, maxWidth: '100%' }} /></div></div>) : <p className="muted">—</p>}
        <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>{t('More calls go where the value is higher, with diminishing returns.')}</p></div>
    </div>
    <div className="grid g2">
      <div className="card"><h2 style={{ marginBottom: 6 }}>{t('Needs attention first')}</h2>
        {plan.ranked.length ? plan.ranked.slice(0, 5).map((r) => <div key={r.post.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}><span className="tag" style={{ marginTop: 16, whiteSpace: 'nowrap' }}>{t('Priority')} {r.score}</span><div style={{ flex: 1, minWidth: 0 }}><PostRow p={r.post} /></div></div>) : <p className="muted">{t('Nothing urgent.')}</p>}</div>
      <div className="card"><h2 style={{ marginBottom: 6 }}>{t('Topic forecast, next 7 days')}</h2>
        {plan.forecasts.length ? plan.forecasts.map((f) => <div className="row2" key={f.topic} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)', alignItems: 'center', gap: 12 }}>
          <div><b>{f.topic}</b><div className="muted" style={{ fontSize: 12 }}>{f.rising ? <span className="tag positive">{t('Rising')} +{Math.round((f.growth - 1) * 100)}%</span> : t('Stable')} · {fmt(f.history.reduce((a, b) => a + b, 0))} {t('mentions')}</div></div><Spark f={f} /></div>) : <p className="muted">{t('Add topics and collect posts first, or turn on AI in Settings, and suggestions will appear here.')}</p>}</div>
    </div>
  </>)
}
