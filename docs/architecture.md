# Architecture

```
Browser (React + Vite + TypeScript)
 ├─ src/App.tsx            routes, shell, plan gating
 ├─ src/*.tsx             pages (Overview, Name/Field/Peer lens, Alerts, Reports, Decision, Ask LENS)
 ├─ src/decision.ts        operations research solvers (pure functions, tested)
 ├─ src/nlp.ts             lexicon sentiment, topic matching (fallback when no AI)
 ├─ src/plans.ts           plans and feature gates (can.*)
 ├─ src/i18n.ts            Arabic dictionary (English phrase → Arabic), RTL
 └─ src/data layer         Firebase (Auth, Firestore) or a localStorage demo backend

Firebase
 ├─ Auth                   email and password, verification
 ├─ Firestore + rules      role-based access: owner / admin / analyst / viewer
 ├─ Hosting                web app
 └─ Cloud Functions        scheduled collection every 30 minutes and on demand
      functions/src/collect.ts   orchestration, de-duplication
      functions/src/sources.ts   News, RSS, Reddit, Mastodon, GDELT, X, Facebook, Instagram
      functions/src/ai.ts        sentiment, summaries, replies (Gemini, Groq, OpenRouter, Claude)
```

**Pipeline:** collect (sources) → de-duplicate → classify (sentiment, topics, urgency) → store → lenses and alerts →
**Decision Engine** (forecast, priority, knapsack, allocation) → recommended plan.

**Demo mode:** with no `.env`, the app runs entirely in the browser with seeded data, so the prototype can be shared as a
static site (GitHub Pages).

**Plans:** the Decision plan is gated by `can.decision` (Business and above) in `src/plans.ts`.
