import type { Post, Sentiment, Source, Profile } from './types'

// Lightweight Arabic + English sentiment lexicon. It is a rule-based first pass for the MVP,
// not a trained model. The AI track replaces classify() with the real classifier later.
const POS = ['great','best','love','loved','loves','recommended','thankful','excellent','amazing','good','happy','thanks','thank','recommend','perfect','fast','awesome','delicious','smooth',
  'ممتاز','رائع','حلو','جميل','احسن','أحسن','افضل','أفضل','شكرا','شكراً','بحبه','احببت','أحببت','مذهل','سريع','تحفة','انصح','أنصح','يجنن','عظيم']
const NEG = ['bad','worst','late','delays','delayed','complaints','complaining','crashes','crashed','slow','terrible','awful','hate','angry','refund','scam','broken','nobody answered','disappointed','poor','rude','complaint','cold','never again',
  'سيء','سيئ','وحش','أسوأ','اسوأ','تأخر','متأخر','بطيء','نصب','مشكلة','شكوى','زفت','ما ردوا','محدش رد','غالي','مقرف','خايب','فاشل','مستحيل','تعبان','ردي']
const URGENT = ['scam','refund','legal','lawsuit','sue','nobody answered','fraud','نصب','محامي','قضية','محدش رد','ما ردوا','احتيال']
const NEGATORS = ['not ','no ','never ','مش ','ما ','لا ','مو ']

export const norm = (s: string) => s.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
/** Latin words must stand alone. Arabic keeps the forgiving match, because words carry prefixes and suffixes. */
const wordAt = (t: string, i: number, w: string) => !/^[a-z' ]+$/.test(w) || (!/[a-z]/.test(t[i - 1] || '') && !/[a-z]/.test(t[i + w.length] || ''))
const has = (t: string, w: string) => { for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) if (wordAt(t, i, w)) return true; return false }
const NP = POS.map(norm), NN = NEG.map(norm), NU = URGENT.map(norm)

export function classify(text: string): { sentiment: Sentiment; urgent: boolean } {
  const t = norm(text)
  let score = 0
  const hit = (w: string, sign: number) => {
    let i = t.indexOf(w)
    while (i >= 0) {
      if (!wordAt(t, i, w)) { i = t.indexOf(w, i + 1); continue }
      const before = t.slice(Math.max(0, i - 6), i)
      const negated = NEGATORS.some((n) => before.endsWith(norm(n)))
      score += negated ? -sign * 0.8 : sign
      i = t.indexOf(w, i + w.length)
    }
  }
  NP.forEach((w) => hit(w, 1)); NN.forEach((w) => hit(w, -1))
  const sentiment: Sentiment = score > 0.5 ? 'positive' : score < -0.5 ? 'negative' : 'neutral'
  return { sentiment, urgent: sentiment === 'negative' && NU.some((w) => has(t, w)) }
}

export const matchesAny = (text: string, terms: string[]) => { const t = norm(text); return terms.some((k) => k && t.includes(norm(k.replace(/^#/, '')))) }

/** Words that carry no topic. Kept in the spelling people use, then normalised, so both أن and ان are caught. Words like "late", "expensive" and "refund" are left in: they say what a complaint is about. */
const STOP = new Set((`
the and nor for with without within are was were been being its this that these those from into onto over under about above below between through during you your yours our ours they them their theirs him his she her hers who whom whose which what when where why how
have has had having does did done doing will would shall should can could may might must not yes don doesn didn isn wasn aren weren won wouldn couldn shouldn hasn haven hadn but then than too very just also only even still yet already again ever never always often once here there now soon later ago before after since until while because though although however both each every either neither any all some few more most much many lot lots less least other others another such same own per via etc https http www com
get gets got getting give gives gave given goes going gone went come comes coming came take takes took taken taking make makes made making keep keeps kept put puts let lets see sees saw seen seeing look looks looking looked find finds found think thinks thought know knows knew known want wants wanted need needs needed use uses used using try tries tried trying say says said saying tell tells told ask asks asked read reads reading send sends sent post posts posted posting share shares shared sharing write writes wrote written start started starting talk talks talking follow follows followed following
thing things stuff way ways people person everyone everybody anyone anybody someone somebody nobody none something anything nothing everything one ones two three four five six ten several first second last next new old day days week weeks weekend month months year years today yesterday tomorrow tonight morning evening night time times minute minutes hour hours moment bit part parts kind sort type types case cases point points interest rising short thread tips
really real actually basically literally honestly simply quite rather almost enough pretty little big small great good better best bad worse worst nice amazing awesome excellent perfect lovely cool fine okay happy free worth right wrong true sure love loves loved like likes liked hate thank thanks thankful recommend recommended congratulations congrats welcome please
من في على الى إلى الي عن مع هذا هذه هذي ذلك تلك ده دا دي دول انا أنا انت انتي انتم انتو هو هي هم هما احنا إحنا نحن ان أن إن اني انك انه انها انهم اننا لان لانه لانها عشان علشان بس لكن لو اذا لما عندما حين بينما كمان ايضا برضه برضو جدا اوي قوي كتير كثير كثيرا شوية قليل حاجة حاجات شيء شي حد احد واحد واحدة ناس الناس شخص يعني زي مثل كده كدا كذا هيك هكذا
اللي الذي التي الذين دلوقتي الان الآن الحين اليوم النهاردة امبارح بكرة يوم ايام اسبوع شهر سنة مرة مرات وقت ساعة دقيقة دايما دائما ابدا لسه بقى بقا يبقى كان كانت كانوا كنت كنا يكون تكون ليس ليست مش مو لا ما مفيش مافيش فيه فيها منه منها ليه ليها لهم له لها ليك لك عليه عليها عليهم معاه معاها معانا معايا عنه عنها بيه بيها عند عندي عندك عنده عندهم عندنا
كيف ازاي متى امتى اين فين وين ليش لماذا ايه ايش ماذا هل نعم طيب خلاص تمام والله جديد جديدة اول الأول اخر آخر تاني ثاني غير فقط حتى لحد بين خلال كل كله كلها كلهم بعض نفس نفسه اي ولا او ثم بعد قبل لقد قال قالت قالوا يقول بيقول عمل عملت يعمل بيعمل عايز عايزة عاوز محتاج محتاجة ممكن لازم يجب شفت شوف صار صارت لقيت شكرا متشكر حلو حلوة جميل ممتاز ممتازة رائع رائعة
`).trim().split(/\s+/).map(norm))
/** Arabic joins "and", "so", "with", "for" and "as" to the next word (والناس, بكل), so the word behind them is checked too. */
const isStop = (k: string) => STOP.has(k) || (k.length > 3 && /^[وفبلك]/.test(k) && STOP.has(k.slice(1)))

/** The words that come up most. `word` is the normalised key to match with, `label` is the spelling people used most. `ignore` holds names that are being tracked. */
export function topWords(texts: string[], n = 8, ignore: string[] = []): { word: string; label: string; count: number }[] {
  const skip = new Set(ignore.flatMap((s) => norm(s).split(/[^\p{L}\p{N}_]+/u)).filter(Boolean))
  const seen = new Map<string, { count: number; forms: Map<string, number> }>()
  for (const t of texts) for (const w of t.match(/#?[\p{L}\p{N}\p{M}_]{3,}/gu) || []) {
    const k = norm(w)
    if (isStop(k) || skip.has(k.replace(/^#/, ''))) continue
    const e = seen.get(k) || { count: 0, forms: new Map<string, number>() }
    e.count++; e.forms.set(w, (e.forms.get(w) || 0) + 1); seen.set(k, e)
  }
  const usual = (forms: Map<string, number>) => [...forms.entries()].sort((a, b) => b[1] - a[1])[0][0]
  return [...seen.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, n).map(([word, e]) => ({ word, label: usual(e.forms), count: e.count }))
}

/** Trending hashtags only: plain words like "everyone" or "week" are not trends. */
export function topTags(texts: string[], n = 8, min = 2): { word: string; count: number }[] {
  return topWords(texts, 60).filter((w) => w.word.startsWith('#') && w.count >= min).slice(0, n).map((w) => ({ word: w.label, count: w.count }))
}

export const fmt = (n: number) => (!n ? '—' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.0', '') + 'K' : String(n))
export const ago = (ts: number, lang: 'en' | 'ar' = 'en') => {
  const m = Math.max(1, Math.round((Date.now() - ts) / 60000))
  const [v, u] = m < 60 ? [m, 'm'] : m < 1440 ? [Math.round(m / 60), 'h'] : [Math.round(m / 1440), 'd']
  return lang === 'ar' ? `منذ ${v}${u === 'm' ? 'د' : u === 'h' ? 'س' : 'ي'}` : `${v}${u} ago`
}

// ---- Demo data so a new workspace is never empty ----
const rnd = (a: number, b: number) => Math.floor(a + Math.random() * (b - a + 1))
const pick = <T,>(a: T[]) => a[rnd(0, a.length - 1)]
/** Deal items in shuffled rounds so the same sentence is not repeated until all others were used. */
const dealer = <T,>(a: T[]) => { let q: T[] = []; return () => { if (!q.length) q = [...a].sort(() => Math.random() - 0.5); return q.pop() as T } }
export function demoPosts(p: Profile, peerNames: { id: string; name: string }[]): Omit<Post, 'id'>[] {
  const b = p.orgName || 'Nile Roast'
  const src = ['X', 'Facebook', 'Instagram', 'News', 'Blogs', 'LinkedIn'] as Source[]
  const authors = ['Mona Kamal', 'Youssef Ali', 'Laila Hassan', 'Cairo Business', 'Omar Fathy', 'Sara Nabil', 'Karim Adel', 'Hana Samir']
  const nameTexts = [
    `Order from ${b} arrived two days late and nobody answered the phone.`, `${b} is the best I have had this year, amazing quality.`,
    `Local brands such as ${b} expand delivery ahead of the winter season.`, `طلبي من ${b} اتأخر يومين ومحدش رد على التليفون`,
    `${b} خدمة ممتازة وسريعة، انصح بيها`, `Not happy with ${b}, the support was rude and slow.`, `Thanks ${b} for the quick refund, great service.`,
    `${b} launched a new offer today.`, `تجربتي مع ${b} كانت رائعة جدا`, `Is ${b} a scam? I paid and nothing arrived, I will take legal action.`,
  ]
  const fieldTexts = (p.topics.length ? p.topics : ['#trends', '#market']).flatMap((t) => [
    `Everyone is talking about ${t} this week, interest is rising fast.`, `Why ${t} is getting expensive: a short thread.`, `${t} صار الترند الأول عندنا النهاردة`, `Best tips for ${t} at home, loved this guide.`])
  const peerTexts = (n: string) => [`${n} launched a free delivery offer, great move.`, `${n} new store opens next week.`, `${n} أطلقت عرض جديد على كل المنتجات`, `Customers complain about late deliveries at ${n}.`]
  const out: Omit<Post, 'id'>[] = []
  const now = Date.now()
  const nextName = dealer(nameTexts), nextField = dealer(fieldTexts), nextAuthor = dealer(authors)
  for (let i = 0; i < 24; i++) {
    const text = nextName(); const c = classify(text)
    out.push({ lens: 'name', author: nextAuthor(), source: pick(src), text, ...c, reach: rnd(900, 90000), reactions: rnd(10, 1800), ts: now - rnd(20, 7 * 1440) * 60000, origin: 'demo' as const, recordedAt: now })
  }
  for (let i = 0; i < 24; i++) {
    const text = nextField(); const c = classify(text)
    out.push({ lens: 'field', author: nextAuthor(), source: pick(src), text, ...c, reach: rnd(500, 60000), reactions: rnd(5, 900), ts: now - rnd(20, 7 * 1440) * 60000, origin: 'demo' as const, recordedAt: now })
  }
  const peers = peerNames
  peers.forEach((pe) => { const nextPeer = dealer(peerTexts(pe.name)); for (let i = 0; i < rnd(4, 8); i++) { const text = nextPeer(); const c = classify(text)
    out.push({ lens: 'peer', peerId: pe.id, author: pe.name, source: pick(['X', 'Facebook', 'Instagram'] as Source[]), text, ...c, reach: rnd(900, 70000), reactions: rnd(10, 1500), ts: now - rnd(20, 7 * 1440) * 60000, origin: 'demo' as const, recordedAt: now }) } })
  return out
}

/** Clearly labelled sample posts for one peer, so Peer Lens can be tried without collecting anything. */
export function peerSamplePosts(peer: { id: string; name: string }): Omit<Post, 'id'>[] {
  const now = Date.now()
  const rows: [string, Source, Post['sentiment'], number][] = [
    [`${peer.name} opened a free session on customer discovery this week.`, 'LinkedIn', 'positive', 0.3],
    [`New cohort at ${peer.name}: product analytics, starts next month.`, 'LinkedIn', 'neutral', 1.1],
    [`Recap from ${peer.name}: five lessons from this month's workshop.`, 'Facebook', 'positive', 2.4],
    [`Some attendees said ${peer.name}'s last event started late.`, 'X', 'negative', 3.2],
    [`${peer.name} shared a case study on cutting support tickets.`, 'LinkedIn', 'positive', 4.6],
    [`${peer.name} is hiring a product associate.`, 'LinkedIn', 'neutral', 5.9],
  ]
  return rows.map(([text, source, sentiment, d], i) => ({ lens: 'peer' as const, author: peer.name, source, text, sentiment, reach: 4000 + i * 1300, reactions: 60 + i * 25, ts: now - Math.round(d * 86400000), peerId: peer.id, origin: 'demo' as const, kind: 'post' as const, recordedAt: now }))
}
