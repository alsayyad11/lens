import { useMemo, useState } from 'react'
import { useApp } from './store'
import { ago, fmt, topWords } from './nlp'
import { safeUrl } from './ui'
import { dedupe, isSignal, peerRows, windowCounts, type PeerRow } from './changes'
import type { Post } from './types'

const DAY = 86400000
/** Fourteen small cells, oldest to newest. Darker means busier than that peer's own usual, so a loud peer and a quiet one read the same way. */
function Rhythm({ counts, base }: { counts: number[]; base: number | null }) {
  const top = Math.max(1, base ? base * 2 : 0, ...counts)
  return <div style={{ display: 'flex', gap: 3 }} aria-hidden>{counts.map((n, i) => <i key={i} title={String(n)} style={{ width: 14, height: 22, borderRadius: 4, background: n ? 'var(--accent)' : 'var(--line)', opacity: n ? 0.25 + 0.75 * Math.min(1, n / top) : 0.6 }} />)}</div>
}

/** What each peer is doing and how people take it, in one sentence, so nobody has to read a table. */
function story(r: PeerRow, mine: Post[], ar: boolean): string {
  const wk = mine.filter((p) => p.ts >= Date.now() - 7 * DAY)
  if (!wk.length) return ar ? (r.earlier ? 'سكت الأسبوع ده بعد ما كان بينشر.' : 'مفيش حاجة منشورة منه لسه.') : (r.earlier ? 'Silent this week after posting before.' : 'Nothing from them yet.')
  const topic = topWords(wk.map((p) => p.text), 1, [r.name]).find((w) => w.count > 1)?.label // one post is not a topic
  const neg = Math.round((wk.filter((p) => p.sentiment === 'negative').length / wk.length) * 100), pos = Math.round((wk.filter((p) => p.sentiment === 'positive').length / wk.length) * 100)
  const pace = r.base === null ? (ar ? 'لسه بدري نحدد وتيرته' : 'too early to know its pace') : r.today >= 2 * r.base && r.today >= 3 ? (ar ? `النهاردة ${r.today} مقابل المعتاد ${r.base}` : `${r.today} today against a usual ${r.base}`) : r.today === 0 ? (ar ? 'ولا منشور النهاردة' : 'nothing today') : (ar ? 'ماشي على معتاده' : 'on its usual pace')
  const mood = neg >= 40 ? (ar ? `والتلقي سلبي (${neg}%)` : `and it lands badly (${neg}% negative)`) : pos >= 50 ? (ar ? `والتلقي إيجابي (${pos}%)` : `and it lands well (${pos}% positive)`) : (ar ? 'والتلقي مختلط' : 'and the reception is mixed')
  return `${pace[0].toUpperCase()}${pace.slice(1)}${topic ? (ar ? `، وبيتكلم عن «${topic}»` : `, talking about “${topic}”`) : ''}${ar ? '، ' : ', '}${mood}.`
}

export function PeerBoard() {
  const { lang, posts, peers } = useApp()
  const ar = lang === 'ar', [moved, setMoved] = useState(false)
  const rows = useMemo(() => peerRows(posts, peers), [posts, peers])
  const mineOf = useMemo(() => { const u = dedupe(posts.filter(isSignal)).items; return (id: string) => u.filter((p) => p.peerId === id) }, [posts])
  if (!peers.length) return null
  const list = rows.filter((r) => !moved || r.level === 'hot' || (r.level === 'quiet' && r.earlier > 0)).sort((a, b) => (b.today - (b.base ?? 0)) - (a.today - (a.base ?? 0)) || b.week - a.week)
  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div className="head" style={{ marginBottom: 6 }}><h2>{ar ? 'إيقاع المنافسين' : 'Peer rhythm'}</h2>
        <button className={'pill' + (moved ? ' on' : '')} onClick={() => setMoved(!moved)}>{ar ? 'اللي اتحرك بس' : 'Only what moved'}</button></div>
      <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>{ar ? 'آخر ١٤ يوم لكل منافس. الخلية الغامقة يعني أنشط من معتاده هو، مش من غيره.' : "Last 14 days per peer. A darker cell means busier than that peer's own usual, not busier than someone else."}</p>
      {list.length ? list.map((r) => { const mine = mineOf(r.id); const counts = windowCounts(mine, () => true, Date.now(), DAY, 13).slice(0, 14).reverse(); return (
        <div key={r.id} style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
          <div className="row2" style={{ alignItems: 'center', gap: 12 }}><b>{r.name}</b><Rhythm counts={counts} base={r.base} /></div>
          <p style={{ margin: '6px 0 2px' }} dir="auto">{story(r, mine, ar)}</p>
          {r.last && <div className="muted" style={{ fontSize: 12 }}><span dir="auto">{r.last.text.slice(0, 90)}{r.last.text.length > 90 ? '…' : ''}</span> · {r.last.source} · {ago(r.last.ts, lang)}{r.last.reach ? ` · ${fmt(r.last.reach)}` : ''}{safeUrl(r.last.url) && <> · <a href={safeUrl(r.last.url)} target="_blank" rel="noreferrer">{ar ? 'افتح' : 'Open'}</a></>}</div>}
        </div>) }) : <p className="muted">{ar ? 'مفيش منافس اتحرك عن معتاده.' : 'No peer moved away from its usual.'}</p>}
    </div>
  )
}
