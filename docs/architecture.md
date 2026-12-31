# Architecture

```
Browser (React, TypeScript, Vite)
 ├─ src/App.tsx            routes, shell, plan gating
 ├─ src/*.tsx              pages (Overview, Name, Field and Peer Lens, Insights, Alerts, Reports, Decision, Ask LENS)
 ├─ src/decision.ts        the decision plan (pure functions, tested)
 ├─ src/nlp.ts             tone and urgency from word lists and rules, topic matching
 ├─ src/collect.ts         collection from the open sources
 ├─ src/plans.ts           plans and what each one opens (can.*)
 └─ src/backend.ts         one data layer: Supabase, Firebase, or the browser alone

Supabase
 ├─ Auth                   email and password, with confirmation
 ├─ PostgreSQL             row rules decide who reads and writes each workspace: owner, admin, analyst, viewer
 └─ Edge Function          supabase/functions/collect: collection, alerts, the read API and the 90-day clean-up

Firebase Hosting           the landing page and the web app
```

**Pipeline:** collect → keep each post once → read tone and urgency → store → lenses and alerts → decision plan.

**Collection** runs in the browser when an owner or an admin opens LENS or presses "Collect now". The Edge Function runs the
same steps on a schedule, so LENS can stay closed. See [supabase/COLLECTOR.md](../supabase/COLLECTOR.md).

**Demo mode:** with no `.env`, the app keeps everything in the browser and offers a demo workspace with invented posts.

**Firebase alone:** `functions/` and `firestore.rules` hold an older version of the data layer that runs on Auth, Firestore and
Cloud Functions. It is still tested, and the live app does not use it.
