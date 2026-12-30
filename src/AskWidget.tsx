import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, MessageCircle, SendHorizontal, Settings, Sparkles, X } from 'lucide-react'
import { backend } from './backend'
import { askLocalAI } from './ai'
import { CHAT_MODELS, lensDigest, openChat } from './openchat'
import { useApp } from './store'
import { fmt, topWords } from './nlp'
import { sentimentStats } from './ui'
import { evalAlert, inRange, voice } from './Pages'
import { SOURCES } from './types'

type Msg = { me: boolean; text: string; note?: string }

/** The /ask address opens the chat on top of the overview. */
export function OpenAsk() {
  const go = useNavigate()
  useEffect(() => { go('/overview', { replace: true, state: { ask: true } }) }, [go])
  return null
}

export default function AskWidget() {
  const { t, profile, posts, peers, alerts, lang, wsId, ai } = useApp()
  const [open, setOpen] = useState(false)
  const ls = (k: string, d = '') => { try { return localStorage.getItem(k) || d } catch { return d } }
  const [model, setModel] = useState(() => ls('lens_chat_model', 'auto')); const [chatKey, setChatKey] = useState(() => ls('lens_chat_key')); const [cfg, setCfg] = useState(false)
  const save = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
  const [consent, setConsent] = useState(() => ls('lens_chat_consent') === '1')
  const allow = (v: boolean) => { setConsent(v); save('lens_chat_consent', v ? '1' : '0') }
  const [q, setQ] = useState(''); const [msgs, setMsgs] = useState<Msg[]>([]); const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null)
  const show = () => setOpen(true)
  useEffect(() => { if (open) input.current?.focus() }, [open])
  const { pathname, state } = useLocation()
  useEffect(() => { if (state?.ask) show(); else setOpen(false) }, [pathname, state])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs, busy, open])
  const answer = (qq: string) => {
    const s = qq.toLowerCase(), ar = /[؀-ۿ]/.test(qq) || lang === 'ar'
    const week = inRange(posts, 7), name = week.filter((p) => p.lens === 'name'), st = sentimentStats(name)
    if (!posts.length) return ar ? 'لا توجد بيانات بعد. أضف منشورات أو حمّل بيانات تجريبية من الإعدادات.' : 'There is no data yet. Add posts or load demo data from Settings.'
    if (/negativ|complain|bad|سلب|شكو|مشكل/.test(s)) { const n = name.filter((p) => p.sentiment === 'negative').sort((x, y) => y.reach - x.reach).slice(0, 3); return (ar ? `السلبي ${st.neg}% هذا الأسبوع. أعلى الإشارات:\n` : `Negative is ${st.neg}% this week. Top mentions:\n`) + n.map((p) => `• ${p.author} (${p.source}, ${fmt(p.reach)}): ${p.text}`).join('\n') }
    if (/peer|compet|rival|share|منافس|حصة/.test(s)) return (ar ? 'حصة الصوت:\n' : 'Share of voice:\n') + voice(posts, peers, profile?.orgName || 'You', 7).map((x) => `• ${x.name}: ${x.pct}%`).join('\n')
    if (/trend|topic|field|ترند|موضوع|مجال/.test(s)) return (ar ? 'الأكثر تداولاً في مجالك:\n' : 'Most talked about in your field:\n') + topWords(inRange(posts.filter((p) => p.lens === 'field'), 7).map((p) => p.text), 5).map((w) => `• ${w.label} (${w.count})`).join('\n')
    if (/source|platform|مصدر|منصة/.test(s)) return (ar ? 'المصادر:\n' : 'Sources:\n') + SOURCES.map((x) => `• ${x}: ${name.filter((p) => p.source === x).length}`).join('\n')
    return ar ? `هذا الأسبوع: ${st.total} إشارة، وصول ${fmt(st.reach)}، إيجابي ${st.pos}%، سلبي ${st.neg}%.` : `This week: ${st.total} mentions, reach ${fmt(st.reach)}, ${st.pos}% positive, ${st.neg}% negative.`
  }
  const ask = async (qq: string) => {
    if (!qq.trim() || busy) return
    setBusy(true); setQ(''); setMsgs((m) => [...m, { me: true, text: qq.trim() }])
    let text = '', note: string | undefined
    if (consent) try {
      const rules = alerts.map((al) => ({ ...al, ...evalAlert(al, posts, lang === 'ar') }))
      const ctx = lensDigest(profile, posts, peers, rules)
      const hist = [...msgs, { me: true, text: qq.trim() }].map((m) => ({ role: m.me ? 'user' as const : 'assistant' as const, content: m.text }))
      const o = await openChat(hist, ctx, lang === 'ar' ? 'ar' : 'en', { model, key: chatKey }); text = o.text; note = `Model: ${o.model}. It reads a summary of your workspace, including recent posts.`
    } catch { /* fall through to the built-in answers */ }
    if (!text) try { text = (await backend.call<{ answer: string }>('ask', { wsId, question: qq, lang })).answer }
    catch {
      try { if (ai.provider === 'none') throw new Error('off'); text = await askLocalAI(ai, profile, posts, peers, qq, lang) }
      catch { text = answer(qq); note = ai.provider === 'none' ? 'Answered with built-in rules on this device.' : 'The AI provider did not answer, so built-in rules were used. Check Settings > AI.' }
    }
    setMsgs((m) => [...m, { me: false, text, note }]); setBusy(false)
  }
  const examples = lang === 'ar' ? ['ما الشكاوى هذا الأسبوع؟', 'ما حصة الصوت مقابل المنافسين؟', 'ما الرائج في مجالي؟'] : ['What are the complaints this week?', 'What is my share of voice against peers?', 'What is trending in my field?']
  const hello = t('Hello 👋 Ask me about your mentions, your peers or your field.')
  if (!['/overview', '/insights', '/shifts', '/name', '/field', '/peer', '/alerts', '/reports', '/decision', '/ask', '/plans', '/settings'].includes(pathname)) return null
  return (
    <div className="askw noprint">
      {open && <section className="askpanel" role="dialog" aria-label={t('Ask LENS')} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
        <header><i><Sparkles size={20} /></i><div><b>{t('Ask LENS')}</b><small>{t('Answers from your data')}</small></div><button aria-label={t('Model and key')} aria-expanded={cfg} onClick={() => setCfg((v) => !v)}><Settings size={18} /></button><button aria-label={t('Close')} onClick={() => setOpen(false)}><ChevronDown size={20} /></button></header>
        {cfg && <div className="askcfg"><label className="askopt"><input type="checkbox" checked={consent} onChange={(e) => allow(e.target.checked)} /> {t('Use the free online model')}</label><label>{t('Model')}<select value={model} onChange={(e) => { setModel(e.target.value); save('lens_chat_model', e.target.value) }}>{CHAT_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label><label>{t('Your LLM7 key')}<input type="password" autoComplete="off" value={chatKey} placeholder="llm7 token" onChange={(e) => { setChatKey(e.target.value); save('lens_chat_key', e.target.value) }} /></label><small>{t('The key stays in this browser. Models other than Auto need it. Without it, Auto is used.')}</small></div>}
        <div className="askbody" aria-live="polite">
          <div className="bubble">{hello}</div>
          {!consent && <div className="askconsent"><p>{t('Answers are built on this device. For fuller answers you can use a free online model: your question and a summary of your workspace, including recent posts, will be sent to llm7.io or pollinations.ai.')}</p><button className="btn small" onClick={() => allow(true)}>{t('Allow online model')}</button></div>}
          {msgs.map((m, i) => <div key={i} className={'bubble' + (m.me ? ' me' : '')} dir="auto">{m.text}{m.note && <small>{t(m.note)}</small>}</div>)}
          {busy && <div className="bubble typing" aria-label={t('Thinking…')}><i /><i /><i /></div>}
          {!busy && <div className="quick">{examples.map((e) => <button key={e} onClick={() => ask(e)}>{e}</button>)}</div>}
          <div ref={end} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(q) }}><input ref={input} dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Type your question…')} aria-label={t('Type your question…')} /><button aria-label={t('Send')} disabled={busy || !q.trim()}><SendHorizontal size={18} /></button></form>
      </section>}
      <button className={'askfab' + (open ? ' on' : '')} aria-label={t('Ask LENS')} aria-expanded={open} onClick={() => open ? setOpen(false) : show()}>{open ? <X size={24} /> : <MessageCircle size={26} />}</button>
    </div>
  )
}
