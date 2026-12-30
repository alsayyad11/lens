<div align="center">

# LENS

**Brand listening across news, blogs and public posts, with an operations research decision layer.**

[Live demo](https://alsayyad11.github.io/lens/) · [Decision Engine](docs/decision-engine.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)

![CI](https://github.com/alsayyad11/lens/actions/workflows/ci.yml/badge.svg)

</div>

LENS listens to what is said about **you** (Name Lens), your **field** (Field Lens) and your **competitors** (Peer Lens),
then tells you what to do about it. Most tools stop at dashboards. LENS adds a **Decision Engine** built on operations
research: it forecasts rising topics, ranks mentions by priority, picks the best actions for your time and budget
(an exact knapsack), and decides where to spend collection effort.

![Decision plan](docs/img/decision-plan.png)

## Quick start
```
nvm use            # Node 20
npm ci
npm run dev        # http://localhost:5173, demo mode, no keys needed
```
| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run typecheck` | TypeScript check |
| `npm test` | Decision Engine tests (brute-force verified) |
| `npm run test:all` | Typecheck + web tests + Cloud Functions tests |
| `npm run build` | Production build |
| `npm run plans` | Write the plans and prices of `src/plans.json` into the landing page (the app reads the same file) |
| `npm run build:single` | Rebuild the one-file `LENS.html` |
| `npm run deploy` | Web app, rules and functions to Firebase |

## Decision Engine
| Problem | Method |
|---|---|
| Which topics will rise? | Least squares trend, R² confidence |
| Which mentions come first? | Weighted score with recency decay |
| Which actions fit my time and budget? | Exact 0/1 knapsack, two constraints, branch and bound |
| Where should collection go? | Concave allocation, greedy marginal gain (optimal) |

Details, formulas and calibration notes: [docs/decision-engine.md](docs/decision-engine.md).

## What is in it
| Area | What it does |
|---|---|
| Accounts | Company (B2B) and Individual (B2C) sign-up, email verification, sign in, password reset, English and Arabic (RTL) |
| Setup | Names and handles, topics and hashtags, peers with a link per platform |
| Lenses | Overview with "what matters today", Name Lens (filters, sentiment by day, top sources, CSV), Field Lens (topics, trends), Peer Lens (share of voice), Your pages |
| Mention detail | Full post, AI summary and topics, **Draft a reply** (Claude), mark as handled |
| Decision plan | Operations research: topic forecast, mention priority, best actions for your time and budget, collection allocation (Business plan) |
| Alerts and reports | Rules (negative spike, keyword, volume) evaluated live; printable report and CSV |
| Ask LENS | Claude answers from your own data (falls back to simple rules without AI) |
| Team | Roles owner / admin / analyst / viewer, invite by email, enforced by Firestore rules |
| Sources | News (Google News), blog RSS/Atom, X API, Facebook Page, Instagram Business, with status and failure messages |
| Collection | Cloud Function every 30 minutes and on demand ("Collect now"), de-duplicates, classifies with Claude (lexicon fallback) |

LinkedIn has no public API for mentions: use **Paste posts**. Facebook and Instagram only expose your own page/account
(posts, comments, tags), not the whole network.

## Deploy (about 20 minutes)
Cloud Functions and the 30-minute schedule need the **Blaze (pay as you go)** plan. Cost at MVP scale is cents per month
plus Claude API usage.

1. Firebase Console: create a project, upgrade to **Blaze**.
2. Build > Authentication > enable **Email/Password**. Build > Firestore Database > create (production mode).
3. Project settings > Your apps > add a **Web app**, copy the config.
4. `cp .env.example .env` and paste the 6 values.
5. Get an Anthropic API key from https://console.anthropic.com
6. Run:
   ```
   npm install
   npx firebase-tools login
   npx firebase-tools use --add                       # choose your project
   (skipped: AI keys are now set in the app, Settings > AI)   # paste the key when asked
   npm run deploy                                     # web app + rules + functions
   ```
7. Open `https://<project-id>.web.app`, create your account, verify the email, finish setup,
   then Settings > Sources and press **Collect now**.

Optional sources: an X API bearer token (needs a paid X API tier with recent search), a Facebook Page access token + Page ID,
an Instagram Business user ID + token. Paste them in Settings > Sources. They are saved in
`users/<workspace>/private/sources`, which Firestore rules allow only the owner and admins to read.

## Single-file build
Open `LENS.html` by double-click for a zero-install demo (rebuild with `npm run build:single`).

## Without Firebase keys
`npm run dev` works with no `.env`: demo mode stores data in the browser, with demo data, team roles and all screens.
Cloud collection and AI replies need the deployed functions.

## Project layout
```
src/            web app (pages, data layer, Arabic strings in i18n.ts, lexicon fallback in nlp.ts, decision.ts = operations research)
functions/src/  collect.ts (orchestration), sources.ts (RSS, X, Facebook, Instagram), ai.ts (Claude), index.ts (functions)
landing/       marketing page, copied to `/` on deploy
supabase/      schema.sql, then delete-account.sql ("Delete my account"); COLLECTOR.md for the server collector
firestore.rules role-based access  |  firebase.json hosting + functions config
```
Tests: `npm test` (Decision Engine) and `cd functions && npm install && npm test` (collectors). CI runs both on every pull request.


## Free AI and free sources (no paid keys needed)

**Chatbot / AI (Settings > AI).** Pick a provider and paste its key; no CLI step and no secret to deploy.
| Provider | Cost | Key from |
|---|---|---|
| Google Gemini | free tier | https://aistudio.google.com/apikey |
| Groq (Llama) | free tier | https://console.groq.com/keys |
| OpenRouter (free models) | free | https://openrouter.ai/keys |
| No key (best effort) | free, may be slow; your mentions are sent to a public endpoint | none |
| Claude | paid | https://console.anthropic.com |

The key powers Ask LENS, reply drafts and sentiment of collected posts. If the provider fails, LENS tries the no-key endpoint, then the built-in rules. AI is off until you choose a provider. In demo mode the browser calls the provider directly; with Firebase the Cloud Functions do.

**Free sources (Settings > Sources):** Google News, Bing News, Reddit, Mastodon (hashtags), GDELT, Hacker News. No keys. Reddit can block some cloud IPs; the status line shows it.

**Report:** Reports > Download PDF (also CSV and Print). **Logo:** replace `public/logo-mark.svg` (app mark), `public/logo.svg` (PDF header) and `public/favicon.svg`; the PNG icons are `public/icon-*.png`.

The old `ANTHROPIC_API_KEY` secret is no longer needed: skip the `functions:secrets:set` step.
