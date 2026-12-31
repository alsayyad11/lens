import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Gauge, Heart, MessageSquareText, ShoppingBag, TrendingUp, Users } from 'lucide-react'
import { useApp } from './store'
import { minutesFor, moreTime, nothingFits, planDecision, type ActionKind } from './decision'
import { useToday } from './limits'
import { GoalPick, PlanNotes } from './PlanNotes'
import { can } from './plans'
import { emotionOf, healthScore, heatmap, intentOf, themes, EMOTIONS, EMOTION_LABEL } from './analyze'
import { topTags } from './nlp'
import { trackedNames } from './sample'
import { FollowUp } from './FollowUp'
import { NoFit } from './ui'
import { inRange, voice } from './Pages'

const LENS_OF: Record<ActionKind, [string, string]> = { reply: ['Name Lens', 'name'], amplify: ['Name Lens', 'name'], boost: ['Name Lens', 'name'], content: ['Field Lens', 'field'], watch: ['Peer Lens', 'peer'] }
const DAYS = { en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] }

/** The heart of LENS on the overview: the three lenses, the one plan operations research makes of them, then the signals around it. */
export default function Combined({ range }: { range: number }) {
  const { t, lang, profile, posts, peers, user } = useApp()
  const ar = lang === 'ar'
  const [{ minutes, budget }, setToday] = useToday(user?.uid || '')
  const plan = useMemo(() => planDecision(profile, posts, peers, { minutes, budget }, 40, Date.now(), ar), [profile, posts, peers, minutes, budget, ar])
  const me = profile?.orgName || t('You')
  const cur = inRange(posts, range)
  const name = cur.filter((p) => p.lens === 'name'), field = cur.filter((p) => p.lens === 'field')
  const rising = plan.forecasts.filter((f) => f.rising).sort((a, b) => b.growth - a.growth)[0]
  const tag = topTags(field.map((p) => p.text), 1, 1)[0]?.word
  const shares = voice(posts, peers, me, range)
  const mine = shares.find((x) => x.name === me)?.pct || 0
  const rival = shares.find((x) => x.name !== me)

  // the counts are on the cards above, so this one says what the talk is about
  const theme = themes(name, trackedNames(profile), 1)[0]
  const tone = !theme ? '' : theme.negShare > 0.5 ? (ar ? 'أغلبها انتقاد' : 'mostly criticism') : theme.negShare > 0.2 ? (ar ? 'بعضها انتقاد' : 'some criticism') : (ar ? 'انتقاد قليل' : 'little criticism')

  const lenses = [
    { to: '/name', icon: <MessageSquareText size={18} />, title: 'Name Lens', ask: 'What is said about me?', value: theme?.label || '—', unit: '', note: theme ? (ar ? `أكتر كلمة بتتكرر: في ${theme.count} إشارة، ${tone}` : `The word that comes up most: ${theme.count} mentions, ${tone}`) : t('No word is repeated enough yet.') },
    { to: '/field', icon: <TrendingUp size={18} />, title: 'Field Lens', ask: 'What is moving in my field?', value: rising ? rising.topic : tag || '—', unit: '', note: rising ? `${t('Rising')} +${Math.round((rising.growth - 1) * 100)}%` : `${field.length} ${t('Mentions')}` },
    { to: '/peer', icon: <Users size={18} />, title: 'Peer Lens', ask: 'What are my rivals doing?', value: peers.length ? mine + '%' : '—', unit: peers.length ? t('Share of voice') : '', note: rival && peers.length ? (ar ? `أقرب منافس: ${rival.name} (${rival.pct}%)` : `Closest rival: ${rival.name} (${rival.pct}%)`) : t('Add at least one peer to compare your share of voice.') },
  ]

  const health = healthScore(name)
  const leads = name.filter((p) => intentOf(p) === 'buying').length
  const feelings = EMOTIONS.map((e) => ({ e, n: name.filter((p) => emotionOf(p.text) === e).length })).sort((a, b) => b.n - a.n)[0]
  const grid = heatmap(name), peak = Math.max(0, ...grid.flat())
  const day = grid.findIndex((r) => r.includes(peak)), slot = day < 0 ? 0 : grid[day].indexOf(peak)
  const hh = (n: number) => String(n).padStart(2, '0') + ':00'
  const signals = [
    { to: '/insights', icon: <Gauge size={16} />, label: 'Reputation score', hint: 'Tone, complaints handled and urgent ones still open', value: health ? `${health.score}/100` : '—' },
    { to: '/name?type=buying', icon: <ShoppingBag size={16} />, label: 'Looking to buy', hint: 'Mentions asking for a price or a recommendation', value: String(leads) },
    { to: '/insights', icon: <Heart size={16} />, label: 'Strongest feeling', hint: 'Read from the words used about you', value: feelings?.n ? t(EMOTION_LABEL[feelings.e]) : '—' },
    { to: '/insights', icon: <Clock size={16} />, label: 'Busiest time', hint: 'When people post about you most', value: peak ? `${DAYS[lang][day]} ${hh(slot * 3)}–${hh(slot * 3 + 3)}` : '—' },
  ]

  const s = plan.selection, need = nothingFits(plan.candidates, { minutes, budget })
  // the list is short, so it first takes the best action of every lens in the plan, then fills up by value
  const first = s.chosen.filter((c, i) => s.chosen.findIndex((x) => LENS_OF[x.kind][1] === LENS_OF[c.kind][1]) === i)
  const top = [...first, ...s.chosen.filter((c) => !first.includes(c))].slice(0, 5)
  // a lens with nothing in the plan still shows its best idea and what it would take
  const left = plan.candidates.filter((c) => !s.chosen.some((x) => x.id === c.id)).sort((a, b) => b.value - a.value)
  const soon = s.chosen.length ? (moreTime(plan.candidates, { minutes, budget }, s)?.added || []).map((c) => c.id) : []
  const waitingIdeas = (['field', 'peer'] as const).filter((l) => !s.chosen.some((c) => LENS_OF[c.kind][1] === l)).flatMap((l) => left.find((c) => LENS_OF[c.kind][1] === l) || []).map((c) => ({ c, from: minutesFor(plan.candidates, { minutes, budget }, [c.id]) }))
    // the line under the plan already says what a little more time adds
    .filter(({ c }) => !soon.includes(c.id))
  const openPost = (id: string) => { const p = posts.find((x) => 'reply-' + x.id === id); if (p) dispatchEvent(new CustomEvent('lens-open-post', { detail: p })) }
  return (<div className="combo">
    <div className="lensrow">{lenses.map((l) => <Link key={l.to} to={l.to} className="card lenscard">
      <div className="lenstop"><i>{l.icon}</i><div><b>{t(l.title)}</b><small>{t(l.ask)}</small></div></div>
      <div className="lensval"><strong dir="auto">{l.value}</strong>{l.unit && <span>{l.unit}</span>}</div>
      <p dir="auto">{l.note}</p></Link>)}</div>

    {can.decision(profile?.plan) && <FollowUp minutes={minutes} setMinutes={(m) => setToday({ minutes: m })} />}

    <section className="card plancard">
      <header><div><h2>{t('Best plan for your limits')}</h2><p>{t('Operations research combines the three lenses and picks the actions worth the most inside your time and budget.')}</p></div>
        {can.decision(profile?.plan) && <div className="limitsrow">
          <label><span>{t('Time you have today')} <b>{minutes} {t('min')}</b></span><input type="range" min={10} max={240} step={5} value={minutes} onChange={(e) => setToday({ minutes: Number(e.target.value) })} /></label>
          <label><span>{t('Budget you can spend')} <b dir="ltr">${budget}</b></span><input type="range" min={0} max={500} step={10} value={budget} onChange={(e) => setToday({ budget: Number(e.target.value) })} /></label>
          <GoalPick />
        </div>}</header>
      {!can.decision(profile?.plan) ? <p className="muted"><Link to="/plans">{t('See plans')}</Link></p> : s.chosen.length ? <>
        <ol>{top.map((c) => <li key={c.id}>
          <span className={'lenschip ' + LENS_OF[c.kind][1]}>{t(LENS_OF[c.kind][0])}</span>
          <div><b dir="auto">{c.title}</b><small dir="auto">{c.why}</small></div>
          <span className="cost">{c.minutes} {t('min')}{c.cost ? <> · <bdi>${c.cost}</bdi></> : null}</span>
          {c.kind === 'reply' ? <button className="btn ghost small" onClick={() => openPost(c.id)}>{t('Draft a reply')}</button> : <Link className="btn ghost small" to={'/' + LENS_OF[c.kind][1]}>{t('Open')}</Link>}
        </li>)}</ol>
        {waitingIdeas.length > 0 && <div className="outside"><h3>{t('Did not fit today')}</h3>{waitingIdeas.map(({ c, from }) => <div key={c.id}>
          <span className={'lenschip ' + LENS_OF[c.kind][1]}>{t(LENS_OF[c.kind][0])}</span><b dir="auto">{c.title}</b>
          {from && <button className="btn ghost small" onClick={() => setToday({ minutes: from })}>{ar ? `زوّد الوقت ${from - minutes} دقيقة` : `Add ${from - minutes} min`}</button>}</div>)}</div>}
        <PlanNotes plan={plan} limits={{ minutes, budget }} setMinutes={(m) => setToday({ minutes: m })} />
        <footer><span>{ar ? `ظاهر ${top.length} من ${s.chosen.length} إجراءات · ${s.minutes} من ${minutes} دقيقة · $${s.cost} من $${budget}` : `${top.length} of ${s.chosen.length} actions shown · ${s.minutes} of ${minutes} min · $${s.cost} of $${budget}`}</span>
          <Link to="/decision">{t('See the full decision plan')}</Link></footer>
      </> : need ? <NoFit need={need} minutes={minutes} budget={budget} onFit={(m, b) => setToday({ minutes: m, budget: b })} />
        : <p className="muted">{t('Not enough data yet. Collect posts and the next steps will show up here.')}</p>}
    </section>

    <div className="signals">{signals.map((x) => <Link key={x.label} to={x.to} className="card signal"><i>{x.icon}</i><div><span>{t(x.label)}</span><b dir="auto">{x.value}</b><small>{t(x.hint)}</small></div></Link>)}</div>
  </div>)
}
