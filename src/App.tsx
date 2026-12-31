import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { backend } from './backend'
import { firebaseConfigured } from './firebase'
import { supabaseConfigured } from './supabase'
import { useApp } from './store'
import { SignIn, SignUp, Reset, Verify } from './Auth'
import Setup from './Setup'
import { Alerts, FieldLens, NameLens, Overview, PeerLens, Reports } from './Pages'
import { AutoCollect, MentionHost, SettingsPage } from './Pages2'
import { PlansPage } from './Pages3'
import AskWidget, { OpenAsk } from './AskWidget'
import Notifications from './Notifications'
import Decision from './Decision'
import Insights from './Insights'
import { Changed } from './Changed'
/** Internal for now: the What changed page is off for users unless the build sets VITE_SHOW_CHANGED=1. */
const SHOW_CHANGED = import.meta.env.VITE_SHOW_CHANGED === '1'
import { ensureFreshDemo, loadSampleInto } from './demo'
import { DEMO_EMAIL } from './sample'
import { ICONS, Logo } from './ui'
import { Privacy, Terms } from './Legal'
import { CommandMenu, Toasts } from './kit'

function Layout() {
  const { t, profile, user, wsId, allPosts, view, setView, mineIds, theme } = useApp()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => { setOpen(false) }, [loc.pathname])
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : '' ; return () => { document.body.style.overflow = '' } }, [open])
  useEffect(() => { if (wsId && profile) ensureFreshDemo(wsId, profile) }, [wsId, profile])
  const items: [string, string, string][] = [['/overview', 'Overview', 'overview'], ['/shifts', 'What changed', 'changed'], ['/name', 'Name Lens', 'name'], ['/field', 'Field Lens', 'field'], ['/peer', 'Peer Lens', 'peer'], ['/insights', 'Insights', 'insights'], ['/alerts', 'Alerts', 'alerts'], ['/reports', 'Reports', 'reports'], ['/decision', 'Decision', 'decision'], ['/ask', 'Ask LENS', 'ask']]
  .filter(([to]) => SHOW_CHANGED || to !== '/shifts') as [string, string, string][]
  const ini = (s?: string) => (s || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <>
    <div className="shell">
      <aside className={'side' + (open ? ' open' : '')}><div className="sidetop"><NavLink to="/overview" className="logolink" aria-label={t('Overview')} onClick={() => { setOpen(false); scrollTo({ top: 0 }) }}><Logo light height={32} /></NavLink><button className="burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}><i /><i /><i /></button></div>
        <div className="sidepanel">
        <button className="cmdbtn" onClick={() => dispatchEvent(new Event('lens:cmdk'))}><span>{t('Search pages')}</span><kbd>Ctrl K</kbd></button>
        <div className="ws"><div className="av">{ini(profile?.orgName)[0]}</div><div><b>{profile?.orgName}</b><small>{t(profile?.accountType === 'company' ? 'Company workspace' : 'Personal workspace')}</small></div></div>
        {items.filter(([to]) => to === '/overview').map(([to, label, ic]) => <NavLink key={to} to={to} end className={({ isActive }) => 'nav' + (isActive ? ' active' : '')}>{ICONS[ic]}{t(label)}</NavLink>)}
        <div className="navgrp">{t('Listen')}</div>
        {items.filter(([to]) => ['/name', '/field', '/peer', '/insights'].includes(to)).map(([to, label, ic]) => <NavLink key={to} to={to} className={({ isActive }) => 'nav' + (isActive ? ' active' : '')}>{ICONS[ic]}{t(label)}</NavLink>)}
        <div className="navgrp">{t('Act')}</div>
        {items.filter(([to]) => ['/shifts', '/alerts', '/decision', '/reports'].includes(to)).map(([to, label, ic]) => <NavLink key={to} to={to} className={({ isActive }) => 'nav' + (isActive ? ' active' : '')}>{ICONS[ic]}{t(label)}</NavLink>)}
        <div className="sp" />
         <NavLink to="/plans" className={({ isActive }) => 'nav' + (isActive ? ' active' : '')}>{ICONS.plans}{t('Plans')}</NavLink>
        <NavLink to="/settings" className={({ isActive }) => 'nav' + (isActive ? ' active' : '')}>{ICONS.settings}{t('Settings')}</NavLink>
        <NavLink to="/settings" className="me"><div className="av">{ini(profile?.fullName)}</div><div style={{ flex: 1, minWidth: 0 }}><b>{profile?.fullName}</b><small>{user?.email}</small></div></NavLink>
        </div>
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} />
      <nav style={{ display: 'contents' }} aria-label={t('Skip to content')}><a className="skip" href="#content">{t('Skip to content')}</a></nav>
      <main className="main" id="content">
        <div className="topbar noprint">
          <div className="crumb"><span>{t(items.find(([to]) => to === loc.pathname)?.[1] || (loc.pathname === '/settings' ? 'Settings' : loc.pathname === '/plans' ? 'Plans' : 'Overview'))}</span></div>
          <Notifications key={wsId} />
        </div>
        {user?.email === DEMO_EMAIL && <div className="banner noprint">{t('Demo workspace: every post, name and number here is sample data written for the demo.')} <button className="btn small" style={{ marginInlineStart: 10 }} onClick={() => backend.signOut()}>{t('Exit demo')}</button></div>}
        {view === 'demo' && user?.email !== DEMO_EMAIL && <div className="banner demo noprint" role="status"><span><b>{t('Demo data')}.</b> {t('These posts are made up to show how LENS works.')}{mineIds.length > 0 && <> {t('Your own mentions are kept apart')}: {mineIds.length}.</>}</span><button className="btn small" onClick={() => setView('mine')}>{t('Exit demo')}</button></div>}
        {!firebaseConfigured && !supabaseConfigured && user?.email !== DEMO_EMAIL && <div className="banner noprint">Demo mode: data is stored in this browser only. Add the Firebase keys to .env to use the cloud. <button className="btn small" style={{ marginInlineStart: 10 }} onClick={async () => { if (confirm(t('Replace this workspace with the sample data of Ahmed El Sayyad?'))) { await loadSampleInto(wsId, allPosts.map((p) => p.id)); location.hash = '#/' } }}>{t('Load the sample workspace')}</button></div>}
        <Routes><Route path="/" element={<Navigate to="/overview" replace />} />{['/login', '/signin', '/signup', '/reset', '/setup', '/verify'].map((p) => <Route key={p} path={p} element={<Navigate to="/overview" replace />} />)}<Route path="/overview" element={<Overview />} /><Route path="/insights" element={<Insights />} /><Route path="/shifts" element={SHOW_CHANGED ? <Changed /> : <Navigate to="/overview" replace />} /><Route path="/changed" element={<Navigate to="/shifts" replace />} /><Route path="/name" element={<NameLens />} /><Route path="/field" element={<FieldLens />} /><Route path="/peer" element={<PeerLens />} /><Route path="/alerts" element={<Alerts />} /><Route path="/reports" element={<Reports />} /><Route path="/decision" element={<Decision />} /><Route path="/ask" element={<OpenAsk />} /><Route path="/plans" element={<PlansPage />} /><Route path="/settings" element={<SettingsPage />} /><Route path="/privacy" element={<Privacy />} /><Route path="/terms" element={<Terms />} /><Route path="*" element={<NotFound />} /></Routes>
      </main>
      <MentionHost />
      <AskWidget key={wsId} />
      <AutoCollect />
    </div>
      <Toasts dark={theme === 'dark'} />
      <CommandMenu placeholder={t('Search pages')} empty={t('No results')} dests={items.map(([to, label]) => ({ to, label: t(label), group: ['/name', '/field', '/peer', '/insights'].includes(to) ? t('Listen') : to === '/overview' ? 'LENS' : ['/plans', '/settings'].includes(to) ? t('Account') : t('Act') }))} />
    </>
  )
}

export default function App() {
  const { user, ready, lost, profile } = useApp()
  if (!ready) return <div className="boot"><Logo mark light={false} height={56} /></div>
  if (!user) return <Routes><Route path="/login" element={<SignIn />} /><Route path="/signin" element={<Navigate to="/login" replace />} /><Route path="/signup" element={<SignUp />} /><Route path="/reset" element={<Reset />} /><Route path="/privacy" element={<Privacy />} /><Route path="/terms" element={<Terms />} /><Route path="*" element={<Navigate to="/login" replace />} /></Routes>
  if (backend.mode === 'firebase' && !user.emailVerified) return <Verify />
  if (!profile) return lost ? <NoAnswer /> : <div className="boot"><Logo mark light={false} height={56} /></div>
  if (!profile.setupDone) return <Routes><Route path="/setup" element={<Setup />} /><Route path="*" element={<Navigate to="/setup" />} /></Routes>
  return <Layout />
}

/** The account could not be read. Nothing is created or changed until it can be. */
function NoAnswer() {
  const { t } = useApp()
  return <div className="nf" role="alert"><Logo mark light={false} height={48} /><h1 style={{ fontSize: 24, lineHeight: 1.25 }}>{t('LENS could not load your workspace')}</h1><p>{t('Nothing is lost. Check your connection and try again.')}</p><button className="btn coral" onClick={() => location.reload()}>{t('Try again')}</button></div>
}

function NotFound() {
  const { t } = useApp()
  return <div className="nf"><Logo mark light={false} height={48} /><h1>404</h1><p>{t('This page does not exist. Go back to the overview to keep listening.')}</p><NavLink className="btn coral" to="/overview">{t('Back to overview')}</NavLink></div>
}
