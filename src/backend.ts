// One data layer. Firebase Auth + Firestore + Cloud Functions when configured,
// otherwise a browser-only demo store so the app still runs without keys.
import { app, firebaseConfigured } from './firebase'
import { sb, supabaseConfigured } from './supabase'
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut as fbSignOut, sendPasswordResetEmail, sendEmailVerification, type User,
} from 'firebase/auth'
import {
  getFirestore, doc, getDoc, setDoc, deleteDoc as fbDelete, collection, onSnapshot, addDoc, updateDoc, writeBatch,
} from 'firebase/firestore'
import { getFunctions, httpsCallable } from 'firebase/functions'
import type { Role } from './types'

export interface AuthUser { uid: string; email: string; emailVerified: boolean }
export interface Membership { ownerUid: string; role: Role; name: string }
export type CollName = 'posts' | 'peers' | 'alerts' | 'members' | 'pages'
type Unsub = () => void
const lc = (s: string) => s.trim().toLowerCase()
const toUser = (u: User | null): AuthUser | null => (u ? { uid: u.uid, email: u.email || '', emailVerified: u.emailVerified } : null)

// ---------- Firebase implementation ----------
function firebaseBackend() {
  const auth = getAuth(app!), db = getFirestore(app!), fn = getFunctions(app!)
  return {
    mode: 'firebase' as const,
    onAuth: (cb: (u: AuthUser | null) => void): Unsub => onAuthStateChanged(auth, (u) => cb(toUser(u))),
    signUp: async (email: string, pw: string) => { const c = await createUserWithEmailAndPassword(auth, email, pw); try { await sendEmailVerification(c.user) } catch {} },
    signIn: async (email: string, pw: string) => { await signInWithEmailAndPassword(auth, email, pw) },
    signOut: () => fbSignOut(auth),
    resetPassword: (email: string) => sendPasswordResetEmail(auth, email),
    sendVerification: async () => { if (auth.currentUser) await sendEmailVerification(auth.currentUser) },
    refreshUser: async (): Promise<AuthUser | null> => { if (!auth.currentUser) return null; await auth.currentUser.reload(); await auth.currentUser.getIdToken(true); return toUser(auth.currentUser) },
    getMembership: async (email: string): Promise<Membership | null> => { try { const s = await getDoc(doc(db, 'memberships', lc(email))); return s.exists() ? (s.data() as Membership) : null } catch { return null } },
    getProfile: async (ws: string) => { const s = await getDoc(doc(db, 'users', ws)); return s.exists() ? s.data() : null },
    setProfile: (ws: string, data: object) => setDoc(doc(db, 'users', ws), data, { merge: true }),
    getPrivate: async (ws: string, name: string) => { const s = await getDoc(doc(db, 'users', ws, 'private', name)); return s.exists() ? s.data() : null },
    setPrivate: (ws: string, name: string, data: object) => setDoc(doc(db, 'users', ws, 'private', name), data, { merge: true }),
    subscribePrivate: (ws: string, name: string, cb: (d: any) => void): Unsub => onSnapshot(doc(db, 'users', ws, 'private', name), (s) => cb(s.exists() ? s.data() : null), () => cb(null)),
    subscribe: (ws: string, name: CollName, cb: (rows: any[]) => void): Unsub =>
      onSnapshot(collection(db, 'users', ws, name), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => cb([])),
    add: async (ws: string, name: CollName, data: object) => { await addDoc(collection(db, 'users', ws, name), data) },
    addMany: async (ws: string, name: CollName, rows: object[]) => {
      for (let i = 0; i < rows.length; i += 400) { const b = writeBatch(db); rows.slice(i, i + 400).forEach((r) => b.set(doc(collection(db, 'users', ws, name)), r)); await b.commit() }
    },
    update: (ws: string, name: CollName, id: string, data: object) => updateDoc(doc(db, 'users', ws, name, id), data),
    remove: (ws: string, name: CollName, id: string) => fbDelete(doc(db, 'users', ws, name, id)),
    removeMany: async (ws: string, name: CollName, ids: string[]) => {
      for (let i = 0; i < ids.length; i += 400) { const b = writeBatch(db); ids.slice(i, i + 400).forEach((id) => b.delete(doc(db, 'users', ws, name, id))); await b.commit() }
    },
    /** Not built for Firebase: the screen then shows the address to write to. */
    deleteAccount: async (): Promise<void> => { throw Object.assign(new Error('not-ready'), { code: 'not-ready' }) },
    setMembership: (email: string, m: Membership) => setDoc(doc(db, 'memberships', lc(email)), m),
    removeMembership: (email: string) => fbDelete(doc(db, 'memberships', lc(email))),
    call: async <T = any>(name: string, data: object): Promise<T> => (await httpsCallable(fn, name, { timeout: 300000 })(data)).data as T,
  }
}

// ---------- Supabase implementation ----------
function supabaseBackend() {
  const c = sb!
  const toUser = (u: any): AuthUser | null => (u ? { uid: u.id, email: u.email || '', emailVerified: true } : null)
  const err = (code: string) => Object.assign(new Error(code), { code })
  const authErr = (e: any) => {
    const m = `${e?.code || ''} ${e?.message || ''}`.toLowerCase()
    if (m.includes('already') && (m.includes('registered') || m.includes('exists'))) return err('auth/email-already-in-use')
    if (m.includes('weak') || m.includes('at least')) return err('auth/weak-password')
    if (m.includes('invalid') && m.includes('email')) return err('auth/invalid-email')
    return err('auth/invalid-credential')
  }
  const bus = new Set<() => void>(); const ping = () => bus.forEach((f) => f())
  const watch = (table: string, ws: string, load: () => void): Unsub => {
    let t: any; const run = () => { clearTimeout(t); t = setTimeout(load, 120) }
    load(); bus.add(run)
    const ch = c.channel(`${table}-${ws}-${Math.random().toString(36).slice(2)}`).on('postgres_changes', { event: '*', schema: 'public', table, filter: `ws=eq.${ws}` }, run).subscribe()
    return () => { clearTimeout(t); bus.delete(run); c.removeChannel(ch) }
  }
  return {
    mode: 'supabase' as const,
    onAuth: (cb: (u: AuthUser | null) => void): Unsub => { const { data } = c.auth.onAuthStateChange((_e, s) => cb(toUser(s?.user))); return () => data.subscription.unsubscribe() },
    signUp: async (email: string, pw: string) => {
      const { data, error } = await c.auth.signUp({ email, password: pw })
      if (error) throw authErr(error)
      if (!data.session) throw err('auth/confirm-email')
    },
    signIn: async (email: string, pw: string) => { const { error } = await c.auth.signInWithPassword({ email, password: pw }); if (error) throw authErr(error) },
    signOut: async () => { await c.auth.signOut() },
    resetPassword: async (email: string) => { await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/login' }) },
    sendVerification: async () => {},
    refreshUser: async (): Promise<AuthUser | null> => toUser((await c.auth.getUser()).data.user),
    /** An invitation counts only after the invited person says yes (supabase/invites.sql). */
    reviewInvites: async (ask: (from: string, role: string) => boolean): Promise<void> => {
      const { data, error } = await c.rpc('lens_pending_invites')
      if (error) throw error
      for (const i of (data || []) as { owner: string; owner_email: string; role: string }[]) {
        const yes = ask(i.owner_email, i.role)
        const r = await c.rpc('lens_answer_invite', { p_owner: i.owner, p_accept: yes })
        if (r.error) throw r.error
        if (yes) break
      }
    },
    getMembership: async (email: string): Promise<Membership | null> => {
      const { data, error } = await c.from('lens_memberships').select('owner,role,name').eq('email', lc(email)).eq('accepted', true).maybeSingle()
      if (error) throw error
      return data ? { ownerUid: data.owner, role: data.role, name: data.name || '' } : null
    },
    /** Null means there is no profile yet. A failed read throws, so it is never mistaken for a new account. */
    getProfile: async (ws: string) => { const { data, error } = await c.from('lens_profiles').select('data').eq('ws', ws).maybeSingle(); if (error) throw error; return data?.data ?? null },
    setProfile: async (ws: string, data: object) => {
      const old = (await c.from('lens_profiles').select('data').eq('ws', ws).maybeSingle()).data?.data || {}
      const { error } = await c.from('lens_profiles').upsert({ ws, data: { ...old, ...data } }); if (error) throw error
    },
    getPrivate: async (ws: string, name: string) => (await c.from('lens_private').select('data').eq('ws', ws).eq('name', name).maybeSingle()).data?.data ?? null,
    setPrivate: async (ws: string, name: string, data: object) => {
      const old = (await c.from('lens_private').select('data').eq('ws', ws).eq('name', name).maybeSingle()).data?.data || {}
      const { error } = await c.from('lens_private').upsert({ ws, name, data: { ...old, ...data } }); if (error) throw error; ping()
    },
    subscribePrivate: (ws: string, name: string, cb: (d: any) => void): Unsub =>
      watch('lens_private', ws, async () => { const { data } = await c.from('lens_private').select('data').eq('ws', ws).eq('name', name).maybeSingle(); cb(data?.data ?? null) }),
    subscribe: (ws: string, name: CollName, cb: (rows: any[]) => void): Unsub =>
      watch('lens_docs', ws, async () => {
        const { data, error } = await c.from('lens_docs').select('id,data').eq('ws', ws).eq('coll', name).order('created_at').limit(5000)
        cb(error ? [] : (data || []).map((r: any) => ({ id: r.id, ...r.data })))
      }),
    add: async (ws: string, name: CollName, data: object) => { const { error } = await c.from('lens_docs').insert({ ws, coll: name, data }); if (error) throw error; ping() },
    addMany: async (ws: string, name: CollName, rows: object[]) => {
      for (let i = 0; i < rows.length; i += 500) { const { error } = await c.from('lens_docs').insert(rows.slice(i, i + 500).map((data) => ({ ws, coll: name, data }))); if (error) throw error }
      ping()
    },
    update: async (ws: string, name: CollName, id: string, data: object) => {
      const old = (await c.from('lens_docs').select('data').eq('id', id).eq('ws', ws).maybeSingle()).data?.data || {}
      const { error } = await c.from('lens_docs').update({ data: { ...old, ...data } }).eq('id', id).eq('ws', ws); if (error) throw error; ping()
    },
    remove: async (ws: string, name: CollName, id: string) => { const { error } = await c.from('lens_docs').delete().eq('id', id).eq('ws', ws); if (error) throw error; ping() },
    removeMany: async (ws: string, name: CollName, ids: string[]) => {
      for (let i = 0; i < ids.length; i += 100) { const { error } = await c.from('lens_docs').delete().eq('ws', ws).eq('coll', name).in('id', ids.slice(i, i + 100)); if (error) throw error }
      ping()
    },
    /** Runs lens_delete_account() from supabase/delete-account.sql. Everything the workspace holds goes with the account. */
    deleteAccount: async (): Promise<void> => {
      const { error } = await c.rpc('lens_delete_account')
      if (error) throw err(error.code === 'PGRST202' ? 'not-ready' : 'failed')
      await c.auth.signOut({ scope: 'local' }).catch(() => {})
    },
    setMembership: async (email: string, m: Membership) => { const { error } = await c.from('lens_memberships').upsert({ email: lc(email), owner: m.ownerUid, role: m.role, name: m.name }); if (error) throw error },
    removeMembership: async (email: string) => { await c.from('lens_memberships').delete().eq('email', lc(email)) },
    call: async <T = any>(_name: string, _data: object): Promise<T> => { throw err('local-mode') },
  }
}

// ---------- Local demo implementation (localStorage) ----------
function localBackend() {
  const KEY = 'lens-demo-v2'
  type Store = { users: Record<string, { email: string; pw: string }>; data: Record<string, any>; memberships: Record<string, Membership>; session: string | null }
  const load = (): Store => { try { const s = JSON.parse(localStorage.getItem(KEY) || ''); s.memberships = s.memberships || {}; return s } catch { return { users: {}, data: {}, memberships: {}, session: null } } }
  const save = (s: Store) => localStorage.setItem(KEY, JSON.stringify(s))
  const listeners = new Set<() => void>(); const emit = () => listeners.forEach((f) => f())
  const uidFor = (email: string) => 'u_' + lc(email).replace(/[^a-z0-9]/g, '_')
  const rows = (s: Store, ws: string, name: string): any[] => (s.data[ws]?.[name] ? Object.entries<any>(s.data[ws][name]).map(([id, v]) => ({ id, ...v })) : [])
  const err = (code: string) => Object.assign(new Error(code), { code })
  const key = () => 'd' + Date.now() + Math.random().toString(36).slice(2, 9)
  const ensure = (s: Store, ws: string, name?: string) => { s.data[ws] = s.data[ws] || {}; if (name) s.data[ws][name] = s.data[ws][name] || {} }
  return {
    mode: 'local' as const,
    onAuth: (cb: (u: AuthUser | null) => void): Unsub => {
      const f = () => { const s = load(); cb(s.session ? { uid: s.session, email: s.users[s.session]?.email || '', emailVerified: true } : null) }
      listeners.add(f); f(); return () => listeners.delete(f)
    },
    signUp: async (email: string, pw: string) => {
      const s = load(); const uid = uidFor(email)
      if (s.users[uid]) throw err('auth/email-already-in-use'); if (pw.length < 6) throw err('auth/weak-password')
      s.users[uid] = { email, pw }; s.session = uid; save(s); emit()
    },
    signIn: async (email: string, pw: string) => { const s = load(); const uid = uidFor(email); if (!s.users[uid] || s.users[uid].pw !== pw) throw err('auth/invalid-credential'); s.session = uid; save(s); emit() },
    signOut: async () => { const s = load(); s.session = null; save(s); emit() },
    resetPassword: async (_e: string) => {},
    sendVerification: async () => {},
    refreshUser: async (): Promise<AuthUser | null> => { const s = load(); return s.session ? { uid: s.session, email: s.users[s.session].email, emailVerified: true } : null },
    getMembership: async (email: string) => load().memberships[lc(email)] || null,
    getProfile: async (ws: string) => load().data[ws]?.profile || null,
    setProfile: async (ws: string, data: object) => { const s = load(); ensure(s, ws); s.data[ws].profile = { ...(s.data[ws].profile || {}), ...data }; save(s); emit() },
    getPrivate: async (ws: string, name: string) => load().data[ws]?.['private_' + name] || null,
    setPrivate: async (ws: string, name: string, data: object) => { const s = load(); ensure(s, ws); s.data[ws]['private_' + name] = { ...(s.data[ws]['private_' + name] || {}), ...data }; save(s); emit() },
    subscribePrivate: (ws: string, name: string, cb: (d: any) => void): Unsub => { const f = () => cb(load().data[ws]?.['private_' + name] || null); listeners.add(f); f(); return () => listeners.delete(f) },
    subscribe: (ws: string, name: CollName, cb: (r: any[]) => void): Unsub => { const f = () => cb(rows(load(), ws, name)); listeners.add(f); f(); return () => listeners.delete(f) },
    add: async (ws: string, name: CollName, data: object) => { const s = load(); ensure(s, ws, name); s.data[ws][name][key()] = data; save(s); emit() },
    addMany: async (ws: string, name: CollName, list: object[]) => { const s = load(); ensure(s, ws, name); list.forEach((r) => { s.data[ws][name][key()] = r }); save(s); emit() },
    update: async (ws: string, name: CollName, id: string, data: object) => { const s = load(); s.data[ws][name][id] = { ...s.data[ws][name][id], ...data }; save(s); emit() },
    remove: async (ws: string, name: CollName, id: string) => { const s = load(); delete s.data[ws][name][id]; save(s); emit() },
    removeMany: async (ws: string, name: CollName, ids: string[]) => { const s = load(); ids.forEach((id) => { delete s.data[ws]?.[name]?.[id] }); save(s); emit() },
    deleteAccount: async (): Promise<void> => {
      const s = load(), uid = s.session; if (!uid) throw err('failed')
      const email = lc(s.users[uid]?.email || '')
      delete s.users[uid]; delete s.data[uid]; delete s.memberships[email]
      for (const [k, m] of Object.entries(s.memberships)) if (m.ownerUid === uid) delete s.memberships[k]
      for (const d of Object.values(s.data)) for (const [k, m] of Object.entries<any>(d.members || {})) if (lc(m.email || '') === email) delete d.members[k]
      s.session = null; save(s); emit()
    },
    setMembership: async (email: string, m: Membership) => { const s = load(); s.memberships[lc(email)] = m; save(s); emit() },
    removeMembership: async (email: string) => { const s = load(); delete s.memberships[lc(email)]; save(s); emit() },
    call: async <T = any>(_name: string, _data: object): Promise<T> => { throw err('local-mode') },
  }
}

export const backend = supabaseConfigured ? supabaseBackend() : firebaseConfigured ? firebaseBackend() : localBackend()

/** The rows of a list as they are now. The local store answers inside subscribe(), before there is anything to cancel. */
export const readOnce = <T,>(ws: string, name: CollName) => new Promise<(T & { id: string })[]>((res) => {
  let got = false, stop: Unsub | undefined
  stop = backend.subscribe(ws, name, (rows) => { if (got) return; got = true; res(rows); stop?.() })
  if (got) stop()
})
