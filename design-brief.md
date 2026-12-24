# LENS: Design brief (self-contained)

## Product and problem
LENS is an Arabic-first AI social listening product for individuals. It follows what is said about a person's name, their field and their peers, and turns it into one ranked plan that fits the time and budget they have today. Problem: a creator or executive needs to know what is said and what to do first, because dashboards say what happened but not what to do, and time is limited. Stage: prototype to MVP; free pilot.

## Primary user and context
Individual creator or executive (B2C). Short daily sessions, mornings, desktop and phone, Arabic and English (right to left and left to right).

## Concept
Hybrid: **Daily Brief** home (one next move + ranked list) + three lens pages (Name, Field, Peer) for depth + Ask LENS as a secondary tool. Mental model: "Open LENS, see the one thing to do next, act on it; go one level deeper to see why."

## Core flows (condensed)
- First value: sign up → setup (3 short steps, skippable) → collecting state with per-source progress → first brief with a next move.
- Reply: next move or mention → source link, sentiment, urgency → draft reply → edit → copy → mark handled.
- Publish: Field page rising topic with evidence and forecast → plan a post.
- Plan: set minutes and budget → ranked actions with why → tick off.
- Peer: add peer → share of voice. Platforms not yet supported show "Soon".
- Control data: Settings → delete account and data → confirm → signed out.

## Navigation and screens (journey order)
Global: Overview · Name · Field · Peer · Alerts · Decision · Reports · Ask LENS · Plans · Settings; Ctrl+K command menu. Public: Landing, Login, Sign up, Terms, Privacy.
1 Landing (key) · 2 Sign up/in · 3 Setup (key) · 4 **Overview/Daily Brief (key, hero)** · 5 Name (key) · 6 Field (key) · 7 Peer (key) · 8 Decision Plan (key) · 9 Alerts · 10 Reports · 11 Ask LENS · 12 Plans (pilot) · 13 Settings · 14 Terms/Privacy.
Each screen has exactly one primary action (see `ux-brief.md` for the table).

## Hero screen to design first
Overview · Daily Brief. States: collecting, empty, error (a source down), returning.

## UX principles
One next move first · Show why · Honest availability ("Sample", "Soon", "Collecting") · Arabic designed, not translated · Value before effort.

## Brand and tone
Personality: calm, clear, decisive, honest. Must never feel like a noisy dashboard, a generic AI template or a promise it cannot keep. Competitors: Lucidya, Crowd Analyzer, Brand24, Brandwatch, Talkwalker, Meltwater. Existing assets: navy #06133D, blue #1D4BFF, sky #38C6FF; Geist (English) and IBM Plex Sans Arabic; logo mark. No fake customers, logos, testimonials or metrics.

## Platform and accessibility
Responsive web. Breakpoints to verify: 320, 390, 768, 1024, 1280, 1440. WCAG AA contrast, 44px tap targets, visible focus, reduced motion respected, full RTL, light and dark themes.

## Must have vs. won't have
Must: auth, setup, free-source collection, Name/Field/Peer, Decision Plan, alerts, overview, reply drafts, source status, data deletion, Arabic and English, terms and privacy.
Should: PDF report, Ask LENS.
Won't (this version): billing, automatic collection from X, Facebook, Instagram, LinkedIn (visible as "Soon"), team roles, email notifications, native app.
