// Shared by the labelling page (/label/) and the owner's results page (/label/results/).
import { sb } from '../supabase'

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const MT: [string, string][] = [['praise', 'مدح'], ['complaint', 'شكوى'], ['inquiry', 'سؤال'], ['report', 'خبر'], ['neutral', 'كلام عام']]
export const SE: [string, string][] = [['positive', 'إيجابي'], ['neutral', 'محايد'], ['negative', 'سلبي']]
export const nameOf = (list: [string, string][], v: string) => list.find((x) => x[0] === v)?.[1] ?? v
export interface Me { admin: boolean; code: string | null; slot: number | null; key: string | null; invite: string | null }
export interface Answer { uid: string; post_id: string; mention_type: string; sentiment: string; note: string; updated_at: string }
export type Post = [id: string, text: string, about: string]

let timer = 0
export function say(text: string, bad = false) {
  clearTimeout(timer); $('msg').textContent = text; $('msg').className = (text ? 'on ' : '') + (bad ? 'e' : '')
  if (text) timer = window.setTimeout(() => say(''), bad ? 8000 : 4500)
}
export function el(tag: string, props: Record<string, any> = {}, ...kids: (Node | string)[]) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) k in e ? ((e as any)[k] = v) : e.setAttribute(k, v)
  e.append(...kids); return e
}
export const isArabic = (s: string) => /[\u0600-\u06FF]/.test(s.replace(/\[(USER|URL)\]/g, ''))
export function postNodes(text: string) {
  return text.split(/(\[USER\]|\[URL\])/).filter(Boolean).map((p) => (p === '[USER]' || p === '[URL]' ? el('span', { className: 'tok' }, p === '[USER]' ? 'منشن' : 'لينك') : p))
}
export async function me(): Promise<Me> { const { data, error } = await sb!.rpc('lens_label_me'); if (error) throw error; return data as Me }

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
// The posts file is public, so it is encrypted. The key comes from the database, only to people who joined.
export async function loadPosts(key: string): Promise<Post[]> {
  const f = await (await fetch('/label/posts.json', { cache: 'no-cache' })).json()
  const k = await crypto.subtle.importKey('raw', bytes(key), 'AES-GCM', false, ['decrypt'])
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(f.i) }, k, bytes(f.d))))
}
// The API returns at most 1,000 rows a call.
export async function loadAnswers(opts: { uid?: string; since?: string } = {}): Promise<Answer[]> {
  const out: Answer[] = [], N = 1000
  for (let from = 0; ; from += N) {
    let q = sb!.from('lens_label_answers').select('uid,post_id,mention_type,sentiment,note,updated_at')
    if (opts.uid) q = q.eq('uid', opts.uid)
    if (opts.since) q = q.gte('updated_at', opts.since)
    const { data, error } = await q.order('uid').order('post_id').range(from, from + N - 1)
    if (error) throw error
    out.push(...(data as Answer[])); if (data!.length < N) return out
  }
}

const MSG: [RegExp, string][] = [
  [/already.*(registered|exists)|user_already_exists/i, 'الإيميل ده ليه حساب، ادخل بيه.'], [/weak|at least|password should/i, 'الباسورد لازم يكون 6 حروف أو أكتر.'],
  [/invalid.*email|email.*invalid/i, 'الإيميل مكتوب غلط.'], [/invalid.*(credentials|login)/i, 'الإيميل أو الباسورد غلط.'], [/rate|too many/i, 'محاولات كتير، استنى دقيقة وجرّب تاني.'],
  [/bad_code/, 'لينك التجربة مش كامل. افتحه تاني زي ما اتبعتلك.'], [/fetch|network/i, 'مفيش نت، جرّب تاني.'],
  [/lens_label|schema cache|PGRST202/i, 'قاعدة البيانات لسه ما اتجهزتش للصفحة دي.'],
]
export const errText = (e: any) => { const t = `${e?.code || ''} ${e?.message || e}`; return MSG.find(([r]) => r.test(t))?.[1] ?? 'حصلت مشكلة، جرّب تاني.' }

// Sign in or create an account. Resolves once there is a session.
export async function signedIn(title: string, text: string): Promise<{ id: string; email: string }> {
  if (!sb) { $('card').replaceChildren(el('p', {}, 'الصفحة مش متوصلة بقاعدة البيانات.')); return new Promise(() => {}) }
  const { data } = await sb.auth.getSession()
  const done = (u: any) => { $('who').textContent = u.email || ''; $('out').hidden = false; $('out').onclick = async () => { await sb!.auth.signOut(); location.reload() }; return { id: u.id as string, email: (u.email || '') as string } }
  if (data.session) return done(data.session.user)
  return new Promise((ok) => {
    let isNew = false
    const h = el('h2'), err = el('p', { className: 'err', role: 'alert', hidden: true }), go = el('button', { className: 'go', type: 'submit' }) as HTMLButtonElement
    const mail = el('input', { type: 'email', id: 'email', required: true, autocomplete: 'email', dir: 'ltr' }) as HTMLInputElement
    const pw = el('input', { type: 'password', id: 'password', required: true, minLength: 6, dir: 'ltr' }) as HTMLInputElement
    const swap = el('button', { type: 'button', className: 'lnk' })
    const forgot = el('a', { href: '/reset' }, 'نسيت الباسورد؟')
    const paint = () => { h.textContent = isNew ? 'اعمل حساب' : title; go.textContent = isNew ? 'اعمل الحساب' : 'ادخل'; swap.textContent = isNew ? 'عندي حساب، هدخل بيه' : 'معنديش حساب، هعمل واحد'; pw.autocomplete = isNew ? 'new-password' : 'current-password'; forgot.hidden = isNew; err.hidden = true }
    swap.onclick = () => { isNew = !isNew; paint() }
    const form = el('form', { className: 'card', id: 'card' }, h, el('p', {}, text), el('label', {}, 'الإيميل', mail), el('label', {}, 'الباسورد', pw), err, go, swap, forgot) as HTMLFormElement
    form.onsubmit = async (e) => {
      e.preventDefault(); go.disabled = true; err.hidden = true
      const c = { email: mail.value.trim(), password: pw.value }
      const { data, error } = isNew ? await sb!.auth.signUp(c) : await sb!.auth.signInWithPassword(c)
      go.disabled = false
      if (error || !data.session) { err.textContent = error ? errText(error) : 'بعتنالك إيميل، افتحه وأكّد الحساب وبعدها ادخل.'; err.hidden = false; return }
      ok(done(data.session.user))
    }
    paint(); $('card').replaceWith(form)
  })
}
