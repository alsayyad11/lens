import { toast } from 'sonner'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { collectItems, freshRows, mergeStatus } from './collect'
import { COLLECT_EVERY } from './changes'
import { emotionOf, intentOf, isCorrected, EMOTION_LABEL, INTENT_LABEL } from './analyze'
import { Link } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { backend } from './backend'
import { ARABIC_UI, DARK_MODE, HOME } from './flags'
import { ContactLink } from './Legal'
import { draftLocalAI } from './ai'
import Connect from './Connect'
import { useApp } from './store'
import { Field, Modal, Sent, safeUrl, ConfirmDelete } from './ui'
import { ago, fmt } from './nlp'
import { llm } from './llm'
import { toCfg } from './ai'
import { EMPTY_AI, EMPTY_SOURCES, ROLES, SOURCES, type Member, type Post, type AiProvider, type AiSettings, type Role, type Sentiment, type Source, type SourcesConfig, type SourceStatus } from './types'
import { DemoControls } from './Pages'
import { sourceHealth } from './changes'
import { DEMO_EMAIL, isDemoPost, isSampleWorkspace } from './sample'

/* ---------- collect now ---------- */
/** Firebase has a server collector. Supabase and the local demo read the free sources from the browser. */
export const browserCollects = backend.mode !== 'firebase'
let running: Promise<number> | null = null
export function useCollect() {
  const { wsId, t, profile, peers, allPosts, sources, canAdmin, view, setView } = useApp()
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  const collect = async () => {
    if (!browserCollects) return (await backend.call<{ added: number }>('collectNow', { wsId })).added
    const { items, status } = await collectItems(sources, profile, peers)
    const rows = freshRows(items, allPosts, profile?.muted)
    if (rows.length) await backend.addMany(wsId, 'posts', rows)
    if (canAdmin) await backend.setPrivate(wsId, 'sources', { status: mergeStatus(sources.status, status) })
    const all = Object.values(status)
    if (all.length && all.every((s) => s.state === 'failed')) throw new Error(t('No source answered. See Settings > Sources.'))
    return rows.length
  }
  /** Pressing the button also leaves the demo, so what was just found is on the screen. The automatic run never moves anyone. */
  const run = async (auto = false) => {
    setBusy(true); setMsg('')
    try { running ??= collect().finally(() => { running = null }); const n = await running; if (n && !auto && view === 'demo') { setView('mine'); toast(t('You are back on your own mentions')) } setMsg(n ? `+${n}` : t('Nothing new')) }
    catch (e: any) { setMsg(e?.code === 'local-mode' ? t('Cloud collection needs Firebase and the deployed functions.') : (e?.message || 'Failed')) }
    setBusy(false)
  }
  return { run, busy, msg }
}
/** Collects by itself when the app is opened and the last run is older than 30 minutes. */
export function AutoCollect() {
  const { wsId, profile, user, sources, sourcesReady, canAdmin } = useApp()
  const c = useCollect()
  const done = useRef('')
  useEffect(() => {
    if (!browserCollects || !canAdmin || !sourcesReady || !profile?.setupDone || user?.email === DEMO_EMAIL || done.current === wsId) return
    done.current = wsId
    const last = Math.max(0, ...Object.values(sources.status || {}).map((s) => s.last || 0))
    if (Date.now() - last > COLLECT_EVERY) c.run(true)
  }, [wsId, sourcesReady, profile?.setupDone, canAdmin]) // eslint-disable-line
  return null
}
export function CollectButton({ primary }: { primary?: boolean }) {
  const { t, canWrite } = useApp(); const c = useCollect()
  if (!canWrite) return null
  return <><button className={'btn ' + (primary ? 'coral' : 'ghost')} disabled={c.busy} onClick={() => c.run()}>{c.busy ? '…' : t('Collect now')}</button>{c.msg && <span className="muted" style={{ fontSize: 12 }}>{c.msg}</span>}</>
}

/* ---------- mention detail (opens from any post row) ---------- */
export function MentionHost() {
  const { t, lang, profile, wsId, canWrite, ai } = useApp()
  const [p, setP] = useState<Post | null>(null), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false)
  useEffect(() => { const f = (e: any) => { setP(e.detail); setDraft('') }; window.addEventListener('lens-open-post', f); return () => window.removeEventListener('lens-open-post', f) }, [])
  // one write at a time: an update reads the row first, so two at once could lose one of the changes
  const writes = useRef<Promise<unknown>>(Promise.resolve())
  const save = (change: Partial<Post>) => {
    if (!p) return
    const { id } = p, back = Object.fromEntries(Object.keys(change).map((k) => [k, p[k as keyof Post]]))
    const show = (c: Partial<Post>) => setP((old) => (old && old.id === id ? { ...old, ...c } : old))
    show(change)
    writes.current = writes.current.then(() => backend.update(wsId, 'posts', id, change)).catch(() => { show(back); toast.error(t('Not saved. Check your connection and try again.')) })
  }
  // the clock for "Time to handle" starts the first time someone who can act on a mention of you opens it
  useEffect(() => { if (p && canWrite && p.lens === 'name' && !p.handled && !p.openedAt) save({ openedAt: Date.now() }) }, [p?.id]) // eslint-disable-line
  if (!p) return null
  // the first reading is kept, so it stays possible to count how often LENS was wrong
  const correct = (sentiment: Sentiment, urgent: boolean) => save({ sentiment, urgent, read: p.read || { sentiment: p.sentiment, urgent: !!p.urgent } })
  const brand = profile?.orgName || '', demo = isDemoPost(p, isSampleWorkspace(profile))
  const local = () => lang === 'ar'
    ? (p.sentiment === 'negative' ? `أهلاً ${p.author}، نعتذر عن التجربة. نحب نصلّح الموضوع، من فضلك ابعتلنا التفاصيل على الرسائل الخاصة وهنتواصل معاك فوراً. فريق ${brand}` : `شكراً ${p.author} على كلامك الحلو! فريق ${brand}`)
    : (p.sentiment === 'negative' ? `Hi ${p.author}, we are sorry about this. We want to make it right. Please send us the details in a private message and we will follow up right away. The ${brand} team` : `Thank you ${p.author}, that means a lot to us! The ${brand} team`)
  const make = async () => { setBusy(true); try { const r = await backend.call<{ reply: string }>('draftReply', { wsId, text: p.text, author: p.author, source: p.source, sentiment: p.sentiment, brand, lang }); setDraft(r.reply) } catch { try { if (ai.provider === 'none') throw new Error('off'); setDraft(await draftLocalAI(ai, p, brand, lang)) } catch { setDraft(local()) } } setBusy(false) }
  return (
    <Modal title={p.author} onClose={() => setP(null)}>
      <div className="head" style={{ marginBottom: 8 }}><div><div className="eyebrow">{p.source} · {ago(p.ts, lang)}</div><h2 style={{ fontSize: 20 }}>{p.author}</h2></div><div className="row"><Sent s={p.sentiment} /><span className="tag">{t(INTENT_LABEL[intentOf(p)])}</span>{emotionOf(p.text) && <span className="tag">{t(EMOTION_LABEL[emotionOf(p.text)!])}</span>}{p.urgent && <span className="tag warn">{t('Urgent')}</span>}</div></div>
      <p style={{ fontSize: 16, margin: '8px 0 14px' }} dir="auto">{p.text}</p>
      {p.summary && <p className="muted" style={{ marginBottom: 10 }}>{p.summary}</p>}
      <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>{p.recordedAt && Math.abs(p.recordedAt - p.ts) > 60000 ? `${lang === 'ar' ? 'نُشر' : 'Published'} ${ago(p.ts, lang)} · ${lang === 'ar' ? 'اتسجّل' : 'Recorded'} ${ago(p.recordedAt, lang)}` : ''}{p.origin || demo ? `${p.recordedAt && Math.abs(p.recordedAt - p.ts) > 60000 ? ' · ' : ''}${demo ? (lang === 'ar' ? 'بيانات تجريبية' : 'Demo data') : p.origin === 'manual' ? (lang === 'ar' ? 'مضاف يدويًا' : 'Added by hand') : p.origin === 'import' ? (lang === 'ar' ? 'مستورد' : 'Imported') : (lang === 'ar' ? 'مجموع تلقائيًا' : 'Collected')}` : ''}</div>
      <div className="muted" style={{ fontSize: 13, marginBottom: 14 }}>{t('Reach')} {fmt(p.reach)} · {fmt(p.reactions)} {t('reactions')}{p.topics?.length ? ' · ' + p.topics.join(', ') : ''}{safeUrl(p.url) && <> · <a href={safeUrl(p.url)} target="_blank" rel="noreferrer">{t('See the thread')}</a></>}</div>
      {canWrite && <div className="reading"><div className="seg boxed" role="group" aria-label={t('Tone')}>{(['positive', 'neutral', 'negative'] as const).map((s) => <button key={s} className={p.sentiment === s ? 'on' : ''} aria-pressed={p.sentiment === s} onClick={() => p.sentiment !== s && correct(s, s !== 'positive' && !!p.urgent)}>{t(s[0].toUpperCase() + s.slice(1))}</button>)}</div>
        <label className="switch"><input type="checkbox" role="switch" checked={!!p.urgent} onChange={(e) => correct(p.sentiment, e.target.checked)} /><span>{t('Urgent')}</span></label>
        <small className="muted">{isCorrected(p) ? `${t('Corrected by hand. LENS had read:')} ${[t(p.read!.sentiment[0].toUpperCase() + p.read!.sentiment.slice(1)), p.read!.urgent && t('Urgent')].filter(Boolean).join(', ')}` : t('Did LENS read this wrong? Fix it here.')}</small></div>}
      {canWrite && <textarea key={p.id} defaultValue={p.note || ''} placeholder={t('Private note about this mention')} aria-label={t('Private note about this mention')} dir="auto" rows={2} style={{ marginBottom: 12, minHeight: 0 }} onBlur={(e) => { const note = e.target.value.trim(); if (note !== (p.note || '')) save({ note }) }} />}
      {draft && <textarea value={draft} onChange={(e) => setDraft(e.target.value)} dir="auto" style={{ marginBottom: 12 }} />}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {canWrite && <button className="btn coral" disabled={busy} onClick={make}>{busy ? '…' : t('Draft a reply')}</button>}
        {canWrite && <button className="btn ghost" aria-pressed={!!p.starred} onClick={() => save({ starred: !p.starred })}>{p.starred ? '★ ' + t('Saved') : '☆ ' + t('Save for later')}</button>}
        {draft && <button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(draft); toast.success('Reply copied'); setCopied(true); setTimeout(() => setCopied(false), 1600) }}>{copied ? t('Copied') : t('Copy')}</button>}
        {canWrite && <button className="btn ghost" onClick={() => save(p.handled ? { handled: false, handledAt: 0 } : { handled: true, handledAt: Date.now(), ...(p.openedAt ? { openedAt: p.openedAt } : {}) })}>{p.handled ? t('Mark as open') : t('Mark as handled')}</button>}
        <span style={{ flex: 1 }} /><button className="btn ghost" onClick={() => setP(null)}>{t('Close')}</button>
      </div></Modal>
  )
}

/* ---------- your pages (Figma 5.3) ---------- */
export function YourPages() {
  const { t, wsId, pages, canWrite } = useApp()
  const [f, setF] = useState({ platform: 'Facebook' as Source, name: '', url: '' }); const [drop, setDrop] = useState<{ id: string; name: string } | null>(null)
  return (
    <div className="card" style={{ marginTop: 18 }}><h2 style={{ marginBottom: 12 }}>{t('Your pages')}</h2>
      {pages.length > 0 && <table><tbody>{pages.map((p) => <tr key={p.id}><td><b>{p.name}</b></td><td>{p.platform}</td><td>{safeUrl(p.url) ? <a href={safeUrl(p.url)} target="_blank" rel="noreferrer">{p.url}</a> : <span className="muted">{p.url}</span>}</td><td>{canWrite && <button className="btn ghost small" onClick={() => setDrop(p)}>{t('Delete')}</button>}</td></tr>)}</tbody></table>}
      {canWrite && <div className="formrow pages" style={{ marginTop: 14 }}>
        <select aria-label={t('Source')} value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value as Source })}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
        <input aria-label={t('Page name')} placeholder={t('Page name')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input aria-label={t('Page address')} placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
        <button className="btn" onClick={async () => { if (!f.name.trim()) return; await backend.add(wsId, 'pages', { ...f, url: safeUrl(f.url) || '' }); setF({ ...f, name: '', url: '' }) }}>{t('Add')}</button></div>}
      {drop && <ConfirmDelete name={drop.name} onClose={() => setDrop(null)} onConfirm={() => backend.remove(wsId, 'pages', drop.id)} />}
    </div>
  )
}

/* ---------- team and roles (Figma 9.2) ---------- */
function Team() {
  const { t, wsId, members, profile, user, canAdmin, role, myName } = useApp()
  const [f, setF] = useState({ email: '', name: '', role: 'analyst' as Role }), [err, setErr] = useState(''), [drop, setDrop] = useState<Member | null>(null)
  const roles = ROLES.filter((r) => r !== 'owner')
  const invite = async () => {
    const email = f.email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr(t('Enter a valid email, like name@company.com.'))
    if (members.some((m) => m.email.toLowerCase() === email) || email === user?.email.toLowerCase()) return setErr(t('This person is already on the team.'))
    setErr(''); await backend.add(wsId, 'members', { email, name: f.name.trim() || email, role: f.role, status: 'invited' })
    await backend.setMembership(email, { ownerUid: wsId, role: f.role, name: f.name.trim() || email }); setF({ email: '', name: '', role: 'analyst' })
  }
  const desc: Record<string, string> = { owner: 'Everything, including billing and deleting the workspace', admin: 'Manage team, sources and alerts', analyst: 'Add posts, create alerts, draft replies', viewer: 'Read only' }
  return (<>
    <div className="card"><h2 style={{ marginBottom: 12 }}>{t('Team and roles')}</h2>
      <table><thead><tr><th>{t('Full name')}</th><th>{t('Email')}</th><th>{t('Role')}</th><th><span className="sr">{t('Actions')}</span></th></tr></thead><tbody>
        <tr><td><b>{role === 'owner' ? myName : profile?.fullName}</b></td><td>{role === 'owner' ? user?.email : ''}</td><td><span className="tag">owner</span></td><td /></tr>
        {members.map((m) => <tr key={m.id}><td>{m.name}</td><td>{m.email}</td>
          <td>{canAdmin ? <select aria-label={t('Role') + ' ' + m.name} value={m.role} style={{ padding: '6px 10px' }} onChange={async (e) => { await backend.update(wsId, 'members', m.id, { role: e.target.value }); await backend.setMembership(m.email, { ownerUid: wsId, role: e.target.value as Role, name: m.name }) }}>{roles.map((r) => <option key={r}>{r}</option>)}</select> : <span className="tag">{m.role}</span>} <span className={'tag ' + (m.status === 'active' ? 'positive' : 'warn')}>{m.status === 'active' ? t('Active') : t('Invited')}</span></td>
          <td>{canAdmin && <button className="btn ghost small" aria-label={t('Remove') + ' ' + m.name} onClick={() => setDrop(m)}>{t('Remove')}</button>}</td></tr>)}</tbody></table>
      <div className="muted" style={{ fontSize: 12, marginTop: 12 }}>{roles.map((r) => <div key={r}><b>{r}</b>: {desc[r]}</div>)}</div></div>
    {canAdmin && <div className="card" style={{ marginTop: 18 }}><h2 style={{ marginBottom: 12 }}>{t('Invite a teammate')}</h2>
      <div className="formrow">
        <input type="email" aria-label={t('Email')} placeholder={t('Email')} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /><input aria-label={t('Full name')} placeholder={t('Full name')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <select aria-label={t('Role')} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{roles.map((r) => <option key={r}>{r}</option>)}</select><button className="btn coral" onClick={invite}>{t('Invite')}</button></div>
      {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}
      <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>{t('They join by creating an account with this exact email, then they land in this workspace.')}</p></div>}
    {drop && <ConfirmDelete verb="Remove" name={drop.name} note="They lose access to this workspace right away. You can invite them again later." onClose={() => setDrop(null)} onConfirm={async () => { await backend.remove(wsId, 'members', drop.id); await backend.removeMembership(drop.email) }} />}
  </>)
}

/* ---------- sources (Figma 9.3, 9.4) ---------- */
/** One source. The switch works at once, so this page needs no Save button. */
function SourceRow({ title, hint, on, set, status, busy, retry, children }: { title: string; hint: string; on: boolean; set: (v: boolean) => void; status?: SourceStatus; busy: boolean; retry: () => void; children?: ReactNode }) {
  const { t, lang } = useApp()
  const ar = lang === 'ar', h = sourceHealth(status), when = (ts: number) => ago(ts, lang)
  const say = !status || h === 'never' ? t('Waiting for the first collection')
    : h === 'failed' ? `${t('Failed')} · ${status.lastOk ? `${ar ? 'آخر نجاح' : 'last success'} ${when(status.lastOk)}` : ar ? 'مانجحش قبل كده' : 'no success yet'}`
    : `${h === 'ok' ? `${t('Connected')} · ${status.count ?? 0}` : h === 'stopped' ? (ar ? 'واقف' : 'Stopped') : (ar ? 'هادئ، مفيش جديد' : 'Quiet, nothing new')} · ${ar ? 'آخر جمع' : 'last run'} ${when(status.last || 0)}`
  return <div className="card">
    <div className="head" style={{ marginBottom: on && (children || status?.message) ? 6 : 0 }}><div><h2>{title}</h2><p className="muted" style={{ fontSize: 12 }}>{hint}</p></div>
      <div className="row">
        {on && <span className={'tag ' + (h === 'ok' ? 'positive' : h === 'failed' || h === 'stopped' ? 'negative' : '')} title={ar ? 'هادئ = الجمع شغال ومفيش جديد. واقف = الجمع نفسه ماشتغلش من فترة.' : 'Quiet = collection ran and found nothing new. Stopped = collection itself has not run for a while.'}>{say}</span>}
        {on && (h === 'failed' || h === 'stopped') && <button className="btn ghost small" disabled={busy} onClick={retry}>{busy ? '…' : t('Retry')}</button>}
        <label className="switch"><input type="checkbox" role="switch" aria-label={title} checked={on} onChange={(e) => set(e.target.checked)} /><span aria-hidden="true">{t(on ? 'On' : 'Off')}</span></label></div></div>
    {on && children}
    {on && status?.message && <p className="err" style={{ margin: '8px 0 0' }}>{t(status.message)}</p>}</div>
}
const SoonRow = ({ title, hint }: { title: string; hint: string }) => { const { t } = useApp(); return <div className="card soon"><div className="head"><div><h2>{title}</h2><p className="muted" style={{ fontSize: 12 }}>{hint}</p></div><span className="tag warn">{t('Soon')}</span></div></div> }

function Sources() {
  const { t, wsId, sources, canAdmin } = useApp(); const c = useCollect()
  const [cfg, setCfg] = useState<SourcesConfig>({ ...EMPTY_SOURCES, ...sources }), [feed, setFeed] = useState('')
  const line = useRef<Promise<unknown>>(Promise.resolve()), waiting = useRef(0)
  useEffect(() => { if (!waiting.current) setCfg({ ...EMPTY_SOURCES, ...sources }) }, [sources])
  // one write after the other: each one reads the saved settings first, so two quick clicks must not overlap
  const put = (patch: Partial<SourcesConfig>) => {
    setCfg((o) => ({ ...o, ...patch })); waiting.current++
    line.current = line.current.then(() => backend.setPrivate(wsId, 'sources', patch))
      .catch(() => { toast.error(t('Could not save. Check your connection and try again.')); setCfg({ ...EMPTY_SOURCES, ...sources }) })
      .finally(() => { waiting.current-- })
  }
  const row = { busy: c.busy, retry: () => c.run() }
  const serverOn = !browserCollects || Date.now() - (sources.server || 0) < 3 * 3600000
  const st = sources.status || {}
  if (!canAdmin) return <div className="card"><p className="muted">{t('Only owners and admins can manage sources.')}</p></div>
  const addFeed = () => { const v = feed.trim(); if (v && !cfg.blogs.feeds.includes(v)) put({ blogs: { ...cfg.blogs, feeds: [...cfg.blogs.feeds, v] } }); setFeed('') }
  return (<div className="stack sources">
    <div className="head" style={{ marginBottom: 0 }}><p className="muted" style={{ maxWidth: 620 }}>{t(serverOn ? 'The server collects every 30 minutes, even when LENS is closed.' : 'LENS collects when you open it, if the last run is more than 30 minutes old, and when you press Collect now.')} {t('Changes here are saved at once.')}</p><div className="row"><button className="btn ghost" disabled={c.busy} onClick={() => c.run()}>{c.busy ? '…' : t('Collect now')}</button></div></div>
    {c.msg && <div className="banner" role="status" style={{ marginBottom: 0 }}>{c.msg}</div>}
    {browserCollects && !serverOn && <div className="banner" style={{ marginBottom: 0 }}>{t('Collection runs in your browser: news (GDELT), Hacker News, Mastodon and Reddit.')}</div>}
    {serverOn && <SourceRow {...row} status={st.news} title="News (Google News)" hint={t('Searches your names, topics and peers. No key needed.')} on={cfg.news.enabled} set={(v) => put({ news: { enabled: v } })} />}
    {serverOn && <SourceRow {...row} status={st.bing} title="News (Bing News)" hint={t('A second news index, free, no key.')} on={cfg.bing.enabled} set={(v) => put({ bing: { enabled: v } })} />}
    <SourceRow {...row} status={st.reddit} title="Reddit" hint={t('Public Reddit search. Free, no key. Reddit may block some servers; the status shows it.')} on={cfg.reddit.enabled} set={(v) => put({ reddit: { enabled: v } })} />
    <SourceRow {...row} status={st.mastodon} title="Mastodon" hint={t('Public hashtag timelines. Free, no key.')} on={cfg.mastodon.enabled} set={(v) => put({ mastodon: { enabled: v } })} />
    <SourceRow {...row} status={st.gdelt} title="GDELT (global news)" hint={t('News from around the world, free. Slow: one request every 5 seconds.')} on={browserCollects ? cfg.gdelt.enabled || cfg.news.enabled : cfg.gdelt.enabled} set={(v) => put({ gdelt: { enabled: v }, ...(browserCollects ? { news: { enabled: v } } : {}) })} />
    <SourceRow {...row} status={st.hackernews} title="Hacker News" hint={t('Tech stories and comments, free. Best for technology topics.')} on={cfg.hackernews.enabled} set={(v) => put({ hackernews: { enabled: v } })} />
    {!serverOn ? <SoonRow title={t('Google News, Bing News and blog feeds')} hint={t('These need the server collector, because browsers are not allowed to read them.')} /> :
      <SourceRow {...row} status={st.blogs} title="Blogs and sites (RSS)" hint={t('Add RSS or Atom feeds of blogs and news sites to read.')} on={cfg.blogs.enabled} set={(v) => put({ blogs: { ...cfg.blogs, enabled: v } })}>
        {cfg.blogs.feeds.map((u) => <span className="chip" key={u}>{u}<button className="chipx" aria-label={t('Delete') + ' ' + u} onClick={() => put({ blogs: { ...cfg.blogs, feeds: cfg.blogs.feeds.filter((z) => z !== u) } })}>×</button></span>)}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input aria-label={t('Feed address')} placeholder="https://example.com/feed" value={feed} onChange={(e) => setFeed(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addFeed()} /><button className="btn" onClick={addFeed}>{t('Add')}</button></div></SourceRow>}
    <SoonRow title="X (Twitter)" hint={t('Needs a paid X API plan, so it is not open yet. Paste posts from X in the meantime.')} />
    <SoonRow title="Facebook" hint={t('Reads only pages you own and needs Meta app review. Coming after the pilot. Paste posts in the meantime.')} />
    <SoonRow title="Instagram" hint={t('Business accounts only and needs Meta app review. Coming after the pilot. Paste posts in the meantime.')} />
    <SoonRow title="LinkedIn" hint={t('LinkedIn has no public API for mentions, so use Paste posts to bring LinkedIn posts in.')} />
  </div>)
}

/* ---------- free AI providers ---------- */
const PROVIDERS: { id: AiProvider; label: string; free: string; link?: string; model: string }[] = [
  { id: 'none', label: 'Off (built-in rules only)', free: 'These settings send nothing to any AI service. The online model in Ask LENS has its own permission.', model: '' },
  { id: 'gemini', label: 'Google Gemini', free: 'Free tier with a Google account. Great Arabic.', link: 'https://aistudio.google.com/apikey', model: 'gemini-flash-latest' },
  { id: 'groq', label: 'Groq (Llama)', free: 'Free tier, very fast.', link: 'https://console.groq.com/keys', model: 'llama-3.3-70b-versatile' },
  { id: 'openrouter', label: 'OpenRouter (free models)', free: 'Free models, shared limits.', link: 'https://openrouter.ai/keys', model: 'meta-llama/llama-3.3-70b-instruct:free' },
  { id: 'keyless', label: 'No key (best effort)', free: 'Public endpoint with no account. Can be slow or unavailable. Your mentions are sent to it.', model: 'openai' },
  { id: 'anthropic', label: 'Claude (paid)', free: 'Best quality. Paid API key.', link: 'https://console.anthropic.com/settings/keys', model: 'claude-haiku-5-5' },
]
function AiTab() {
  const { t, wsId, ai, canAdmin } = useApp()
  const [f, setF] = useState<AiSettings>({ ...EMPTY_AI, ...ai }), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { setF({ ...EMPTY_AI, ...ai }) }, [ai.provider, ai.key, ai.model]) // eslint-disable-line
  if (!canAdmin) return <div className="card"><p className="muted">{t('Only owners and admins can manage AI settings.')}</p></div>
  const cur = PROVIDERS.find((p) => p.id === f.provider)!
  const save = async () => { await backend.setPrivate(wsId, 'ai', f); setMsg({ ok: true, text: t('Saved') }) }
  const test = async () => {
    setBusy(true); setMsg(null)
    try { const cfg = toCfg(f); if (!cfg) throw new Error(t('Choose a provider first.')); const r = await llm(cfg, 'Reply with the single word OK.', 'ping', 20); setMsg({ ok: true, text: `${t('Works')}: ${r.trim().slice(0, 40)}` }) }
    catch (e: any) { setMsg({ ok: false, text: String(e?.message || e).slice(0, 220) }) }
    setBusy(false)
  }
  return (
    <div className="grid g2"><div className="card">
      <h2 style={{ marginBottom: 6 }}>{t('AI provider')}</h2>
      <p className="muted" style={{ fontSize: 13, marginBottom: 16 }}>{t('Powers Ask LENS, reply drafts and the sentiment of collected posts. Pick a free provider and paste its key. Keys stay in your private workspace settings.')}</p>
      <Field label={t('Provider')}><select value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value as AiProvider })}>{PROVIDERS.map((p) => <option key={p.id} value={p.id}>{t(p.label)}</option>)}</select></Field>
      <p className="muted" style={{ fontSize: 13, margin: '-6px 0 14px' }}>{t(cur.free)} {cur.link && <a href={cur.link} target="_blank" rel="noreferrer">{t('Get a key')}</a>}</p>
      {!['none', 'keyless'].includes(f.provider) && <Field label={t('API key')}><input type="password" autoComplete="off" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></Field>}
      {f.provider !== 'none' && <Field label={t('Model (optional)')}><input placeholder={cur.model} value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} /></Field>}
      <div className="formfoot">{msg && <span role="status" className={msg.ok ? 'ok' : 'err'} style={{ margin: 0 }}>{msg.text}</span>}<button className="btn ghost" disabled={busy || f.provider === 'none'} onClick={test}>{busy ? '…' : t('Test connection')}</button><button className="btn coral" onClick={save}>{t('Save')}</button></div>
    </div>
    <div className="card"><h2 style={{ marginBottom: 10 }}>{t('How it is used')}</h2>
      <p className="muted" style={{ fontSize: 13 }}>{t('If the chosen provider fails, LENS uses its built-in rules, so the chatbot always answers. The free online model in Ask LENS is used only if you allow it there.')}</p></div></div>
  )
}

/** Typing the email is the last check: an account cannot be brought back. */
function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { t, user, role, members } = useApp()
  const [typed, setTyped] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState<'' | 'not-ready' | 'failed'>('')
  const owner = role === 'owner', ready = typed.trim().toLowerCase() === (user?.email || '').toLowerCase()
  const go = async () => {
    if (!ready || busy) return
    setBusy(true); setErr('')
    try {
      await backend.deleteAccount()
      // what this browser remembers about the account goes too; lens-demo-v2 is the store of the version that runs without a server
      for (const k of Object.keys(localStorage)) if (/^lens[-_:]/.test(k) && k !== 'lens-demo-v2') localStorage.removeItem(k)
      location.assign(HOME)
    } catch (e: any) { setErr(e?.code === 'not-ready' ? 'not-ready' : 'failed'); setBusy(false) }
  }
  return <Modal title={t('Delete my account')} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); go() }}>
    <h2 style={{ marginBottom: 8 }}>{t('Delete my account')}</h2>
    <p className="muted" style={{ marginBottom: 14 }}>{owner ? t('This deletes your account and this whole workspace: mentions, rivals, alerts, pages and settings. It cannot be undone.') : t('This deletes your account. The workspace you joined stays with its owner. It cannot be undone.')}{owner && members.length > 0 ? ` ${t('Teammates who will lose access')}: ${members.length}.` : ''}</p>
    <Field label={<>{t('Type your email to confirm')}: <bdi dir="ltr">{user?.email}</bdi></>}><input type="email" autoComplete="off" dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>
    {err && <p className="err" role="alert">{err === 'not-ready' ? <>{t('This is not switched on yet. Write to us from this email and we will delete the account:')} <ContactLink /></> : t('Could not delete the account. Nothing was removed. Check your connection and try again.')}</p>}
    <div className="formfoot"><button type="button" className="btn ghost" onClick={onClose}>{t('Cancel')}</button><button type="submit" className="btn danger" disabled={!ready || busy}>{busy ? '…' : t('Delete my account')}</button></div>
  </form></Modal>
}

function DangerZone() {
  const { t, wsId, allPosts, mineIds, peers, alerts, pages, canWrite } = useApp()
  const [busy, setBusy] = useState(false), [ask, setAsk] = useState<'mentions' | 'data' | 'account' | ''>('')
  const wipe = async (lists: ['posts' | 'peers' | 'alerts' | 'pages', string[]][]) => {
    setBusy(true)
    try { for (const [name, ids] of lists) if (ids.length) await backend.removeMany(wsId, name, ids); toast.success(t('Deleted')) } catch { toast.error(t('Something went wrong. Check your connection and try again.')) }
    setBusy(false)
  }
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id)
  return <div className="card"><h2 style={{ marginBottom: 6 }}>{t('Your data')}</h2>
    <p className="muted" style={{ marginBottom: 12 }}>{t('LENS keeps only public mentions, for 90 days. You can delete them, everything in the workspace, or the account itself, at any time.')} <Link className="inlinelink" to="/privacy">{t('Privacy')}</Link> · <Link className="inlinelink" to="/terms">{t('Terms')}</Link></p>
    <div className="row">
      {canWrite && mineIds.length > 0 && <button className="btn ghost" disabled={busy} onClick={() => setAsk('mentions')}>{t('Delete my mentions')}</button>}
      {canWrite && <button className="btn ghost" disabled={busy} onClick={() => setAsk('data')}>{busy ? '…' : t('Delete all my data')}</button>}
      <button className="btn ghost dangertext" onClick={() => setAsk('account')}>{t('Delete my account')}</button></div>
    {ask === 'mentions' && <ConfirmDelete name={t('my mentions')} note="Every collected or added mention is deleted, for everyone in this workspace. This cannot be undone." onClose={() => setAsk('')} onConfirm={() => wipe([['posts', mineIds]])} />}
    {ask === 'data' && <ConfirmDelete name={t('all my data')} note="Mentions, rivals, alerts and pages are deleted, for everyone in this workspace. This cannot be undone. Your sign-in stays." onClose={() => setAsk('')} onConfirm={() => wipe([['posts', ids(allPosts)], ['peers', ids(peers)], ['alerts', ids(alerts)], ['pages', ids(pages)]])} />}
    {ask === 'account' && <DeleteAccount onClose={() => setAsk('')} />}</div>
}

/* ---------- settings with tabs (Figma 9.1 and B6) ---------- */
export function SettingsPage() {
  const { t, user, profile, lang, setLang, theme, setTheme, role, canAdmin } = useApp()
  const company = profile?.accountType === 'company'
  const [tab, setTab] = useState<'account' | 'team' | 'sources' | 'connect' | 'ai'>('account')
  return (<>
    <div className="head"><div><h1>{t('Settings')}</h1></div></div>
    <div className="strip tabbar"><div className="seg tabs"><button className={tab === 'account' ? 'on' : ''} onClick={() => setTab('account')}>{t('Account')}</button>
      {company && <button className={tab === 'team' ? 'on' : ''} onClick={() => setTab('team')}>{t('Team and roles')}</button>}
      {canAdmin && <button className={tab === 'sources' ? 'on' : ''} onClick={() => setTab('sources')}>{t('Sources')}</button>}
      {canAdmin && <button className={tab === 'connect' ? 'on' : ''} onClick={() => setTab('connect')}>{t('Alerts and API')}</button>}
      {canAdmin && <button className={tab === 'ai' ? 'on' : ''} onClick={() => setTab('ai')}>{t('AI')}</button>}</div></div>
    {tab === 'account' && <div className="settings">
      <div className="card profile"><div className="av">{(profile?.fullName || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</div>
        <div className="who"><b>{profile?.fullName}</b><span>{user?.email}</span><div><span className="tag">{role}</span><span className="tag">{company ? t('A company') : t('Just me')}</span><span className="tag">{profile?.orgName}</span></div></div>
        <button className="btn ghost signout" onClick={() => backend.signOut()}><LogOut size={16} />{t('Sign out')}</button></div>
      <div className="card"><h2>{t('Preferences')}</h2>
        {ARABIC_UI && <div className="setrow"><b>{t('Language')}</b><div className="seg boxed"><button className={lang === 'en' ? 'on' : ''} aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button><button className={lang === 'ar' ? 'on' : ''} aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>العربية</button></div></div>}
        {DARK_MODE && <div className="setrow"><b>{t('Theme')}</b><div className="seg boxed"><button className={theme === 'light' ? 'on' : ''} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>{t('Light')}</button><button className={theme === 'dark' ? 'on' : ''} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>{t('Dark')}</button></div></div>}
        <div className="setrow"><div><b>{t('Demo data')}</b><small>{t('Made-up posts that show how LENS works. They are never mixed with your own mentions.')}</small></div><DemoControls /></div></div>
      {canAdmin && <Names />}
      {canAdmin && <MutedWords />}
      <DangerZone /></div>}
    {tab === 'team' && company && <Team />}
    {tab === 'sources' && <Sources />}
    {tab === 'connect' && <Connect />}
    {tab === 'ai' && <AiTab />}
  </>)
}

/** What Name Lens listens for. Set in the first setup, changed here later. */
function Names() {
  const { t, profile, saveProfile } = useApp()
  const [draft, setDraft] = useState('')
  const names = profile?.handles || []
  const add = async () => { const v = draft.trim(); if (v && !names.includes(v)) await saveProfile({ handles: [...names, v] }); setDraft('') }
  return <div className="card"><h2 style={{ marginBottom: 8 }}>{t('Names and handles LENS listens for')}</h2>
    <p className="muted" style={{ marginBottom: 12 }}>{t('Write every way people spell it: English, Arabic and your handle.')}</p>
    <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}><input value={draft} aria-label={t('Name or handle to track')} placeholder="@handle, brand, product" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><button className="btn" onClick={add}>{t('Add')}</button></div>
    {names.map((n) => <span className="chip" key={n}><bdi>{n}</bdi><button className="chipx" aria-label={t('Delete') + ' ' + n} onClick={() => saveProfile({ handles: names.filter((x) => x !== n) })}>×</button></span>)}</div>
}

function MutedWords() {
  const { t, profile, saveProfile } = useApp()
  const [draft, setDraft] = useState('')
  const muted = profile?.muted || []
  const add = async () => { const v = draft.trim(); if (v && !muted.includes(v)) await saveProfile({ muted: [...muted, v] }); setDraft('') }
  return <div className="card"><h2 style={{ marginBottom: 8 }}>{t('Muted words and authors')}</h2>
    <p className="muted" style={{ marginBottom: 12 }}>{t('Mentions containing these are hidden everywhere and skipped by collection. Use it for namesakes and spam.')}</p>
    <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}><input value={draft} aria-label={t('Muted words and authors')} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><button className="btn" onClick={add}>{t('Add')}</button></div>
    {muted.map((m) => <span className="chip" key={m}><bdi>{m}</bdi><button className="chipx" aria-label={t('Delete') + ' ' + m} onClick={() => saveProfile({ muted: muted.filter((x) => x !== m) })}>×</button></span>)}</div>
}
