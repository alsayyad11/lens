import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, Sparkles, Check } from 'lucide-react'
import { backend } from './backend'
import { useApp } from './store'
import { suggestPeersAI } from './ai'
import { dayBrief, growthActions, suggestPeers, type Suggestion } from './insights'
import { PLANS, PLAN_ORDER, PILOT, can, planName, planOf, yearly } from './plans'
import type { Lens, Plan } from './types'

export const Locked = ({ need, title, text }: { need: Plan; title: string; text: string }) => {
  const { t } = useApp()
  return (
    <div className="card locked"><div className="row" style={{ gap: 8 }}><Lock size={16} /><h2>{t(title)}</h2><span className="tag">{t(planName[need])}</span></div>
      <p className="muted" style={{ margin: '8px 0 14px' }}>{t(text)}</p><Link className="btn coral" to="/plans">{t('See plans')}</Link></div>
  )
}

/** Rivals for companies, similar creators for individuals. Pro and above. */
export function PeerSuggestions() {
  const { t, lang, wsId, profile, posts, peers, ai, canWrite } = useApp()
  const indiv = profile?.accountType === 'individual'
  const title = indiv ? 'Similar creators to watch' : 'Suggested competitors'
  const local = useMemo(() => suggestPeers(profile, posts, peers, lang === 'ar'), [profile, posts, peers, lang])
  const [aiList, setAiList] = useState<Suggestion[] | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  if (!can.suggestPeers(profile?.plan)) return <Locked need="pro" title={title} text={indiv ? 'Pro finds creators like you, so you can see what they publish and how it lands.' : 'Pro suggests competitors for your market so you do not have to guess who to watch.'} />
  const list = (aiList || local).filter((s) => !peers.some((p) => p.name.toLowerCase() === s.name.toLowerCase()))
  const refine = async () => { setBusy(true); setErr(''); try { setAiList(await suggestPeersAI(ai, profile, peers, lang)) } catch (e: any) { setErr(String(e?.message || e)) } setBusy(false) }
  const add = async (s: Suggestion) => { if (wsId) await backend.add(wsId, 'peers', { name: s.name, links: {} }) }
  return (
    <div className="card"><div className="head" style={{ marginBottom: 8 }}><h2>{t(title)}</h2>{ai.provider !== 'none' && <button className="btn ghost small" disabled={busy} onClick={refine}><Sparkles size={14} /> {busy ? t('Thinking…') : t('Suggest with AI')}</button>}</div>
      {err && <div className="err">{err}</div>}
      {list.length ? list.map((s) => <div className="row2" key={s.name} style={{ padding: '12px 0', borderBottom: '1px solid var(--line)', gap: 12 }}>
        <div><b>{s.name}</b><div className="muted" style={{ fontSize: 12 }}>{s.why}</div></div>{canWrite && <button className="btn ghost small" onClick={() => add(s)}>{t('Follow')}</button>}</div>)
        : <p className="muted">{t('Add topics and collect posts first, or turn on AI in Settings, and suggestions will appear here.')}</p>}
    </div>
  )
}

const ABOUT: Record<Lens, [string, string]> = { name: ['What to do next about your name', 'From mentions of you'], field: ['What to do next in your field', 'From posts in your field'], peer: ['What to do next about your rivals', 'From posts of your rivals'] }
/** What to do next about one lens, each step with the data behind it. The title and the line under it say what it covers. Business plan. */
export function GrowthActions({ days = 30, lens }: { days?: number; lens: Lens }) {
  const { t, lang, profile, posts, peers } = useApp()
  if (!can.growth(profile?.plan)) return <Locked need="business" title="What to do next" text="Business turns what we hear into next steps, each one with the numbers that justify it." />
  const acts = growthActions(profile, posts, peers, lang === 'ar', days, lens), [title, scope] = ABOUT[lens]
  return (
    <div className="card"><h2>{t(title)}</h2>
      <p className="muted" style={{ marginBottom: 8 }}>{t(scope)} · {t(days === 1 ? 'Today' : days === 7 ? '7 days' : '30 days')}</p>
      {acts.length ? acts.map((a, i) => <div className="act" key={i}><span className="qn">{i + 1}</span><div><h3>{a.title}</h3><p>{a.why}</p></div></div>)
        : <p className="muted">{t(lens === 'field' ? 'No topic you follow stands out in this period.' : 'Nothing to act on in this period.')}</p>}
    </div>
  )
}

/** For creators and public figures who have no time: the day in four lines. */
export function DayBrief({ bare, days = 1 }: { bare?: boolean; days?: number } = {}) {
  const { t, lang, profile, posts } = useApp()
  const lines = dayBrief(profile, posts, lang === 'ar', days)
  const body = <div className="brief">{lines.map((l, i) => <p key={i} dir="auto">{l}</p>)}</div>
  return bare ? body : <div className="card" style={{ marginBottom: 18 }}><h2 style={{ marginBottom: 12 }}>{t('Your day in brief')}</h2>{body}</div>
}

export function PlansPage() {
  const { t, profile, peers, saveProfile, canAdmin } = useApp()
  const cur = profile?.plan || 'basic'
  const company = profile?.accountType === 'company'
  const lim = planOf(cur), used = { peers: peers.length, topics: (profile?.topics || []).length }
  const row = (label: string, n: number, max: number) => <div key={label}><div className="row2"><span>{t(label)}</span><b>{n} / {max >= 999 ? t('Unlimited') : max}</b></div>{max < 999 && <div className="meter"><i style={{ width: Math.min(100, (n / max) * 100) + '%' }} /></div>}</div>
  return (<>
    <div className="head"><div><div className="eyebrow">{t(company ? 'For companies watching a market' : 'For creators and public figures')}</div><h1>{t('Plans')}</h1></div></div>
    {PILOT && <div className="banner">{t('Free pilot: every feature is open to everyone and nothing is billed. The plans below show what we plan to offer after the pilot. Prices are not final.')}</div>}
    <div className="plans">
      {PLANS.map((p) => { const isCur = !PILOT && p.id === cur, up = PLAN_ORDER.indexOf(p.id) > PLAN_ORDER.indexOf(cur)
        return <div className={'card plan' + (isCur ? ' current' : '') + (p.id === 'pro' ? ' pop' : '')} key={p.id}>
          <div className="planhead"><h2>{t(p.name)}</h2>{PILOT ? <span className="tag positive">{t('Open in the pilot')}</span> : isCur ? <span className="tag positive">{t('Your plan')}</span> : p.badge ? <span className="tag blue">{t(p.badge)}</span> : null}</div>
          <p className="muted plantag">{t(p.tag)}</p>
          {PILOT ? <div className="price"><b style={{ fontSize: 18 }}>{t('Free during the pilot')}</b><span>{t('Planned: $')}{p.price} {t('per month')}, {t('or')} ${yearly(p).toLocaleString('en-US')} {t('a year')}</span></div> : <div className="price"><b>${p.price}</b><span>{t('per month')}, {t('or')} ${yearly(p).toLocaleString('en-US')} {t('a year')}</span></div>}
          <ul className="planlist">{p.features.map((f) => <li key={f}><Check size={16} /> <span>{t(f)}</span></li>)}</ul>
          {PILOT ? null : isCur ? <button className="btn ghost" disabled>{t('Current plan')}</button> : canAdmin && <button className={'btn' + (up ? ' coral' : ' ghost')} onClick={() => saveProfile({ plan: p.id })}>{up ? t('Upgrade') : t('Switch')}</button>}
        </div> })}
    </div>
    <div className="card usage"><h2>{t('Your usage')}</h2><div className="usagegrid">{row('Rivals', used.peers, lim.peers)}{row('Topics', used.topics, lim.topics)}</div></div>
    <p className="muted" style={{ marginTop: 16 }}>{PILOT ? t('Nothing is billed during the pilot and no card is asked for.') : t('Billing is not connected yet, so changing plan is instant and free.')}</p>
  </>)
}
