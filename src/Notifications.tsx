import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AlertTriangle, Bell, CheckCheck, MessageSquareText } from 'lucide-react'
import { useApp } from './store'
import { ago } from './nlp'
import { evalAlert } from './Pages'

const DAY = 86400000

/** The bell: a drop-down of triggered alerts and recent mentions that need a reply. What was read is remembered in this browser. */
export default function Notifications() {
  const { t, lang, wsId, posts, alerts } = useApp()
  const key = 'lens-read:' + wsId
  const [open, setOpen] = useState(false)
  const [read, setRead] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(key) || '[]') } catch { return [] } })
  const box = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) close() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    // scrolling the page closes it; scrolling inside the list does not reach the window
    addEventListener('scroll', close, { passive: true }); addEventListener('pointerdown', outside); addEventListener('keydown', esc)
    return () => { removeEventListener('scroll', close); removeEventListener('pointerdown', outside); removeEventListener('keydown', esc) }
  }, [open])

  const ar = lang === 'ar'
  // the id of an alert includes its detail, so it becomes unread again when the numbers change
  const fired = alerts.filter((a) => a.active && a.shown !== false).map((a) => ({ a, ...evalAlert(a, posts, ar) })).filter((x) => x.fired)
    .map((x) => ({ id: `a:${x.a.id}:${x.detail}`, title: x.a.name, text: x.detail, when: '', urgent: x.a.type === 'negative_spike', post: null }))
  const mentions = posts.filter((p) => p.lens === 'name' && p.ts >= Date.now() - 7 * DAY && (p.urgent || p.sentiment === 'negative'))
    .sort((a, b) => b.ts - a.ts).slice(0, 20)
    .map((p) => ({ id: 'p:' + p.id, title: `${p.author} · ${p.source}`, text: p.text, when: ago(p.ts, lang), urgent: !!p.urgent, post: p }))
  const items = [...fired, ...mentions]
  const unread = items.filter((x) => !read.includes(x.id)).length
  const mark = (ids: string[]) => setRead((old) => {
    const next = [...new Set([...old, ...ids])].slice(-300)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* private mode */ }
    return next
  })
  return (
    <div className="notif" ref={box}>
      <button className="btn ghost small bell" aria-label={t('Notifications')} aria-expanded={open} onClick={() => setOpen(!open)}><Bell size={18} />{unread > 0 && <em>{unread > 9 ? '9+' : unread}</em>}</button>
      {open && <section className="notifpop" aria-label={t('Notifications')}>
        <header><b>{t('Notifications')}</b>{unread > 0 && <button onClick={() => mark(items.map((x) => x.id))}><CheckCheck size={15} />{t('Mark all as read')}</button>}</header>
        <ul>
          {!items.length && <li className="none">{t('Nothing needs your attention right now.')}</li>}
          {items.map((x) => { const seen = read.includes(x.id); return <li key={x.id} className={seen ? 'seen' : ''}>
            <button className="item" onClick={() => { mark([x.id]); if (x.post) { setOpen(false); dispatchEvent(new CustomEvent('lens-open-post', { detail: x.post })) } }}>
              <i className={x.urgent ? 'urgent' : ''}>{x.post ? <MessageSquareText size={15} /> : <AlertTriangle size={15} />}</i>
              <span><b dir="auto">{x.title}</b><span dir="auto">{x.text}</span>{x.when && <small>{x.when}</small>}</span>
            </button>
            {!seen && <button className="dot" aria-label={t('Mark as read')} title={t('Mark as read')} onClick={() => mark([x.id])} />}
          </li> })}
        </ul>
        <Link to="/alerts" onClick={() => setOpen(false)}>{t('View all alerts')}</Link>
      </section>}
    </div>
  )
}
