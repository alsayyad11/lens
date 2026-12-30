import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import { Activity, Bell, ChartNoAxesColumn, Compass, Eye, EyeOff, Gem, FileText, LayoutDashboard, ListChecks, MessageSquareText, Settings, Sparkles, ThumbsDown, ThumbsUp, TrendingUp, Users } from 'lucide-react'
import enLogo from './assets/logo-en.svg'
import enLogoRev from './assets/logo-en-reversed.svg'
import arLogo from './assets/logo-ar.svg'
import arLogoRev from './assets/logo-ar-reversed.svg'
import markDark from './assets/mark.svg'
import markLight from './assets/mark-reversed.svg'
import type { Post } from './types'
import { intentOf, INTENT_LABEL } from './analyze'
import { ago, fmt } from './nlp'
import { useApp } from './store'

/** LENS logo. Arabic lockup in Arabic, English otherwise; reversed (white) version on navy. */
export const Logo = ({ light = true, mark = false, height = 34 }: { light?: boolean; mark?: boolean; height?: number }) => {
  const { lang } = useApp()
  const src = mark ? (light ? markLight : markDark) : lang === 'ar' ? (light ? arLogoRev : arLogo) : light ? enLogoRev : enLogo
  return <img className="brandlogo" src={src} height={height} alt="LENS" translate="no" />
}
export const logoDark = { en: enLogo, ar: arLogo }

/** First word Bold, the rest Light (brand two-weight heading). */
export const TwoWeight = ({ text }: { text: string }) => {
  const i = text.search(/\s/)
  if (i < 0) return <>{text}</>
  return <><b>{text.slice(0, i)}</b>{' '}<span className="lt">{text.slice(i + 1)}</span></>
}

/** Focus field: fine concentric arcs from the symbol's centre with one glowing focal point. Dark backgrounds and covers only, low density. */
export const FocusField = ({ cx = 78, cy = 30, rings = 11 }: { cx?: number; cy?: number; rings?: number; seed?: number; n?: number }) => (
  <svg className="focusfield" viewBox="0 0 100 100" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">
    <defs><radialGradient id="ffg"><stop offset="0" stopColor="#38C6FF" stopOpacity=".9" /><stop offset="1" stopColor="#38C6FF" stopOpacity="0" /></radialGradient></defs>
    {Array.from({ length: rings }, (_, i) => { const r = 9 + i * 8.5; return <path key={i} d={`M${cx - r} ${cy} A${r} ${r} 0 0 0 ${cx} ${cy + r}`} fill="none" stroke="#38C6FF" strokeWidth=".18" strokeOpacity={Math.max(0.05, 0.32 - i * 0.027)} /> })}
    <circle cx={cx} cy={cy} r="7" fill="url(#ffg)" opacity=".35" /><circle cx={cx} cy={cy} r="1.3" fill="#38C6FF" />
  </svg>
)
export const GridPattern = FocusField
export const Field = ({ label, children, error, hint }: { label: ReactNode; children: ReactNode; error?: string; hint?: ReactNode }) => {
  const id = useId()
  const isControl = isValidElement(children) && (children.type === 'input' || children.type === 'select' || children.type === 'textarea' || children.type === PasswordInput)
  const describedBy = [error ? id + 'e' : '', hint ? id + 'h' : ''].filter(Boolean).join(' ') || undefined
  return <div className="field"><label htmlFor={isControl ? id : undefined}>{label}</label>
    {isControl ? cloneElement(children as ReactElement<any>, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy }) : children}
    {hint && <div className="fieldhint" id={id + 'h'}>{hint}</div>}
    {error && <div className="err" id={id + 'e'} style={{ margin: '2px 0 0' }}>{error}</div>}</div>
}
export const PasswordInput = (props: InputHTMLAttributes<HTMLInputElement>) => {
  const { t } = useApp(); const [show, setShow] = useState(false)
  return <span className="pwwrap"><input {...props} type={show ? 'text' : 'password'} /><button type="button" aria-label={t(show ? 'Hide password' : 'Show password')} aria-pressed={show} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>
}
export const Sent = ({ s }: { s: Post['sentiment'] }) => { const { t } = useApp(); return <span className={'tag ' + s}>{t(s[0].toUpperCase() + s.slice(1))}</span> }
const AV = [['#E4EBFF', '#1D4BFF'], ['#DDF5EE', '#0B6B52'], ['#FFE9E2', '#B5391A'], ['#EDE8FF', '#5B3FD1'], ['#E0F4FF', '#0A6C99'], ['#FFF1D6', '#8A5A00']]
export const avStyle = (name: string) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; const [bg, fg] = AV[h % AV.length]; return { background: bg, color: fg } }
export const PostList = ({ posts, limit = 8 }: { posts: Post[]; limit?: number }) => {
  const { t } = useApp(); const [n, setN] = useState(limit)
  return <>{posts.slice(0, n).map((p) => <PostRow key={p.id} p={p} />)}{posts.length > n && <button className="btn ghost showmore" onClick={() => setN(n + limit * 2)}>{t('Show more')} ({posts.length - n})</button>}{posts.length > 0 && <p className="muted" style={{ fontSize: 12, margin: '6px 0 0' }}>{Math.min(n, posts.length)} / {posts.length}</p>}</>
}
export const PostRow = ({ p }: { p: Post }) => {
  const { lang, t } = useApp()
  return (
    <div className={'post s-' + p.sentiment} onClick={() => window.dispatchEvent(new CustomEvent('lens-open-post', { detail: p }))}>
      <div className="pav" style={avStyle(p.author)}>{p.author.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</div>
      <div style={{ flex: 1 }}>
        <div className="meta"><b>{p.author}</b><span className="muted">{p.source} · {ago(p.ts, lang)}</span></div>
        <div className="tags">{p.handled && <span className="tag positive">✓</span>}{p.urgent && <span className="tag warn">{t('Urgent')}</span>}<Sent s={p.sentiment} />{['complaint', 'question', 'buying'].includes(intentOf(p)) && <span className="tag">{t(INTENT_LABEL[intentOf(p)])}</span>}{p.starred && <span className="tag blue">★</span>}{p.note && <span className="tag" title={p.note}>✎</span>}</div>
        <p dir="auto">{p.text}</p>{(p.reach > 0 || p.reactions > 0) && <small>{p.reach ? `${t('Reach')} ${fmt(p.reach)}` : ''}{p.reach && p.reactions ? ' · ' : ''}{p.reactions ? `${fmt(p.reactions)} ${t('reactions')}` : ''}</small>}
      </div>
    </div>
  )
}
export const SentimentBars = ({ posts, days = 7 }: { posts: Post[]; days?: number }) => {
  const { t } = useApp()
  const dayMs = 86400000, start = new Date(); start.setHours(0, 0, 0, 0)
  const cols = Array.from({ length: days }, (_, i) => { const d0 = start.getTime() - (days - 1 - i) * dayMs
    const inDay = posts.filter((p) => p.ts >= d0 && p.ts < d0 + dayMs)
    const pos = inDay.filter((p) => p.sentiment === 'positive').length, neu = inDay.filter((p) => p.sentiment === 'neutral').length, neg = inDay.filter((p) => p.sentiment === 'negative').length
    return { label: new Date(d0).toLocaleDateString('en', { weekday: days <= 7 ? 'short' : 'narrow' }), full: new Date(d0).toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' }), pos, neu, neg, total: pos + neu + neg } })
  const max = Math.max(1, ...cols.map((c) => c.total))
  return (
    <>
      <div className="bars" role="img" aria-label={t('Sentiment by day')}>{cols.map((c, i) => (
        <div className="bar" key={i} title={`${c.full}: ${c.neg} ${t('Negative')}, ${c.neu} ${t('Neutral')}, ${c.pos} ${t('Positive')}`}>
          <b className="barn">{c.total || ''}</b>
          <div className="barstack">
            {c.total ? <><span style={{ height: `${(c.neg / max) * 100}%`, background: 'var(--err)' }} /><span style={{ height: `${(c.neu / max) * 100}%`, background: 'var(--neu)' }} /><span style={{ height: `${(c.pos / max) * 100}%`, background: 'var(--ok)' }} /></> : <span className="barzero" />}
          </div><em>{c.label}</em></div>))}</div>
      <div className="barkey"><span><i style={{ background: 'var(--err)' }} />{t('Negative')}</span><span><i style={{ background: 'var(--neu)' }} />{t('Neutral')}</span><span><i style={{ background: 'var(--ok)' }} />{t('Positive')}</span></div>
    </>
  )
}
export const Meter = ({ label, value, color = 'var(--accent)' }: { label: string; value: number; color?: string }) => (
  <div><div className="row2"><span>{label}</span><b>{value}%</b></div><div className="meter"><i style={{ width: value + '%', background: color }} /></div></div>
)
export const Empty = () => { const { t } = useApp(); return <div className="empty"><h2>{t('No posts yet')}</h2><p>{t('Add posts or load demo data to see LENS work.')}</p></div> }
export const sentimentStats = (ps: Post[]) => {
  const n = ps.length || 1
  return { total: ps.length, reach: ps.reduce((a, p) => a + p.reach, 0), pos: Math.round((ps.filter((p) => p.sentiment === 'positive').length / n) * 100), neg: Math.round((ps.filter((p) => p.sentiment === 'negative').length / n) * 100) }
}
const ic = { size: 18, strokeWidth: 1.75 }
export const ICONS: Record<string, ReactNode> = {
  overview: <LayoutDashboard {...ic} />, name: <MessageSquareText {...ic} />, field: <TrendingUp {...ic} />, peer: <Users {...ic} />,
  insights: <ChartNoAxesColumn {...ic} />, alerts: <Bell {...ic} />, changed: <Activity {...ic} />, reports: <FileText {...ic} />, ask: <Sparkles {...ic} />, settings: <Settings {...ic} />, plans: <Gem {...ic} />, decision: <Compass {...ic} />,
}

/** Only http(s) links are rendered as hrefs; anything else (javascript:, data:) is dropped. */
export function safeUrl(u?: string): string | undefined {
  if (!u) return undefined
  try { const x = new URL(u.trim()); return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : undefined } catch { return undefined }
}

/** Accessible dialog: Esc and backdrop close it, focus moves in and returns, Tab stays inside. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = box.current
    el?.querySelector<HTMLElement>('input,select,textarea,button')?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return }
      if (e.key !== 'Tab' || !el) return
      const f = [...el.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea,[tabindex]:not([tabindex="-1"])')]
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); prev?.focus?.() }
  }, [])
  return <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget) close.current() }}><div className="card" role="dialog" aria-modal="true" aria-label={title} ref={box}>{children}</div></div>
}

/** Number cards, the same ones as on the Overview. */
export function Stats({ items }: { items: { label: string; value: ReactNode; icon: keyof typeof STAT_ICON; delta?: ReactNode }[] }) {
  const { t } = useApp()
  return <div className={'kpis n' + items.length}>{items.map((k) => <div className="card kpi" key={k.label}><div className="kpitop"><i>{STAT_ICON[k.icon]}</i><span>{t(k.label)}</span></div><div className="kpimid"><b>{k.value}</b></div>{k.delta}</div>)}</div>
}
const si = { size: 16 }
const STAT_ICON = { mentions: <MessageSquareText {...si} />, reach: <Eye {...si} />, positive: <ThumbsUp {...si} />, negative: <ThumbsDown {...si} />, peers: <Users {...si} />, alert: <Bell {...si} />, topics: <TrendingUp {...si} />, rules: <ListChecks {...si} /> }

/** There are ideas, but the limits are too tight for all of them: say what the smallest one needs and offer it. */
export function NoFit({ need, minutes, budget, onFit }: { need: { minutes: number; budget: number }; minutes: number; budget: number; onFit: (minutes: number, budget: number) => void }) {
  const { lang } = useApp(), ar = lang === 'ar'
  const time = need.minutes > minutes, money = need.budget > budget
  const limit = [time || !money ? `${minutes} ${ar ? 'دقيقة' : 'min'}` : '', money ? `$${budget}` : ''].filter(Boolean).join(ar ? ' و' : ' and ')
  const wants = `${need.minutes} ${ar ? 'دقيقة' : 'min'}${need.budget ? (ar ? ` و$${need.budget}` : ` and $${need.budget}`) : ''}`
  const add = [time ? `${need.minutes - minutes} ${ar ? 'دقيقة' : 'min'}` : '', money ? `$${need.budget - budget}` : ''].filter(Boolean).join(ar ? ' و' : ' and ')
  return <div className="nofit"><p><b>{ar ? `مفيش حاجة تكفيها ${limit}.` : `Nothing fits in ${limit}.`}</b> {ar ? `أقصر خطوة محتاجة ${wants}.` : `The shortest action needs ${wants}.`}</p>
    <button className="btn ghost small" onClick={() => onFit(Math.max(minutes, need.minutes), Math.max(budget, need.budget))}>{ar ? `زوّد ${add}` : `Add ${add}`}</button></div>
}

/** Asks before something is deleted for good. `verb` and `note` say it in the words of the case. */
export function ConfirmDelete({ name, verb = 'Delete', note = 'This cannot be undone.', onConfirm, onClose }: { name: string; verb?: string; note?: string; onConfirm: () => void; onClose: () => void }) {
  const { t } = useApp()
  return <Modal title={t(verb) + ' ' + name} onClose={onClose}>
    <h2 style={{ marginBottom: 8 }}>{t(verb)} <bdi>{name}</bdi></h2>
    <p className="muted">{t(note)}</p>
    <div className="formfoot"><button className="btn ghost" onClick={onClose}>{t('Cancel')}</button><button className="btn danger" onClick={() => { onConfirm(); onClose() }}>{t(verb)}</button></div>
  </Modal>
}
