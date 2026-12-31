# Decision Engine (operations research)

LENS does not stop at showing what people say. The **Decision Engine** (`src/decision.ts`, page `/decision`, Business plan)
turns the collected data into a plan: which topics are about to rise, which mentions need attention first, which actions
to take with the time and money you have, and where to spend collection effort.

Every part is a small, deterministic, dependency-free function. The same inputs always give the same plan, and each
solver is checked against brute force in `src/decision.test.ts`.

![Decision plan](img/decision-plan.png)

## The four problems

| # | Problem | Method | Function |
|---|---|---|---|
| 1 | Which topics are about to rise? | Least-squares line over 14 days of daily counts, R² as confidence | `forecastTopics` |
| 2 | Which mentions need attention first? | Weighted additive score, recency decay | `rankMentions`, `priorityScore` |
| 3 | Which actions fit my time and budget? | Exact 0/1 knapsack with two constraints, branch and bound | `selectActions` |
| 4 | Where should collection calls go? | Concave separable allocation, greedy marginal gain | `allocateCollection` |

### 1. Topic forecast
For each tracked topic, daily mention counts of the last 14 days are fitted with `y = a + b·t` (ordinary least squares).
The next 7 days are the extrapolated line, clipped at zero. `growth` is the forecast mean over the recent mean (with 0.5
smoothing so empty topics do not explode). A topic is **rising** when `slope > 0`, `growth >= 1.25` and at least 3 mentions
exist. R² is shown as the confidence of the fit.

### 2. Mention priority
`score = 100 · (0.35·urgent + 0.25·negative + 0.25·reach + 0.15·recency)`, where reach is `log10(1+reach)` normalised to a
ceiling and recency halves every 48 hours. Mentions already handled are multiplied by 0.1; mentions from a peer or the field
lens are damped (0.5 and 0.6) because they are less actionable than mentions of you.

### 3. Action selection (knapsack)
Candidate actions (reply, content, amplify, boost, watch) each have a `value`, `minutes` and `cost`. The user sets a time
limit and a budget; the engine maximises total value subject to both:

```
maximise   Σ vᵢ xᵢ
subject to Σ mᵢ xᵢ ≤ time,  Σ cᵢ xᵢ ≤ budget,  xᵢ ∈ {0,1}
```

Three rules come before the value, and no goal or limit changes them:

1. Urgent mentions that are still open go in first. When the time does not cover all of them, the plan says so.
2. No paid boost while an urgent mention is open.
3. One post, one action: "thank and share" and "boost" of the same post are never both in the plan.

This is solved **exactly** by branch and bound. The UI also shows the value of the naive "highest value first" plan, so the
lift from optimising is visible. Tests compare the result with a check of every combination on 200 random instances, with and
without the rules.

**Goal.** The owner or an admin can say what the workspace wants most: balanced, protect reputation, grow reach or watch
rivals. The goal scales the value of each kind of action. "Balanced" changes nothing.

**More time.** The lines under the plan (what more minutes add, how many waiting complaints the time covers) come from solving
the plan again with the longer time, so they match what the person gets after moving the slider.

### 4. Collection allocation
Collection calls are limited per run. Each target (your names, each topic, each rival) has a weight, and returns diminish:

```
maximise   Σ wⱼ · (1 − exp(−xⱼ / s))     subject to Σ xⱼ = budget,  xⱼ ≥ 1
```

The objective is concave and separable, so giving each call to the target with the largest marginal gain is optimal.
Tests check it against brute force on small cases.

## Calibration
Weights, the 0.25 growth threshold, action values and the 50 USD boost cost are **design values**. They are explicit
constants at the top of `decision.ts` so they can be tuned against pilot data without touching the solvers.

## Run the tests
```
npm test
```
