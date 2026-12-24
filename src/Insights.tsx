import { useState } from 'react'
import { useApp } from './store'
import { emotionOf, healthScore, heatmap, influencers, intentOf, langOf, lastDays, themes, EMOTIONS, EMOTION_LABEL, INTENTS, INTENT_LABEL } from './analyze'
import { Empty, Meter, PostList, sentimentStats } from './ui'
import { fmt } from './nlp'
import { Head } from './Pages'
import type { Post } from './types'

const DAYS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] }
const share = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)

export default function Insights() {
  const { t, lang, profile, posts, peers } = useApp()
  const [r, setR] = useState<7 | 30 | 90>(30)
  const [pick, setPick] = useState<{ title: string; test: (p: Post) => boolean } | null>(null)
  const all = lastDays(posts, r), mine = all.filter((p) => p.lens === 'name')
  const health = healthScore(mine)
  const grid = heatmap(mine), peak = Math.max(0, ...grid.flat())
  let best = ''
  grid.forEach((row, d) => row.forEach((n, h) => { if (n === peak && peak && !best) best = `${DAYS[lang][d]} ${String(h * 3).padStart(2, '0')}:00–${String(h * 3 + 3).padStart(2, '0')}:00` }))
  const words = themes(mine, [profile?.orgName || '', ...(profile?.handles || [])])
  const voices = influencers(all.filter((p) => p.lens !== 'peer'), 8)
  const rows = [{ name: profile?.orgName || t('You'), ps: mine }, ...peers.map((x) => ({ name: x.name, ps: all.filter((p) => p.peerId === x.id) }))]
  const total = rows.reduce((a, x) => a + x.ps.length, 0)
  const emo = mine.map((p) => emotionOf(p.text))
  const show = (title: string, test: (p: Post) => boolean) => setPick({ title, test })
  const bar = (label: string, n: number, color: string, test: (p: Post) => boolean) => <button key={label} className="barbtn" onClick={() => show(label, test)}><Meter label={`${label} · ${n}`} value={share(n, mine.length)} color={color} /></button>

  return (<>
    <Head eyebrow={t('Why people say what they say').toUpperCase()} title={t('Insights')}>{([7, 30, 90] as const).map((x) => <button key={x} className={'pill' + (r === x ? ' on' : '')} onClick={() => { setR(x); setPick(null) }}>{t(x === 7 ? '7 days' : x === 30 ? '30 days' : '90 days')}</button>)}</Head>
    {!mine.length ? <div className="card"><Empty /></div> : <>
      <div className="grid g2" style={{ marginBottom: 18 }}>
        <div className="card"><h2>{t('Reputation score')}</h2>
          {health ? <>
            <p className="score" style={{ color: health.score >= 70 ? 'var(--ok)' : health.score >= 45 ? 'var(--warn)' : 'var(--err)' }}>{health.score}<small> / 100</small></p>
            <Meter label={t('Positive against negative')} value={Math.round(health.positiveShare * 100)} color="var(--pos)" />
            <Meter label={t('Complaints handled')} value={Math.round(health.answered * 100)} color="var(--accent)" />
            <p className="muted">{t('Urgent still open')}: <b>{health.openUrgent}</b></p>
            <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>{t('60 points for tone, 25 for handled complaints, 15 for no open urgent mentions. Handle complaints to raise it.')}</p>
          </> : <p className="muted">{t('At least 5 mentions are needed for a score.')}</p>}</div>
        <div className="card"><h2>{t('What people want')}</h2>
          {INTENTS.map((i) => bar(t(INTENT_LABEL[i]), mine.filter((p) => intentOf(p) === i).length, i === 'complaint' ? 'var(--neg)' : i === 'praise' ? 'var(--pos)' : 'var(--accent)', (p) => intentOf(p) === i))}</div>
      </div>
      <div className="grid g2" style={{ marginBottom: 18 }}>
        <div className="card"><h2>{t('How people feel')}</h2>
          {EMOTIONS.map((e) => bar(t(EMOTION_LABEL[e]), emo.filter((x) => x === e).length, e === 'joy' || e === 'gratitude' ? 'var(--pos)' : 'var(--neg)', (p) => emotionOf(p.text) === e))}
          <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>{t('Read from words in the post. Sarcasm can be missed.')}</p></div>
        <div className="card"><h2>{t('Themes')}</h2>
          {words.length ? <div>{words.map((w) => <button key={w.word} className="chip theme" style={{ borderInlineStartColor: w.negShare > 0.5 ? 'var(--neg)' : w.negShare > 0.2 ? 'var(--warn)' : 'var(--pos)' }} onClick={() => show(w.word, (p) => p.text.toLowerCase().includes(w.word))}>{w.word} · {w.count}</button>)}</div> : <p className="muted">{t('No word is repeated enough yet.')}</p>}
          <p className="muted" style={{ fontSize: 12 }}>{t('The colour shows how often the word comes with criticism.')}</p>
          <h2 style={{ margin: '18px 0 10px' }}>{t('Language')}</h2>
          {(['ar', 'en'] as const).map((l) => bar(l === 'ar' ? 'العربية' : 'English', mine.filter((p) => langOf(p.text) === l).length, 'var(--s2)', (p) => langOf(p.text) === l))}</div>
      </div>
      {pick && <div className="card" style={{ marginBottom: 18 }}><div className="head"><h2>{pick.title}</h2><button className="btn ghost small" onClick={() => setPick(null)}>{t('Close')}</button></div><PostList key={pick.title} posts={mine.filter(pick.test)} limit={5} /></div>}
      <div className="card" style={{ marginBottom: 18 }}><h2>{t('When people talk about you')}</h2>
        {best && <p className="muted" style={{ marginBottom: 10 }}>{t('Busiest time')}: <b>{best}</b></p>}
        <div className="tablewrap"><table className="heat"><thead><tr><th />{Array.from({ length: 8 }, (_, h) => <th key={h}>{String(h * 3).padStart(2, '0')}</th>)}</tr></thead>
          <tbody>{grid.map((row, d) => <tr key={d}><th>{DAYS[lang][d]}</th>{row.map((n, h) => <td key={h} title={`${n}`} style={{ background: n ? `color-mix(in srgb, var(--accent) ${20 + Math.round((n / peak) * 80)}%, transparent)` : 'var(--surface-2)' }}><span className="sr">{n}</span></td>)}</tr>)}</tbody></table></div></div>
      <div className="grid g2">
        <div className="card"><h2>{t('Who shapes the talk')}</h2><div className="tablewrap"><table><thead><tr><th>{t('Author')}</th><th>{t('Influence')}</th><th>{t('Posts')}</th><th>{t('Reach')}</th><th>{t('Tone')}</th></tr></thead>
          <tbody>{voices.map((v) => <tr key={v.author + v.source}><td><b>{v.author}</b><div className="muted" style={{ fontSize: 12 }}>{v.source}</div></td><td>{v.score}</td><td>{v.count}</td><td>{fmt(v.reach)}</td><td><span className={'tag ' + (v.negative > v.positive ? 'negative' : v.positive > v.negative ? 'positive' : 'neutral')}>{t(v.negative > v.positive ? 'Negative' : v.positive > v.negative ? 'Positive' : 'Neutral')}</span></td></tr>)}</tbody></table></div></div>
        <div className="card"><h2>{t('You against your peers')}</h2>
          {!peers.length ? <p className="muted">{t('Add at least one peer to compare your share of voice.')}</p> : <div className="tablewrap"><table><thead><tr><th>{t('Name')}</th><th>{t('Share of voice')}</th><th>{t('Mentions')}</th><th>{t('Positive')}</th><th>{t('Negative')}</th><th>{t('Reach')}</th></tr></thead>
            <tbody>{rows.map((x) => { const s = sentimentStats(x.ps); return <tr key={x.name}><td><b>{x.name}</b></td><td>{share(x.ps.length, total)}%</td><td>{s.total}</td><td>{s.pos}%</td><td>{s.neg}%</td><td>{fmt(s.reach)}</td></tr> })}</tbody></table></div>}</div>
      </div>
    </>}
  </>)
}
