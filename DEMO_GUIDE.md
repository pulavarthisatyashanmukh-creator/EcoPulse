# EcoPulse — Timed 3-Minute Live Competition Demo Script

**Team:** Ctrl Crafters (`VC005`) · **Problem:** `PS062` (Campus Sustainability Analyzer) · **Event:** SPIRIT 2027 – ANITS CSD

> **Before Stepping Up:** Open the app in a fresh tab, click **Demo Mode** in the top bar (or verify `Overview` is loaded on `Full Year 2027`, light mode, desktop viewport). Demo Mode automatically backs up your prior state and restores it when you exit.

---

### `0:00 – 0:20` | Hook & Baseline Overview *(Demo Step 1 — Overview)*
- **Show:** Overview KPI grid, EcoScore, and Footprint Donut.
- **Say:** *"Colleges track electricity bills, buses, and waste separately — so sustainability decisions end up being guesswork. Meet **EcoPulse**, a 100% client-side sustainability intelligence and decision-support system. Using 22,644 validated synthetic 2027 records for an illustrative 2,000-student campus, our quantified baseline is **1,336.01 tCO2e** — strictly electricity plus transportation. Notice waste CO2e is **not** fabricated as zero because five material factors are explicitly `NOT_ASSIGNED`."*
- **Click:** **View Calculation** on *Estimated Quantified Carbon Footprint* for 2 seconds to show the live formula, EF001 substitution, and boundary disclosure, then close.

### `0:20 – 0:40` | Transparent Data & Environmental Analytics *(Optional quick click: Campus Data / Analytics)*
- **Show:** Briefly flash `Campus Data` or highlight the `Synthetic Data` badge & `Monthly Trends` chart on Overview.
- **Say:** *"Every number is parsed once from immutable CSV files using PapaParse and Zod validation, with custom CSV upload supported via IndexedDB. In Analytics, we separate total load from per-occupant intensity so the biggest building isn't wrongly labeled the least efficient."*

### `0:40 – 1:10` | Dynamic What-If Scenario Simulator *(Demo Step 2 — Next)*
- **Show:** `Scenario Simulator` pre-loaded with **20% electricity reduction**, **30% private→bicycle shift**, and **+20 pp recycling increase**.
- **Say:** *"Next, live simulation. Cutting electricity 20%, shifting 30% of car and two-wheeler passenger-km to bicycles, and lifting recycling 20 percentage points avoids **243.06 tCO2e** — an **18.19%** reduction — and lifts weighted recycling from **46.42%** to **66.42%**. Notice recycling mass diversion is tracked transparently without inventing unsupported carbon savings."*

### `1:10 – 1:40` | Reverse Carbon Target Planner — 30% Goal *(Demo Step 3 — Next)*
- **Show:** `Carbon Target Planner` at **30% target**.
- **Say:** *"Most dashboards stop at 'what-if'. EcoPulse also solves **'how-to'**. When leadership says 'Cut campus carbon 30%', our deterministic optimizer evaluates **3,111 combinations** with building exclusions, locks, and priority weights, re-verifying the winning plan against the exact scenario engine."*

### `1:40 – 2:10` | Honest Infeasibility Detection — 60% Goal *(Demo Step 4 — Next)*
- **Show:** `Carbon Target Planner` switched to **60% target**.
- **Say:** *"And crucially, EcoPulse won't hallucinate an impossible promise. At **60%**, it clearly flags **`UNACHIEVABLE`** against the current **43.39%** activity-model ceiling, shows the exact remaining carbon gap, and highlights which constraints are binding."*

### `2:10 – 2:30` | Exact Budget-Based Carbon Optimization *(Demo Step 5 — Next)*
- **Show:** `Budget Optimizer` at **INR 2,00,000** (`max-carbon` objective).
- **Say:** *"Real colleges have fixed budgets. Using **exact subset enumeration** over all `2^14 = 16,384` combinations of 14 illustrative interventions — with dependency, incompatibility, and overlap-free attribution — an **INR 2,00,000** budget achieves **127.95 tCO2e** (**9.58%**) avoided. All costs are clearly marked as editable illustrative planning assumptions."*

### `2:30 – 2:50` | Target Gap Analysis & Smart Roadmap *(Demo Step 6 — Next)*
- **Show:** `Smart Recommendations` → `Target Gap Analysis` tab / Action Roadmap.
- **Say:** *"Connecting both optimizers exposes an honest decision insight: while our activity model can reach **43.39%**, the current 14-intervention catalog tops out at **17.71%** (`INR 7,05,000`). So a 30% target shows a **12.29 percentage point `CATALOG_LIMITATION` gap** — telling management exactly where deeper capital projects are needed. Actions can be assigned to departments and tracked right in the browser."*

### `2:50 – 3:00` | PDF Export & Strong Close *(Demo Step 7 — Next)*
- **Show:** Click **Export Report** → preview `Executive Summary` vs. `Complete Report` (and download if judges ask).
- **Say:** *"Finally, one click exports a clean, disclosure-tagged **Executive Summary** or **Complete Audit PDF** generated 100% client-side with `jsPDF`. EcoPulse: **Measure Today. Simulate Tomorrow. Sustain the Future.** Thank you!"*

---

### Quick Fallback Tips
- If a judge asks to see dark mode: toggle the moon icon in `TopBar` — designed specifically for high contrast.
- If a judge asks how to reset after live clicking: click **Exit** on the green `Demo Mode` bar to restore the exact pre-demo state.
