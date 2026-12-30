import { useEffect, useState } from 'react'
import { useApp } from './store'
import { backend } from './backend'
import { Field } from './ui'
import { supabaseUrl } from './supabase'

const EMPTY = { telegramToken: '', telegramChat: '', slackUrl: '', webhookUrl: '' }

/** Settings for what the server collector sends out, and the App Store reviews it reads. */
export default function Connect() {
  const { t, wsId, sources } = useApp()
  const [f, setF] = useState(EMPTY), [apps, setApps] = useState((sources.reviews?.apps || []).join(', ')), [key, setKey] = useState(''), [saved, setSaved] = useState(false)
  const serverOn = Date.now() - (sources.server || 0) < 3 * 3600000
  useEffect(() => { backend.getPrivate(wsId, 'notify').then((d) => d && setF({ ...EMPTY, ...d })); backend.getPrivate(wsId, 'api').then((d) => setKey(d?.key || '')) }, [wsId])
  const save = async () => {
    const list = apps.split(',').map((x) => x.trim()).filter(Boolean)
    await backend.setPrivate(wsId, 'notify', f)
    await backend.setPrivate(wsId, 'sources', { reviews: { enabled: list.length > 0, apps: list } })
    setSaved(true); setTimeout(() => setSaved(false), 1800)
  }
  const newKey = async () => {
    const k = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('')
    await backend.setPrivate(wsId, 'api', { key: k }); setKey(k)
  }
  const input = (k: keyof typeof EMPTY, label: string, secret = false) => <Field label={t(label)}><input dir="ltr" aria-label={t(label)} type={secret ? 'password' : 'text'} autoComplete="off" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.trim() })} /></Field>
  // nothing to fill in until something can actually send these
  if (!serverOn) return <div className="grid g2">{[['Alerts', 'A message when a new urgent or negative mention of you is found.'], ['App Store reviews', 'Reviews of your apps, read by the server collector.'], ['API', 'Read your mentions from other tools. Anyone with the key can read them.']].map(([title, text]) => <div className="card" key={title}><div className="head" style={{ marginBottom: 6 }}><h2>{t(title)}</h2><span className="tag warn">{t('Soon')}</span></div><p className="muted">{t(text)}</p></div>)}</div>
  return (<>
    <div className="grid g2">
      <div className="card"><h2 style={{ marginBottom: 8 }}>{t('Alerts')}</h2>
        <p className="muted" style={{ marginBottom: 12 }}>{t('A message when a new urgent or negative mention of you is found.')}</p>
        {input('telegramToken', 'Telegram bot token', true)}{input('telegramChat', 'Telegram chat id')}{input('slackUrl', 'Slack webhook address', true)}{input('webhookUrl', 'Your webhook address (all new mentions)')}
      </div>
      <div className="card"><h2 style={{ marginBottom: 8 }}>{t('App Store reviews')}</h2>
        <Field label={t('App ids, separated by commas (for example eg/123456789)')}><input dir="ltr" aria-label={t('App ids, separated by commas (for example eg/123456789)')} value={apps} onChange={(e) => setApps(e.target.value)} /></Field>
        <h2 style={{ margin: '18px 0 8px' }}>{t('API')}</h2>
        <p className="muted" style={{ marginBottom: 12 }}>{t('Read your mentions from other tools. Anyone with the key can read them.')}</p>
        {key && <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: 12 }}>{`curl -H "x-api-key: ${key}" "${supabaseUrl || 'https://YOUR_PROJECT.supabase.co'}/functions/v1/collect?ws=${wsId}"`}</pre>}
        <button className="btn ghost" onClick={newKey}>{t(key ? 'Replace the key' : 'Create a key')}</button>
      </div>
    </div>
    <div className="formfoot"><button className="btn coral" onClick={save}>{saved ? t('Saved') : t('Save')}</button></div>
  </>)
}
