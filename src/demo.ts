// Demo workspace: a ready-made account so anyone can open LENS and see every screen filled.
// Everything below is SAMPLE DATA written for the demo. The people who "post" are invented,
// and no number here was collected from a real platform.
import { backend } from './backend'
import type { AlertRule, Peer, Post, Profile, Sentiment, Source } from './types'

export const DEMO_EMAIL = 'demo@lens.app'
export const DEMO_PASSWORD = 'lens-demo'
const DAY = 864e5

export const DEMO_PROFILE: Profile = {
  plan: 'business',
  accountType: 'individual',
  industry: 'Product management',
  fullName: 'Ahmed El Sayyad',
  orgName: 'Ahmed El Sayyad',
  role: 'Product Manager',
  handles: ['Ahmed El Sayyad', 'Hunter', 'ahmdalsayyad', 'Digital Products Community', 'Products Day Egypt'],
  topics: ['#ProductManagement', '#ProductStrategy', '#AIProduct', '#ProductDiscovery', '#BusinessAnalysis', '#Scrum'],
  setupDone: true,
  lang: 'en',
}

const PEERS: { name: string; links: Partial<Record<Source, string>> }[] = [
  { name: 'Nile Product Lab', links: { LinkedIn: 'https://www.linkedin.com/company/sample-nile-product-lab' } },
  { name: 'Delta PM Circle', links: { LinkedIn: 'https://www.linkedin.com/company/sample-delta-pm-circle', Facebook: 'https://facebook.com/sample.delta.pm' } },
  { name: 'Cairo Strategy Desk', links: { X: 'https://x.com/sample_strategy_desk', LinkedIn: 'https://www.linkedin.com/company/sample-cairo-strategy-desk' } },
]

type Row = [d: number, src: Source, author: string, text: string, s: Sentiment, reach: number, reactions: number, flags?: 'u' | 'h']
// d = days ago (fractions allowed), s = sentiment, flags: u = urgent, h = already handled

const NAME: Row[] = [
  [0.1, 'LinkedIn', 'Mona Kamal', 'Ahmed El Sayyad’s post on discovery interviews is the clearest thing I read this week. Saving it for my team.', 'positive', 18400, 612],
  [0.2, 'LinkedIn', 'Youssef Ali', 'I asked Hunter a question in the DMs about the PM bootcamp seat four days ago and nobody answered. Not a great first impression.', 'negative', 3100, 42, 'u'],
  [0.4, 'X', 'Laila Hassan', 'Hunter’s thread on roadmaps vs. outcomes finally made it click for me. Thank you.', 'positive', 9200, 380],
  [0.6, 'LinkedIn', 'Omar Fathy', 'Ahmed El Sayyad is speaking at the product meetup next month. Worth the trip to Mansoura.', 'neutral', 7600, 190],
  [0.8, 'Facebook', 'Sara Nabil', 'طلبت المذكرة من Digital Products Community ومحدش رد عليا من يومين، وعايزة أعرف هتوصل امتى', 'negative', 2400, 31, 'u'],
  [1.1, 'LinkedIn', 'Karim Adel', 'Great breakdown by Ahmed El Sayyad of how to prioritize with limited time. Practical and short.', 'positive', 12100, 455],
  [1.4, 'News', 'Mansoura Tech Weekly', 'Mansoura University graduates build an AI social listening project with a decision layer for small teams.', 'neutral', 26000, 140],
  [1.7, 'X', 'Hana Samir', 'Hunter’s PSM I question bank helped me pass on the first try. Recommend it.', 'positive', 5400, 210],
  [2.0, 'LinkedIn', 'Tarek Mounir', 'Not sure the PSM I material has the right answer on question 112. Can someone from DPC check?', 'negative', 1900, 27, 'u'],
  [2.3, 'Blogs', 'Product Notes Egypt', 'Roundup: five Arabic voices on product management worth following, including Ahmed El Sayyad.', 'positive', 14300, 96],
  [2.6, 'LinkedIn', 'Dina Magdy', 'Attended Hunter’s session on product audits. Clear framework, honest about trade-offs.', 'positive', 6100, 240],
  [3.0, 'Facebook', 'Mahmoud Reda', 'ورشة Products Day Egypt كانت ممتازة، المحتوى عملي وسريع', 'positive', 8800, 330],
  [3.3, 'X', 'Nour El-Din', 'The Products Day Egypt registration page was slow and kept timing out for me.', 'negative', 2100, 35],
  [3.6, 'LinkedIn', 'Rania Fouad', 'Ahmed El Sayyad on LinkedIn: short posts, real examples. One of the few PM accounts I read every time.', 'positive', 11000, 410],
  [4.0, 'Reddit', 'u/pm_in_cairo', 'Anyone tried the DPC PM bootcamp? Seeing Ahmed El Sayyad mentioned a lot lately.', 'neutral', 3400, 58],
  [4.4, 'LinkedIn', 'Sherif Anwar', 'Thank you Hunter for the feedback on my product case study. It changed how I framed the problem.', 'positive', 4700, 188, 'h'],
  [4.8, 'Instagram', 'Aya Mostafa', 'Loved the carousel about product metrics from Hunter. Clean and useful.', 'positive', 5200, 301],
  [5.2, 'X', 'Hesham Tawfik', 'Too much theory in the last PM webinar, I wanted more real cases.', 'negative', 2800, 44],
  [5.6, 'LinkedIn', 'Yara Salem', 'Congratulations to Ahmed El Sayyad on the new role. Well deserved.', 'positive', 9900, 520],
  [6.0, 'Blogs', 'Delta Careers', 'How to move from business analysis to product management: lessons from Ahmed El Sayyad’s articles.', 'positive', 7300, 77],
  [6.5, 'LinkedIn', 'Bassem Gaber', 'Ahmed El Sayyad published a guide to product audits. Bookmarked.', 'neutral', 5900, 160],
  [7.3, 'X', 'Heba Lotfy', 'Hunter’s take on AI product discovery is the best one in Arabic so far.', 'positive', 8300, 290],
  [8.0, 'LinkedIn', 'Ali Khalil', 'The refund for my cancelled training seat still has not arrived after two weeks. Please look into it.', 'negative', 2600, 38, 'h'],
  [8.8, 'Facebook', 'Reem Ashraf', 'سؤال: هل شهادة الحضور في ورشة المنتج معتمدة؟', 'neutral', 1500, 22],
  [9.5, 'LinkedIn', 'Amr Nasser', 'Ahmed El Sayyad’s roadmap template is simple and it works. Using it with my startup.', 'positive', 6800, 230],
  [10.4, 'X', 'Salma Yehia', 'Hunter replied to my question within an hour. Nice to see.', 'positive', 3900, 120],
  [11.5, 'News', 'Egypt Digital Brief', 'Digital Products Community announces a new Products Day Egypt edition.', 'neutral', 21000, 130],
  [12.7, 'LinkedIn', 'Maged Fawzy', 'Interesting debate under Ahmed El Sayyad’s post about when to say no to features.', 'neutral', 4100, 140],
  [13.6, 'LinkedIn', 'Nadine Adel', 'His post on discovery calls changed how I prepare my interviews. Thank you.', 'positive', 5600, 205],
  [15.2, 'Facebook', 'Walid Sami', 'التنظيم في فعالية DPC كان ضعيف، الصوت مش واضح في آخر القاعة', 'negative', 1700, 25],
  [17.5, 'LinkedIn', 'Ola Hegazy', 'Good PM content from Ahmed El Sayyad: direct, no fluff.', 'positive', 4300, 150],
  [19.0, 'X', 'Ziad Hossam', 'Looking for a PSM I prep recommendation. Anyone used the DPC library?', 'neutral', 2200, 40],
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
    [11.2, 'X', 'Nile Product Lab', 'Registration for the March bootcamp is now open.', 'neutral', 5200, 90],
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

const ALERTS: Omit<AlertRule, 'id'>[] = [
  { name: 'Negative spike on my name', type: 'negative_spike', threshold: 3, keyword: '', active: true },
  { name: 'Anyone mentions a refund or a legal step', type: 'keyword', threshold: 1, keyword: 'refund', active: true },
  { name: 'Volume above 30 a day', type: 'volume', threshold: 30, keyword: '', active: false },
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

/** Fill a workspace with the demo account, peers, alerts, pages and posts. Safe to call once per fresh workspace. */
export async function seedDemo(ws: string) {
  const now = Date.now()
  await backend.setProfile(ws, DEMO_PROFILE)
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
  ]
  await backend.addMany(ws, 'posts', posts)
}

/** Sign in to the demo account, creating and filling it the first time. Local (browser-only) mode only. */
export async function openDemo(): Promise<void> {
  try { await backend.signIn(DEMO_EMAIL, DEMO_PASSWORD) } catch {
    // the local store keys data by this id, so the workspace can be filled before the first sign-in
    await seedDemo('u_' + DEMO_EMAIL.toLowerCase().replace(/[^a-z0-9]/g, '_'))
    await backend.signUp(DEMO_EMAIL, DEMO_PASSWORD)
  }
}

/** Replace what is in the current (browser-only) workspace with the demo account's data. */
export async function loadSampleInto(ws: string, existingPostIds: string[]) {
  for (const id of existingPostIds) await backend.remove(ws, 'posts', id)
  await seedDemo(ws)
}
