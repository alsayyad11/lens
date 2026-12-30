import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { backend } from './backend'
import { useApp } from './store'
import { Field, Logo } from './ui'
import { planOf } from './plans'
import { SOURCES, type Source } from './types'

const Chips = ({ items, onRemove }: { items: string[]; onRemove: (s: string) => void }) => {
  const { t } = useApp()
  return <div>{items.map((i) => <span className="chip" key={i}><bdi>{i}</bdi><button type="button" className="chipx" aria-label={t('Delete') + ' ' + i} onClick={() => onRemove(i)}>×</button></span>)}</div>
}

export default function Setup() {
  const { t, wsId, profile, saveProfile, peers, theme } = useApp()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [handles, setHandles] = useState<string[]>(profile?.handles?.length ? profile.handles : [profile?.orgName || ''].filter(Boolean))
  const [topics, setTopics] = useState<string[]>(profile?.topics || [])
  const [draft, setDraft] = useState('')
  const [peerName, setPeerName] = useState('')
  const [links, setLinks] = useState<Partial<Record<Source, string>>>({})
    const [limit, setLimit] = useState(false)
  const withDraft = (list: string[]) => { const v = draft.trim(); return v && !list.includes(v) ? [...list, v] : list }
  const add = (list: string[], set: (l: string[]) => void) => { set(withDraft(list)); setDraft('') }
  /** Saves whatever is typed in the peer form. Returns false only when the plan has no room for it. */
  const addPeer = async () => {
    if (!wsId || !peerName.trim()) return true
    if (peers.length >= planOf(profile?.plan).peers) { setLimit(true); return false }
    await backend.add(wsId, 'peers', { name: peerName.trim(), links }); setPeerName(''); setLinks({}); return true
  }
  // what was typed but not added with the button is kept, not thrown away
  const finish = async () => {
    if (step === 2 && !(await addPeer())) return
    const names = step === 0 ? withDraft(handles) : handles
    await saveProfile({ ...(profile?.orgName ? {} : { orgName: names[0] || profile?.fullName || '' }), handles: names, topics: step === 1 ? withDraft(topics) : topics, setupDone: true }); nav('/overview')
  }
  const next = async () => {
    if (step === 0) { const l = withDraft(handles); setHandles(l); await saveProfile({ handles: l }) }
    if (step === 1) { const l = withDraft(topics); setTopics(l); await saveProfile({ topics: l }) }
    setStep(step + 1); setDraft('')
  }
  const titles = [t('Set up Name Lens'), t('Set up Field Lens'), t('Set up Peer Lens')]
  return (
    <div className="auth one"><main className="auth-main">
      <Logo light={theme === 'dark'} height={38} />
      <div className="authcard" style={{ maxWidth: 520 }}>
        <div className="setupstep"><span>{t('Step')} {step + 3} / 5</span><span>{[t('Name Lens'), t('Field Lens'), t('Peer Lens')][step]}</span></div>
        <div className="progress"><i style={{ width: (step + 3) * 20 + '%' }} /></div>
        {step === 0 && (<><h1>{titles[0]}</h1><p className="muted sub">{t('Names and handles LENS listens for')}</p>
          <Field label={t('Name or handle to track')}><div style={{ display: 'flex', gap: 8 }}><input aria-label={t('Name or handle to track')} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add(handles, setHandles)} placeholder="@handle, brand, product" /><button className="btn" onClick={() => add(handles, setHandles)}>{t('Add')}</button></div></Field>
          <Chips items={handles} onRemove={(s) => setHandles(handles.filter((h) => h !== s))} /></>)}
        {step === 1 && (<><h1>{titles[1]}</h1><p className="muted sub">{t('Topics, keywords and hashtags you follow')}</p>
          <Field label={t('Topics you follow')}><div style={{ display: 'flex', gap: 8 }}><input aria-label={t('Topics you follow')} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add(topics, setTopics)} placeholder="#specialtycoffee" /><button className="btn" onClick={() => add(topics, setTopics)}>{t('Add')}</button></div></Field>
          <Chips items={topics} onRemove={(s) => setTopics(topics.filter((h) => h !== s))} /></>)}
        {step === 2 && (<><h1>{titles[2]}</h1><p className="muted sub">{t('Add a peer')}</p>
          <Field label={t('Peer name')}><input value={peerName} onChange={(e) => setPeerName(e.target.value)} /></Field>
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>{SOURCES.filter((s) => s !== 'News').map((s) => <Field key={s} label={s}><input placeholder="https://" value={links[s] || ''} onChange={(e) => setLinks({ ...links, [s]: e.target.value })} /></Field>)}</div>
          <button className="btn ghost" disabled={!peerName.trim()} onClick={addPeer}>{t('Add this competitor')}</button>
          {limit && <p className="err" role="alert">{t('Your plan is at its rival limit.')}</p>}
          <div style={{ marginTop: 14 }}><Chips items={peers.map((p) => p.name)} onRemove={(n) => { const p = peers.find((x) => x.name === n); if (p) { backend.remove(wsId, 'peers', p.id); setLimit(false) } }} /></div></>)}
        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          {step > 0 && <button className="btn ghost" onClick={() => setStep(step - 1)}>{t('Back')}</button>}
          {step < 2 ? <button className="btn coral" onClick={next}>{t('Continue')}</button> : <button className="btn coral" onClick={finish}>{t('Finish setup')}</button>}
          {step < 2 && <button className="btn ghost" onClick={finish}>{t('Skip for now')}</button>}
        </div>
      </div></main></div>
  )
}
