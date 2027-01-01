import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { backend, readOnce, type AuthUser } from './backend'
import { AR } from './i18n'
import { isMuted } from './analyze'
import { EMPTY_AI, EMPTY_SOURCES, type AiSettings, type AlertRule, type Member, type OwnPage, type Peer, type Post, type Profile, type Role, type SourcesConfig } from './types'
import { ARABIC_UI, DARK_MODE } from './flags'
import { DEMO_EMAIL, isDemoPost, isSampleWorkspace, viewOf, type View } from './sample'

interface Ctx {
  /** `posts` is what the screens show: the person's own mentions, or the demo ones, never both. `allPosts` is everything stored. */
  user: AuthUser | null; ready: boolean; /** the account could not be read */ lost: boolean; profile: Profile | null; posts: Post[]; allPosts: Post[]; peers: Peer[]; alerts: AlertRule[]; members: Member[]; pages: OwnPage[]
  sources: SourcesConfig; sourcesReady: boolean; ai: AiSettings; wsId: string; role: Role; canWrite: boolean; canAdmin: boolean; myName: string
  lang: 'en' | 'ar'; setLang: (l: 'en' | 'ar') => void; theme: 'light' | 'dark'; setTheme: (t: 'light' | 'dark') => void; t: (s: string) => string
  view: View; setView: (v: View) => void; demoIds: string[]; mineIds: string[]
  saveProfile: (p: Partial<Profile>) => Promise<void>; setUser: (u: AuthUser | null) => void
}
const C = createContext<Ctx>(null as any)
const viewKey = (ws: string) => 'lens-view:' + ws
const savedView = (ws: string): View | null => { try { const v = localStorage.getItem(viewKey(ws)); return v === 'mine' || v === 'demo' ? v : null } catch { return null } }
export const useApp = () => useContext(C)

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false), [lost, setLost] = useState(false)
  const [wsId, setWsId] = useState(''), [role, setRole] = useState<Role>('owner'), [myName, setMyName] = useState('')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [posts, setPosts] = useState<Post[]>([]), [peers, setPeers] = useState<Peer[]>([]), [alerts, setAlerts] = useState<AlertRule[]>([])
  const [members, setMembers] = useState<Member[]>([]), [pages, setPages] = useState<OwnPage[]>([])
  const [sourcesReady, setSourcesReady] = useState(false)
  const [sources, setSources] = useState<SourcesConfig>(EMPTY_SOURCES), [ai, setAi] = useState<AiSettings>(EMPTY_AI)
  const [lang, setLangState] = useState<'en' | 'ar'>((ARABIC_UI && (localStorage.getItem('lens-lang') as any)) || 'en')

  const setLang = (l: 'en' | 'ar') => { setLangState(l); localStorage.setItem('lens-lang', l) }
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => (DARK_MODE && (localStorage.getItem('lens-theme-v2') as any)) || 'light')
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  const setTheme = (t: 'light' | 'dark') => { setThemeState(t); localStorage.setItem('lens-theme-v2', t) }
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr' }, [lang])

  useEffect(() => backend.onAuth((u) => {
    setUser((old) => (old && u && old.uid === u.uid && old.emailVerified === u.emailVerified ? old : u))
    if (!u) { setLost(false); setWsId(''); setProfile(null); setPosts([]); setPeers([]); setAlerts([]); setMembers([]); setPages([]); setSources(EMPTY_SOURCES); setSourcesReady(false); setReady(true) }
  }), [])

  useEffect(() => {
    if (!user) return
    let alive = true; const subs: (() => void)[] = []
    ;(async () => {
      let failed = false
      const lost = () => { failed = true; return null }
      if ('reviewInvites' in backend) await backend.reviewInvites((from, role) => window.confirm(`${from} invited you to their LENS workspace as ${role}. Join it? Choose Cancel if you do not know them.`)).catch(() => {})
      const ms = await backend.getMembership(user.email).catch(lost)
      const ws = ms ? ms.ownerUid : user.uid, r: Role = ms ? ms.role : 'owner'
      let p = (await backend.getProfile(ws).catch(lost)) as Profile | null
      if (!p && !ms && !failed) {
        const { email, ...typed } = JSON.parse(localStorage.getItem('lens-pending-profile') || '{}') as Partial<Profile> & { email?: string }
        const own = !!typed.accountType && (!email || email.toLowerCase() === user.email.toLowerCase())
        // signed up on another device, or left a team: start at setup with a blank profile instead of waiting for one that never comes
        p = own ? (typed as Profile) : { accountType: 'individual', fullName: user.email.split('@')[0], orgName: '', role: '', handles: [], topics: [], setupDone: false, lang: 'en' }
        await backend.setProfile(ws, p).then(() => { if (own) localStorage.removeItem('lens-pending-profile') }, () => { p = null })
      }
      if (!alive) return
      setWsId(ws); setRole(r); setMyName(ms?.name || p?.fullName || ''); setProfile(p); setLost(!p); setReady(true)
      if (!p) return
      subs.push(backend.subscribe(ws, 'posts', (x) => setPosts((x as Post[]).sort((a, b) => b.ts - a.ts))))
      subs.push(backend.subscribe(ws, 'peers', (x) => setPeers(x as Peer[])))
      subs.push(backend.subscribe(ws, 'alerts', (x) => setAlerts(x as AlertRule[])))
      subs.push(backend.subscribe(ws, 'members', (x) => setMembers(x as Member[])))
      subs.push(backend.subscribe(ws, 'pages', (x) => setPages(x as OwnPage[])))
      if (r === 'owner' || r === 'admin') { subs.push(backend.subscribePrivate(ws, 'sources', (d) => { setSources({ ...EMPTY_SOURCES, ...(d || {}) }); setSourcesReady(true) })); subs.push(backend.subscribePrivate(ws, 'ai', (d) => setAi({ ...EMPTY_AI, ...(d || {}) }))) }
      if (ms) { const mine = (await readOnce<Member>(ws, 'members')).find((m) => m.email.toLowerCase() === user.email.toLowerCase()); if (mine && mine.status !== 'active') backend.update(ws, 'members', mine.id, { status: 'active' }).catch(() => {}) }
    })()
    return () => { alive = false; subs.forEach((u) => u()) }
  }, [user?.uid, user?.emailVerified])

  const saveProfile = async (p: Partial<Profile>) => { if (!wsId) return; await backend.setProfile(wsId, p); setProfile((old) => ({ ...(old as Profile), ...p })) }
  const sampleWs = isSampleWorkspace(profile), allDemo = user?.email === DEMO_EMAIL
  const [chosen, setChosen] = useState<Record<string, View>>({})
  const { demoIds, mineIds } = useMemo(() => { const demoIds: string[] = [], mineIds: string[] = []; for (const p of posts) (allDemo || isDemoPost(p, sampleWs) ? demoIds : mineIds).push(p.id); return { demoIds, mineIds } }, [posts, sampleWs, allDemo])
  const view = allDemo ? 'demo' : viewOf(demoIds.length, mineIds.length, sampleWs, chosen[wsId] || savedView(wsId))
  const setView = (v: View) => { setChosen((o) => ({ ...o, [wsId]: v })); try { localStorage.setItem(viewKey(wsId), v) } catch { /* private mode */ } }
  const visible = useMemo(() => posts.filter((p) => (allDemo || isDemoPost(p, sampleWs) === (view === 'demo')) && !(profile?.muted?.length && isMuted(p, profile.muted))), [posts, profile?.muted, sampleWs, allDemo, view])
  const t = useMemo(() => (s: string) => (lang === 'ar' ? AR[s] || s : s), [lang])
  const canWrite = role !== 'viewer', canAdmin = role === 'owner' || role === 'admin'
  return <C.Provider value={{ user, ready, lost, profile, posts: visible, allPosts: posts, view, setView, demoIds, mineIds, peers, alerts, members, pages, sources, sourcesReady, ai, wsId, role, canWrite, canAdmin, myName, lang, setLang, theme, setTheme, t, saveProfile, setUser }}>{children}</C.Provider>
}
