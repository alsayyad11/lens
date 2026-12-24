# LENS: Requirements (MVP)

## Summary
LENS is an Arabic-first AI social listening product. It follows what is said about a person's name, their field and their peers, then turns it into one plan of actions that fits the time and budget they have today. This document defines the move from prototype to MVP, for individual creators and executives.

## Problem framing
### Problem statement
A creator or executive in the Arab world needs a way to know what is said about them, their field and their peers, and what to do first, because dashboards say what happened but not what to do, and their time and budget are limited.

### Primary user snapshot
An individual building a public name. Splits time between their work and their public presence. Worries that a complaint or a rising topic passes unnoticed. Reads Arabic and English, in several dialects.

### Key scenarios
1. A complaint spreads on one platform: they learn about it early and reply before it grows.
2. A topic in their field starts rising: they publish before the peak.
3. They have one hour: they get a short ranked list of actions that fits it.
4. A peer is moving: they see their share of voice next to the peer's.

### How might we
1. Give real value in the first five minutes with almost no setup?
2. Explain the action plan with confidence without overstating how accurate the weights are?
3. Make the Arabic interface designed, not just translated?
4. Make the user come back in week two?

## Problem
Existing tools are either English-first self-serve (Brand24, Awario, Mention) or Arabic-first and enterprise sales-led (Lucidya, Crowd Analyzer). Most stop at dashboards. Individuals have no Arabic self-serve tool that says what to do next.

## Goals and success metrics
- **Goal:** a working MVP that real people use after the first visit.
- **Success signal at 30 days:** real users who come back in the second week. Working target: 20 users complete setup and open their plan again in week two. (Target is a working number, to be confirmed.)
- **Business model:** free pilot, no billing in this version. Plans stay visible as a preview.

## Users
### Primary user
Individual creator or executive (B2C).
### Secondary users
Small brands and agencies, later. The company account type stays in the product but is not the focus of the MVP.
### Roles and permissions
Single owner per workspace. No team roles in this version.
### Context of use
Daily, short sessions, mostly mornings. Desktop and phone. Arabic and English, right to left and left to right.

## Core jobs (equal weight, joined by the Decision Plan)
1. Know what is said about me and reply to what matters (Name Lens).
2. Know what is moving in my field and publish before the peak (Field Lens).
3. Watch my peers and see my share of voice (Peer Lens).
4. Get one plan that fits my time and budget (Decision Plan).

## Scope
### Must have
- Sign up, sign in, setup, and one-click deletion of account and data.
- Automatic collection from free public sources with no keys: Google News, Bing News, Reddit, Mastodon, GDELT, Hacker News, blogs by RSS.
- Manual paste for platforms without automatic collection.
- Name, Field and Peer lenses, with sentiment (Modern Standard Arabic, Egyptian and Gulf) and urgency per mention.
- Decision Plan with time and budget limits, described honestly (weights are design values calibrated in the pilot).
- Alerts (in app), overview with the next move, reply drafts.
- Arabic and English, full right-to-left, responsive web, WCAG AA.
- Source status and last update time. A visible collecting state on first run.
- Terms and privacy pages before launch. Every mention links to its source.
### Should have
- PDF report export.
- Ask LENS questions answered from the user's own data.
### Won't have (this version)
- Billing and payments.
- Automatic collection from X, Facebook, Instagram and LinkedIn. These platforms stay visible in the interface and on the landing page, clearly marked "Soon". Nothing implies they work today.
- Team roles, email notifications, native mobile app.

## Content and data
Public posts only. Mentions kept 90 days, then deleted. Each mention keeps its source, link, text, time, reach when known, sentiment and urgency. User-pasted posts are stored only for that user.

## Platform and integrations
Responsive web app on Firebase Hosting with a Supabase backend. Free public sources only. No paid APIs.

## Constraints
Free tools only. No new paid services. Existing brand: navy #06133D, blue #1D4BFF, sky #38C6FF. Geist for English, IBM Plex Sans Arabic for Arabic. No fake customers, logos, testimonials or metrics in public copy.

## Brand and tone
- Personality: calm, clear, decisive, honest.
- Must never feel: like a noisy dashboard, a generic AI template, or a promise it cannot keep.
- References (liked / disliked): to confirm in phase 2.
- Competitors: Lucidya, Crowd Analyzer, Brand24, Brandwatch, Talkwalker, Meltwater, Awario, Mention.

## Lifecycle
First run: setup, then collecting state, then first plan. Returning: overview with the next move. Account and data deletion in settings.

## Edge cases and states
Empty (no mentions yet), collecting, source down or slow, no results for a name, plan limits too low to fit any action, very long Arabic text, mixed Arabic and English, slow connection.

## Assumptions (signed off)
1. First run shows a collecting state, not an empty screen.
2. Collect now button plus a periodic automatic collection, with per-source status.
3. A failing source shows a small notice and the others continue.
4. 90-day retention.
5. All plans open during the pilot, including the Decision Plan.
6. X, Facebook, Instagram and LinkedIn: manual paste now; visible with a "Soon" mark (changed by the user from "hidden").
7. In-app notifications only.
8. Terms and privacy pages before launch, with source attribution.
9. WCAG AA, full RTL, responsive.

## Open questions
- Exact collection frequency per source and free-source rate limits.
- Whether the 20-user target in week two is right.
- Whether the company account type stays selectable in the MVP.

## Decision log
| Decision | Options considered | Chosen | Why |
|---|---|---|---|
| MVP scope | free auto-collection / manual only / all sources | Free auto-collection | Real value at zero cost |
| First user | small brands / individuals / both | Individuals (B2C) | User's choice |
| Success signal | week-2 return / paying / pilots | Week-2 return | User's choice |
| Billing | none / now / waitlist | Free pilot, no billing | Learn first |
| Core job | name / field / peers / all | All, joined by the plan | User's choice |
| Arabic | MSA+Egyptian+Gulf / MSA+Egyptian / all dialects | MSA, Egyptian, Gulf | Honest accuracy |
| Privacy | public only + delete / + pasted / undecided | Public only, one-click deletion | Trust |
| Unavailable platforms | hidden / visible as Soon | Visible as Soon | User's choice |
