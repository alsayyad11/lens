import artPeers from './assets/empty-peers.svg'
import artClear from './assets/empty-alerts-clear.svg'
import artRules from './assets/empty-rules.svg'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { backend } from './backend'
import { useApp } from './store'
import { classify, demoPosts, fmt, matchesAny, peerSamplePosts, topTags } from './nlp'
import { toast } from 'sonner'
import { Num } from './kit'
import { Empty, Field, Meter, Stats, PostList, PostRow, safeUrl, SentimentBars, GridPattern, Modal, TwoWeight, logoDark, sentimentStats, ConfirmDelete } from './ui'
import { CollectButton, YourPages } from './Pages2'
import { PeerBoard } from './PeerBoard'
import { DEMO_EMAIL } from './sample'
import { DayBrief, GrowthActions, PeerSuggestions } from './Pages3'
import { can, planOf } from './plans'
import { isAmbiguousTerm, matchRule, sourceHealth, startersFor, topicStatus, topicStatusText } from './changes'
import { Board, type BoardRange } from './Board'
import Combined from './Combined'
import { rankMentions } from './decision'
import { Delta, Donut, TrendChart } from './Dash'
import { emotionOf, intentOf, langOf, searchMatch, INTENTS, INTENT_LABEL, type Intent } from './analyze'
import { SOURCES, type Sentiment, type AlertRule, type Lens, type Post, type Source } from './types'

const DAY = 86400000
type Range = 1 | 7 | 30
const storedRange = () => { try { return Number(localStorage.getItem('lens-range')) || 30 } catch { return 30 } }
const keepRange = (r: number) => { try { localStorage.setItem('lens-range', String(r)) } catch { /* private mode */ } }
const useRange = () => { const [r, setR] = useState<Range>(() => { const v = storedRange(); return v === 1 || v === 7 ? v : 30 }); return [r, (v: Range) => { keepRange(v); setR(v) }] as const }
/** Unhandled urgent or negative mentions of the past week: the same list the bell and the Alerts page show. */
export const needsReply = (posts: Post[]) => posts.filter((p) => p.lens === 'name' && !p.handled && (p.urgent || p.sentiment === 'negative') && p.ts >= Date.now() - 7 * DAY).sort((a, b) => b.ts - a.ts)
export const inRange = (ps: Post[], r: number) => ps.filter((p) => p.ts >= Date.now() - r * DAY)
const RangePills = ({ r, set }: { r: Range; set: (r: Range) => void }) => { const { t } = useApp(); return <div className="seg boxed" role="group" aria-label={t('Period')}>{([1, 7, 30] as Range[]).map((x) => <button key={x} className={r === x ? 'on' : ''} aria-pressed={r === x} onClick={() => set(x)}>{t(x === 1 ? 'Today' : x === 7 ? '7 days' : '30 days')}</button>)}</div> }
export const Head = ({ eyebrow, title, children }: { eyebrow: ReactNode; title: string; children?: ReactNode }) => <div className="head"><div><div className="eyebrow">{eyebrow}</div><h1><TwoWeight text={title} /></h1></div><div className="row">{children}</div></div>

/* ---------- shared: add a post / paste posts ---------- */
export function AddPost({ onClose, lens = 'name', lock = false }: { onClose: () => void; lens?: Lens; lock?: boolean }) {
  const { t, wsId, peers, view } = useApp()
  const [f, setF] = useState({ lens, author: '', source: 'X' as Source, text: '', peerId: peers[0]?.id || '', bulk: false, sentiment: 'auto' as Sentiment | 'auto' })
  const save = async () => {
    if (!wsId || !f.text.trim()) return
    const texts = f.bulk ? f.text.split('\n').map((s) => s.trim()).filter(Boolean) : [f.text.trim()]
    const rows = texts.map((text) => ({ lens: f.lens, author: f.author.trim() || 'Anonymous', source: f.source, text, ...(() => { const c = classify(text); return f.sentiment === 'auto' ? c : { sentiment: f.sentiment, urgent: f.sentiment === 'negative' && c.urgent } })(), reach: 0, reactions: 0, ts: Date.now(), origin: view === 'demo' ? 'demo' as const : 'manual' as const, kind: 'post' as const, recordedAt: Date.now(), ...(f.lens === 'peer' && f.peerId ? { peerId: f.peerId } : {}) }))
    await backend.addMany(wsId, 'posts', rows); toast.success(rows.length === 1 ? 'Post added' : rows.length + ' posts added'); onClose()
  }
  return (
    <Modal title={f.bulk ? t('Paste posts') : t('Add a post')} onClose={onClose}>
      <h2 style={{ marginBottom: 16 }}>{f.bulk ? t('Paste posts') : t('Add a post')}</h2>
      {view === 'demo' && <div className="banner demo"><span>{t('You are in the demo, so this stays in the demo. Exit it first to add to your own mentions.')}</span></div>}
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {!lock && <Field label={t('Which lens')}><select value={f.lens} onChange={(e) => setF({ ...f, lens: e.target.value as Lens })}><option value="name">{t('Name Lens')}</option><option value="field">{t('Field Lens')}</option></select></Field>}
        <Field label={t('Source')}><select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value as Source })}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      {f.lens === 'peer' && <Field label={t('Which peer')}><select value={f.peerId} onChange={(e) => setF({ ...f, peerId: e.target.value })}>{peers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
      <Field label={t('Tone')}><select value={f.sentiment} onChange={(e) => setF({ ...f, sentiment: e.target.value as Sentiment | 'auto' })}><option value="auto">{t('Let LENS decide')}</option><option value="positive">{t('Positive')}</option><option value="neutral">{t('Neutral')}</option><option value="negative">{t('Negative')}</option></select></Field>
      {!f.bulk && <Field label={t('Author')}><input value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} /></Field>}
      <Field label={t('Text')}><textarea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder={f.bulk ? 'One post per line' : ''} /></Field>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <button className="btn ghost small" onClick={() => setF({ ...f, bulk: !f.bulk })}>{f.bulk ? t('Add a post') : t('Paste posts')}</button>
        <div style={{ display: 'flex', gap: 8 }}><button className="btn ghost" onClick={onClose}>{t('Cancel')}</button><button className="btn coral" onClick={save}>{t('Save')}</button></div>
      </div>
    </Modal>
  )
}

/* ---------- Overview ---------- */
/** Three steps for a new workspace, there from the first visit until the first mention is handled. */
function FirstSteps({ onAdd, top }: { onAdd: () => void; top?: Post }) {
  const { t, profile, posts, canWrite } = useApp()
  const named = !!profile?.handles?.length, has = posts.length > 0
  return <div className="card steps"><h2>{t('First steps')}</h2><ol>
    <li className={named ? 'done' : ''}><span>{t('Add your name or handle')}</span>{!named && <Link className="linkbtn" to="/settings">{t('Open')}</Link>}</li>
    <li className={has ? 'done' : ''}><span>{t('Collect or add your first mentions')}</span>{!has && canWrite && <div className="row stepacts"><CollectButton primary /><button className="btn ghost" onClick={onAdd}>{t('Add a post')}</button></div>}</li>
    <li><span>{t('Reply to a mention and mark it handled')}</span>{top && <button className="linkbtn" onClick={() => window.dispatchEvent(new CustomEvent('lens-open-post', { detail: top }))}>{t('Open')}</button>}</li>
  </ol></div>
}
export function Overview() {
  const { t, profile, posts, peers, lang, canWrite, view } = useApp()
  const [r, setRange] = useState<BoardRange>(() => storedRange() as BoardRange); const [add, setAdd] = useState(false)
  const setR = (v: BoardRange) => { keepRange(v); setRange(v) }
  const name = useMemo(() => inRange(posts.filter((p) => p.lens === 'name'), r), [posts, r])
  const all = inRange(posts, r)
  const st = sentimentStats(name)
  const urgent = name.filter((p) => p.urgent && !p.handled)
  const neg = name.filter((p) => p.sentiment === 'negative')
    const fieldTop = topTags(inRange(posts.filter((p) => p.lens === 'field'), r).map((p) => p.text), 6, 1)
  const peerVoice = voice(posts, peers, profile?.orgName || 'You', r)
  const allIn = inRange(posts, r), queue = name.filter((p) => !p.handled && (p.urgent || p.sentiment === 'negative')).sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || b.reach - a.reach)
  const bySrc = SOURCES.map((s) => ({ s, n: allIn.filter((p) => p.source === s).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)
  const hour = new Date().getHours()
  const greet = lang === 'ar' ? (hour < 12 ? 'صباح الخير' : 'مساء الخير') : hour < 12 ? 'Good morning' : 'Good afternoon'
  const dateLabel = new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const hello = <Head eyebrow={dateLabel} title={lang === 'ar' ? `${greet} ${profile?.fullName.split(' ')[0] || ''}` : `${greet}, ${profile?.fullName.split(' ')[0] || ''}.`}>{posts.length > 0 && <><CollectButton />{canWrite && <button className="btn" onClick={() => setAdd(true)}>{t('Add a post')}</button>}</>}</Head>
  if (!posts.length) return <>
    {hello}
    <FirstSteps onAdd={() => setAdd(true)} />
    <div className="card demoask"><div><h2>{t('Want to look around first?')}</h2><p className="muted">{t('Demo data fills every screen with made-up posts. It stays apart from your own mentions, and you can leave it at any time.')}</p></div><DemoControls /></div>
    {add && <AddPost onClose={() => setAdd(false)} />}
  </>
  const top = rankMentions(queue, Date.now(), 1)[0]?.post || neg.filter((p) => !p.handled).sort((a, b) => b.reach - a.reach)[0]
  const rest = queue.filter((q) => q.id !== top?.id).slice(0, 3)
  const moves: { k: string; h: string; p: string; act?: () => void; label: string }[] = [
    ...rest.map((q) => ({ k: q.id, h: `${t('Reply')} ${q.author}`, p: q.text, label: t('Draft a reply'), act: () => window.dispatchEvent(new CustomEvent('lens-open-post', { detail: q })) })),
    ...(fieldTop[0] ? [{ k: 'idea', h: `${t('Post about')} ${fieldTop[0].word}`, p: lang === 'ar' ? 'مجالك يتحدث عن هذا الموضوع الآن.' : 'Your field is talking about this right now.', label: t('Field Lens') }] : []),
    ...(peers.length && peerVoice[1] ? [{ k: 'watch', h: `${t('Track')} ${peerVoice[1].name}`, p: lang === 'ar' ? `${all.length} منشور في الفترة.` : `${all.length} posts in this period.`, label: t('Peer Lens') }] : []),
  ].slice(0, 4)
  return (<>
    {hello}
    {view === 'mine' && !posts.some((p) => p.handled) && <FirstSteps onAdd={() => setAdd(true)} top={top} />}
    <Board range={r} setRange={setR} engine={<Combined range={r} />} focus={
    <div className="card focus">
      <div className="focus-main">
        <span className="eyebrow">{t('What matters today')}</span>
        {top ? <>
          <h2>{lang === 'ar' ? `${top.author} على ${top.source} يحتاج ردًا الآن.` : `${top.author} on ${top.source} needs a reply.`}</h2>
          <p className="quote" dir="auto">{top.text}</p>
          <span className="meta">{lang === 'ar' ? `${top.reach ? `وصول ${fmt(top.reach)} · ` : ''}ردّ قبل أن تنتشر.` : `${top.reach ? `Reach ${fmt(top.reach)}. ` : ''}Reply before it spreads.`}</span>
          <div className="actions"><button className="btn coral" onClick={() => window.dispatchEvent(new CustomEvent('lens-open-post', { detail: top }))}>{t('Draft a reply')}</button>{safeUrl(top.url) && <a className="btn ghost" href={safeUrl(top.url)} target="_blank" rel="noreferrer">{t('See the thread')}</a>}</div>
        </> : <><h2>{lang === 'ar' ? 'لا إشارات سلبية في هذه الفترة.' : 'No negative mentions in this period.'}</h2><span className="meta">{lang === 'ar' ? 'حافظ على الزخم.' : 'Keep the momentum going.'}</span></>}
      </div>
      <div className="focus-side">
        <div className={urgent.length ? 'hot' : ''} title={t('Mentions flagged as urgent that you have not handled yet')}><b>{urgent.length}</b><span>{t('Urgent')}</span></div>
        <div title={t('Negative or urgent mentions you have not handled yet')}><b>{queue.length}</b><span>{t('Needs a reply')}</span></div>
      </div>
    </div>
    } todo={<>
    <div className="grid g21" style={{ marginBottom: 20 }}>
      <div className="card queue"><h2>{t('Do next')}</h2>{moves.length ? moves.map((m, i) => <div className="qrow" key={m.k}><span className="qn">{i + 1}</span><div style={{ minWidth: 0 }}><h3>{m.h}</h3><p dir="auto">{m.p}</p></div>{m.act ? <button className="btn ghost small" onClick={m.act}>{m.label}</button> : <span className="tag">{m.label}</span>}</div>) : <p className="muted" style={{ padding: '0 20px 18px' }}>{t('Nothing urgent.')}</p>}</div>
      {profile?.accountType === 'individual' ? <div className="card"><h2 style={{ marginBottom: 6 }}>{t('Your day in brief')}</h2><DayBrief bare days={r} /></div> : <div className="card"><h2 style={{ marginBottom: 12 }}>{t('By source')}</h2>{bySrc.length ? bySrc.slice(0, 5).map((x) => <Meter key={x.s} label={`${x.s} · ${x.n}`} value={Math.round((x.n / (allIn.length || 1)) * 100)} />) : <p className="muted">—</p>}</div>}
    </div>
    </>} />
    {add && <AddPost onClose={() => setAdd(false)} />}
  </>)
}
export function voice(posts: Post[], peers: { id: string; name: string }[], me: string, r: number) {
  const ps = inRange(posts, r)
  const rows = [{ name: me, n: ps.filter((p) => p.lens === 'name').length }, ...peers.map((p) => ({ name: p.name, n: ps.filter((x) => x.peerId === p.id).length }))]
  const total = rows.reduce((a, x) => a + x.n, 0) || 1
  return rows.map((x) => ({ name: x.name, pct: Math.round((x.n / total) * 100) })).sort((a, b) => b.pct - a.pct)
}

/* ---------- Name Lens ---------- */
export function NameLens() {
  const { t, profile, posts, lang, canWrite, saveProfile, canAdmin, view } = useApp()
  const [sp] = useSearchParams(); const spSent = sp.get('sent')
  const [q, setQ] = useState(sp.get('q') || ''); const [intent, setIntent] = useState<Intent | 'all'>(() => INTENTS.find((i) => i === sp.get('type')) || 'all'); const [tongue, setTongue] = useState<'all' | 'ar' | 'en'>('all'); const [starred, setStarred] = useState(false)
  const searches = profile?.searches || []
  const [r, setR] = useRange(); const [src, setSrc] = useState<Source | 'all'>('all'); const [sent, setSent] = useState<string>(spSent === 'negative' || spSent === 'positive' || spSent === 'neutral' ? spSent : 'all'); const [add, setAdd] = useState(false)
  const base = inRange(posts.filter((p) => p.lens === 'name'), r)
  const list = base.filter((p) => (src === 'all' || p.source === src) && (sent === 'all' || p.sentiment === sent) && (intent === 'all' || intentOf(p) === intent) && (tongue === 'all' || langOf(p.text) === tongue) && (!starred || p.starred) && searchMatch(`${p.text} ${p.author}`, q))
  const st = sentimentStats(base)
  const srcShare = SOURCES.map((s) => ({ s, pct: Math.round((base.filter((p) => p.source === s).length / (base.length || 1)) * 100) })).filter((x) => x.pct > 0).sort((a, b) => b.pct - a.pct)
  const about = <>{lang === 'ar' ? 'ما يُقال عن' : 'What is said about'} <bdi><b>{profile?.orgName}</b></bdi></>
  if (!posts.some((p) => p.lens === 'name')) return (<>
    <Head eyebrow={about} title={t('Name Lens')} />
    <div className="card"><Empty /><div className="emptyacts"><CollectButton />{canWrite && <button className="btn" onClick={() => setAdd(true)}>{t('Add a post')}</button>}</div></div>
    <YourPages />
    {add && <AddPost onClose={() => setAdd(false)} lens="name" lock />}
  </>)
  return (<>
    <Head eyebrow={about} title={t('Name Lens')}><RangePills r={r} set={setR} /><button className="btn ghost" onClick={() => exportCsv(list, view === 'demo')}>{t('Export')}</button><CollectButton />{canWrite && <button className="btn" onClick={() => setAdd(true)}>{t('Add a post')}</button>}</Head>
    <div className="strip filters"><div className="row"><button className={'pill' + (src === 'all' ? ' on' : '')} onClick={() => setSrc('all')}>{t('All sources')}</button>{SOURCES.map((s) => <button key={s} className={'pill' + (src === s ? ' on' : '')} onClick={() => setSrc(s)}>{s}</button>)}</div>
      <div className="row">{['positive', 'neutral', 'negative'].map((s) => <button key={s} className={'pill' + (sent === s ? ' on' : '')} onClick={() => setSent(sent === s ? 'all' : s)}>{t(s[0].toUpperCase() + s.slice(1))}</button>)}</div></div>
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><input style={{ flex: '1 1 240px', width: 'auto' }} type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search mentions')} placeholder={lang === 'ar' ? 'ابحث: "عبارة كاملة" أو كلمة OR كلمة، و -كلمة للاستبعاد' : 'Search: "exact phrase", word OR word, -exclude'} />{canAdmin && q.trim() && !searches.includes(q.trim()) && <button className="btn ghost" onClick={() => saveProfile({ searches: [...searches, q.trim()] })}>{t('Save search')}</button>}
        <select style={{ width: 'auto' }} aria-label={t('Type of mention')} value={intent} onChange={(e) => setIntent(e.target.value as Intent | 'all')}><option value="all">{t('All types')}</option>{INTENTS.map((i) => <option key={i} value={i}>{t(INTENT_LABEL[i])}</option>)}</select>
        <select style={{ width: 'auto' }} aria-label={t('Language')} value={tongue} onChange={(e) => setTongue(e.target.value as 'all' | 'ar' | 'en')}><option value="all">{t('Any language')}</option><option value="ar">العربية</option><option value="en">English</option></select>
        <button className={'pill' + (starred ? ' on' : '')} aria-pressed={starred} onClick={() => setStarred(!starred)}>★ {t('Saved')}</button></div>
      {searches.length > 0 && <div style={{ marginTop: 10 }}>{searches.map((s) => <span className="chip" key={s}><button style={{ color: 'var(--ink)', fontSize: 13 }} onClick={() => setQ(s)}>{s}</button>{canAdmin && <button aria-label={t('Delete') + ' ' + s} onClick={() => saveProfile({ searches: searches.filter((x) => x !== s) })}>×</button>}</span>)}</div>}
    </div>
    <Stats items={[{ label: 'Mentions', icon: 'mentions', value: st.total }, { label: 'Reach', icon: 'reach', value: fmt(st.reach) }, { label: 'Positive', icon: 'positive', value: st.pos + '%' }, { label: 'Negative', icon: 'negative', value: st.neg + '%' }]} />
    <div className="grid g2"><div className="card"><div className="head" style={{ marginBottom: 4 }}><h2>{t('Mentions')}</h2><span className="eyebrow">{t('Newest first')}</span></div>{list.length ? <PostList posts={list} limit={10} /> : base.length ? <p className="muted">{t('No mention matches these filters.')}</p> : <Empty />}</div>
      <div className="grid" style={{ alignContent: 'start' }}><div className="card"><h2>{t('Sentiment by day')}</h2><SentimentBars posts={base} days={Math.min(r === 1 ? 7 : r, 14)} /></div>
        <div className="card"><h2 style={{ marginBottom: 12 }}>{t('Top sources')}</h2>{srcShare.map((x) => <Meter key={x.s} label={x.s} value={x.pct} />)}</div>
        <GrowthActions days={r} lens="name" /></div></div>
    <YourPages />
    {add && <AddPost onClose={() => setAdd(false)} lens="name" lock />}
  </>)
}
function exportCsv(ps: Post[], demo = false) {
  const esc = (s: string) => '"' + s.replace(/"/g, '""') + '"'
  const cell = (s: string) => esc(/^[=+\-@\t\r]/.test(s) ? "'" + s : s) // collected text must never run as a spreadsheet formula
  const csv = 'date,lens,source,author,sentiment,type,emotion,reach,reactions,url,note,text\n' + ps.map((p) => [new Date(p.ts).toISOString(), p.lens, p.source, cell(p.author), p.sentiment, intentOf(p), emotionOf(p.text) || '', p.reach, p.reactions, cell(p.url || ''), cell(p.note || ''), cell(p.text)].join(',')).join('\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })); a.download = demo ? 'lens-demo-mentions.csv' : 'lens-mentions.csv'; a.click()
}

/* ---------- Field Lens ---------- */
export function FieldLens() {
  const { t, profile, posts, saveProfile, canWrite, sources, lang } = useApp()
  const ar = lang === 'ar'; const stale = Object.values(sources.status || {}).length > 0 && Object.values(sources.status || {}).every((s) => ['stopped', 'failed'].includes(sourceHealth(s)))
  const [r, setR] = useRange(); const [draft, setDraft] = useState(''); const [draftSrc, setDraftSrc] = useState<Source | ''>(''); const [fsrc, setFsrc] = useState<Source | 'all'>('all'); const [add, setAdd] = useState(false); const [limit, setLimit] = useState(false)
  const [sp] = useSearchParams(); const fq = sp.get('q') || ''
  const topics = profile?.topics || []; const tsrc = profile?.topicSources || {}
  const fp = inRange(posts.filter((p) => p.lens === 'field' && (fsrc === 'all' || p.source === fsrc) && (!fq || matchesAny(p.text, [fq]))), r)
  const prev = posts.filter((p) => p.lens === 'field' && (fsrc === 'all' || p.source === fsrc) && p.ts < Date.now() - r * DAY && p.ts >= Date.now() - 2 * r * DAY)
  const rows = topics.map((tp) => { const ok = (p: Post) => !tsrc[tp] || p.source === tsrc[tp]; const n = fp.filter((p) => ok(p) && matchRule(p.text, tp)).length, o = prev.filter((p) => ok(p) && matchRule(p.text, tp)).length; return { tp, n, o, d: o >= 5 ? Math.round(((n - o) / o) * 100) : null as number | null } }).sort((a, b) => b.n - a.n)
  const words = topTags(fp.map((p) => p.text), 8, 2)
  const addTopic = async () => { const v = draft.trim(); if (v && topics.length >= planOf(profile?.plan).topics) { setLimit(true); return } if (v && !topics.includes(v)) await saveProfile({ topics: [...topics, v], ...(draftSrc ? { topicSources: { ...tsrc, [v]: draftSrc } } : {}) }); setDraft(''); setDraftSrc('') }

  return (<>
    <Head eyebrow={t('What is moving in the field you choose')} title={t('Field Lens')}><RangePills r={r} set={setR} /><CollectButton />{canWrite && <button className="btn" onClick={() => setAdd(true)}>{t('Add a post')}</button>}</Head>
    {posts.some((p) => p.lens === 'field') && <div className="strip filters"><div className="row"><button className={'pill' + (fsrc === 'all' ? ' on' : '')} onClick={() => setFsrc('all')}>{t('All sources')}</button>{SOURCES.map((s) => <button key={s} className={'pill' + (fsrc === s ? ' on' : '')} onClick={() => setFsrc(s)}>{s}</button>)}</div></div>}
    {fq && <div className="banner">{lang === 'ar' ? `مفلتر على «${fq}»` : `Filtered by "${fq}"`} <Link to="/field">{t('Clear')}</Link></div>}
    {limit && <div className="banner">{t('Your plan is at its topic limit.')} <Link to="/plans">{t('See plans')}</Link></div>}
    {posts.some((p) => p.lens === 'field') && <Stats items={[{ label: 'Mentions', icon: 'mentions', value: fp.length }, { label: 'Reach', icon: 'reach', value: fmt(sentimentStats(fp).reach) }, { label: 'Topics you follow', icon: 'topics', value: topics.length }, { label: 'Negative', icon: 'negative', value: sentimentStats(fp).neg + '%' }]} />}
    <div className="grid g2"><div className="card"><h2 style={{ marginBottom: 12 }}>{t('Topics you follow')}</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}><input aria-label={t('Topics you follow')} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTopic()} placeholder="#hashtag or keyword, or: growth -hacking" /><select style={{ width: 'auto' }} aria-label={t('Source')} value={draftSrc} onChange={(e) => setDraftSrc(e.target.value as Source | '')}><option value="">{t('All sources')}</option>{SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}</select><button className="btn" onClick={addTopic}>{t('Add')}</button></div>
      {isAmbiguousTerm(draft) && <p className="muted" style={{ fontSize: 12, marginTop: -8, marginBottom: 10 }}>{ar ? `«${draft}» ممكن تتلخبط مع كلمات تانية. هنطابقها ككلمة كاملة بس، وتقدر تضيف استبعاد زي: ${draft} -policy` : `"${draft}" can clash with other words. It will match as a whole word only. You can add an exclusion, e.g. ${draft} -policy`}</p>}
      {!rows.length && <div style={{ marginBottom: 12 }}><p className="muted" style={{ marginBottom: 8 }}>{ar ? 'ابدأ بواحد من دول، تقدر تعدّله بعدين. دي اقتراحات مش بيانات.' : 'Start with one of these and change it later. They are suggestions, not data.'}</p>{(ar ? startersFor(profile?.industry).ar : startersFor(profile?.industry).en).map((s) => <button key={s} className="chip" style={{ border: 0, cursor: 'pointer' }} onClick={() => canWrite && saveProfile({ topics: [...topics, s] })}>+ {s}</button>)}</div>}
      {rows.some((x) => x.n || x.o) ? <table><tbody>{rows.filter((x) => x.n || x.o).map((x) => <tr key={x.tp}><td><b>{x.tp}</b>{tsrc[x.tp] && <span className="tag" style={{ marginInlineStart: 8 }}>{tsrc[x.tp]}</span>}{isAmbiguousTerm(x.tp) && <div className="muted" style={{ fontSize: 12 }}>{ar ? 'اختصار ملتبس، بيتطابق ككلمة كاملة بس' : 'Ambiguous abbreviation, matched as a whole word only'}</div>}<div className="muted" style={{ fontSize: 12 }}>{topicStatusText(topicStatus(x.tp, posts, r, stale), ar)}</div></td><td>{x.n} {t('Mentions')}</td><td style={{ color: x.d === null ? 'var(--muted)' : x.d >= 0 ? 'var(--ok)' : 'var(--err)' }}>{x.d === null ? (x.n && !x.o ? t('New') : '—') : `${x.d >= 0 ? '+' : ''}${x.d}%`}</td><td><button className="chip chipx" aria-label={t('Delete') + ' ' + x.tp} style={{ border: 0 }} onClick={() => saveProfile({ topics: topics.filter((z) => z !== x.tp) })}>×</button></td></tr>)}</tbody></table> : null}
      {rows.some((x) => !x.n && !x.o) && <div className="quiettopics"><p className="muted">{t('Nothing found yet for:')}</p>{rows.filter((x) => !x.n && !x.o).map((x) => <span className="chip" key={x.tp}><bdi>{x.tp}</bdi><button className="chipx" aria-label={t('Delete') + ' ' + x.tp} onClick={() => saveProfile({ topics: topics.filter((z) => z !== x.tp) })}>×</button></span>)}</div>}</div>
      <div className="card"><h2 style={{ marginBottom: 12 }}>{t('Trending in your field')}</h2>{words.length ? words.map((w) => <div className="row2" key={w.word} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}><span>{w.word}</span><b>{w.count}</b></div>) : <p className="muted">{t('No hashtag is repeated enough yet. Collect more posts or add topics you follow.')}</p>}</div></div>
    <div style={{ marginTop: 18 }}><GrowthActions days={r} lens="field" /></div>
    <div className="card" style={{ marginTop: 18 }}><h2>{t('Field Lens')}</h2><PostList posts={fp} limit={8} /></div>
    {add && <AddPost onClose={() => setAdd(false)} lens="field" lock />}
  </>)
}

/* ---------- Peer Lens ---------- */
/** The name is enough. Page addresses are only shown as links, so they stay folded. */
function AddPeer({ onClose }: { onClose: () => void }) {
  const { t, wsId, profile, peers } = useApp()
  const [name, setName] = useState(''), [links, setLinks] = useState<Partial<Record<Source, string>>>({}), [busy, setBusy] = useState(false)
  const full = peers.length >= planOf(profile?.plan).peers
  const save = async () => {
    if (!wsId || !name.trim() || full || busy) return
    setBusy(true)
    try { await backend.add(wsId, 'peers', { name: name.trim(), links }); toast.success(t('Competitor added')); onClose() } catch { toast.error(t('Something went wrong. Check your connection and try again.')); setBusy(false) }
  }
  return <Modal title={t('Add a competitor')} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); save() }}>
    <h2 style={{ marginBottom: 16 }}>{t('Add a competitor')}</h2>
    {full && <div className="banner">{t('Your plan is at its rival limit.')} <Link to="/plans">{t('See plans')}</Link></div>}
    <Field label={t('Name')}><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
    <details className="morelinks"><summary>{t('Links to their pages (optional)')}</summary>
      <div className="linkgrid">{SOURCES.filter((s) => s !== 'News').map((s) => <Field key={s} label={s}><input placeholder="https://" value={links[s] || ''} onChange={(e) => setLinks({ ...links, [s]: e.target.value })} /></Field>)}</div></details>
    <div className="formfoot"><button type="button" className="btn ghost" onClick={onClose}>{t('Cancel')}</button><button type="submit" className="btn coral" disabled={busy || full || !name.trim()}>{busy ? '…' : t('Save')}</button></div>
  </form></Modal>
}

export function PeerLens() {
  const { t, wsId, profile, posts, peers, canWrite, lang, view } = useApp()
  const [sp] = useSearchParams(); const pq = sp.get('q') || ''
  const [r, setR] = useRange(); const [pick, setPick] = useState(''); const [drop, setDrop] = useState<{ id: string; name: string } | null>(null); const [add, setAdd] = useState<'post' | 'peer' | ''>('')
  const v = voice(posts, peers, profile?.orgName || t('You'), r)
  const newPeer = (kind: string) => canWrite && <button className={'btn ' + kind} onClick={() => setAdd('peer')}>{t('Add a competitor')}</button>
  const data = peers.map((p) => { const all = posts.filter((x) => x.peerId === p.id); const ps = inRange(all.filter((x) => !pq || matchesAny(x.text, [pq])), r); return { p, all, ps, st: sentimentStats(ps) } })
  const sel = data.find((d) => d.p.id === pick) || data[0], p = sel?.p
  const windows = <>
    {drop && <ConfirmDelete name={drop.name} onClose={() => setDrop(null)} onConfirm={() => backend.remove(wsId, 'peers', drop.id)} />}
    {add === 'post' && <AddPost onClose={() => setAdd('')} lens="peer" lock />}
    {add === 'peer' && <AddPeer onClose={() => setAdd('')} />}
  </>
  if (!sel) return (<>
    <Head eyebrow={t('What competitors publish and how it lands')} title={t('Peer Lens')} />
    <div className="card"><div className="empty"><img className="empty-art" src={artPeers} alt="" width="160" height="110" /><b>{t('Who do people compare you with?')}</b><span>{t('Add at least one peer to compare your share of voice.')}</span>{newPeer('coral')}</div></div>
    <div style={{ marginTop: 18 }}><PeerSuggestions /></div>
    {windows}
  </>)
  return (<>
    <Head eyebrow={t('What competitors publish and how it lands')} title={t('Peer Lens')}><RangePills r={r} set={setR} /><CollectButton />{canWrite && <button className="btn ghost" onClick={() => setAdd('post')}>{t('Add a post')}</button>}{newPeer('')}</Head>
    {pq && <div className="banner">{lang === 'ar' ? `مفلتر على «${pq}»` : `Filtered by "${pq}"`} <Link to="/peer">{t('Clear')}</Link></div>}
    <Stats items={[{ label: 'Peers', icon: 'peers', value: peers.length }, { label: 'Mentions', icon: 'mentions', value: inRange(posts.filter((x) => x.lens === 'peer'), r).length }, { label: 'Share of voice', icon: 'reach', value: (v.find((x) => x.name === (profile?.orgName || t('You')))?.pct || 0) + '%' }]} />
    <div className="grid g2">
      <div className="card"><h2 style={{ marginBottom: 10 }}>{t('Compare competitors')}</h2>
        <div className="tablewrap" tabIndex={0} role="region" aria-label={t('Compare competitors')}><table><thead><tr><th>{t('Name')}</th><th>{t('Mentions')}</th><th>{t('Positive')}</th><th>{t('Negative')}</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.p.id}><td><b><bdi>{d.p.name}</bdi></b></td><td>{d.ps.length}</td><td>{d.ps.length ? d.st.pos + '%' : '—'}</td><td>{d.ps.length ? d.st.neg + '%' : '—'}</td></tr>)}</tbody></table></div></div>
      <div className="card"><h2 style={{ marginBottom: 14 }}>{t('Share of voice')}</h2>{v.map((x, i) => <Meter key={x.name} label={x.name === (profile?.orgName || '') ? `${t('You')} · ${x.name}` : x.name} value={x.pct} color={['var(--accent)', 'var(--sky)', 'var(--neu)'][i % 3]} />)}</div></div>
    <div className="seg tabs peertabs" role="group" aria-label={t('Peer Lens')}>{data.map((d) => <button key={d.p.id} className={d.p.id === p.id ? 'on' : ''} aria-pressed={d.p.id === p.id} onClick={() => setPick(d.p.id)}>{d.p.name}</button>)}</div>
    <div className="card" key={p.id}><div className="head" style={{ marginBottom: 6 }}><h2><bdi>{p.name}</bdi></h2>{canWrite && <button className="btn ghost small" onClick={() => setDrop(p)}>{t('Delete')}</button>}</div>
      <div className="peerlinks">{Object.entries(p.links).filter(([, u]) => safeUrl(u)).map(([k, u]) => <a key={k} href={safeUrl(u)} target="_blank" rel="noreferrer">{k}</a>)}</div>
      <PostList posts={sel.ps} limit={5} />{!sel.ps.length && <div className="empty" style={{ marginTop: 8 }}><span>{sel.all.length ? t('Nothing in this period.') : lang === 'ar' ? 'لسه مفيش منشورات للمنافس ده.' : 'No posts for this peer yet.'}</span>{!sel.all.length && canWrite && view === 'demo' && <button className="btn ghost small" onClick={() => wsId && backend.addMany(wsId, 'posts', peerSamplePosts(p))}>{lang === 'ar' ? 'أضف بيانات تجريبية' : 'Add sample posts'}</button>}</div>}</div>
    <PeerBoard />
    <div style={{ marginTop: 18 }}><PeerSuggestions /></div>
    {windows}
  </>)
}

/* ---------- Alerts ---------- */
export function evalAlert(a: AlertRule, posts: Post[], ar = false): { fired: boolean; detail: string; parts?: { lens: Lens; n: number }[] } {
  const last = posts.filter((p) => p.ts >= Date.now() - DAY)
  if (a.type === 'negative_spike') { const n = last.filter((p) => p.lens === 'name' && p.sentiment === 'negative').length; return { fired: n >= a.threshold, detail: ar ? `${n} سلبية خلال ٢٤ ساعة (الحد ${a.threshold})` : `${n} negative in 24h (limit ${a.threshold})` } }
  if (a.type === 'volume') { const n = last.filter((p) => p.lens === 'name').length; return { fired: n >= a.threshold, detail: ar ? `${n} إشارة خلال ٢٤ ساعة (الحد ${a.threshold})` : `${n} mentions in 24h (limit ${a.threshold})` } }
  const hit = posts.filter((p) => p.ts >= Date.now() - 7 * DAY && matchesAny(p.text, [a.keyword])); const n = hit.length
  const parts = (['name', 'field', 'peer'] as Lens[]).map((lens) => ({ lens, n: hit.filter((p) => p.lens === lens).length })).filter((x) => x.n > 0)
  return { fired: n >= Math.max(1, a.threshold), detail: ar ? `ظهرت «${a.keyword}» ${n} مرات خلال ٧ أيام` : `"${a.keyword}" seen ${n}x in 7 days`, parts }
}
const LENS_NAME: Record<Lens, string> = { name: 'Name Lens', field: 'Field Lens', peer: 'Peer Lens' }
const LENS_PATH: Record<Lens, string> = { name: '/name', field: '/field', peer: '/peer' }
export function Alerts() {
  const { t, lang, wsId, posts, alerts, canWrite } = useApp()
  const [f, setF] = useState({ name: '', type: 'negative_spike' as AlertRule['type'], threshold: 5, keyword: '' }); const [open, setOpen] = useState(false)
  const ar = lang === 'ar'
  const rows = alerts.map((a) => ({ a, ...evalAlert(a, posts, ar) }))
  const visible = (a: AlertRule) => a.shown !== false
  const fired = rows.filter((x) => x.a.active && x.fired && visible(x.a))
  const review = rows.filter((x) => x.a.active && x.fired && !visible(x.a))
  const quiet = rows.filter((x) => !(x.a.active && x.fired))
  const waiting = needsReply(posts)
  const save = async () => { if (!wsId || !f.name.trim()) return; await backend.add(wsId, 'alerts', { ...f, active: true }); toast.success('Alert rule created'); setOpen(false); setF({ name: '', type: 'negative_spike', threshold: 5, keyword: '' }) }
  const reveal = (a: AlertRule) => { if (!wsId) return; backend.update(wsId, 'alerts', a.id, { shown: a.shown === false }); toast(a.shown === false ? (ar ? 'القاعدة رجعت لقائمة التنبيهات' : 'Rule is back on your alerts list') : (ar ? 'القاعدة اتأجلت وبعيدة عن التنبيهات' : 'Rule set aside, it will not show as an alert')) }
  const toggle = (a: AlertRule) => { if (!wsId) return; backend.update(wsId, 'alerts', a.id, { active: !a.active }); toast(a.active ? 'Rule paused' : 'Rule resumed') }
  const kindLabel = (a: AlertRule) => t(a.type === 'negative_spike' ? 'Negative mentions spike' : a.type === 'keyword' ? 'Keyword appears' : 'Mention volume')
  const why = (a: AlertRule) => a.type === 'negative_spike' ? (ar ? 'تزايد الانتقاد قد يتحول لأزمة إن لم يُرد عليه مبكرًا.' : 'A cluster of criticism can turn into a crisis if nobody answers early.') : a.type === 'keyword' ? (ar ? 'الكلمة التي تتابعها ظهرت في النقاش.' : 'A word you track has entered the conversation.') : (ar ? 'ارتفاع حجم الحديث عنك أكثر من المعتاد.' : 'People are talking about you more than usual.')
  const todo = (a: AlertRule) => a.type === 'negative_spike' ? (ar ? 'افتح الإشارات السلبية وردّ على الأعلى وصولًا أولًا.' : 'Open the negative mentions and answer the one with the highest reach first.') : a.type === 'keyword' ? (ar ? 'اقرأ المنشورات وقرر هل تنضم للنقاش.' : 'Read the posts and decide whether to join the conversation.') : (ar ? 'راجع ما يُقال وتأكد أن لديك ردًا جاهزًا.' : 'Check what is being said and make sure you have an answer ready.')
  return (<>
    <Head eyebrow={ar ? 'تنبيهات تحتاج انتباهك' : 'What needs your attention'} title={t('Alerts')}>{canWrite && <button className="btn coral" onClick={() => setOpen(true)}>{t('New alert rule')}</button>}</Head>
    <Stats items={[{ label: 'Your rules', icon: 'rules', value: rows.length }, { label: 'Triggered now', icon: 'alert', value: fired.length }, { label: 'Negative', icon: 'negative', value: sentimentStats(posts.filter((p) => p.lens === 'name' && p.ts >= Date.now() - 7 * DAY)).neg + '%' }]} />
    <div className="grid g21">
      <div className="stack">
        <h2 className="sectionh">{t('Triggered now')} <span className={'tag ' + (fired.length ? 'negative' : '')}>{fired.length}</span></h2>
        {waiting.length > 0 && <div className="card alertcard"><h3>{ar ? `${waiting.length} إشارة محتاجة رد` : `${waiting.length} ${waiting.length === 1 ? 'mention needs' : 'mentions need'} a reply`}</h3><p className="alertwhat">{t('Urgent or negative mentions of you from the last 7 days that are not handled yet.')}</p><div className="row"><Link className="btn coral small" to="/name?sent=negative">{t('Name Lens')}</Link></div></div>}
        {fired.length ? fired.map((x) => <div className={'card alertcard' + (x.a.type === 'negative_spike' ? '' : ' soft')} key={x.a.id}>
          <div className="row2" style={{ alignItems: 'center' }}><span className={'tag ' + (x.a.type === 'negative_spike' ? 'negative' : 'warn')}>{x.a.type === 'negative_spike' ? (ar ? 'عاجل' : 'Urgent') : (ar ? 'للعلم' : 'Heads up')}</span><span className="muted">{kindLabel(x.a)}</span></div>
          <h3>{x.a.name}</h3>
          <p className="alertwhat">{x.detail}</p>
          <dl className="alertdl"><dt>{ar ? 'لماذا يهم' : 'Why it matters'}</dt><dd>{why(x.a)}</dd><dt>{ar ? 'ماذا تفعل' : 'What to do'}</dt><dd>{todo(x.a)}</dd></dl>
          {x.parts && x.parts.length > 0 && <p className="muted" style={{ fontSize: 13, margin: '0 0 10px' }}>{x.parts.map((q) => `${t(LENS_NAME[q.lens])} ${q.n}`).join(' · ')}</p>}
          <div className="row">{x.a.type === 'keyword' && x.parts?.length ? x.parts.map((q, i) => <Link key={q.lens} className={'btn small ' + (i === 0 ? 'coral' : 'ghost')} to={`${LENS_PATH[q.lens]}?q=${encodeURIComponent(x.a.keyword)}`}>{t(LENS_NAME[q.lens])} ({q.n})</Link>) : <Link className="btn coral small" to={x.a.type === 'negative_spike' ? '/name?sent=negative' : '/name'}>{t('Name Lens')}</Link>}</div>
        </div>) : waiting.length ? null : <div className="empty"><img className="empty-art" src={artClear} alt="" width="160" height="110" /><b>{ar ? 'لا شيء يحتاج انتباهك الآن.' : 'Nothing needs your attention right now.'}</b><span>{ar ? 'سنظهر هنا أي قاعدة تتجاوز حدّها.' : 'Any rule that passes its limit will appear here.'}</span></div>}
      {review.length > 0 && <div className="card" style={{ marginTop: 14 }}><h2 style={{ marginBottom: 6 }}>{ar ? 'مؤجّلة' : 'Set aside'} <span className="tag">{review.length}</span></h2><p className="muted" style={{ marginBottom: 8 }}>{ar ? 'اتجمّعت واتقيّمت، بس مش بتظهر في قايمة التنبيهات.' : 'Checked as usual, but not shown in your alerts list.'}</p>{review.map((x) => <div className="row2" key={x.a.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}><div><b>{x.a.name}</b><div className="muted" style={{ fontSize: 12 }}>{x.detail}</div></div>{canWrite && <button className="btn ghost small" onClick={() => reveal(x.a)}>{ar ? 'اظهرها للفريق' : 'Show to team'}</button>}</div>)}</div>}
      </div>
      <div className="card"><h2 style={{ marginBottom: 6 }}>{t('Your rules')}</h2>
        {rows.length ? <table><tbody>{rows.map((x) => <tr key={x.a.id}><td><b>{x.a.name}</b><br /><small className="muted">{kindLabel(x.a)}</small></td><td><span className={'tag ' + (x.a.active ? (x.fired ? 'negative' : 'positive') : '')}>{!x.a.active ? (ar ? 'متوقف' : 'Paused') : x.fired ? (ar ? 'مفعّل' : 'Triggered') : (ar ? 'هادئ' : 'Quiet')}</span></td>{canWrite && <td><button className="btn ghost small" onClick={() => toggle(x.a)}>{x.a.active ? (ar ? 'إيقاف' : 'Pause') : (ar ? 'تشغيل' : 'Resume')}</button><button className="btn ghost small" style={{ marginInlineStart: 6 }} onClick={() => reveal(x.a)} title={ar ? 'القاعدة بتفضل شغالة، بس مش بتظهر كتنبيه' : 'The rule keeps running but will not show as an alert'}>{x.a.shown === false ? (ar ? 'رجّعها' : 'Bring back') : (ar ? 'أجّلها' : 'Set aside')}</button></td>}</tr>)}</tbody></table>
          : <div className="empty"><img className="empty-art" src={artRules} alt="" width="160" height="110" /><b>{ar ? 'لا توجد قواعد بعد.' : 'No rules yet.'}</b><span>{ar ? 'أنشئ قاعدة لتُنبَّه عند ارتفاع السلبية أو ظهور كلمة تتابعها.' : 'Create a rule to be warned when criticism spikes or a tracked word shows up.'}</span></div>}
        {quiet.length > 0 && fired.length > 0 && <p className="muted" style={{ marginTop: 10 }}>{quiet.length} {ar ? 'قواعد هادئة.' : 'rules are quiet.'}</p>}
      </div>
    </div>
    {open && <Modal title={t('New alert rule')} onClose={() => setOpen(false)}><h2 style={{ marginBottom: 16 }}>{t('New alert rule')}</h2>
      <Field label={t('Rule name')}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label={ar ? 'النوع' : 'Type'}><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as AlertRule['type'] })}><option value="negative_spike">{t('Negative mentions spike')}</option><option value="keyword">{t('Keyword appears')}</option><option value="volume">{t('Mention volume')}</option></select></Field>
      {f.type === 'keyword' && <Field label={ar ? 'الكلمة' : 'Keyword'}><input value={f.keyword} onChange={(e) => setF({ ...f, keyword: e.target.value })} /></Field>}
      <Field label={ar ? 'الحد' : 'Threshold'}><input type="number" min={1} value={f.threshold} onChange={(e) => setF({ ...f, threshold: Math.max(1, +e.target.value || 1) })} /></Field>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="btn ghost" onClick={() => setOpen(false)}>{t('Cancel')}</button><button className="btn coral" disabled={!f.name.trim() || (f.type === 'keyword' && !f.keyword.trim())} onClick={save}>{t('Save')}</button></div></Modal>}
  </>)
}

/* ---------- Reports ---------- */
async function downloadPdf(root: HTMLElement, filename: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' }), PW = pdf.internal.pageSize.getWidth(), PH = pdf.internal.pageSize.getHeight(), M = 28
  let y = M
  const secs = Array.from(root.querySelectorAll<HTMLElement>('.rsec'))
  for (const el of secs) {
    const c = await html2canvas(el, { scale: 2, backgroundColor: '#FFFFFF', useCORS: true, logging: false })
    const w = PW - 2 * M, h = (c.height / c.width) * w
    if (y + h > PH - M && y > M) { pdf.addPage(); y = M }
    if (h > PH - 2 * M) { // taller than a page: slice it
      const per = Math.floor(((PH - 2 * M) / h) * c.height)
      for (let off = 0; off < c.height; off += per) {
        const part = document.createElement('canvas'); part.width = c.width; part.height = Math.min(per, c.height - off)
        part.getContext('2d')!.drawImage(c, 0, off, c.width, part.height, 0, 0, c.width, part.height)
        if (off) { pdf.addPage(); y = M }
        const ph = (part.height / part.width) * w; pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', M, y, w, ph); y += ph
      }
    } else { pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', M, y, w, h); y += h + 6 }
  }
  const n = pdf.getNumberOfPages()
  for (let i = 1; i <= n; i++) { pdf.setPage(i); pdf.setFontSize(8); pdf.setTextColor(120); pdf.text(`LENS · ${i} / ${n}`, PW / 2, PH - 12, { align: 'center' }) }
  pdf.save(filename)
}

export function Reports() {
  const { t, profile, posts, peers, lang, view } = useApp()
  const [r, setR] = useRange(); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const name = inRange(posts.filter((p) => p.lens === 'name'), r), st = sentimentStats(name)
  const prevSt = sentimentStats(posts.filter((p) => p.lens === 'name' && p.ts < Date.now() - r * DAY && p.ts >= Date.now() - 2 * r * DAY))
  const words = topTags(inRange(posts.filter((p) => p.lens === 'field'), r).map((p) => p.text), 8, 1)
  const v = voice(posts, peers, profile?.orgName || 'You', r)
  const urgent = name.filter((p) => p.urgent || p.sentiment === 'negative').sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || b.reach - a.reach).slice(0, 6)
  const top = [...name].sort((a, b) => b.reach - a.reach).slice(0, 6)
  const period = `${new Date(Date.now() - r * DAY).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en', { month: 'short', day: 'numeric' })} – ${new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en', { month: 'short', day: 'numeric', year: 'numeric' })}`
  const pdf = async () => {
    if (!can.pdf(profile?.plan)) { setErr(t('PDF reports are in Pro and Business.')); return }
    const el = document.getElementById('report'); if (!el) return
    setBusy(true); setErr('')
    try { await downloadPdf(el, `lens-${view === 'demo' ? 'demo-' : ''}report-${new Date().toISOString().slice(0, 10)}.pdf`) } catch (e) { console.error(e); setErr(t('Could not build the PDF.')) }
    setBusy(false)
  }
  if (!posts.length) return <><Head eyebrow="" title={t('Reports')} /><div className="card"><Empty /><div className="emptyacts"><CollectButton /></div></div></>
  return (<>
    <Head eyebrow="" title={t('Reports')}><RangePills r={r} set={setR} /><button className="btn ghost noprint" onClick={() => exportCsv(inRange(posts, r), view === 'demo')}>{t('Download CSV')}</button><button className="btn ghost noprint" onClick={() => window.print()}>{t('Print or save as PDF')}</button><button className="btn coral noprint" disabled={busy} onClick={pdf}>{busy ? t('Building the PDF…') : t('Download PDF')}</button></Head>
    {err && <div className="err">{err}</div>}
    <div id="report" className="card" style={{ background: '#FFFFFF' }}>
      <div className="rsec" style={{ padding: '4px 4px 14px' }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><img src={lang === 'ar' ? logoDark.ar : logoDark.en} alt="LENS" height="40" /><div className="eyebrow" style={{ textAlign: 'end' }}>{profile?.orgName}<br />{period}{view === 'demo' && <><br /><span className="tag warn">{t('Demo data')}</span></>}</div></div>
        <h1 style={{ margin: '20px 0 4px' }}>{t('Overview')}</h1><div className="muted">{t('Key numbers')} · {t(r === 1 ? 'Today' : r === 7 ? '7 days' : '30 days')}</div></div>
      <div className="rsec" style={{ padding: 4 }}><div className="grid g4 stats">{[{ k: 'Mentions', v: <Num value={st.total} />, d: <Delta cur={st.total} prev={prevSt.total} prevN={prevSt.total} /> }, { k: 'Reach', v: <Num value={st.reach} compact />, d: <Delta cur={st.reach} prev={prevSt.reach} prevN={prevSt.total} /> }, { k: 'Positive', v: <Num value={st.pos} suffix="%" />, d: <Delta cur={st.pos} prev={prevSt.pos} prevN={prevSt.total} /> }, { k: 'Negative', v: <Num value={st.neg} suffix="%" />, d: <Delta cur={st.neg} prev={prevSt.neg} prevN={prevSt.total} goodWhenUp={false} /> }].map((c) => <div key={c.k}><div className="eyebrow">{t(c.k)}</div><span className="big">{c.v}</span><br />{c.d}</div>)}</div></div>
      <div className="rsec" style={{ padding: '18px 4px' }}><h2 style={{ marginBottom: 10 }}>{t('Trend')}</h2><TrendChart posts={name} days={r === 1 ? 7 : Math.min(r, 30)} /></div>
      <div className="rsec" style={{ padding: '18px 4px' }}><div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 28 }}><div><h2 style={{ marginBottom: 12 }}>{t('Sentiment mix')}</h2><Donut posts={name} /></div><div><h2 style={{ marginBottom: 12 }}>{t('Share of voice')}</h2>{!peers.length ? <p className="muted">{t('Add at least one peer to compare your share of voice.')}</p> : v.map((x, i) => <Meter key={x.name} label={x.name} value={x.pct} color={['var(--accent)', 'var(--sky)', 'var(--neu)'][i % 3]} />)}</div></div></div>
      <div className="rsec" style={{ padding: '18px 4px' }}><h2 style={{ marginBottom: 10 }}>{t('Trending in your field')}</h2>{words.length ? words.map((w) => <span className="chip" key={w.word} style={{ padding: '5px 12px' }}>{w.word} · {w.count}</span>) : <p className="muted">—</p>}</div>
      <div className="rsec" style={{ padding: '18px 4px' }}><h2 style={{ marginBottom: 4 }}>{t('Needs a reply')}</h2>{urgent.length ? urgent.map((p) => <PostRow key={p.id} p={p} />) : <p className="muted">{t('Nothing urgent.')}</p>}</div>
      <div className="rsec" style={{ padding: '18px 4px' }}><h2 style={{ marginBottom: 4 }}>{t('Top mentions')}</h2>{top.length ? top.map((p) => <PostRow key={p.id} p={p} />) : <p className="muted">—</p>}<div className="muted" style={{ fontSize: 12, marginTop: 14 }}>{t('Generated by LENS')} · {new Date().toLocaleString(lang === 'ar' ? 'ar-EG' : 'en')}</div></div>
    </div>
  </>)
}

/* ---------- demo data ---------- */
/** Load, look at, leave and remove the demo posts. They are never shown next to the person's own mentions. */
export function DemoControls() {
  const { t, wsId, user, profile, peers, view, setView, demoIds, canWrite } = useApp()
  const [busy, setBusy] = useState(false), [ask, setAsk] = useState(false)
  const run = async (job: () => Promise<void>) => { setBusy(true); try { await job() } catch { toast.error(t('Something went wrong. Check your connection and try again.')) } finally { setBusy(false) } }
  const load = () => run(async () => { if (!wsId || !profile) return; await backend.addMany(wsId, 'posts', demoPosts(profile, peers)); setView('demo') })
  const drop = () => run(async () => { await backend.removeMany(wsId, 'posts', demoIds); setView('mine'); toast.success(t('Demo data removed')) })
  if (!demoIds.length) return canWrite ? <button className="btn ghost" disabled={busy || !profile} onClick={load}>{t('Load demo data')}</button> : null
  if (user?.email === DEMO_EMAIL) return <button className="btn" onClick={() => backend.signOut()}>{t('Exit demo')}</button>
  return <div className="row">
    {view === 'demo' ? <button className="btn" onClick={() => setView('mine')}>{t('Exit demo')}</button> : <button className="btn ghost" onClick={() => setView('demo')}>{t('View demo data')}</button>}
    {canWrite && <button className="btn ghost" disabled={busy} onClick={() => setAsk(true)}>{busy ? '…' : t('Remove demo data')}</button>}
    {ask && <ConfirmDelete verb="Remove" name={t('demo data')} note="Only the made-up posts are removed. Your own mentions stay." onClose={() => setAsk(false)} onConfirm={drop} />}
  </div>
}
