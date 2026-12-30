import './label.css'
import './results.css'
import { sb } from '../supabase'
import { $, MT, SE, el, errText, isArabic, loadAnswers, loadPosts, me, nameOf, postNodes, say, signedIn, type Answer } from './shared'

interface Person { code: string; slot: number; uid: string | null; email: string | null; joined_at: string | null }
let people: Person[] = [], text = new Map<string, string>(), about = new Map<string, string>(), order: string[] = [], view = 1, shown = 50, fresh = '', invite = ''
const answers = new Map<string, Answer>(), id = (a: Answer) => a.uid + a.post_id
const who = (uid: string) => people.find((p) => p.uid === uid)
const ago = (t: string) => { const m = Math.floor((Date.now() - +new Date(t)) / 60000); return m < 1 ? 'دلوقتي' : m < 60 ? `من ${m} دقيقة` : m < 1440 ? `من ${Math.floor(m / 60)} ساعة` : new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }) }
const byPost = () => { const m = new Map<string, Answer[]>(); for (const a of answers.values()) { const l = m.get(a.post_id); l ? l.push(a) : m.set(a.post_id, [a]) } return m }
const differ = (l: Answer[]) => l.some((a) => a.mention_type !== l[0].mention_type || a.sentiment !== l[0].sentiment)
const verdict = (a: Answer) => [el('span', { className: 's' }, nameOf(MT, a.mention_type)), el('span', { className: 's ' + a.sentiment }, nameOf(SE, a.sentiment)), ...(a.note ? [el('span', { className: 'w' }, `كتب: ${a.note}`)] : [])]
const postEl = (pid: string) => { const t = text.get(pid) || pid, p = el('p', { className: 't' }, ...(about.get(pid) ? [el('span', { className: 'ab' }, `عن ${about.get(pid)}`)] : []), ...postNodes(t)); p.dir = isArabic(t) ? 'rtl' : 'ltr'; return p }

function drawPeople() {
  const joined = people.filter((p) => p.uid), n = answers.size, all = [...answers.values()]
  $('sum').textContent = !joined.length ? 'لسه محدش دخل' : `${n.toLocaleString('en')} إجابة من ${joined.length === 1 ? 'شخص واحد' : joined.length === 2 ? 'شخصين' : joined.length + ' أشخاص'}`
  let pairs = 0, mt = 0, se = 0, both = 0
  for (const l of byPost().values()) { if (l.length > 1) both++; for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { pairs++; mt += +(l[a].mention_type === l[b].mention_type); se += +(l[a].sentiment === l[b].sentiment) } }
  $('agree').textContent = !joined.length ? 'ابعت لينك التجربة لأي عدد. كل واحد يدخل بحسابه بياخد كود وبوستات مختلفة، وإجاباته بتظهر هنا.' : pairs ? `في ${both} بوست صنّفهم أكتر من واحد: متفقين على «كاتبه ليه» ${Math.round(100 * mt / pairs)}%، وعلى «رأيه إيه» ${Math.round(100 * se / pairs)}%.` : 'كل واحد بيبدأ ببوستات مختلفة. نسبة الاتفاق هتظهر لما حد يكمّل على دفعة اللي بعده.'
  $('people').querySelector('tbody')!.replaceChildren(...people.map((p) => {
    const mine = all.filter((a) => a.uid === p.uid), last = mine.reduce((m, a) => (a.updated_at > m ? a.updated_at : m), '')
    const prog = el('div', { className: 'prog' }, el('b', {}, String(mine.length)), el('i')); (prog.lastChild as HTMLElement).style.setProperty('--w', (100 * mine.length) / order.length + '%')
    const act = el('button', { type: 'button', className: 'rmv', onclick: () => askRemove(p, mine.length) }, 'شيله')
    return el('tr', {}, el('td', {}, el('span', { className: 'code', dir: 'ltr' }, p.code)), el('td', { className: p.email ? 'mail' : 'muted' }, p.email || 'لسه ما دخلش'), el('td', {}, prog), el('td', { className: 'muted' }, last ? ago(last) : p.uid ? 'لسه ما بدأش' : ''), el('td', {}, act))
  }))
  $('people').hidden = !people.length
  const f = $<HTMLSelectElement>('fp'), v = f.value
  f.replaceChildren(el('option', { value: '' }, 'الكل'), ...joined.map((p) => el('option', { value: p.uid! }, `${p.email} (${p.code})`))); f.value = v; if (f.selectedIndex < 0) f.value = ''
}
function drawRows() {
  const box = $('rows'); let items: HTMLElement[], total: number
  if (view === 1) {
    const p = $<HTMLSelectElement>('fp').value, l = [...answers.values()].filter((a) => !p || a.uid === p).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1)); total = l.length
    items = l.slice(0, shown).map((a) => { const w = who(a.uid); return el('article', { className: 'it' + (id(a) === fresh ? ' new' : '') }, postEl(a.post_id), el('div', { className: 'a' }, el('div', { className: 'r' }, ...verdict(a)), el('p', { className: 'w' }, `${w?.email || ''} · ${w?.code || ''} · ${ago(a.updated_at)}`))) })
  } else {
    const m = byPost(), only = $<HTMLInputElement>('fd').checked, l = order.filter((x) => m.has(x) && (!only || differ(m.get(x)!))); total = l.length
    items = l.slice(0, shown).map((pid) => el('article', { className: 'it' }, postEl(pid), el('div', { className: 'a' }, ...people.filter((p) => p.uid).flatMap((p) => { const a = m.get(pid)!.find((x) => x.uid === p.uid); return a ? [el('div', { className: 'r' }, el('span', { className: 'w', title: p.email || '' }, `${p.email?.split('@')[0]}:`), ...verdict(a))] : [] }))))
  }
  box.replaceChildren(...(items.length ? items : [el('p', { className: 'empty' }, view === 2 && answers.size ? 'مفيش بوست مختلفين فيه لحد دلوقتي.' : 'مفيش إجابات لسه. أول ما حد يصنّف بوست هيظهر هنا لوحده.')])); $('more').hidden = total <= shown
}
let raf = 0; const draw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { drawPeople(); drawRows(); fresh = '' }) }

async function copy() { const l = `${location.origin}/label/#${invite}`; try { await navigator.clipboard.writeText(l); say('لينك التجربة اتنسخ، ابعته لأي حد.') } catch { say(l) } }
function askRemove(p: Person, n: number) {
  const d = $<HTMLDialogElement>('rm'); $('rp').textContent = `${p.email} هيتشال، وإجاباته (${n}) هتتمسح ومش هترجع. لو فتح لينك التجربة تاني هيدخل بكود جديد.`
  $('rn').onclick = () => d.close()
  $('ry').onclick = async () => { d.close(); const { error } = await sb!.rpc('lens_label_release', { p_code: p.code }); if (error) { say(errText(error), true); return } for (const [k, a] of answers) if (a.uid === p.uid) answers.delete(k); await loadPeople(); draw(); say('اتشال.') }
  d.showModal()
}
function download() {
  const q = (v: string) => { const s = /^[=+\-@\t]/.test(v) ? "'" + v : v; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
  const lines = [['code', 'email', 'id', 'about', 'text', 'mention_type', 'sentiment', 'note', 'updated_at'], ...[...answers.values()].map((a) => [who(a.uid)?.code || '', who(a.uid)?.email || '', a.post_id, about.get(a.post_id) || '', text.get(a.post_id) || '', a.mention_type, a.sentiment, a.note, a.updated_at])]
  const a = el('a', { href: URL.createObjectURL(new Blob(['\uFEFF' + lines.map((l) => l.map(q).join(',')).join('\n') + '\n'], { type: 'text/csv' })), download: 'lens_label_answers.csv' }) as HTMLAnchorElement
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
async function loadPeople() { const { data, error } = await sb!.from('lens_label_people').select('code,slot,uid,email,joined_at').order('slot'); if (error) throw error; people = data as Person[] }
async function add(list: Answer[]) {
  let changed = false
  // answers to posts that are no longer in the set stay in the database and are not counted here
  for (const a of list.filter((x) => text.has(x.post_id))) { const o = answers.get(id(a)); if (!o || o.updated_at !== a.updated_at) { answers.set(id(a), a); fresh = id(a); changed = true } }
  if (changed && list.some((a) => !who(a.uid))) await loadPeople()
  if (changed) draw()
}
// Live events bring each answer; the check every 5 seconds picks up anything they missed.
let last = ''
async function check() {
  if (document.hidden) return
  try { const old = people.map((p) => p.uid).join(); await loadPeople(); const l = await loadAnswers(last ? { since: last } : {}); for (const a of l) if (a.updated_at > last) last = a.updated_at; await add(l); if (old !== people.map((p) => p.uid).join()) draw() } catch { /* next round */ }
}
async function boot() {
  await signedIn('ادخل بحسابك', 'النتايج بتظهر لصاحب المشروع بس.')
  const m = await me()
  if (!m.admin) { $('card').replaceWith(el('div', { className: 'card', id: 'card' }, el('h2', {}, 'الصفحة دي مش ليك'), el('p', {}, 'النتايج بتظهر لصاحب المشروع بس. لو إنت هو، اعمل خروج وادخل بحسابك.'), el('a', { href: '/label/' }, 'روح لصفحة التصنيف'))); return }
  const [posts] = await Promise.all([loadPosts(m.key!), loadPeople()]); invite = m.invite || ''; $('copy').onclick = copy; order = posts.map((p) => p[0]); text = new Map(posts.map((p) => [p[0], p[1]])); about = new Map(posts.map((p) => [p[0], p[2]]))
  await check(); $('gate').hidden = true; $('res').hidden = false; $('csv').hidden = false; draw()
  sb!.channel('label-results').on('postgres_changes', { event: '*', schema: 'public', table: 'lens_label_answers' }, (e) => { if (e.eventType !== 'DELETE') add([e.new as Answer]) }).on('postgres_changes', { event: '*', schema: 'public', table: 'lens_label_people' }, () => check()).subscribe()
  setInterval(check, 5000); document.addEventListener('visibilitychange', check)
  const set = (v: number) => { view = v; shown = 50; $('v1').setAttribute('aria-pressed', String(v === 1)); $('v2').setAttribute('aria-pressed', String(v === 2)); $('fw').hidden = v !== 1; $('dw').hidden = v !== 2; drawRows() }
  $('v1').onclick = () => set(1); $('v2').onclick = () => set(2); $('fp').onchange = $('fd').onchange = () => { shown = 50; drawRows() }; $('more').onclick = () => { shown += 50; drawRows() }; $('csv').onclick = download
}
boot().catch((e) => { $('card').replaceWith(el('div', { className: 'card', id: 'card' }, el('h2', {}, 'ما فتحتش'), el('p', {}, errText(e)), el('button', { className: 'go', type: 'button', onclick: () => location.reload() }, 'جرّب تاني'))) })
