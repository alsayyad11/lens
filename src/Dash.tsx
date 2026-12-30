import { useLayoutEffect, useRef, useState } from 'react'
import { useApp } from './store'
import { fmt } from './nlp'
import type { Post } from './types'

const DAY = 86400000
const COL = { pos: 'var(--pos)', neu: 'var(--neu)', neg: 'var(--neg)', navy: 'var(--ink)', coral: 'var(--accent)' }

/** The width a chart really gets. Drawing in screen pixels keeps the text inside it at 12px on every screen, where a scaled drawing shrinks it. */
export function useWidth(first: number) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(first)
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    const read = () => { const n = Math.floor(el.clientWidth); if (n > 0) setW(n) } // 0 while folded away
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export function dayBuckets(posts: Post[], days: number) {
  const start = new Date(); start.setHours(0, 0, 0, 0)
  return Array.from({ length: days }, (_, i) => {
    const d0 = start.getTime() - (days - 1 - i) * DAY, inDay = posts.filter((p) => p.ts >= d0 && p.ts < d0 + DAY)
    return { d0, total: inDay.length, pos: inDay.filter((p) => p.sentiment === 'positive').length, neg: inDay.filter((p) => p.sentiment === 'negative').length }
  })
}

/** Mentions per day as an area line, with negative mentions drawn on top. */
export function TrendChart({ posts, days }: { posts: Post[]; days: number }) {
  const { lang } = useApp()
  const [box, W] = useWidth(560)
  const b = dayBuckets(posts, days), H = 200, P = 34, max = Math.max(1, ...b.map((x) => x.total))
  const x = (i: number) => P + (b.length === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (b.length - 1)), y = (v: number) => H - 24 - (v / max) * (H - 48)
  const line = (k: 'total' | 'neg') => b.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join(' ')
  const step = Math.ceil(b.length / Math.max(2, Math.floor((W - 2 * P) / 64))) // room for one date label
  return (
    <div ref={box}><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Mentions per day" style={{ width: '100%', height: 'auto', display: 'block' }}>
      {[0, 0.5, 1].map((g) => <line key={g} x1={P} x2={W - P} y1={y(max * g)} y2={y(max * g)} stroke="var(--line)" strokeDasharray={g ? '3 4' : ''} />)}
      {[0, 0.5, 1].map((g) => <text key={'t' + g} x={P - 6} y={y(max * g) + 4} fontSize="12" textAnchor="end" fill="var(--muted)">{Math.round(max * g)}</text>)}
      <path d={`${line('total')} L${x(b.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z`} fill={COL.coral} opacity=".1" />
      <path d={line('total')} fill="none" stroke={COL.coral} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <path d={line('neg')} fill="none" stroke={COL.neg} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      {b.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.total)} r="3" fill={COL.coral}><title>{new Date(p.d0).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en', { month: 'short', day: 'numeric' })}: {p.total}</title></circle>)}
      {b.map((p, i) => i % step === 0 && <text key={'l' + i} x={x(i)} y={H - 6} fontSize="12" textAnchor="middle" fill="var(--muted)">{new Date(p.d0).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en', { month: 'short', day: 'numeric' })}</text>)}
    </svg></div>
  )
}

/** Positive / neutral / negative share as a donut. */
export function Donut({ posts }: { posts: Post[] }) {
  const n = posts.length || 1, c = (s: string) => posts.filter((p) => p.sentiment === s).length
  const parts = [{ k: 'Positive', v: c('positive'), col: COL.pos }, { k: 'Neutral', v: c('neutral'), col: COL.neu }, { k: 'Negative', v: c('negative'), col: COL.neg }]
  const { t } = useApp(); const R = 46, C = 2 * Math.PI * R; let off = 0
  return (
    <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
      <svg viewBox="0 0 120 120" width="130" height="130" role="img" aria-label="Sentiment mix">
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--line)" strokeWidth="16" />
        {posts.length > 0 && parts.map((p) => { const len = (p.v / n) * C, el = <circle key={p.k} cx="60" cy="60" r={R} fill="none" stroke={p.col} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 60 60)" />; off += len; return el })}
        <text x="60" y="58" textAnchor="middle" fontSize="20" fontWeight="600" fill="var(--ink)">{posts.length}</text><text x="60" y="75" textAnchor="middle" fontSize="11.5" fill="var(--muted)">{t('Mentions')}</text>
      </svg>
      <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>{parts.map((p) => <div key={p.k} style={{ display: 'flex', gap: 8, alignItems: 'center' }}><i style={{ width: 10, height: 10, borderRadius: 3, background: p.col, display: 'inline-block' }} /><span style={{ minWidth: 64 }}>{t(p.k)}</span><b>{Math.round((p.v / n) * 100)}%</b><span className="muted">({p.v})</span></div>)}</div>
    </div>
  )
}

export function TopVoices({ posts, n = 5 }: { posts: Post[]; n?: number }) {
  const m = new Map<string, { author: string; count: number; reach: number }>()
  posts.forEach((p) => { const o = m.get(p.author) || { author: p.author, count: 0, reach: 0 }; o.count++; o.reach += p.reach; m.set(p.author, o) })
  const rows = [...m.values()].sort((a, b) => b.reach - a.reach || b.count - a.count).slice(0, n)
  const { t } = useApp()
  return <>{rows.length ? <><div className="row2 eyebrow" style={{ padding: '4px 0 8px' }}><span>{t('Author')}</span><span>{t('Posts')} · {t('Reach')}</span></div>{rows.map((r) => <div className="row2" key={r.author} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}><span>{r.author}</span><span className="muted">{r.count} · <b style={{ color: 'var(--ink)' }}>{fmt(r.reach)}</b></span></div>)}</> : <p className="muted">—</p>}</>
}

/** Change against the previous period of the same length, as +x% / -x%. */
export function Delta({ cur, prev, goodWhenUp = true, prevN, quiet }: { cur: number; prev: number; goodWhenUp?: boolean; prevN?: number; quiet?: boolean }) {
  const { t } = useApp()
  if (prevN !== undefined && prevN < 5) return quiet ? null : <small className="muted">{t('Not enough history yet')}</small>
  if (!prev) return <small className="muted">—</small>
  const d = Math.round(((cur - prev) / prev) * 100), good = d === 0 ? null : (d > 0) === goodWhenUp
  return <small style={{ color: good === null ? 'var(--muted)' : good ? 'var(--ok)' : 'var(--err)' }}>{d > 0 ? '▲ +' : d < 0 ? '▼ ' : ''}{d}% <span className="muted">{t('vs previous period')}</span></small>
}
