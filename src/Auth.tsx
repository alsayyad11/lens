import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { backend } from './backend'
import { useApp } from './store'
import { ARABIC_UI, HOME } from './flags'
import { Field, Logo, PasswordInput } from './ui'
import { openDemo } from './demo'
import type { AccountType } from './types'

const EMAIL = /^\S+@\S+\.\S+$/
const msg = (e: any, t: (s: string) => string) => e?.code === 'auth/confirm-email' ? t('Check your email to confirm your account, then sign in.') : e?.code === 'auth/email-already-in-use' ? t('This email already has an account.') : e?.code === 'auth/weak-password' ? t('Password must be at least 6 characters.') : e?.code === 'auth/invalid-email' ? t('Enter a valid email, like name@company.com.') : t('Something went wrong. Check your connection and try again.')
/** After a failed submit, move to the first field that needs attention. */
const focusInvalid = () => setTimeout(() => document.querySelector<HTMLElement>('.authcard [aria-invalid="true"]')?.focus())

const Shell = ({ children, step }: { children: React.ReactNode; step?: number }) => {
  const { t, theme, lang, setLang } = useApp()
  return (
  <div className="auth one"><main className="auth-main">
    <div className="authtop"><a href={HOME} aria-label="LENS"><Logo light={theme === 'dark'} height={38} /></a>{ARABIC_UI && <button type="button" className="btn ghost small" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button>}</div>
    <div className="authcard">{step !== undefined && <><div className="setupstep"><span>{t('Step')} {step} / 5</span></div><div className="progress"><i style={{ width: step * 20 + '%' }} /></div></>}{children}</div></main></div>
  )
}

export function SignUp() {
  const { t, lang } = useApp()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [type, setType] = useState<AccountType | null>(null)
  const [f, setF] = useState({ fullName: '', orgName: '', role: '', email: '', pw: '' })
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: string) => { setF((o) => ({ ...o, [k]: v })); setErr((e) => (e[k] || e.form ? { ...e, [k]: '', form: '' } : e)) }

  const submit = async () => {
    if (!type || busy) return
    const e: Record<string, string> = {}
    if (!f.fullName.trim()) e.fullName = t('Enter your full name.')
    if (!f.orgName.trim()) e.orgName = t(type === 'company' ? 'Enter your company name.' : 'Enter your public name.')
    if (!EMAIL.test(f.email.trim())) e.email = t('Enter a valid email, like name@company.com.')
    if (f.pw.length < 6) e.pw = t('Password must be at least 6 characters.')
    setErr(e); if (Object.keys(e).length) return focusInvalid()
    setBusy(true)
    try {
      // saved before sign-up so the signed-in listener can write it as soon as auth lands
      localStorage.setItem('lens-pending-profile', JSON.stringify({ accountType: type, fullName: f.fullName.trim(), orgName: f.orgName.trim(), role: f.role.trim(), handles: [f.orgName.trim()], topics: [], setupDone: false, lang, email: f.email.trim() }))
      await backend.signUp(f.email.trim(), f.pw)
      nav('/setup')
    } catch (x: any) { if (x?.code !== 'auth/confirm-email') localStorage.removeItem('lens-pending-profile'); setErr({ form: msg(x, t) }) } finally { setBusy(false) }
  }
  const types: [AccountType, string, string, string][] = [
    ['company', 'Company or team', 'A company', 'Brands, agencies and teams that protect a reputation and outpace a market.'],
    ['individual', 'Individual', 'Just me', 'Creators, executives, public figures and freelancers who are their own brand.'],
  ]
  return (
    <Shell step={step + 1}>
      <div className="topline"><span>{t('Already with us?')}&nbsp;<Link to="/login">{t('Sign in')}</Link></span></div>
      {step === 0 ? (<form noValidate onSubmit={(e) => { e.preventDefault(); if (!type) { setErr({ type: t('Choose who LENS is watching for.') }); return } setErr({}); setStep(1) }}>
        <h1>{t('Who is LENS watching for?')}</h1><p className="muted" style={{ marginTop: 8 }}>{t('This choice is permanent. The account type cannot be changed after sign-up.')}</p>
        <div className="types" role="group" aria-label={t('Who is LENS watching for?')}>
          {types.map(([id, eyebrow, title, text]) => <button type="button" key={id} className={'type' + (type === id ? ' on' : '')} aria-pressed={type === id} onClick={() => { setType(id); setErr({}) }}><span className="eyebrow">{t(eyebrow)}</span><h2>{t(title)}</h2><p>{t(text)}</p></button>)}
        </div>
        {err.type && <div className="err" role="alert">{err.type}</div>}
        <div><button type="submit" className="btn coral">{t('Continue')}</button></div>
      </form>) : (<form noValidate onSubmit={(e) => { e.preventDefault(); submit() }}>
        <h1>{t('Your details')}</h1><div style={{ height: 20 }} />
        <Field label={t('Full name')} error={err.fullName}><input name="name" autoComplete="name" value={f.fullName} onChange={(e) => set('fullName', e.target.value)} /></Field>
        <Field label={type === 'company' ? t('Company name') : t('Your public name')} error={err.orgName}><input name="organization" autoComplete={type === 'company' ? 'organization' : 'nickname'} value={f.orgName} onChange={(e) => set('orgName', e.target.value)} /></Field>
        {type === 'company' && <Field label={<>{t('Your role')} <span className="muted">{t('(optional)')}</span></>}><input autoComplete="organization-title" value={f.role} onChange={(e) => set('role', e.target.value)} /></Field>}
        <Field label={t('Email')} error={err.email}><input type="email" autoComplete="email" dir="ltr" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label={t('Password')} error={err.pw} hint={<span className={f.pw.length >= 6 ? 'met' : ''}>{f.pw.length >= 6 ? '✓ ' : ''}{t('At least 6 characters')}</span>}><PasswordInput autoComplete="new-password" dir="ltr" value={f.pw} onChange={(e) => set('pw', e.target.value)} /></Field>
        {err.form && <div className="err" role="alert">{err.form}</div>}
        <p className="muted consent">{t('By creating an account you agree to the')} <Link to="/terms">{t('Terms')}</Link> {t('and')} <Link to="/privacy">{t('Privacy Policy')}</Link>.</p>
        <div style={{ display: 'flex', gap: 10 }}><button type="button" className="btn ghost" onClick={() => { setStep(0); setErr({}) }}>{t('Back')}</button><button type="submit" className="btn coral" disabled={busy}>{busy ? '…' : t('Create account')}</button></div>
      </form>)}
    </Shell>
  )
}

export function SignIn() {
  const { t } = useApp()
  const nav = useNavigate()
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const [bad, setBad] = useState<{ email?: string; pw?: string }>({})
  const go = async () => {
    const e = { email: EMAIL.test(email.trim()) ? undefined : t('Enter a valid email, like name@company.com.'), pw: pw ? undefined : t('Enter your password.') }
    setBad(e); setErr(''); if (e.email || e.pw) return focusInvalid()
    setBusy(true); try { await backend.signIn(email.trim(), pw); nav('/overview') } catch { setErr(t('Wrong email or password. Try again.')) } finally { setBusy(false) } }
  return (
    <Shell>
            <h1>{t('Welcome back')}</h1><p className="muted sub">{t('Log in to your LENS workspace.')}</p>
      <form onSubmit={(e) => { e.preventDefault(); go() }} noValidate>
        <Field label={t('Email')} error={bad.email}><input type="email" autoComplete="email" dir="ltr" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t('Password')} error={bad.pw}><PasswordInput autoComplete="current-password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <div className="forgot"><Link to="/reset">{t('Forgot password?')}</Link></div>
        {err && <div className="autherr" role="alert">{err}</div>}
        <button type="submit" className="btn coral wide" disabled={busy}>{busy ? '…' : t('Log in')}</button>
      </form>
      <div className={'noacct' + (err ? ' hot' : '')}>{err ? t("You don't have an account yet?") : t("Don't have an account?")} <Link to="/signup">{t("Let's create one")}</Link></div>
      <p className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 10 }}><Link to="/terms">{t('Terms')}</Link> · <Link to="/privacy">{t('Privacy')}</Link></p>
      {backend.mode === 'local' && <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--line)' }}><p className="muted" style={{ marginBottom: 10 }}>{t('Just looking? Open a workspace that is already filled with sample data.')}</p><button className="btn ghost" disabled={busy} onClick={async () => { setBusy(true); try { await openDemo(); nav('/overview') } finally { setBusy(false) } }}>{t('Open the demo workspace')} →</button></div>}
    </Shell>
  )
}

export function Reset() {
  const { t } = useApp()
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false), [bad, setBad] = useState(''), [fail, setFail] = useState(''), [busy, setBusy] = useState(false)
  const go = async () => {
    setSent(false); setFail('')
    if (!EMAIL.test(email.trim())) { setBad(t('Enter a valid email, like name@company.com.')); return focusInvalid() }
    setBad(''); setBusy(true)
    try { await backend.resetPassword(email.trim()); setSent(true) }
    // an unknown address looks the same as a known one, so accounts cannot be probed
    catch (e: any) { if (e?.code === 'auth/user-not-found') setSent(true); else setFail(t('Could not send the link. Check your connection and try again.')) }
    finally { setBusy(false) }
  }
  return (
    <Shell>
      <h1>{t('Reset password')}</h1><div style={{ height: 20 }} />
      <form noValidate onSubmit={(e) => { e.preventDefault(); go() }}>
        <Field label={t('Email')} error={bad}><input type="email" required autoComplete="email" dir="ltr" value={email} onChange={(e) => { setEmail(e.target.value); setBad('') }} /></Field>
        {sent && <p className="ok" role="status" style={{ marginBottom: 12 }}>{t('We sent a reset link if this email has an account.')}</p>}
        {fail && <div className="err" role="alert">{fail}</div>}
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}><button type="submit" className="btn coral" disabled={busy}>{busy ? '…' : t('Send reset link')}</button><Link to="/login">{t('Back to sign in')}</Link></div>
      </form>
    </Shell>
  )
}

export function Verify() {
  const { t, user, setUser } = useApp()
  const [msg, setMsg] = useState(''), [wait, setWait] = useState(0)
  useEffect(() => { if (!wait) return; const id = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(id) }, [wait])
  return (
    <Shell>
      <h1>{t('Verify your email')}</h1>
      <p className="muted" style={{ margin: '10px 0 22px', maxWidth: 460 }}>{t('We sent a verification link to')} <b dir="ltr">{user?.email}</b>. {t('Open it, then come back and continue.')}</p>
      {msg && <p className="ok" role="status" style={{ marginBottom: 12 }}>{msg}</p>}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn coral" onClick={async () => { const u = await backend.refreshUser(); if (u?.emailVerified) setUser(u); else setMsg(t('Not verified yet. Check your inbox and spam folder.')) }}>{t('I verified, continue')}</button>
        <button className="btn ghost" disabled={wait > 0} onClick={async () => { try { await backend.sendVerification(); setMsg(t('Verification email sent again.')); setWait(30) } catch { setMsg(t('Something went wrong. Check your connection and try again.')) } }}>{t('Resend email')}{wait > 0 ? ` (${wait})` : ''}</button>
        <button className="linkbtn" onClick={() => backend.signOut()}>{t('Sign out')}</button>
      </div>
    </Shell>
  )
}
