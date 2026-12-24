# LENS: UX brief (MVP)

Source: `requirements.md`. Chosen concept: **Hybrid** = Daily Brief home (A) + three lens pages (B) + Ask LENS as a secondary tool (C).

## Concepts considered
| Concept | Verdict | Why |
|---|---|---|
| A · Daily Brief (guided, automation-first) | Chosen as the home | Carries the promise "know what to do next"; fastest to value |
| B · Monitoring room (dashboard-first) | Chosen as depth | Users need to see why; Name, Field, Peer pages stay |
| C · Conversational | Kept as secondary (Ask LENS) | Cannot be the daily surface: answers without visible sources lower trust; hardest to build well |
Rejected as the only model: B alone (indistinguishable from other listening tools), C alone (trust and build risk), A alone (no way to explore or verify).

## Mental model
"Open LENS, see the one thing to do next, act on it. If I want to know why, I go one level deeper."

## User journey map
| Stage | Goal | Actions | Feeling | Pain | Opportunity |
|---|---|---|---|---|---|
| Discover | Understand what LENS does | Read landing, see product and plan demo | Curious, skeptical | Sounds like every tool | Real product in the hero; honest "Soon" labels |
| Sign up | Get in fast | Account type, details | Wary of effort | Long forms | Short; value before setup |
| Setup | Tell LENS who to watch | Name, topics, peer | Unsure what to enter | Blank fields | Examples, skip allowed |
| First run | See something real | Wait for first collection | Impatient | Empty screen | Collecting state with progress and per-source status |
| First plan | Trust the result | Read next move, open plan | Testing it | "Is this a guess?" | Show why each action ranks where it does |
| Daily use | Act in minutes | Open brief, reply, publish | Rushed | Noise | One next move; ranked list |
| Week 2 return | Come back | Open brief again | Habit forming | Nothing new | Meaningful change since last visit |
| Leave | Control data | Delete account | Cautious | Hidden controls | One-click, clear deletion |

## User flows
**F1 · First value (core)**
1. Sign up → 2. Setup (name, topics, optional peer; skip allowed) → 3. Overview in collecting state (sources show progress) → 4. First brief appears with a next move.
- Alt: skip setup → brief explains what is missing and offers setup again.
- Failure: a source fails → small notice on that source, others continue; nothing mentions mentions found when none exist; empty result gets a "no mentions yet, check spelling or add a handle" state.

**F2 · Reply to what matters (Name Lens)**
1. Overview next move or list item → 2. Mention detail with source link, sentiment, urgency → 3. Draft a reply → 4. Edit → 5. Copy (toast) → 6. Mark handled.
- Alt: paste a post manually from an unavailable platform. Failure: draft fails → keep text, show retry.

**F3 · Publish before the peak (Field Lens)**
1. Brief or Field page → 2. Rising topic with evidence and forecast confidence → 3. "Plan a post" adds it to the plan.
- Failure: too little data → state "not enough data to forecast yet".

**F4 · Plan my time (Decision Plan)**
1. Open Decision → 2. Set minutes and budget → 3. See ranked plan with why per action → 4. Tick actions off.
- Alt: limits too low → shows "nothing fits" with the smallest action and its cost.

**F5 · Watch a peer (Peer Lens)**
1. Add peer by name → 2. Paste their pages or use public sources → 3. See share of voice.
- Platforms not yet available show "Soon".

**F6 · Control my data**
1. Settings → 2. Delete account and data → 3. Confirm (what is deleted, cannot be undone) → 4. Signed out, confirmation shown.

## Information architecture
- **Global navigation:** Overview (brief) · Name · Field · Peer · Alerts · Decision · Reports · Ask LENS · Plans · Settings.
- **Contextual:** reply drafting from any mention; source status chip on Overview and Settings; command menu (Ctrl+K) to jump anywhere.
- **Public:** Landing, Login, Sign up, Terms, Privacy.

## Screen inventory (journey order)
| # | Screen | Type | Primary action | Content priority | States |
|---|---|---|---|---|---|
| 1 | Landing | Key (marketing) | Open LENS (free pilot) | Promise, product proof, plan demo, how it works, plans preview, FAQ | Reduced motion; mobile |
| 2 | Sign up / Sign in | Supporting | Create account / Sign in | Account type, details | Errors, verify email |
| 3 | Setup (3 steps) | Key | Finish setup | Name, topics, peer; platforms with "Soon" | Skip, validation |
| 4 | **Overview · Daily Brief** | **Key · hero** | Do the next move | Next move, Do next list, collecting/source status, stats, trend | Collecting, empty, error, returning |
| 5 | Name Lens | Key | Draft a reply | Urgent mentions, filters, source link | Empty, loading, no match |
| 6 | Field Lens | Key | Plan a post | Rising topics, evidence, forecast | Too little data |
| 7 | Peer Lens | Key | Add peer | Share of voice, peer posts | No peer, "Soon" platforms |
| 8 | Decision Plan | Key | Follow the plan | Limits, ranked actions with why, totals | Nothing fits, loading |
| 9 | Alerts | Supporting | Create rule | Triggered, why, what to do, rules | Empty |
| 10 | Reports | Supporting | Export PDF | Summary, charts | Empty |
| 11 | Ask LENS | Supporting | Ask | Suggested questions, answer with sources | No data, error |
| 12 | Plans (pilot) | Supporting | Continue free | Pilot notice, plan preview | — |
| 13 | Settings | Supporting | Save | Profile, language, theme, sources status, delete account | Confirm delete |
| 14 | Terms and Privacy | Supporting | — | Plain-language policy | — |

## Hero screen
**Overview · Daily Brief.** It is the core task screen: the next move, the ranked list and the source status all meet there, and it sets the design language for the rest.

## UX principles
1. **One next move first.** Everything else supports it.
2. **Show why.** Every ranking and score explains itself; the method is never hidden.
3. **Honest availability.** "Sample", "Soon" and "Collecting" are always labelled; nothing implies a capability that does not exist.
4. **Arabic is designed, not translated.** Right to left layouts and Arabic type are first-class.
5. **Value before effort.** Setup is short; the first brief arrives with progress shown.
Voice: plain, short, active verbs, sentence case, no hype; errors say what happened and what to do.
