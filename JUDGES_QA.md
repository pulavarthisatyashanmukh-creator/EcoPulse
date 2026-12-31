# EcoPulse — Judges Technical & Methodology Q&A

**Team:** Ctrl Crafters (`VC005`) · **Problem:** `PS062` · **Event:** SPIRIT 2027 – ANITS CSD

---

### 1. Are these real ANITS campus sustainability readings?
**No.** All four CSV datasets are explicitly acknowledged **synthetic 2027 demonstration datasets** for an illustrative 2,000-student campus. We display a persistent `Synthetic Data` badge in the top bar, on reports, and in every disclosure strip.

### 2. Why is waste CO2e excluded from the default total carbon footprint?
In `campus_emission_factors_assumptions.csv`, factors `EF010–EF014` (Paper, Plastic, Glass, Metal, Other / Mixed) contain `NOT_ASSIGNED`, and the base waste CSV does not record whether organic waste was composted (`EF008`) or landfilled (`EF009`). Rather than fabricating emission factors or silently turning `NOT_ASSIGNED` into `0`, EcoPulse marks waste CO2e as **unquantified by default** and offers an explicit optional organic treatment scenario.

### 3. Why didn't you average the `recycling_rate_percent` column?
Averaging percentages across locations and waste streams with unequal masses produces mathematically wrong results. EcoPulse always computes the **weighted recycling rate**: `Sum(recycled_waste_kg) ÷ Sum(total_waste_kg) × 100` (`46.42%` full-year baseline), using the CSV percentage column only for validation.

### 4. How do you handle the `2,000` student population without double-counting 365 days?
Daily transportation rows repeat `students_enrolled_in_mode` every day. EcoPulse sums enrolled counts across distinct modes for a **single complete date** and validates consistency across all 365 dates (`2,000` students every day), never summing across 365 days.

### 5. Why are electricity and transport emission factors in different units?
`EF001` is provided in `kg CO2 / kWh` (`0.675`), whereas `EF002–EF005` are provided in `g CO2e / passenger-km` (`46, 46, 74, 162`). The centralized factor registry preserves raw source units and normalizes gram-based factors to kilograms via `÷ 1,000` inside typed calculation functions — never using `eval`.

### 6. Do you double-count occupancy or journey distance in transportation emissions?
No. We use `daily_passenger_km` directly as the primary activity metric for passenger-km-based factors (`EF002–EF007`). We never re-multiply by occupancy, distance, or journey count.

### 7. Does EcoPulse assume buses have zero emissions?
No. Both College Bus (`EF002`) and Public Bus (`EF003`) are modeled at **`46 g CO2e / passenger-km`**. Shifting from Car (`162 g/p-km`) to College Bus saves `116 g/p-km`, not `162 g/p-km`.

### 8. What about the leading blank line in the emission factors CSV?
`campus_emission_factors_assumptions.csv` starts with a blank line and uses CRLF endings. Our PapaParse loader strips leading blank lines and BOM characters cleanly and records this metadata in the Data Quality report.

### 9. Are there any data quality anomalies in the base CSVs?
Yes — `campus_electricity_2027.csv` contains 13 rows where `estimated_daily_occupancy` is `0`. We handle zero denominators safely (`null`, never `NaN`/`Infinity`) and calculate per-occupant intensity as `Sum(kWh) ÷ Sum(valid occupancy)`.

### 10. How does your Reverse Carbon Target Planner actually work?
It is a **deterministic constrained grid optimizer** (`3,111` electricity × transport combinations under default bounds), not an LLM or random guesser. It respects building exclusions, locked levers, source/destination transport modes, and priority weights (`balanced` 50/50, `electricity` 25/75, `mobility` 75/25), then re-verifies the winning strategy against the exact Phase 4 `evaluateScenario` engine.

### 11. What happens if someone asks for a 60% or 100% reduction target?
EcoPulse detects infeasibility honestly (`UNACHIEVABLE`), displays the maximum achievable reduction (`~43.39%` under default maximum bounds with bicycle destination), quantifies the exact remaining carbon gap, lists binding constraints, and suggests constraint relaxations.

### 12. Why did you use exact subset enumeration instead of a greedy knapsack heuristic for the Budget Optimizer?
With 14 interventions, there are only `2^14 = 16,384` possible portfolios — which modern JavaScript evaluates exactly in milliseconds in the browser! Exact enumeration guarantees the **globally optimal** valid portfolio across budget caps, dependencies, incompatibilities, and overlapping interventions (where greedy value-per-cost ratios fail).

### 13. How do you prevent double-counting overlapping interventions (e.g., LED + Smart Scheduling + Occupancy Controls)?
Each intervention applies a multiplicative residual reduction to the **remaining** eligible activity load in its group rather than summing percentages naively. The final portfolio report also attributes **incremental marginal savings** so each item's contribution reconciles cleanly to the total.

### 14. Are the INR intervention costs and electricity tariff real campus quotes?
No. Both the default `₹8/kWh` tariff and the 14 Phase 7 intervention costs (`INR 10,000` to `INR 2,00,000`) are clearly labeled **editable illustrative planning assumptions**. Users can override any cost or effectiveness assumption and immediately re-run optimization.

### 15. Why is there a gap between the Phase 6 ceiling (43.39%) and Phase 7 catalog max (17.71%)?
Because Phase 6 models theoretical operational shifts across all eligible loads (`50%` electricity, `60%` private→bicycle), whereas Phase 7 models only 14 discrete, modest illustrative projects totaling `INR 7,05,000`. Surfacing that **`12.29 pp` `CATALOG_LIMITATION` gap** at a 30% target is a deliberate decision-support feature — not a bug.

### 16. Why don't you add standalone recommendation savings together?
Because multiple recommendations can touch the same building's electricity load or the same commuting mode. Only **portfolio-level** runs inside the Budget Optimizer report combined savings without double-counting.

### 17. Can a college upload its own real CSV data?
Yes. **Campus Data → Import CSV** supports all four schemas using PapaParse + Zod validation, checks duplicates/negatives/missing columns/invalid dates/recycled > total, blocks bad imports without overwriting active data, stores validated custom CSVs in **IndexedDB**, and lets you restore the original 2027 demo dataset anytime.

### 18. Why use IndexedDB instead of `localStorage` for uploaded CSVs?
The waste CSV alone has `17,520` rows (~1.5+ MB), which can quickly hit `localStorage`'s ~5 MB synchronous limit. EcoPulse uses **IndexedDB** for full CSV datasets and reserves `localStorage` strictly for lightweight preferences, factor overrides, saved scenarios, and tracked actions.

### 19. Does the app require an internet connection, backend, or API keys?
No. Aside from optional Google Fonts (with local fallbacks), EcoPulse runs **100% client-side** — zero backend, zero paid AI APIs, zero database, zero auth — making it instant to deploy on Vercel or run offline after load.

### 20. How is CSV export protected against formula injection?
`src/utils/csvExport.ts` prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`) before quoting CSV fields, preventing spreadsheet macro/formula injection in Excel or Google Sheets.

### 21. Why does the PDF use `INR 2,00,000` instead of `₹2,00,000`?
`jsPDF`'s built-in standard Helvetica font does not include the Unicode Rupee symbol (`₹`), which renders as a garbled character. Using ASCII `INR` with Indian locale digit grouping guarantees crisp, accurate rendering across every PDF viewer with zero font-bundle bloat.

### 22. How is calculation accuracy tested?
We maintain an automated **Vitest** suite spanning Phases 2–9 (including full-year reference regressions, exact subset optimization benchmarks, Scenario Simulator checks, Zod import validation, PDF in-memory generation for both variants, and React UI integration tests). TypeScript strict checking (`tsc --noEmit`) and ESLint run clean with zero errors or warnings.
