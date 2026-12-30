import { useState, type ReactNode } from 'react'
import { Eye, MessageSquareText, Reply, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useApp } from './store'
import { ago, fmt, norm, topWords } from './nlp'
import { influencers, INTENTS, INTENT_LABEL, intentOf, langOf } from './analyze'
import { dayBuckets, Delta } from './Dash'
import { avStyle, sentimentStats } from './ui'
import { SOURCES, type Post, type Source } from './types'

const DAY = 86400000
export type BoardRange = 1 | 7 | 30 | 90
const SRC_COLORS = ['#2447F5', '#38C6FF', '#0F9D74', '#F2A33A', '#D93F25', '#7A5AF8', '#E0559B', '#0A6C99', '#8E97AB']

interface Series { name: string; color: string; values: number[] }
/** A small line with no axes, for the number cards. */
function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values), W = 72, H = 30
  return <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><path d={values.map((v, i) => `${i ? 'L' : 'M'}${((i * W) / Math.max(1, values.length - 1)).toFixed(1)} ${(H - 2 - (v / max) * (H - 4)).toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" /></svg>
}

/** Lines over days. The first series is filled. */
function Lines({ series, days, label }: { series: Series[]; days: number[]; label: string }) {
  const { lang } = useApp()
  const W = 360, H = 130, L = 34, R = 8, max = Math.max(1, ...series.flatMap((s) => s.values))
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, days.length - 1), y = (v: number) => H - 20 - (v / max) * (H - 30)
  const path = (v: number[]) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join(' ')
  const date = (d: number) => new Date(d).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en', { month: 'short', day: 'numeric' })
  return (
    <svg className="bchart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {[0, 0.5, 1].map((g) => <g key={g}><line x1={L} x2={W - R} y1={y(max * g)} y2={y(max * g)} stroke="var(--line)" /><text x={L - 5} y={y(max * g) + 3} fontSize="9" textAnchor="end" fill="var(--muted)">{fmt(Math.round(max * g)).replace('—', '0')}</text></g>)}
      {series[0] && <path d={`${path(series[0].values)} L${x(days.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z`} fill={series[0].color} opacity=".18" />}
      {series.map((s) => <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth="1.8" strokeLinejoin="round" />)}
      {days.map((d, i) => <rect key={d} x={x(i) - 3} y="0" width="6" height={H - 20} fill="transparent"><title>{date(d)} · {series.map((s) => `${s.name}: ${s.values[i]}`).join(' · ')}</title></rect>)}
      {[0, Math.floor((days.length - 1) / 2), days.length - 1].map((i, n) => <text key={n} x={x(i)} y={H - 5} fontSize="9" textAnchor={n === 0 ? 'start' : n === 2 ? 'end' : 'middle'} fill="var(--muted)">{date(days[i])}</text>)}
    </svg>
  )
}

interface Part { key: string; label: string; value: number; color: string }
function Ring({ parts, label, size = 112 }: { parts: Part[]; label: string; size?: number }) {
  const total = parts.reduce((a, p) => a + p.value, 0), R = 44, C = 2 * Math.PI * R
  let off = 0
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={label}>
      <circle cx="60" cy="60" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="18" />
      {total > 0 && parts.map((p) => { const len = (p.value / total) * C, el = <circle key={p.key} cx="60" cy="60" r={R} fill="none" stroke={p.color} strokeWidth="18" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 60 60)" />; off += len; return el })}
    </svg>
  )
}

/** Marks the watched words inside a post. */
function Marked({ text, terms }: { text: string; terms: string[] }) {
  const safe = terms.map((t) => t.replace(/^#/, '').trim()).filter((t) => t.length > 1).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!safe.length) return <>{text}</>
  return <>{text.split(new RegExp(`(${safe.join('|')})`, 'gi')).map((s, i) => (i % 2 ? <mark key={i}>{s}</mark> : s))}</>
}

const Panel = ({ title, extra, children, className = '' }: { title: string; extra?: ReactNode; children: ReactNode; className?: string }) => (
  <div className={'card bpanel ' + className}><div className="bhead"><h2>{title}</h2>{extra}</div>{children}</div>
)

type Tab = 'overview' | 'mentions' | 'audience' | 'todo'
const TABS: [Tab, string][] = [['overview', 'Overview'], ['mentions', 'Mentions'], ['audience', 'Audience'], ['todo', 'Do next']]

export function Board({ range, setRange, focus, todo, engine }: { range: BoardRange; setRange: (r: BoardRange) => void; focus: ReactNode; todo: ReactNode; engine?: ReactNode }) {
  const { t, lang, profile, posts, peers } = useApp()
  const [who, setWho] = useState('name'), [versus, setVersus] = useState('')
  const [off, setOff] = useState<Source[]>([])
  const [view, setView] = useState<Tab>('overview')
  const [list, setList] = useState<'mentions' | 'voices'>('mentions')
  const [word, setWord] = useState(''), [filters, setFilters] = useState(false)

  const me = profile?.orgName || t('You')
  const nameOf = (id: string) => (id === 'name' ? me : id === 'field' ? t('Field Lens') : peers.find((p) => p.id === id)?.name || '—')
  const of = (id: string) => posts.filter((p) => (id === 'name' ? p.lens === 'name' : id === 'field' ? p.lens === 'field' : p.peerId === id) && !off.includes(p.source))
  const since = Date.now() - range * DAY
  const cur = of(who).filter((p) => p.ts >= since), prev = of(who).filter((p) => p.ts < since && p.ts >= since - range * DAY)
  const other = versus && versus !== who ? of(versus).filter((p) => p.ts >= since) : null
  const st = sentimentStats(cur), before = sentimentStats(prev)
  const span = range === 1 ? 7 : range
  const b = dayBuckets(of(who), span), bo = other ? dayBuckets(of(versus), span) : null
  const days = b.map((x) => x.d0)
  const reachBy = (ps: Post[]) => days.map((d) => ps.reduce((a, p) => a + (p.ts >= d && p.ts < d + DAY ? p.reach : 0), 0))

  const terms = who === 'name' ? [profile?.orgName || '', ...(profile?.handles || [])] : who === 'field' ? profile?.topics || [] : [nameOf(who)]
  const originals = new Map<string, string>()
  cur.forEach((p) => (p.text.match(/#?[\p{L}\p{N}_]{3,}/gu) || []).forEach((w) => { if (!originals.has(norm(w))) originals.set(norm(w), w) }))
  const words = topWords(cur.map((p) => p.text), 28), top = words[0]?.count || 1
  const cloud = [...words].sort((a, z) => a.word.localeCompare(z.word))
  const feed = word ? cur.filter((p) => norm(p.text).includes(word)) : cur
  const voices = influencers(cur, 12)

  const tones: Part[] = [
    { key: 'pos', label: t('Positive'), value: cur.filter((p) => p.sentiment === 'positive').length, color: 'var(--pos)' },
    { key: 'neu', label: t('Neutral'), value: cur.filter((p) => p.sentiment === 'neutral').length, color: 'var(--line)' },
    { key: 'neg', label: t('Negative'), value: cur.filter((p) => p.sentiment === 'negative').length, color: 'var(--neg)' },
  ]
  const share = (n: number) => (cur.length ? Math.round((n / cur.length) * 1000) / 10 : 0)
  const langs: Part[] = (['ar', 'en'] as const).map((l, i) => ({ key: l, label: l === 'ar' ? 'العربية' : 'English', value: cur.filter((p) => langOf(p.text) === l).length, color: SRC_COLORS[i] }))
  const srcs: Part[] = SOURCES.map((s, i) => ({ key: s, label: s, value: cur.filter((p) => p.source === s).length, color: SRC_COLORS[i] })).filter((x) => x.value).sort((a, z) => z.value - a.value)
  const intents: Part[] = INTENTS.map((i, n) => ({ key: i, label: t(INTENT_LABEL[i]), value: cur.filter((p) => intentOf(p) === i).length, color: SRC_COLORS[n] }))
  const legend = (parts: Part[]) => <ul className="blegend">{parts.map((p) => <li key={p.key}><i style={{ background: p.color }} /><span>{p.label}</span><b>{share(p.value)}%</b></li>)}</ul>
  const none = <p className="muted">{t('Nothing in this period.')}</p>
  const open = (p: Post) => window.dispatchEvent(new CustomEvent('lens-open-post', { detail: p }))
  const present = SOURCES.filter((s) => posts.some((p) => p.source === s))

  const RANGES: [BoardRange, string][] = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']]
  const waiting = cur.filter((p) => !p.handled && (p.urgent || p.sentiment === 'negative')).length
  const reachDays = reachBy(of(who))
  const stats: { label: string; icon: ReactNode; value: string; spark: number[]; color: string; delta: ReactNode }[] = [
    { label: 'Mentions', icon: <MessageSquareText size={16} />, value: String(st.total), spark: b.map((x) => x.total), color: 'var(--accent)', delta: <Delta quiet cur={st.total} prev={before.total} prevN={before.total} /> },
    { label: 'Reach', icon: <Eye size={16} />, value: fmt(st.reach).replace('—', '0'), spark: reachDays, color: 'var(--accent)', delta: <Delta quiet cur={st.reach} prev={before.reach} prevN={before.total} /> },
    { label: 'Positive', icon: <ThumbsUp size={16} />, value: share(tones[0].value) + '%', spark: b.map((x) => x.pos), color: 'var(--pos)', delta: <Delta quiet cur={st.pos} prev={before.pos} prevN={before.total} /> },
    { label: 'Negative', icon: <ThumbsDown size={16} />, value: share(tones[2].value) + '%', spark: b.map((x) => x.neg), color: 'var(--neg)', delta: <Delta quiet cur={st.neg} prev={before.neg} prevN={before.total} goodWhenUp={false} /> },
    { label: 'Needs a reply', icon: <Reply size={16} />, value: String(waiting), spark: [], color: 'var(--accent)', delta: null },
  ]
  const posted = feed.length ? feed.slice(0, 40).map((p) => <button key={p.id} className="bpost" onClick={() => open(p)}>
    <span className="pav" style={avStyle(p.author)}>{p.author.slice(0, 2).toUpperCase()}</span>
    <span className="bbody"><b>{p.author}</b><small>{p.source} · {ago(p.ts, lang)}</small><span dir="auto"><Marked text={p.text} terms={terms} /></span></span></button>) : none
  const voiceRows = voices.length ? voices.map((v) => <div key={v.author + v.source} className="bpost">
    <span className="pav" style={avStyle(v.author)}>{v.author.slice(0, 2).toUpperCase()}</span>
    <span className="bbody"><b>{v.author}</b><small>{v.source} · {t('Reach')} {fmt(v.reach)} · {t('Posts')} {v.count}</small></span></div>) : none
  const intentRows = cur.length ? intents.map((p) => <div className="bbar-row" key={p.key}><span>{p.label}</span><div><i style={{ width: share(p.value) + '%', background: p.color }} /></div><b>{p.value}</b></div>) : none
  const cloudBody = cloud.length ? <div className="bcloud">{cloud.map((w) => <button key={w.word} dir="auto" aria-pressed={word === w.word} style={{ fontSize: 12 + Math.round((w.count / top) * 22) }} onClick={() => setWord(word === w.word ? '' : w.word)}>{originals.get(w.word) || w.word}</button>)}</div> : none
  const langBody = cur.length ? <div className="bsplit"><Ring parts={langs} label={t('Language')} />{legend(langs)}</div> : none
  const srcBody = cur.length ? <div className="bsplit"><Ring parts={srcs} label={t('Sources')} />{legend(srcs)}</div> : none
  const vsKey = other && <div className="bkey"><span><i style={{ background: 'var(--accent)' }} />{nameOf(who)}</span><span><i style={{ background: '#F2A33A' }} />{nameOf(versus)}</span></div>
  const feedPanel = (
    <Panel title={t('Mentions')} extra={word ? <button className="btn ghost small" onClick={() => setWord('')}>{originals.get(word) || word} ×</button> : undefined} className="bfeed">
      <div className="bscroll">{posted}</div>
    </Panel>
  )

  return (<div className="board">
    {view === 'overview' && focus}
    <button type="button" className="btn ghost small filtertoggle" aria-expanded={filters} onClick={() => setFilters(!filters)}>{t('Filters')}</button>
    <div className={'bfilters' + (filters ? ' open' : '')}>
    <div className="strip">
      <div className="seg" role="group" aria-label={t('Period')}>{RANGES.map(([v, label]) => <button key={v} className={range === v ? 'on' : ''} aria-pressed={range === v} onClick={() => setRange(v)}>{t(label)}</button>)}</div>
      <div className="stripend">
        <select aria-label={t('Watching')} value={who} onChange={(e) => { setWho(e.target.value); setWord('') }}><option value="name">{me}</option><option value="field">{t('Field Lens')}</option>{peers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select aria-label={t('Compare with')} value={versus} onChange={(e) => setVersus(e.target.value)}><option value="">+ {t('Compare with')}</option>{['name', 'field', ...peers.map((p) => p.id)].filter((id) => id !== who).map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}</select>
      </div>
    </div>
    </div>
    <div className="strip">
      <div className="seg tabs" role="tablist">{TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{t(label)}</button>)}</div>
      <div className={'bsources' + (filters ? ' open' : '')} role="group" aria-label={t('Sources')}>{present.map((s) => <button key={s} className={'pill' + (off.includes(s) ? '' : ' on')} aria-pressed={!off.includes(s)} onClick={() => setOff(off.includes(s) ? off.filter((x) => x !== s) : [...off, s])}>{s}</button>)}</div>
    </div>

    {view === 'overview' && <>
      <div className="kpis">{stats.map((k) => <div className="card kpi" key={k.label}><div className="kpitop"><i>{k.icon}</i><span>{t(k.label)}</span></div><div className="kpimid"><b>{k.value}</b>{k.spark.length > 0 && <Spark values={k.spark} color={k.color} />}</div>{k.delta}</div>)}</div>
      {before.total < 5 && <p className="muted nohistory">{t('No comparison with the previous period yet: there is not enough history.')}</p>}
      {engine}
      <div className="bgrid">
        <Panel title={t('Mentions')}>
          <Lines label={t('Mentions')} days={days} series={[{ name: nameOf(who), color: 'var(--accent)', values: b.map((x) => x.total) }, ...(bo ? [{ name: nameOf(versus), color: '#F2A33A', values: bo.map((x) => x.total) }] : [])]} />
          {vsKey}
        </Panel>
        <Panel title={t('Sentiment')}>
          <div className="btone"><div><span><i style={{ background: 'var(--pos)' }} />{t('Positive')}</span><b>{share(tones[0].value)}%</b></div><div><span><i style={{ background: 'var(--neg)' }} />{t('Negative')}</span><b>{share(tones[2].value)}%</b></div></div>
          <Lines label={t('Sentiment')} days={days} series={[{ name: t('Positive'), color: 'var(--pos)', values: b.map((x) => x.pos) }, { name: t('Negative'), color: 'var(--neg)', values: b.map((x) => x.neg) }]} />
          {other && <p className="muted bnote">{nameOf(versus)}: {sentimentStats(other).pos}% {t('Positive')} · {sentimentStats(other).neg}% {t('Negative')}</p>}
        </Panel>
        <Panel title={t('Reach')}>
          <Lines label={t('Reach')} days={days} series={[{ name: nameOf(who), color: 'var(--sky)', values: reachDays }, ...(other ? [{ name: nameOf(versus), color: '#F2A33A', values: reachBy(of(versus)) }] : [])]} />
          {vsKey}
        </Panel>

        <div className="card bpanel bfeed tall">
          <div className="btabs" role="tablist">{(['mentions', 'voices'] as const).map((x) => <button key={x} role="tab" aria-selected={list === x} className={list === x ? 'on' : ''} onClick={() => setList(x)}>{t(x === 'mentions' ? 'Mentions' : 'Influencers')}</button>)}</div>
          <div className="bscroll">{list === 'mentions' ? <>{word && <button className="btn ghost small" onClick={() => setWord('')}>{originals.get(word) || word} ×</button>}{posted}</> : voiceRows}</div>
        </div>
        <Panel title={t('What people want')}>{intentRows}</Panel>
        <Panel title={t('Topic cloud')}>{cloudBody}</Panel>
        <Panel title={t('Language')}>{langBody}</Panel>
        <Panel title={t('Sources')}>{srcBody}</Panel>
      </div>
    </>}

    {view === 'mentions' && <div className="bgrid two">
      {feedPanel}
      <Panel title={t('Topic cloud')}>{cloudBody}</Panel>
    </div>}

    {view === 'audience' && <div className="bgrid">
      <Panel title={t('Influencers')} className="bfeed"><div className="bscroll">{voiceRows}</div></Panel>
      <Panel title={t('Language')}>{langBody}</Panel>
      <Panel title={t('Sources')}>{srcBody}</Panel>
    </div>}

    {view === 'todo' && todo}
  </div>)
}
