import './label.css'
import { sb } from '../supabase'
import { $, MT, SE, el, errText, isArabic, loadAnswers, loadPosts, me, postNodes, say, signedIn, type Me } from './shared'

interface Row { id: string; text: string; about: string; mention_type: string; sentiment: string; note: string }
type Saved = Pick<Row, 'mention_type' | 'sentiment' | 'note'>
const B = 100
let rows: Row[] = [], i = 0, uid = '', timer = 0
const full = (r: Row) => !!(r.mention_type && r.sentiment)
const b0 = (n: number) => n - (n % B)
const gapIn = (n: number) => { const s = b0(n), k = rows.slice(s, s + B).findIndex((r) => !full(r)); return k < 0 ? -1 : s + k }

// ---------- saving: every finished answer goes to the database at once; without internet it waits here ----------
let queue: Record<string, Saved> = {}, busy = false, retry = 0, wait = 3000
const QK = () => 'lens-label-queue-' + uid
const keep = () => { try { localStorage.setItem(QK(), JSON.stringify(queue)) } catch { /* private mode: the queue stays in memory */ } }
function status(bad = false) {
  const n = Object.keys(queue).length
  $('sync').textContent = !n ? 'اتحفظ ·' : bad ? `${n} مستنيين النت ·` : 'بيتحفظ ·'; $('sync').className = bad && n ? 'w' : ''
}
async function flush() {
  clearTimeout(retry)
  if (busy) return
  const ids = Object.keys(queue).slice(0, 200); if (!ids.length) { status(); return }
  busy = true; status()
  const sent = ids.map((id) => ({ id, v: JSON.stringify(queue[id]) }))
  let error: any = null
  try { ({ error } = await sb!.from('lens_label_answers').upsert(ids.map((id) => ({ uid, post_id: id, ...queue[id] })), { onConflict: 'uid,post_id' })) } catch (e) { error = e }
  busy = false
  if (error) {
    if (/row-level security|JWT|not_signed/i.test(error.message || '')) say('محتاج تدخل تاني. اعمل خروج وادخل، واللي صنّفته محفوظ.', true)
    status(true); retry = window.setTimeout(flush, wait); wait = Math.min(wait * 2, 30000); return
  }
  wait = 3000
  for (const s of sent) if (JSON.stringify(queue[s.id]) === s.v) delete queue[s.id]
  keep(); status(); if (Object.keys(queue).length) flush()
}
function save(r: Row) { if (!full(r)) return; queue[r.id] = { mention_type: r.mention_type, sentiment: r.sentiment, note: r.note.trim() }; keep(); flush() }
addEventListener('online', () => { wait = 3000; flush() })
addEventListener('beforeunload', (e) => { if (Object.keys(queue).length) { flush(); e.preventDefault() } })

// ---------- one post at a time ----------
const FACE: Record<string, string> = { positive: 'M8 14.2c1.9 2.7 6.1 2.7 8 0', neutral: 'M8.4 15.2h7.2', negative: 'M8 16.4c1.9-2.7 6.1-2.7 8 0' }
function choices(box: HTMLElement, list: [string, string][], field: 'mention_type' | 'sentiment', keys: string) {
  list.forEach(([v, name], j) => {
    const b = el('button', { type: 'button' }) as HTMLButtonElement; b.dataset.v = v
    if (field === 'sentiment') b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M8.6 9.4v.6M15.4 9.4v.6"/><path d="${FACE[v]}"/></svg>`
    b.append(el('span', {}, name), el('kbd', {}, keys[j])); b.onclick = () => pick(field, v); box.append(b)
  })
}
function pick(field: 'mention_type' | 'sentiment', v: string) {
  if (!$('batch').hidden) return
  clearTimeout(timer); const r = rows[i], was = full(r); r[field] = v; draw(); save(r)
  if (was || !full(r)) return
  if (gapIn(i) < 0) { timer = window.setTimeout(finish, 320); return }
  if (!r.note) timer = window.setTimeout(() => go(i + 1 < b0(i) + B && i + 1 < rows.length ? i + 1 : gapIn(i)), 240)
}
function finish() {
  const n = b0(i) / B + 1, d = rows.filter(full).length, more = rows.findIndex((r) => !full(r)), all = more < 0
  $('bt').textContent = all ? 'خلصت البوستات كلها' : `خلصت الدفعة ${n}`
  $('bp').textContent = all ? 'كله اتبعت، وشكرًا على وقتك.' : `كده معاك ${d} بوست، وكله اتبعت. تقدر تقف هنا وتكمّل في أي وقت.`
  $('bgo').hidden = all; $('bgo').textContent = `كمّل الدفعة ${Math.floor(more / B) + 1}`; $('bgo').onclick = () => go(more)
  $('batch').hidden = false; $('stage').hidden = true; $('panel').inert = true; if (!all) $('bgo').focus()
}
function go(n: number) {
  clearTimeout(timer); $('batch').hidden = true; $('stage').hidden = false; $('panel').inert = false
  i = Math.max(0, Math.min(rows.length - 1, n)); $<HTMLDetailsElement>('noteBox').open = false; draw(); $('stage').scrollTop = 0
  const t = $('txt'); t.classList.remove('in'); void t.offsetWidth; t.classList.add('in')
}
function draw() {
  const r = rows[i], t = $('txt'), size = r.text.replace(/\[(USER|URL)\]/g, '').trim().length
  t.replaceChildren(...postNodes(r.text)); t.dir = isArabic(r.text) ? 'rtl' : 'ltr'; t.dataset.s = size < 55 ? 'l' : size < 120 ? 'm' : 's'
  $('about').textContent = r.about ? `عن ${r.about}` : ''
  $<HTMLInputElement>('note').value = r.note; $('noteBox').classList.toggle('has', !!r.note); if (r.note) $<HTMLDetailsElement>('noteBox').open = true
  for (const [box, f] of [['mt', 'mention_type'], ['se', 'sentiment']] as const) for (const b of $(box).children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === r[f]))
  const s = b0(i), part = rows.slice(s, s + B), bd = part.filter(full).length, g = rows.findIndex((x) => !full(x))
  ;[...$('ticks').children].forEach((x, k) => { (x as HTMLElement).hidden = k >= part.length; x.className = (part[k] && full(part[k]) ? 'd' : '') + (s + k === i ? ' c' : '') })
  $('pos').textContent = `الدفعة ${s / B + 1} من ${Math.ceil(rows.length / B)} · بوست ${i - s + 1}`; $('done').textContent = `خلص ${bd} من ${part.length}`; $('ticks').setAttribute('aria-label', $('done').textContent!)
  $<HTMLButtonElement>('prev').disabled = !i; $<HTMLButtonElement>('next').disabled = i === rows.length - 1; $('gap').hidden = g < 0 || g >= i
}

// ---------- start ----------
// Each person starts at a batch of their own and carries on from there, so people see different posts.
// Once someone finishes a batch they reach the next person's, which is how a post gets a second opinion.
function mixed<T>(list: T[], slot: number) {
  let a = 0x9e3779b9 * slot >>> 0
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const out = [...list]
  for (let s = 0; s < out.length; s += B) for (let k = Math.min(s + B, out.length) - 1; k > s; k--) { const j = s + Math.floor(rnd() * (k - s + 1)); [out[k], out[j]] = [out[j], out[k]] }
  const first = ((slot - 1) * B) % (Math.ceil(out.length / B) * B)
  return [...out.slice(first), ...out.slice(0, first)]
}
async function open(m: Me) {
  $('card').replaceChildren(el('p', {}, 'بفتح البوستات...'))
  const [posts, mine] = await Promise.all([loadPosts(m.key!), loadAnswers({ uid })])
  try { queue = JSON.parse(localStorage.getItem(QK()) || '{}') } catch { queue = {} }
  const have = new Map<string, Saved>(mine.map((a) => [a.post_id, a])); for (const [id, a] of Object.entries(queue)) have.set(id, a)
  rows = mixed(posts, m.slot!).map(([id, text, about]) => { const a = have.get(id); return { id, text, about, mention_type: a?.mention_type || '', sentiment: a?.sentiment || '', note: a?.note || '' } })
  const first = rows.findIndex((r) => !full(r))
  $('gate').hidden = true; $('work').hidden = false; go(first < 0 ? rows.length - 1 : first); status(); flush()
  if (first < 0) finish()
  if (!have.size) $<HTMLDialogElement>('guide').showModal()
}
// One shared link: whoever opens it signs in, joins, and gets a code of their own.
function join(m: Me, invite: string) {
  return new Promise<Me>((ok) => {
    const err = el('p', { className: 'err', role: 'alert', hidden: true }), b = el('button', { className: 'go', type: 'button' }, 'ابدأ') as HTMLButtonElement
    const code = invite || m.invite || ''
    b.hidden = !code
    b.onclick = async () => {
      b.disabled = true; const { data, error } = await sb!.rpc('lens_label_claim', { p_code: code }); b.disabled = false
      if (error) { err.textContent = errText(error); err.hidden = false; return }
      say(`الكود بتاعك: ${(data as Me).code}`); ok(data as Me)
    }
    $('card').replaceWith(el('div', { className: 'card', id: 'card' }, el('h2', {}, m.admin ? 'إنت صاحب النتايج' : code ? 'جاهز تبدأ؟' : 'محتاج لينك التجربة'),
      ...(m.admin ? [el('a', { href: '/label/results/' }, 'افتح صفحة النتايج'), el('p', {}, 'ولو هتصنّف بنفسك كمان، دوس ابدأ.')] : []),
      el('p', {}, code ? 'هتاخد كود خاص بيك لوحدك. إيميلك واختياراتك بتظهر لأحمد السيد، صاحب المشروع.' : 'افتح اللينك كامل زي ما اتبعتلك.'), err, b))
  })
}
function wire() {
  choices($('mt'), MT, 'mention_type', '12345'); choices($('se'), SE, 'sentiment', 'QWE')
  for (let k = 0; k < B; k++) $('ticks').append(document.createElement('i'))
  const note = $<HTMLInputElement>('note'), box = $<HTMLDetailsElement>('noteBox'), guide = $<HTMLDialogElement>('guide')
  $('prev').onclick = () => go(i - 1); $('next').onclick = () => go(i + 1); $('gap').onclick = () => go(rows.findIndex((r) => !full(r)))
  note.oninput = () => { clearTimeout(timer); rows[i].note = note.value; box.classList.toggle('has', !!note.value) }
  note.onchange = () => save(rows[i])
  document.querySelectorAll<HTMLElement>('[data-n]').forEach((b) => { b.onclick = () => { clearTimeout(timer); rows[i].note = b.dataset.n!; draw(); save(rows[i]); note.focus() } })
  box.addEventListener('toggle', () => { if (box.open) { clearTimeout(timer); if (!rows[i].note) note.focus() } })
  $('how').onclick = () => guide.showModal(); $('ok').onclick = () => guide.close()
  addEventListener('keydown', (e) => {
    if (!rows.length || guide.open || !$('batch').hidden || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    const t = e.target as HTMLElement, inNote = t === note
    if (e.key === 'Enter' && (inNote || !t.closest('button,summary,a') || t.closest('#mt,#se'))) { e.preventDefault(); t.blur(); go(i + 1); return }
    if (inNote) return
    const m = /^(?:Digit|Numpad)([1-5])$/.exec(e.code)
    if (m) pick('mention_type', MT[+m[1] - 1][0])
    else if (/^Key[QWE]$/.test(e.code)) pick('sentiment', SE['QWE'.indexOf(e.code[3])][0])
    else if (e.key === 'Backspace') { e.preventDefault(); go(i - 1) }
  })
}
async function boot() {
  let code = decodeURIComponent(location.hash.slice(1)); if (code) history.replaceState(null, '', location.pathname)
  try { if (code) sessionStorage.setItem('lens-label-code', code); else code = sessionStorage.getItem('lens-label-code') || '' } catch { /* the link can be opened again */ }
  wire()
  const u = await signedIn('ادخل بحسابك', 'لازم تكون داخل بحساب عشان اختياراتك تتحفظ باسمك.'); uid = u.id
  let m = await me(); if (!m.code) m = await join(m, code)
  $('who').textContent = `${u.email} · ${m.code}`
  await open(m)
}
boot().catch((e) => { $('work').hidden = true; $('gate').hidden = false; $('card').replaceWith(el('div', { className: 'card', id: 'card' }, el('h2', {}, 'ما فتحتش'), el('p', {}, errText(e)), el('button', { className: 'go', type: 'button', onclick: () => location.reload() }, 'جرّب تاني'))) })
