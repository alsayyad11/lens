// Demo workspace: a ready-made account so anyone can open LENS and see every screen filled.
// Everything below is SAMPLE DATA written for the demo. The people who "post" are invented,
// and no number here was collected from a real platform.
import { backend, readOnce } from './backend'
import { DEMO_EMAIL, isDemoPost } from './sample'
import type { AlertRule, Peer, Post, Profile, Sentiment, Source } from './types'

export const DEMO_PASSWORD = 'lens-demo'
const DAY = 864e5

export const DEMO_PROFILE: Profile = {
  plan: 'business',
  accountType: 'individual',
  industry: 'Product management',
  fullName: 'Ahmed El Sayyad',
  orgName: 'Ahmed El Sayyad',
  role: 'Product Manager',
  handles: ['Ahmed El Sayyad', 'ahmdalsayyad'],
  topics: ['#ProductManagement', '#ProductStrategy', '#AIProduct', '#ProductDiscovery', '#BusinessAnalysis', '#Scrum', '#Roadmap', '#ProductAudit', '#CustomerExperience', '#ProductOwner', '#ProductCareers', '#ProductLedGrowth', '#AIAgents', '#UserResearch'],
  setupDone: true,
  lang: 'en',
}

const PEERS: { name: string; links: Partial<Record<Source, string>> }[] = [
  { name: 'Nile Product Lab', links: { LinkedIn: 'https://www.linkedin.com/company/sample-nile-product-lab' } },
  { name: 'Delta PM Circle', links: { LinkedIn: 'https://www.linkedin.com/company/sample-delta-pm-circle', Facebook: 'https://facebook.com/sample.delta.pm' } },
  { name: 'Cairo Strategy Desk', links: { X: 'https://x.com/sample_strategy_desk', LinkedIn: 'https://www.linkedin.com/company/sample-cairo-strategy-desk' } },
  { name: 'Gulf Product Academy', links: { LinkedIn: 'https://www.linkedin.com/company/sample-gulf-product-academy', Instagram: 'https://instagram.com/sample.gulf.product' } },
  { name: 'Agile Arabia', links: { LinkedIn: 'https://www.linkedin.com/company/sample-agile-arabia', Facebook: 'https://facebook.com/sample.agile.arabia' } },
  { name: 'PM Mentor Hub', links: { LinkedIn: 'https://www.linkedin.com/company/sample-pm-mentor-hub', X: 'https://x.com/sample_pm_mentor' } },
  { name: 'Scrum Route Egypt', links: { LinkedIn: 'https://www.linkedin.com/company/sample-scrum-route', Facebook: 'https://facebook.com/sample.scrum.route' } },
  { name: 'Red Sea Product Guild', links: { LinkedIn: 'https://www.linkedin.com/company/sample-red-sea-guild', X: 'https://x.com/sample_red_sea_guild' } },
]

type Row = [d: number, src: Source, author: string, text: string, s: Sentiment, reach: number, reactions: number, flags?: 'u' | 'h']
// d = days ago (fractions allowed), s = sentiment, flags: u = urgent, h = already handled

const NAME: Row[] = [
  [0.1, 'LinkedIn', 'Mona Kamal', 'Ahmed El Sayyad’s post on discovery interviews is the clearest thing I read this week. Saving it for my team.', 'positive', 18400, 612],
  [0.2, 'LinkedIn', 'Youssef Ali', 'I asked Ahmed a question in the DMs about a mentoring slot four days ago and nobody answered. Not a great first impression.', 'negative', 3100, 42, 'u'],
  [0.4, 'X', 'Laila Hassan', 'Ahmed’s thread on roadmaps vs. outcomes finally made it click for me. Thank you.', 'positive', 9200, 380],
  [0.6, 'LinkedIn', 'Omar Fathy', 'Ahmed El Sayyad is speaking at the product meetup next month. Worth the trip to Mansoura.', 'neutral', 7600, 190],
  [0.8, 'Facebook', 'Sara Nabil', 'بعتّ لأحمد الصياد رسالة عن قالب خارطة الطريق ومحدش رد عليا من يومين، وعايزة أعرف هيرد امتى', 'negative', 2400, 31, 'u'],
  [1.1, 'LinkedIn', 'Karim Adel', 'Great breakdown by Ahmed El Sayyad of how to prioritize with limited time. Practical and short.', 'positive', 12100, 455],
  [1.4, 'News', 'Mansoura Tech Weekly', 'Mansoura University graduates build an AI brand listening project with a decision layer for small teams.', 'neutral', 26000, 140],
  [1.7, 'X', 'Hana Samir', 'Ahmed’s case study template helped me prepare for my interviews. Recommend it.', 'positive', 5400, 210],
  [2.0, 'LinkedIn', 'Tarek Mounir', 'Not sure the metrics example in Ahmed’s guide fits B2B tools. Can he clarify?', 'negative', 1900, 27, 'u'],
  [2.3, 'Blogs', 'Product Notes Egypt', 'Roundup: five Arabic voices on product management worth following, including Ahmed El Sayyad.', 'positive', 14300, 96],
  [2.6, 'LinkedIn', 'Dina Magdy', 'Attended Ahmed’s session on product audits. Clear framework, honest about trade-offs.', 'positive', 6100, 240],
  [3.0, 'Facebook', 'Mahmoud Reda', 'ورشة اكتشاف المنتج اللي قدمها أحمد الصياد كانت ممتازة، المحتوى عملي وسريع', 'positive', 8800, 330],
  [3.3, 'X', 'Nour El-Din', 'The registration page for Ahmed’s product audit webinar was slow and kept timing out for me.', 'negative', 2100, 35],
  [3.6, 'LinkedIn', 'Rania Fouad', 'Ahmed El Sayyad on LinkedIn: short posts, real examples. One of the few PM accounts I read every time.', 'positive', 11000, 410],
  [4.0, 'Reddit', 'u/pm_in_cairo', 'Anyone followed Ahmed El Sayyad’s product discovery series? Seeing his name a lot lately.', 'neutral', 3400, 58],
  [4.4, 'LinkedIn', 'Sherif Anwar', 'Thank you Ahmed for the feedback on my product case study. It changed how I framed the problem.', 'positive', 4700, 188, 'h'],
  [4.8, 'Instagram', 'Aya Mostafa', 'Loved the carousel about product metrics from Ahmed. Clean and useful.', 'positive', 5200, 301],
  [5.2, 'X', 'Hesham Tawfik', 'Too much theory in the last PM webinar, I wanted more real cases.', 'negative', 2800, 44],
  [5.6, 'LinkedIn', 'Yara Salem', 'Congratulations to Ahmed El Sayyad on the new role. Well deserved.', 'positive', 9900, 520],
  [6.0, 'Blogs', 'Delta Careers', 'How to move from business analysis to product management: lessons from Ahmed El Sayyad’s articles.', 'positive', 7300, 77],
  [6.5, 'LinkedIn', 'Bassem Gaber', 'Ahmed El Sayyad published a guide to product audits. Bookmarked.', 'neutral', 5900, 160],
  [7.3, 'X', 'Heba Lotfy', 'Ahmed’s take on AI product discovery is the best one in Arabic so far.', 'positive', 8300, 290],
  [8.0, 'LinkedIn', 'Ali Khalil', 'The refund for my cancelled consultation booking still has not arrived after two weeks. Please look into it.', 'negative', 2600, 38, 'h'],
  [8.8, 'Facebook', 'Reem Ashraf', 'سؤال: هل أحمد الصياد هيقدم ورشة تانية عن مراجعة المنتجات؟', 'neutral', 1500, 22],
  [9.5, 'LinkedIn', 'Amr Nasser', 'Ahmed El Sayyad’s roadmap template is simple and it works. Using it with my startup.', 'positive', 6800, 230],
  [10.4, 'X', 'Salma Yehia', 'Ahmed replied to my question within an hour. Nice to see.', 'positive', 3900, 120],
  [11.5, 'News', 'Egypt Digital Brief', 'Ahmed El Sayyad named among the Arabic product voices to follow this year.', 'neutral', 21000, 130],
  [12.7, 'LinkedIn', 'Maged Fawzy', 'Interesting debate under Ahmed El Sayyad’s post about when to say no to features.', 'neutral', 4100, 140],
  [13.6, 'LinkedIn', 'Nadine Adel', 'His post on discovery calls changed how I prepare my interviews. Thank you.', 'positive', 5600, 205],
  [15.2, 'Facebook', 'Walid Sami', 'تنظيم اللقاء الأخير كان ضعيف، الصوت مش واضح في آخر القاعة', 'negative', 1700, 25],
  [17.5, 'LinkedIn', 'Ola Hegazy', 'Good PM content from Ahmed El Sayyad: direct, no fluff.', 'positive', 4300, 150],
  [19.0, 'X', 'Ziad Hossam', 'Looking for a product case study template. Anyone used Ahmed’s?', 'neutral', 2200, 40],
]

type FRow = [d: number, src: Source, author: string, text: string, s: Sentiment, reach: number, reactions: number]
const FIELD: FRow[] = [
  // #AIProduct: rising (many in the last 7 days, one earlier)
  [0.3, 'LinkedIn', 'Maya Ibrahim', 'Why most #AIProduct features fail: they start from the model, not from the job to be done.', 'neutral', 24000, 910],
  [0.9, 'X', 'Adam Rizk', 'Evaluating an LLM feature takes more work than building it. #AIProduct', 'neutral', 15500, 640],
  [1.5, 'Blogs', 'Product Sense', 'A practical checklist for #AIProduct discovery: data, risk, and a fallback for bad answers.', 'positive', 12900, 330],
  [2.2, 'LinkedIn', 'Farah Nabil', 'Great talk on #AIProduct roadmaps: ship narrow, measure, widen. Loved it.', 'positive', 20100, 880],
  [3.4, 'Reddit', 'u/prod_thinker', 'How do you scope an #AIProduct MVP without a data team?', 'neutral', 6200, 150],
  [4.6, 'News', 'Tech Pulse', 'Companies shift budgets toward #AIProduct teams, hiring for product managers grows.', 'positive', 38000, 410],
  [5.8, 'LinkedIn', 'Omar Sedky', '#AIProduct is overhyped in many teams, expectations are far above what the tools do today.', 'negative', 9600, 360],
  [10.5, 'LinkedIn', 'Sara Ghoneim', 'First steps into #AIProduct for product managers.', 'neutral', 7100, 190],
  // #ProductDiscovery: rising
  [0.5, 'LinkedIn', 'Nadia Samir', 'Five discovery interviews beat fifty survey answers. #ProductDiscovery', 'positive', 17200, 700],
  [1.8, 'X', 'Hossam Wahba', 'Teams skip #ProductDiscovery when deadlines are tight, then pay for it in rework.', 'neutral', 8700, 260],
  [3.1, 'Blogs', 'Lean Egypt', 'Opportunity solution trees in practice: a #ProductDiscovery walkthrough.', 'positive', 9400, 180],
  [5.0, 'LinkedIn', 'Tamer Hosny', 'Our #ProductDiscovery process was too slow, we cut it from six weeks to two.', 'positive', 11800, 450],
  [11.0, 'LinkedIn', 'Dalia Farouk', 'Notes from a #ProductDiscovery workshop.', 'neutral', 4300, 90],
  // #ProductManagement and #ProductStrategy: steady
  [0.7, 'LinkedIn', 'Khaled Barakat', 'The best #ProductManagement habit I built: write the decision, the reason, and what would change my mind.', 'positive', 21500, 840],
  [2.7, 'X', 'Mariam Adel', 'Stakeholders do not need more updates. They need clearer trade-offs. #ProductManagement', 'neutral', 7200, 240],
  [4.2, 'LinkedIn', 'Wael Saad', '#ProductManagement interviews in Egypt: what hiring managers look for.', 'neutral', 13600, 500],
  [6.7, 'Reddit', 'u/roadmap_rookie', 'Is #ProductManagement still a good career for fresh graduates?', 'neutral', 5100, 120],
  [8.9, 'LinkedIn', 'Hadeer Fathy', 'A bad roadmap is a list of features. A good one is a list of bets. #ProductStrategy', 'positive', 16800, 640],
  [12.0, 'Blogs', 'Strategy Journal', 'Why most #ProductStrategy documents are never read, and how to fix it.', 'neutral', 8200, 100],
  [14.5, 'LinkedIn', 'Hazem Lotfy', '#ProductStrategy without a clear customer is just a plan for a company.', 'neutral', 9300, 300],
  [1.2, 'LinkedIn', 'Ahmed Gamal', 'Business analysts: your best value is turning vague requests into testable requirements. #BusinessAnalysis', 'positive', 7800, 260],
  [6.1, 'X', 'Eman Tarek', 'A short guide to user stories that engineers actually read. #BusinessAnalysis', 'positive', 4900, 140],
  [9.7, 'LinkedIn', 'Rami Nour', 'Moving from #BusinessAnalysis to product: the skills that transfer.', 'neutral', 6600, 170],
  [2.5, 'LinkedIn', 'Ghada Ali', 'Sprint reviews should show outcomes, not just demos. #Scrum', 'neutral', 8800, 280],
  [7.4, 'Reddit', 'u/scrum_curious', 'Is the Scrum Master role disappearing? #Scrum', 'neutral', 3700, 95],
  [13.0, 'LinkedIn', 'Mostafa Reda', 'Scrum Guide changes explained in plain language. #Scrum', 'positive', 7000, 210],
]

const PEER_ROWS: Record<string, FRow[]> = {
  'Nile Product Lab': [
    [0.4, 'LinkedIn', 'Nile Product Lab', 'Free live session this Thursday: how to run a product audit in one afternoon.', 'positive', 15400, 520],
    [2.1, 'LinkedIn', 'Nile Product Lab', 'New cohort for product analytics opens next week, 40 seats.', 'neutral', 9800, 210],
    [4.5, 'Facebook', 'Nile Product Lab', 'Recap of last week’s workshop with templates attached.', 'positive', 7600, 180],
    [7.9, 'LinkedIn', 'Nile Product Lab', 'Case study: how a logistics team cut support tickets by redesigning onboarding.', 'positive', 12300, 400],
    [11.2, 'X', 'Nile Product Lab', 'Registration for the March cohort is now open.', 'neutral', 5200, 90],
  ],
  'Delta PM Circle': [
    [0.9, 'LinkedIn', 'Delta PM Circle', 'Community AMA with three heads of product, Sunday 8 pm Cairo time.', 'positive', 11300, 360],
    [3.2, 'Facebook', 'Delta PM Circle', 'Members complain the last event started 40 minutes late.', 'negative', 3100, 66],
    [6.0, 'LinkedIn', 'Delta PM Circle', 'Weekly reading list: five articles on prioritization.', 'neutral', 6400, 130],
    [9.4, 'Instagram', 'Delta PM Circle', 'Behind the scenes of our member meetup in Alexandria.', 'positive', 8100, 450],
  ],
  'Cairo Strategy Desk': [
    [1.3, 'X', 'Cairo Strategy Desk', 'Thread: seven questions to ask before approving a roadmap.', 'positive', 19000, 810],
    [3.9, 'LinkedIn', 'Cairo Strategy Desk', 'Our report on how Egyptian startups plan their first AI feature is out.', 'positive', 22400, 760],
    [5.5, 'LinkedIn', 'Cairo Strategy Desk', 'Hiring: two product strategy associates.', 'neutral', 7700, 120],
    [8.3, 'X', 'Cairo Strategy Desk', 'Slides from yesterday’s keynote, link in the first comment.', 'neutral', 9100, 250],
    [12.8, 'LinkedIn', 'Cairo Strategy Desk', 'Several readers say our latest newsletter was too long. Fair point, we will shorten it.', 'negative', 3600, 70],
  ],
}


// ---- Bulk sample posts: about 300 across 30 days, generated from fixed templates with a fixed seed ----
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const AUTHORS = ['Mona Kamal', 'Youssef Ali', 'Laila Hassan', 'Omar Fathy', 'Sara Nabil', 'Karim Adel', 'Hana Samir', 'Tarek Mounir', 'Dina Magdy', 'Mahmoud Reda', 'Nour El-Din', 'Rania Fouad', 'Sherif Anwar', 'Aya Mostafa', 'Hesham Tawfik', 'Yara Salem', 'Bassem Gaber', 'Heba Lotfy', 'Ali Khalil', 'Reem Ashraf', 'Amr Nasser', 'Salma Yehia', 'Maged Fawzy', 'Nadine Adel', 'Walid Sami', 'Ola Hegazy', 'Ziad Hossam', 'Maya Ibrahim', 'Adam Rizk', 'Farah Nabil', 'Omar Sedky', 'Nadia Samir', 'Hossam Wahba', 'Tamer Hosny', 'Dalia Farouk', 'Khaled Barakat', 'Mariam Adel', 'Wael Saad', 'Hadeer Fathy', 'Hazem Lotfy', 'Ghada Ali', 'Mostafa Reda', 'Lina Sherif', 'Fady Morcos', 'Jana Essam', 'Ibrahim Zaki', 'Rana Medhat', 'Seif Alaa', 'Malak Tarek', 'Abdelrahman Nabil']
const SRC_W: Source[] = ['LinkedIn', 'LinkedIn', 'LinkedIn', 'LinkedIn', 'X', 'X', 'Facebook', 'Blogs', 'News', 'Reddit', 'Instagram', 'Mastodon']

// topic -> [positive/neutral/negative templates]; {T} is the hashtag
const FIELD_T: Record<string, { pos: string[]; neu: string[]; neg: string[]; boost: number }> = {
  '#ProductManagement': { boost: 1, pos: ['The best {T} habit: write the decision, the reason, and what would change your mind.', 'Great {T} advice: say no to a feature in writing, with the trade-off.'], neu: ['What does a {T} career path look like in Egypt today? {T}', 'Thread: how {T} teams split work between discovery and delivery.'], neg: ['Most {T} job posts ask for ten skills and pay for two. {T}'] },
  '#ProductStrategy': { boost: 1, pos: ['A strategy that fits on one page gets used. {T}', 'Love this framework for turning goals into bets. {T}'], neu: ['How do you connect {T} to quarterly planning? {T}'], neg: ['Most {T} decks are written once and never opened again. {T}'] },
  '#AIProduct': { boost: 3, pos: ['Shipped a narrow {T} feature in three weeks and users love it.', 'Great checklist for {T} discovery: data, risk, fallback. {T}'], neu: ['How do you measure quality for an {T} feature? {T}', 'Why {T} roadmaps need an evaluation plan before a launch date.'], neg: ['{T} is overhyped: expectations are far above what the tools do today.', 'Our {T} pilot failed because nobody owned the data. {T}'] },
  '#ProductDiscovery': { boost: 2.5, pos: ['Five interviews beat fifty survey answers. {T}', 'We cut {T} from six weeks to two and learned more.'], neu: ['Opportunity solution trees in practice. {T}', 'How to recruit interviewees fast. {T}'], neg: ['Teams skip {T} under deadline pressure and then pay in rework.'] },
  '#BusinessAnalysis': { boost: 1, pos: ['Business analysts turn vague requests into testable requirements. {T}', 'A short guide to user stories engineers actually read. {T}'], neu: ['Moving from {T} to product: the skills that transfer.'], neg: ['Requirements documents nobody reads are the most expensive kind. {T}'] },
  '#Scrum': { boost: 1, pos: ['Sprint reviews that show outcomes, not demos, change the room. {T}'], neu: ['Is the Scrum Master role changing? {T}', 'Scrum Guide changes explained in plain language. {T}'], neg: ['Daily scrums that turn into status meetings are a symptom. {T}'] },
  '#Roadmap': { boost: 1.2, pos: ['A roadmap of bets beats a list of features. {T}'], neu: ['How far ahead should a {T} go? {T}', 'Now, next, later: a simple {T} format that works.'], neg: ['Our {T} became a promise list and trust dropped. {T}'] },
  '#ProductAudit': { boost: 1.4, pos: ['A one-afternoon {T} found three fixes worth a week of work.', 'Clear {T} checklist: onboarding, activation, retention. {T}'], neu: ['What does a good {T} report include? {T}'], neg: ['A {T} without access to the data is just an opinion.'] },
  '#CustomerExperience': { boost: 1.2, pos: ['Great {T} starts with the support inbox. {T}'], neu: ['Mapping a {T} journey in one workshop. {T}'], neg: ['Customers wait days for an answer and call it a good {T}? No. {T}'] },
  '#ProductOwner': { boost: 1, pos: ['Great {T} habit: refine the backlog with the people who build it.'], neu: ['What does a {T} do all day? {T}', 'Becoming a {T}: first 90 days. {T}'], neg: ['Many teams give a {T} the title but not the authority. {T}'] },
  '#ProductCareers': { boost: 1.3, pos: ['Got my first offer after rebuilding my portfolio around case studies. {T}', 'Study plan that worked for me when moving into product. {T}'], neu: ['Which skills matter most for {T}? {T}'], neg: ['Entry roles asking for five years of experience. {T}'] },
  '#ProductLedGrowth': { boost: 1.5, pos: ['{T} done right: let the product do the selling. {T}'], neu: ['Is {T} right for B2B tools in the Gulf? {T}'], neg: ['{T} without activation metrics is a hope, not a strategy.'] },
  '#AIAgents': { boost: 3.2, pos: ['Our {T} cut triage time in half in a month.', 'Practical guide to scoping {T} for support. {T}'], neu: ['How do you test {T} before they touch customers? {T}'], neg: ['{T} fail quietly. Monitoring is the hard part.', 'Most {T} demos hide the failure cases. {T}'] },
  '#UserResearch': { boost: 1.3, pos: ['Great {T} tip: ask about the last time, not the next time.'], neu: ['Synthesizing {T} notes in an hour. {T}'], neg: ['Leading questions ruin {T} interviews. {T}'] },
}
const NAME_T: { s: Sentiment; src: Source[]; t: string; u?: boolean }[] = [
  { s: 'positive', src: ['LinkedIn', 'X'], t: 'Ahmed El Sayyad’s post on {X} is the clearest thing I read this week.' },
  { s: 'positive', src: ['LinkedIn'], t: 'Ahmed explains {X} without fluff. Saved for my team.' },
  { s: 'positive', src: ['LinkedIn', 'Facebook'], t: 'Thanks Ahmed El Sayyad, your feedback on my case study about {X} changed how I framed it.' },
  { s: 'positive', src: ['Instagram', 'X'], t: 'Loved the carousel from Ahmed about {X}. Clean and useful.' },
  { s: 'positive', src: ['Facebook'], t: 'شرح أحمد الصياد لموضوع {X} كان عملي وسريع' },
  { s: 'positive', src: ['Facebook', 'X'], t: 'مقال أحمد الصياد عن {X} ساعدني في المقابلة، أنصح بيه' },
  { s: 'positive', src: ['Blogs'], t: 'Worth following: Ahmed El Sayyad on {X}, short posts with real examples.' },
  { s: 'neutral', src: ['LinkedIn'], t: 'Ahmed El Sayyad will speak about {X} at the next meetup.' },
  { s: 'neutral', src: ['Reddit'], t: 'Has anyone followed Ahmed’s series on {X}? His name keeps coming up.' },
  { s: 'neutral', src: ['News'], t: 'A product newsletter features Ahmed El Sayyad’s take on {X}.' },
  { s: 'neutral', src: ['X', 'LinkedIn'], t: 'Debate under Ahmed’s post: when should a product team say no about {X}?' },
  { s: 'negative', src: ['LinkedIn', 'X'], t: 'The last talk on {X} had too much theory and too few real cases.' },
  { s: 'negative', src: ['Facebook'], t: 'التسجيل في اللقاء عن {X} كان بطيء والصفحة بتفصل' },
  { s: 'negative', src: ['LinkedIn'], t: 'I sent Ahmed a message about {X} a week ago and have not had an answer yet.', u: true },
  { s: 'negative', src: ['Facebook', 'LinkedIn'], t: 'محدش رد عليا بخصوص {X} من أكتر من أسبوع', u: true },
]
const TOPIC_PHRASES = ['discovery interviews', 'product audits', 'roadmaps', 'prioritization', 'AI product discovery', 'case study writing', 'customer experience', 'product strategy', 'user stories', 'OKRs']
const PEER_T = ['Free live session this week: {X}.', 'New cohort on {X} opens next week.', 'Recap of our workshop on {X}, templates attached.', 'Case study: how a team improved results with {X}.', 'Weekly reading list: five articles on {X}.', 'Members say the last event started late. We hear you.', 'Hiring: product associates for {X}.', 'Behind the scenes of our meetup about {X}.']
const PEER_NEG = ['Members say the last event started late. We hear you.', 'Several readers found our latest post too long. Fair point.']

function bulk(now: number, peers: Peer[]): Omit<Post, 'id'>[] {
  const r = rng(20260512), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const out: Omit<Post, 'id'>[] = []
  const reach = (base: number) => Math.round(base * (0.25 + r() * r() * 5))
  const when = (recent = 1) => { const x = Math.pow(r(), 1 / (1 + 0.55 * recent)); return (1 - x) * 29.6 * DAY }
  const mk = (lens: Post['lens'], source: Source, author: string, text: string, sentiment: Sentiment, base: number, recent: number, extra: Partial<Post> = {}) => {
    const rc = reach(base); out.push({ lens, author, source, text, sentiment, reach: rc, reactions: Math.round(rc * (0.02 + r() * 0.05)), ts: now - Math.round(when(recent)), ...extra })
  }
  // field lens
  for (const [tag, t] of Object.entries(FIELD_T)) {
    const n = Math.round(9 * t.boost)
    for (let i = 0; i < n; i++) {
      const roll = r(), bucket = roll < 0.42 ? t.pos : roll < 0.82 ? t.neu : t.neg
      const sentiment: Sentiment = bucket === t.pos ? 'positive' : bucket === t.neu ? 'neutral' : 'negative'
      mk('field', pick(SRC_W), pick(AUTHORS), pick(bucket).replace(/\{T\}/g, tag), sentiment, 6000 + r() * 9000, t.boost >= 2 ? 2.2 : 1)
    }
  }
  // name lens
  for (let i = 0; i < 60; i++) {
    const t = pick(NAME_T), src = pick(t.src)
    const open = !!t.u && r() < 0.6
    mk('name', src, pick(AUTHORS), t.t.replace(/\{X\}/g, pick(TOPIC_PHRASES)), t.s, 4000 + r() * 9000, 1, { ...(t.u && open ? { urgent: true } : {}), ...(r() < 0.18 && t.s !== 'positive' ? { handled: true } : {}) })
  }
  // peers
  peers.forEach((pe, k) => {
    const n = 12 + (k % 3) * 3
    for (let i = 0; i < n; i++) {
      const neg = r() < 0.12, t = neg ? pick(PEER_NEG) : pick(PEER_T).replace(/\{X\}/g, pick(TOPIC_PHRASES))
      const src: Source = k % 3 === 0 ? pick(['LinkedIn', 'LinkedIn', 'Instagram']) : k % 3 === 1 ? pick(['LinkedIn', 'Facebook', 'LinkedIn']) : pick(['X', 'LinkedIn', 'X'])
      mk('peer', src, pe.name, t, neg ? 'negative' : r() < 0.5 ? 'positive' : 'neutral', 7000 + k * 2500 + r() * 8000, 1, { peerId: pe.id })
    }
  })
  return out
}

const ALERTS: Omit<AlertRule, 'id'>[] = [
  { name: 'Negative spike on my name', type: 'negative_spike', threshold: 3, keyword: '', active: true },
  { name: 'Anyone mentions a refund or a legal step', type: 'keyword', threshold: 1, keyword: 'refund', active: true },
  { name: 'Volume above 30 a day', type: 'volume', threshold: 30, keyword: '', active: false },
  { name: 'Anyone mentions a webinar', type: 'keyword', threshold: 1, keyword: 'webinar', active: true },
  { name: 'Anyone mentions a meetup', type: 'keyword', threshold: 1, keyword: 'meetup', active: true },
]

const toPost = (lens: Post['lens'], r: Row | FRow, now: number, peerId?: string): Omit<Post, 'id'> => {
  const [d, source, author, text, sentiment, reach, reactions, flag] = r as Row
  const ts = now - Math.round(d * DAY)
  return {
    lens, author, source, text, sentiment, reach, reactions, ts,
    ...(peerId ? { peerId } : {}),
    ...(flag === 'u' ? { urgent: true } : {}),
    ...(flag === 'h' ? { handled: true } : {}),
  }
}

/** Old complaints in the demo are dealt with, the way they would be in a team that uses LENS: half this week, half the week before, each with the time it took. */
function settle(posts: Omit<Post, 'id'>[], now: number): Omit<Post, 'id'>[] {
  const HOUR = 36e5
  let k = 0
  return posts.map((p) => {
    if (p.lens !== 'name' || !(p.handled || (p.sentiment === 'negative' && now - p.ts > 10 * DAY))) return p
    const recent = k % 2 === 0, took = (recent ? 1 + (k % 5) : 4 + (k % 7)) * HOUR, back = (recent ? 0.5 + (k % 6) : 7.5 + (k % 6)) * DAY
    k++
    const openedAt = Math.max(p.ts + HOUR / 2, now - back - took), handledAt = openedAt + took
    return handledAt < now ? { ...p, handled: true, openedAt, handledAt } : p
  })
}

/** Fill a workspace with the demo account, peers, alerts, pages and posts. Safe to call once per fresh workspace. */
export async function seedDemo(ws: string) {
  const now = Date.now()
  await backend.setProfile(ws, { ...DEMO_PROFILE, sampleVersion: DEMO_VERSION })
  await backend.addMany(ws, 'pages', [{ platform: 'LinkedIn', name: 'Ahmed El Sayyad', url: 'https://www.linkedin.com/in/ahmdalsayyad/' }])
  await backend.addMany(ws, 'alerts', ALERTS)
  const peers: Peer[] = []
  for (const p of PEERS) {
    await backend.add(ws, 'peers', p)
  }
  // peers need ids to attach posts: read them back once
  await new Promise<void>((res) => { let done = false; const un = backend.subscribe(ws, 'peers', (rows) => { if (done) return; done = true; rows.forEach((r) => peers.push(r as Peer)); res() }); if (done) un() ; else setTimeout(un, 0) })
  const posts: Omit<Post, 'id'>[] = [
    ...NAME.map((r) => toPost('name', r, now)),
    ...FIELD.map((r) => toPost('field', r, now)),
    ...peers.flatMap((pe) => (PEER_ROWS[pe.name] || []).map((r) => toPost('peer', r, now, pe.id))),
    ...bulk(now, peers),
  ]
  await backend.addMany(ws, 'posts', settle(posts, now))
}

const DEMO_VERSION = 'sample-v6'
const COLLS = ['posts', 'peers', 'alerts', 'pages'] as const
const isSample = (profile: any) => Array.isArray(profile?.handles) && profile.handles.includes('ahmdalsayyad')

/** Re-fill a workspace that holds the sample data when this build ships newer sample data (the old rows are replaced). */
let refreshing: Promise<void> | null = null
export function ensureFreshDemo(ws: string, profile: any): Promise<void> {
  if (!isSample(profile) || profile.sampleVersion === DEMO_VERSION) return Promise.resolve()
  if (!refreshing) refreshing = refreshDemo(ws).finally(() => { refreshing = null })
  return refreshing
}
async function refreshDemo(ws: string) {
  // mentions the owner collected or typed in stay: only the demo posts are replaced
  for (const name of COLLS) await backend.removeMany(ws, name, (await readOnce<Post>(ws, name)).filter((r) => name !== 'posts' || isDemoPost(r, true)).map((r) => r.id))
  await seedDemo(ws)
}

/** Sign in to the demo account, creating and filling it the first time. Local (browser-only) mode only. */
export async function openDemo(): Promise<void> {
  const ws = 'u_' + DEMO_EMAIL.toLowerCase().replace(/[^a-z0-9]/g, '_')
  try { await backend.signIn(DEMO_EMAIL, DEMO_PASSWORD) } catch {
    // the local store keys data by this id, so the workspace can be filled before the first sign-in
    await seedDemo(ws)
    await backend.signUp(DEMO_EMAIL, DEMO_PASSWORD)
    return
  }
  await ensureFreshDemo(ws, await backend.getProfile(ws))
}

/** Replace what is in the current (browser-only) workspace with the demo account's data. */
export async function loadSampleInto(ws: string, existingPostIds: string[]) {
  await backend.removeMany(ws, 'posts', existingPostIds)
  await seedDemo(ws)
}
