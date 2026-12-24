import { useMemo, useState } from 'react'
import { useApp } from './store'
import { ago } from './nlp'
import { safeUrl } from './ui'
import { peerRows, sourceHealth, type PeerLevel } from './changes'

type Sort = 'today' | 'week' | 'change' | 'name'
const LEVELS: PeerLevel[] = ['hot', 'active', 'light', 'quiet', 'new']

/** One row per peer, each judged against its own usual day, with the last post and its link. */
export function PeerBoard() {
  const { lang, posts, peers, sources } = useApp()
  const ar = lang === 'ar'
  const [sort, setSort] = useState<Sort>('today'), [lvl, setLvl] = useState<'all' | PeerLevel>('all'), [src, setSrc] = useState('all')
  const rows = useMemo(() => peerRows(posts, peers), [posts, peers])
  if (!peers.length) return null
  const L: Record<PeerLevel, string> = ar ? { hot: 'نشاط أعلى من المعتاد', active: 'عادي', light: 'خفيف', quiet: 'هادئ', new: 'لسه بدري نحكم' } : { hot: 'Above its usual', active: 'Usual', light: 'Light', quiet: 'Quiet', new: 'Too early to tell' }
  const allSrc = [...new Set(rows.flatMap((r) => r.sources))]
  const shown = rows.filter((r) => (lvl === 'all' || r.level === lvl) && (src === 'all' || r.sources.includes(src)))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'change' ? (b.change ?? -1e9) - (a.change ?? -1e9) : sort === 'week' ? b.week - a.week : b.today - a.today)
  const lastRun = Math.max(0, ...Object.values(sources.status || {}).map((s) => s.last || 0))
  const states = Object.values(sources.status || {}).map((s) => sourceHealth(s))
  const sync = !lastRun ? (ar ? 'لسه ما حصلش جمع' : 'No collection yet') : `${ar ? 'آخر جمع' : 'Last collection'} ${ago(lastRun, lang)} · ${states.includes('failed') ? (ar ? 'فيه مصدر فشل' : 'a source failed') : states.includes('stopped') ? (ar ? 'فيه مصدر واقف' : 'a source is stopped') : (ar ? 'شغال' : 'running')}`
  const look = rows.filter((r) => r.level === 'hot'), gone = rows.filter((r) => r.level === 'quiet' && r.earlier > 0)
  const pill = (on: boolean, set: () => void, label: string) => <button className={'pill' + (on ? ' on' : '')} onClick={set}>{label}</button>
  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div className="head" style={{ marginBottom: 6 }}><h2>{ar ? 'لوحة المنافسين' : 'Peer board'}</h2><span className="muted" style={{ fontSize: 12 }}>{sync}</span></div>
      <p className="muted" style={{ fontSize: 12, marginBottom: 10 }}>{ar ? 'كل منافس بيتقارن بيوم المعتاد بتاعه هو. التكرارات والصفوف التجريبية مش محسوبة.' : "Each peer is compared with its own usual day. Repeats and demo rows are not counted."}</p>
      {look.length > 0 && <p style={{ marginBottom: 6 }}><b>{ar ? 'يستاهل نظرة الآن: ' : 'Worth a look now: '}</b>{look.map((r) => `${r.name} (${r.today} ${ar ? 'مقابل المعتاد' : 'vs usual'} ${r.base})`).join(' · ')}</p>}
      {gone.length > 0 && <p style={{ marginBottom: 10 }}><b>{ar ? 'سكتوا بعد نشاط: ' : 'Went quiet after activity: '}</b>{gone.map((r) => r.name).join(' · ')}</p>}
      <div className="head" style={{ marginBottom: 8 }}>
        <div className="row">{pill(lvl === 'all', () => setLvl('all'), ar ? 'كل المستويات' : 'All levels')}{LEVELS.map((x) => pill(lvl === x, () => setLvl(lvl === x ? 'all' : x), L[x]))}</div>
        <div className="row">{allSrc.length > 0 && <select value={src} onChange={(e) => setSrc(e.target.value)} style={{ width: 'auto' }} aria-label={ar ? 'المصدر' : 'Source'}><option value="all">{ar ? 'كل المصادر' : 'All sources'}</option>{allSrc.map((s) => <option key={s} value={s}>{s}</option>)}</select>}
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} style={{ width: 'auto' }} aria-label={ar ? 'الترتيب' : 'Sort'}><option value="today">{ar ? 'الأكتر النهاردة' : 'Most today'}</option><option value="week">{ar ? 'الأكتر في ٧ أيام' : 'Most in 7 days'}</option><option value="change">{ar ? 'الأكبر تغيّرًا' : 'Biggest change'}</option><option value="name">{ar ? 'الاسم' : 'Name'}</option></select>
          {(lvl !== 'all' || src !== 'all') && <button className="btn ghost small" onClick={() => { setLvl('all'); setSrc('all') }}>{ar ? 'صفّر الفلاتر' : 'Reset filters'}</button>}</div></div>
      {shown.length ? <table><thead><tr><th>{ar ? 'المنافس' : 'Peer'}</th><th>{ar ? 'المستوى' : 'Level'}</th><th>{ar ? 'النهاردة' : 'Today'}</th><th>{ar ? '٧ أيام' : '7 days'}</th><th>{ar ? 'التغيّر' : 'Change'}</th><th>{ar ? 'آخر منشور' : 'Last post'}</th></tr></thead>
        <tbody>{shown.map((r) => <tr key={r.id}><td><b>{r.name}</b></td><td>{L[r.level]}</td><td>{r.today}</td><td>{r.week}</td>
          <td style={{ color: r.change === null ? 'var(--muted)' : r.change >= 0 ? 'var(--ok)' : 'var(--err)' }} title={r.base === null ? (ar ? 'محتاج ٣ أيام بيانات' : 'Needs 3 days of data') : `${ar ? 'المعتاد' : 'usual'} ${r.base}`}>{r.change === null ? '—' : `${r.change >= 0 ? '+' : ''}${r.change}%`}</td>
          <td style={{ maxWidth: 280 }}>{r.last ? <><span dir="auto">{r.last.text.slice(0, 70)}{r.last.text.length > 70 ? '…' : ''}</span><div className="muted" style={{ fontSize: 11 }}>{r.last.source} · {ago(r.last.ts, lang)}{safeUrl(r.last.url) && <> · <a href={safeUrl(r.last.url)} target="_blank" rel="noreferrer">{ar ? 'افتح' : 'Open'}</a></>}</div></> : '—'}</td></tr>)}</tbody></table>
        : <p className="muted">{ar ? 'مفيش منافس بيطابق الفلاتر دي.' : 'No peer matches these filters.'}</p>}
    </div>
  )
}
