# LENS Product Blueprint: competitor features mapped to LENS

Research date: 25 December 2026. This is a plan, not a description of what is live.

**Today** column: ✅ in the code · 🟡 partial · ❌ missing. **Effort:** S (days), M (1-3 weeks), L (1-2 months), XL (a quarter or needs paid data). Effort is a rough estimate for one developer.
**Phase:** MVP / V2 / ENT. **Tier:** S = Starter, P = Pro, A = Agency.

Competitor capabilities are mostly vendor claims. See [Evidence](#7-evidence-and-gaps) for what was and was not read at source.

## 1. The bet

Copying every feature makes LENS a smaller Brandwatch. The position to defend is: **Arabic-first, self-serve, and it tells you what to do next.** Every borrowed feature should feed the Decision Plan.

Three rules for each build:
1. **Show the evidence.** Every score, alert and summary opens the original posts.
2. **End in an action.** A chart that cannot create a plan item is lower priority.
3. **Never imply coverage LENS does not have.** X, Facebook, Instagram and LinkedIn are manual paste until a licensed or official route exists.

## 2. Feature map by module

### 2.1 Data ingestion
| # | Feature | From | Today | Build in LENS / our edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| D1 | 24/7 collection with the app closed | all | 🟡 code in `supabase/functions/collect`, not deployed | Deploy it. Show last run and errors per source. **Highest value per effort** | MVP | S | S |
| D2 | News, blogs, web | Meltwater, Mention | 🟡 GDELT in browser; Google/Bing News and RSS need D1 | Curated Arabic and Egyptian/Gulf RSS pack, one click | MVP | S | S |
| D3 | YouTube videos and comments | Lucidya, Brandwatch | 🟡 video search in server collector | Add free API key, then comments | MVP | P | M |
| D4 | Reddit, Mastodon, Hacker News | Awario, Octolens | ✅ browser | Move to server with D1 | MVP | S | S |
| D5 | Review sites and app stores, Google reviews | Mention, Emplifi, OnClarity | ❌ | Start with app store feeds and the user's own Google Business reviews | V2 | P | M |
| D6 | Own Facebook/Instagram comments and tags | Sprout, Emplifi | 🟡 in Firebase functions only | Port to Supabase collector with official Meta OAuth | V2 | P | L |
| D7 | X search | Lucidya, Brand24 | 🟡 Firebase only, user's paid token | Port as bring-your-own-token add-on so LENS carries no fixed cost | V2 | P add-on | M |
| D8 | Instagram, TikTok, Snapchat, LinkedIn public listening | Lucidya, dima | ❌ paste only | Licensed data provider only, no scraping | ENT | A add-on | XL |
| D9 | Podcasts | Meltwater, Brand24 | ❌ | Transcribe tracked Arabic podcast feeds | ENT | A | L |
| D10 | TV, radio, print | dima, Meltwater | ❌ | Partner or resell. Do not build | ENT | A add-on | XL |
| D11 | Calls, tickets, chats, surveys | OnClarity, Sprinklr | ❌ | CSV import first, helpdesk connectors later | V2 → ENT | A | M → L |
| D12 | Multi-year history | Brandwatch | ❌ 90-day deletion | Keep raw text 90 days. Store **anonymous daily totals** longer for trends. Needs privacy page change | V2 | P/A | M |
| D13 | Manual paste and import | LENS | ✅ paste | Add CSV import and a browser share button for X/LinkedIn posts | MVP | S | S |

### 2.2 Query builder and relevance
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| Q1 | Boolean search (phrase, OR, exclude) | Awario, Brandwatch, Talkwalker | 🟡 Name Lens search only | Apply the same query to collection, alerts and reports | MVP | P | M |
| Q2 | Visual query builder | Brandwatch | ❌ | "Must include / any of / never" chips, with a live preview of matches. No syntax to learn | V2 | S | M |
| Q3 | Arabic spelling and Arabizi expansion | dima | 🟡 letter normalising | Suggest variants of each name: أ/ا, ة/ه, Franco, handles, common typos | MVP | S | M |
| Q4 | AI query assistant | Brandwatch, Talkwalker | ❌ | "I am a nutrition coach in Cairo" → suggested names, topics, exclusions | V2 | P | S |
| Q5 | Namesake and spam muting | Octolens, Awario | ✅ | Add "not about me" button that proposes the exclusion | MVP | S | S |
| Q6 | Saved searches | Talkwalker | ✅ | Let a saved search drive an alert | MVP | P | S |

### 2.3 Arabic dialect and sarcasm NLP
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| N0 | Accuracy benchmark | LENS trust rule | ❌ | 1,000 hand-labelled posts (MSA, Egyptian, Gulf, Franco). Report accuracy per group. **Do this before any claim** | MVP | all | M |
| N1 | Model-based sentiment at collection | all | 🟡 word list; AI tone on demand | Classify in the server collector; word list as fallback; skip already-read posts | MVP | S | M |
| N2 | Egyptian and Gulf dialect handling | Lucidya (claims 17 dialects), dima, Sila (claims 20+) | 🟡 a few words | Start with 3 groups done well and measured. Add Levantine, Maghrebi, Iraqi later | MVP → V2 | S | M |
| N3 | Franco-Arabic (Arabizi) | dima | ❌ | Prompt and benchmark for it; keep Latin text in preprocessing | MVP | S | M |
| N4 | Sarcasm | Lucidya | ❌ | Separate "possibly sarcastic" flag with confidence; user corrects it | V2 | P | M |
| N5 | Correct-the-label loop | Brandwatch (custom classifiers) | ❌ | One tap to fix tone; reuse fixes as examples for that workspace | MVP | S | S |
| N6 | Emotions | Brand24, BrandMentions | ✅ word list | Move to the model in N1 | V2 | P | S |
| N7 | Intent: complaint, question, purchase, praise | Awario, Octolens | ✅ rules | Move to model; feed directly into the Decision Plan | MVP | S | S |
| N8 | Aspect sentiment (price, delivery, service) | Sprinklr, OnClarity | 🟡 tone per keyword | "Why are they unhappy" breakdown with examples | V2 | P | M |

### 2.4 Visual listening
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| V1 | Read text inside images and memes | YouScan, Talkwalker | ❌ | Vision model on images of already-collected posts. Cheaper than logo search and catches Arabic memes | V2 | P (credits) | M |
| V2 | Logo detection without a text mention | Talkwalker, YouScan, Brandwatch | ❌ | User uploads logo; check images from followed topics and rivals only, to cap cost | ENT | A (credits) | L |
| V3 | Object and scene detection | YouScan (per the product brief; not confirmed at source) | ❌ | "Where is my product used?" gallery | ENT | A | L |
| V4 | Video frames and speech | Talkwalker, Hootsuite | ❌ | Transcript first, frames later | ENT | A | XL |

### 2.5 Trend and crisis detection
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| T1 | Spike alerts against your own normal | Brand24, Lucidya | 🟡 threshold alerts; "What changed" logic exists | Reuse its own-normal baseline as the alert engine; hide the page (hidden on this branch, not yet live) | MVP | S | M |
| T2 | Topic forecast | Talkwalker | ✅ `forecastTopics` | **Edge:** forecast already creates an action. Show confidence | MVP | P | S |
| T3 | Topic clusters and word cloud | Talkwalker, Awario | ✅ clusters | Cluster Arabic variants together | V2 | P | M |
| T4 | Crisis mode | Lucidya, Sprinklr | ❌ | One screen: timeline, first source, biggest amplifiers, open replies, suggested holding statement | V2 | P | M |
| T5 | Virality spread map | Talkwalker | ❌ | Simple "who spread it, when" timeline | ENT | A | L |
| T6 | Cultural and seasonal trends | Pulsar | ❌ | Arab calendar (Ramadan, Eid, back to school) with last-period comparison | V2 | P | M |
| T7 | Plain-language daily summary | Brand24, Meltwater | ✅ rule-based brief | AI version with links to each post | MVP | S | S |

### 2.6 Competitive benchmarking
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| C1 | Share of voice and rival table | most | ✅ | Add period-over-period change | MVP | S | S |
| C2 | Compare selector on any chart | Awario | ❌ | "+ Compare" beside the date range | MVP | S | M |
| C3 | Rivals' best content and complaints | Emplifi, BuzzSumo | ❌ | "What their audience complains about" → a content opportunity in the plan. **Strong edge** | V2 | P | M |
| C4 | Industry benchmark | Emplifi, Sprout | ❌ | Needs enough users and consent; anonymous only | ENT | A | L |

### 2.7 Audience and influencers
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| A1 | Influence score and top authors | Brand24, Awario | ✅ | Add "worth replying to" with reason | MVP | S | S |
| A2 | Language and source split | Awario | 🟡 language split | Add source donut; click to filter | MVP | S | S |
| A3 | Country map | Awario, Brandwatch | ❌ | Only when a source states location; show "unknown" share | V2 | P | M |
| A4 | Interests and behaviour | Sila, Brandwatch | ❌ | Aggregate themes across authors; no individual profiling | ENT | A | L |
| A5 | Community segmentation | Pulsar | ❌ | Group authors by shared topics | ENT | A | L |
| A6 | Gender split | Awario | ❌ | **Not recommended:** inferred from names, unreliable and sensitive | — | — | — |
| A7 | Influencer discovery list | Sila, Meltwater | 🟡 | Shortlist per topic with export | V2 | A | M |

### 2.8 Dashboard, alerts and reporting
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| R1 | One-screen dashboard: mentions, reach, tone trend, live feed | Awario, Sprout | 🟡 Overview | Keep "next move" on top; charts below. Highlight matched keyword in posts | MVP | S | M |
| R2 | Global date range and source filter | Awario | 🟡 per page | One filter bar kept across pages | MVP | S | M |
| R3 | In-app alerts | all | ✅ | — | MVP | S | — |
| R4 | Telegram / email alerts and daily digest | Brand24, Mention, Lucidya | ❌ | Telegram first (free). Digest carries today's plan. Brings users back in week two | MVP | S digest, P real-time | M |
| R5 | PDF and CSV | most | ✅ | Fix Arabic layout checks | MVP | S CSV, P PDF | S |
| R6 | Scheduled executive report | Sprout, Lucidya | ❌ | Weekly: what changed, what you did, what to do | V2 | P | M |
| R7 | White-label client reports | Awario, Emplifi | ❌ | Agency logo and colours | V2 | A | M |
| R8 | Custom dashboards | Lucidya, Brandwatch | ❌ | A few presets before free-form widgets | ENT | A | L |
| R9 | Mobile alerts | Mention | 🟡 responsive web | Installable web app with push | V2 | P | M |

### 2.9 Engagement, care, leads and publishing
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| E1 | Smart inbox: status, note, star | Sprout, Hootsuite | 🟡 handled, star, note | One queue ordered by priority score | MVP | S | M |
| E2 | Reply drafts in the user's dialect | Meltwater, Brand24 | ✅ drafts | Match post dialect and the user's tone | MVP | S limited, P | S |
| E3 | Assign, roles, approval | Sprinklr, Emplifi | 🟡 roles (code) | Assignment and response time | V2 | A | M |
| E4 | Ticket handoff and CX workflow | Lucidya, OnClarity, Sprinklr | ❌ | Webhook to Zendesk/Freshdesk, not our own helpdesk | ENT | A | M |
| E5 | Leads / social selling | Awario | 🟡 purchase intent | "People asking for what you do" queue | V2 | P | S |
| E6 | Publishing and scheduling | Sprout, Hootsuite | ❌ | **Not recommended** now: blurs the product. Offer "copy and open platform" | — | — | — |
| E7 | Campaign tracking | Sprinklr, Keyhole | ❌ | Tag a campaign; before / during / after | V2 | P | M |

### 2.10 AI and integrations
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| I1 | Ask your data | Meltwater (Mira) | ✅ | Every answer cites posts | MVP | P | S |
| I2 | Claude / ChatGPT connection | dima (per the product brief; not confirmed), Octolens (MCP) | ❌ | Read-only MCP server over the user's workspace | V2 | P | M |
| I3 | API and webhooks | Brandwatch, Octolens | ❌ | Webhooks first | V2 | A | M |
| I4 | Slack / Teams | most | ❌ | Reuse the webhook path | V2 | A | S |
| I5 | Sheets / Looker export | Sprout | ❌ | CSV feed URL | ENT | A | S |

### 2.11 Trust and administration
| # | Feature | From | Today | Build / edge | Phase | Tier | Effort |
|---|---|---|---|---|---|---|---|
| G1 | Source health visible to the user | LENS | ✅ | "Why is my screen empty?" diagnosis | MVP | S | S |
| G2 | Multiple client workspaces | Emplifi, agencies | ❌ | Workspace switcher and per-client limits | V2 | A | L |
| G3 | In-region data hosting | OnClarity, Lucidya | ❌ | Choose region per customer; legal review for Saudi PDPL | ENT | custom | L |
| G4 | SSO, audit log | Sprinklr | ❌ | On demand | ENT | custom | M |

## 3. Where LENS can be better than all of them

1. **Decision Plan from every signal.** Complaint, rising topic, rival weakness and lead all become ranked actions that fit the user's time and budget.
2. **Measured Arabic accuracy.** Publish the N0 benchmark, including weak spots.
3. **Value in five minutes.** Name, field, two rivals; no sales call, no Boolean syntax.
4. **Honest coverage.** The user sees what was searched, when, and what failed.
5. **Low fixed cost.** Bring-your-own AI and X keys keep the entry price low.

## 4. Roadmap

### MVP: make it reliable (order matters)
| Step | Items | Done when |
|---|---|---|
| 1 | D1, D2, D4, G1 | Posts arrive with the browser closed |
| 2 | N0, then N1, N2, N3, N5, N7 | Accuracy measured per dialect group |
| 3 | Q1, Q3, Q5, D13 | A real user's feed is mostly relevant |
| 4 | R4, T1, E1, E2 | A complaint reaches the user's phone |
| 5 | R1, R2, C2, A2, D3 | Dashboard answers "what now?" at a glance |

Exit test (from `requirements.md`): 20 users finish setup and come back in week two.

### V2: paid product
Sources (D5, D6, D7, D12) · crisis and trends (T3, T4, T6) · rival gaps and leads (C3, E5) · images with text (V1) · reports and agency (R6, R7, G2, E3) · integrations (I2, I3, I4).

### Enterprise: only with paying demand
Licensed sources and broadcast (D8, D9, D10, D11) · logo, object, video (V2-V4) · audience intelligence (A4, A5, C4) · hosting, SSO (G3, G4).

## 5. Pricing and tier gating

### Market benchmarks
| Tool | Public price (USD/month) | Note |
|---|---|---|
| Awario | from ~29 billed annually, 49 monthly | 3 topics, 30,000 mentions |
| Octolens | ~159 annual, 199 monthly | |
| Brand24 | ~199 annual, 249 monthly; higher tiers to 599; Enterprise 1,499+ | sources disagree |
| YouScan | from 499, billed yearly | 15,000 mentions |
| Mention | quote only (~599 reported) | |
| Sprout, Hootsuite | per seat; listening is extra or Enterprise | sources disagree |
| Lucidya, dima, OnClarity | quote only | |
| Brandwatch, Talkwalker, Meltwater, Sprinklr | contract | |

### Proposed LENS plans (a hypothesis to test, not validated)
| | **Starter** | **Pro** | **Agency** |
|---|---|---|---|
| Monthly / billed annually | $15 / $12 | $39 / $32 | $129 / $99 |
| For | one person | creator, executive, small brand | up to 10 clients |
| Names / topics / rivals | 1 / 5 / 3 | 3 / 15 / 10 | 10 / 50 / 30 (shared pool) |
| Mentions per month | 2,000 | 15,000 | 75,000 |
| Refresh | every 6 h | every 30 min | every 30 min |
| Alerts | in app, daily digest | real time, crisis mode | plus Slack and webhooks |
| Decision Plan | top 3 actions | full, with time and budget | per client |
| Reports | CSV | PDF, weekly | white-label |
| AI, image reading | own key | own key or credits | credits |
| Seats | 1 | 3 | 10 |

- **Why below Brand24:** LENS does not yet collect X, Instagram, Facebook or LinkedIn automatically.
- **Mapping to `src/plans.ts`:** `basic` → Starter, `pro` → Pro, `business` → Agency.
- **Change from today:** the Decision Plan is Business-only in code. It is the reason to pick LENS, so Pro should have it and Starter should taste it.
- **Keep `PILOT = true`** until the MVP exit test passes. Billing is out of scope until then.
- **Before charging:** work out server, AI and data cost per plan. Not done here. The limits above are placeholders until it is.

## 6. Decisions for the owner

1. Longer history (D12) changes the 90-day promise on the privacy page.
2. Telegram or email alerts (R4) change `requirements.md`, which says in-app only.
3. Paid sources (D7, D8, D10) break the "free tools only" constraint.
4. Agency tier moves the focus beyond individuals.
5. "What changed" is to be hidden from users; T1 reuses its logic for alerts only.

## 7. Evidence and gaps

**Read at source (25 Dec):** [Lucidya social listening](https://www.lucidya.com/products/social-listening).

**Search summaries only (mostly vendor or competitor blogs):** [dima pricing](https://thedar.ai/en/pricing) · [dima third-party listing](https://listeningplatforms.com/platforms/dima/) · [OnClarity Saudi guide](https://www.onclarity.com/blog/insight/best-social-listening-tools-saudi-arabia) · [Sila audience insights](https://www.silainsights.com/audience-insight/) · [Pulsar enterprise guide](https://www.pulsarplatform.com/guides/best-social-listening-tools-2026-guide-for-enterprise-buyers) · [agency comparison](https://www.swydo.com/blog/best-social-listening-tools/) · [pricing comparison](https://www.buska.io/blog/top-social-listening-platforms-2026) · [Arabic sentiment survey](https://arxiv.org/pdf/2502.03827).

**Earlier repo research:** [competitive-analysis-ar.md](competitive-analysis-ar.md).

**Not read** (blocked by this session's network): the DeepClick and StealWhatWorks pages, the Coursera, Sprout, Brandwatch, Sprinklr and HubSpot guides, the LinkedIn post and MediaSci. The other listed pages on thedar.ai, OnClarity and Sila could not be opened directly either.

**Unconfirmed:** dima's Claude/ChatGPT integration and Franco-Arabic accuracy; YouScan object and scene detection; detail on Pulsar, Sprinklr and Emplifi features. Rows citing them rest on the product brief or thin sources. Check current prices on vendor pages before using any figure publicly.
