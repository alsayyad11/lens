import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from './store'
import { Head } from './Pages'
import { Sent, safeUrl } from './ui'
import { ago, fmt } from './nlp'
import { capNote, computeChanges, matchRule, type Severity } from './changes'
import { SOURCES, type Post } from './types'

const isArabic = (s: string) => /[\u0600-\u06FF]/.test(s)
type Lang = 'all' | 'ar' | 'en'

/** Not a feed. Only what moved against its own normal, with the numbers and the original posts behind each line. */
export function Changed() {
  const { t, lang, profile, posts, peers } = useApp()
  const ar = lang === 'ar'
  const [src, setSrc] = useState('all'), [sent, setSent] = useState('all'), [sev, setSev] = useState<'all' | Severity>('all'), [tp, setTp] = useState('all'), [lg, setLg] = useState<Lang>('all')
  const scoped = useMemo(() => posts.filter((p) => (src === 'all' || p.source === src) && (sent === 'all' || p.sentiment === sent) && (tp === 'all' || matchRule(p.text, tp)) && (lg === 'all' || (lg === 'ar') === isArabic(p.text))), [posts, src, sent, tp, lg])
  const r = useMemo(() => computeChanges(scoped, profile, peers, ar), [scoped, profile, peers, ar])
  const items = r.items.filter((c) => sev === 'all' || c.severity === sev)
  const sevLabel = (s: Severity) => ar ? (s === 'high' ? 'عالية' : s === 'medium' ? 'متوسطة' : 'خفيفة') : s
  const pill = (on: boolean, set: () => void, label: string) => <button className={'pill' + (on ? ' on' : '')} onClick={set}>{label}</button>
  return (<>
    <Head eyebrow={ar ? 'مقارنة بالمعتاد عندك' : 'AGAINST YOUR OWN NORMAL'} title={t('What changed')} />
    <p className="muted" style={{ maxWidth: 640, marginBottom: 14 }}>{ar ? 'مش ترتيب بالحجم. كل سطر هنا اتحرك عن طبيعته هو، وجنبه الأرقام والمنشورات الأصلية.' : 'Not a ranking by volume. Each line moved away from its own usual level, with the numbers and the original posts next to it.'}</p>
    <div className="head" style={{ marginBottom: 10 }}>
      <div className="row">{pill(src === 'all', () => setSrc('all'), t('All sources'))}{SOURCES.map((s) => pill(src === s, () => setSrc(s), s))}</div>
      <div className="row">{['positive', 'neutral', 'negative'].map((s) => pill(sent === s, () => setSent(sent === s ? 'all' : s), t(s[0].toUpperCase() + s.slice(1))))}</div>
    </div>
    <div className="head" style={{ marginBottom: 16 }}>
      <div className="row">{(['all', 'high', 'medium', 'low'] as const).map((s) => pill(sev === s, () => setSev(s), s === 'all' ? (ar ? 'كل الدرجات' : 'Any level') : sevLabel(s)))}</div>
      <div className="row">{pill(lg === 'all', () => setLg('all'), ar ? 'كل اللغات' : 'Any language')}{pill(lg === 'ar', () => setLg(lg === 'ar' ? 'all' : 'ar'), 'العربية')}{pill(lg === 'en', () => setLg(lg === 'en' ? 'all' : 'en'), 'English')}
        {(profile?.topics?.length || 0) > 0 && <select value={tp} onChange={(e) => setTp(e.target.value)} style={{ width: 'auto' }} aria-label={ar ? 'الموضوع' : 'Topic'}><option value="all">{ar ? 'كل المواضيع' : 'All topics'}</option>{profile!.topics.map((x) => <option key={x} value={x}>{x}</option>)}</select>}</div>
    </div>
    {!r.enough && <div className="card"><h2>{ar ? 'لسه مفيش معتاد نقارن بيه.' : 'No usual level to compare with yet.'}</h2><p className="muted">{ar ? 'محتاجين ٣ أيام فيها بيانات على الأقل. لحد ما نوصل لده مش هنعرض اتجاهات، بدل ما نخمّن.' : 'We need at least 3 days with data. Until then we show no trends instead of guessing.'}</p><Link className="btn ghost small" to="/settings">{ar ? 'راجع المصادر' : 'Check sources'}</Link></div>}
    {r.enough && !items.length && <div className="card"><h2>{ar ? 'مفيش حاجة خرجت عن المعتاد.' : 'Nothing moved away from normal.'}</h2><p className="muted">{ar ? 'ده خبر كويس، مش عطل. لو عايز تتأكد المصادر شغالة، شوف حالتها في الإعدادات.' : 'That is good news, not a fault. To confirm collection is running, see source health in Settings.'}</p></div>}
    {items.map((c) => <div className="card" key={c.id} style={{ marginBottom: 14 }}>
      <div className="head" style={{ marginBottom: 6 }}><div><h2>{c.label}</h2><div className="muted" style={{ fontSize: 13 }}>{c.why}</div></div>
        <div className="row"><span className="tag">{c.now} / {c.base}</span><span className={'tag ' + (c.severity === 'high' ? 'negative' : c.severity === 'medium' ? 'warn' : '')}>{sevLabel(c.severity)}</span></div></div>
      {c.evidence.map((p) => <Evidence key={p.id} p={p} ar={ar} />)}
      {capNote(c.evidence.length, c.now, ar) && <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>{capNote(c.evidence.length, c.now, ar)} {ar ? '(الأعلى وصولًا)' : '(highest reach first)'}</p>}
    </div>)}
    {r.enough && <p className="muted" style={{ fontSize: 12 }}>{r.folded > 0 ? (ar ? `اتدمج ${r.folded} تكرار. ` : `${r.folded} repeats were folded. `) : ''}{ar ? 'الصفوف التجريبية وتغييرات الصفحات الآلية مش محسوبة.' : 'Demo rows and automated page changes are not counted.'}</p>}
  </>)
}
function Evidence({ p, ar }: { p: Post; ar: boolean }) {
  const { t, lang } = useApp()
  const rec = p.recordedAt && Math.abs(p.recordedAt - p.ts) > 60000
  return <div className="post s-neutral" style={{ cursor: 'pointer' }} onClick={() => window.dispatchEvent(new CustomEvent('lens-open-post', { detail: p }))}>
    <div style={{ flex: 1 }}><div className="meta"><b>{p.author}</b><span className="muted">{p.source} · {ar ? 'نُشر' : 'published'} {ago(p.ts, lang)}{rec ? ` · ${ar ? 'اتسجّل' : 'recorded'} ${ago(p.recordedAt!, lang)}` : ''}</span></div>
      <div className="tags"><Sent s={p.sentiment} /></div>
      <p dir="auto">{p.text}</p><small>{p.reach ? `${t('Reach')} ${fmt(p.reach)} · ` : ''}{safeUrl(p.url) ? <a href={safeUrl(p.url)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{t('See the thread')}</a> : (ar ? 'مفيش رابط أصلي' : 'No original link')}</small></div></div>
}
