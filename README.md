<div align="center">

# LENS

**Brand listening across news, blogs, app reviews, forums and open social networks, with a daily plan of what to do next.**

[Live app](https://lens-listen.web.app/) · [Decision plan](docs/decision-engine.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)

![CI](https://github.com/alsayyad11/lens/actions/workflows/ci.yml/badge.svg)

</div>

LENS listens to what is said in public about **you** (Name Lens), your **field** (Field Lens) and your **competitors**
(Peer Lens). Then it answers the next question: with the time and the budget you have today, what should you do first?

![Decision plan](docs/img/decision-plan.png)

LENS is a graduation project at the Faculty of Computers and Information Sciences, Mansoura University, 2026/2027.

## Try it
- **Online:** open the [live app](https://lens-listen.web.app/) and create an account. It is free during the pilot.
- **Without an account:** download `LENS.html`, open it and press "Open the demo workspace". Every post in it is invented.

## Run it on your machine
```
nvm use            # Node 20
npm ci
npm run dev        # http://localhost:5173, demo mode, no keys needed
```
With no `.env` file, everything is kept in the browser.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run typecheck` | TypeScript check |
| `npm test` | Tests of the web app and the server collector |
| `npm run test:all` | Typecheck, web tests and Cloud Functions tests |
| `npm run build` | Production build |
| `npm run build:single` | Rebuild the one-file `LENS.html` |
| `npm run build:collector` | Rebuild the server collector after changing its code |
| `npm run plans` | Write the plans and prices of `src/plans.json` into the landing page (the app reads the same file) |

## What is in it
| Area | What it does |
|---|---|
| Accounts | Company or personal, email confirmation, password reset. Team roles: owner, admin, analyst, viewer |
| Overview | What matters today, the three lenses and today's plan |
| Lenses | Name Lens (search, filters, tone by day), Field Lens (topics and trends), Peer Lens (share of voice) |
| Mentions | The full post, a reply draft, a private note, mark as handled |
| Decision | The actions worth the most inside your time and budget, and which topics are expected to rise |
| Insights | Reputation score, themes, what people want, who shapes the talk |
| Alerts | Rules for a negative spike, a word or the volume. Sent to Telegram, Slack or a webhook |
| Reports | PDF, CSV and print |
| Ask LENS | Questions about your own mentions. It asks before it sends anything to an online model |
| Your data | Delete your mentions, all your data or your account from Settings |

The interface is in English. Posts are collected and read in any language, with word lists for English and Arabic.

## Sources
| Source | Status |
|---|---|
| Google News, Bing News, blog feeds, App Store reviews, GDELT, Hacker News, Mastodon, Reddit | Open, no key. Reddit can refuse some servers |
| YouTube | Ready in the server collector, needs a free key |
| X, Facebook, Instagram | Not in the live app yet. Only the older Firebase collector reads them, with a paid X key or the token of your own page |
| LinkedIn | No public way to read mentions. Paste the posts instead |

LENS reads public content only and does not follow private people. The server collector deletes collected mentions after
90 days, unless you starred them or wrote a note.

## AI
AI is off until an owner or an admin chooses a provider in Settings (Gemini, Groq, OpenRouter or Claude) and adds a key.
Until then the tone is read with word lists and rules. If the provider fails, LENS goes back to the rules, and the text is
not sent anywhere else.

## Put it online
1. Create a [Supabase](https://supabase.com) project. In the SQL editor run `supabase/schema.sql`, then `supabase/delete-account.sql`.
2. Copy `.env.example` to `.env` and fill in the two `VITE_SUPABASE_` values. The anon key is made to be public. Never put the service key in `.env`.
3. Choose your own Firebase project for hosting: `npx firebase-tools use --add`.
4. Build and publish: `npm run build && npx firebase-tools deploy --only hosting`.
5. To collect every 30 minutes with LENS closed, follow [supabase/COLLECTOR.md](supabase/COLLECTOR.md).

The app can also run on Firebase alone (Auth, Firestore and Cloud Functions). That code is in `functions/` and
`firestore.rules`. The live app does not use it.

## Project layout
```
src/            web app. decision.ts = the plan, nlp.ts = word lists and rules, backend.ts = data (Supabase, Firebase or the browser)
landing/        landing page, copied to / when the site is published
supabase/       database, row rules and the server collector
functions/      the older Firebase collector
docs/           architecture and the decision plan
```
