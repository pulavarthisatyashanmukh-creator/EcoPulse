# EcoPulse — Project Specification (`PROJECT_SPEC.md`)

**Full Title:** Campus Sustainability Intelligence & Decision Support System  
**Tagline:** *Measure Today. Simulate Tomorrow. Sustain the Future.*  
**Event:** SPIRIT 2027 – VIBE CODING (ANITS CSD)  
**Team:** Ctrl Crafters (`VC005`)  
**Problem ID:** `PS062` — Campus Sustainability Analyzer  
**Domain:** Environment and Sustainability  
**Deliverable:** Dynamic Dashboard Development  
**Current Phase:** Phase 9 — Final Competition Submission (Complete)  

---

## 1. Objective

Develop a professional, responsive, 100% client-side sustainability analytics and decision-support dashboard for colleges and universities using the **supplied 2027 synthetic demonstration datasets** (`Demo Campus — 2027`). No historical 2024–2026 records, fictional alternate campuses, or fabricated emission factors are used.

---

## 2. Technology Stack & Constraints

| Layer | Technology |
| --- | --- |
| Framework & Language | React 19 + TypeScript 6 |
| Build Tool | Vite 8 (`scripts/sync-datasets.mjs` copies `datasets/` → `public/data/` reproducibly) |
| Styling | Tailwind CSS v4 |
| Visualizations | Recharts |
| Icons | Lucide React |
| Motion | Motion (`motion/react`) |
| State Management | Zustand |
| CSV Parsing | PapaParse |
| Runtime Validation | Zod |
| PDF Reports | `jsPDF` + `jspdf-autotable` (lazy-loaded client-side, Phase 9) |
| Testing | Vitest + Testing Library |
| Hosting | Vercel (static client-side SPA) |

**Explicitly excluded:** Streamlit, Python backends, FastAPI, paid APIs, authentication systems, external databases, and `eval()` formula execution.

---

## 3. Canonical 2027 Source Datasets (Read-Only)

Located inside `datasets/` (byte-identical copies synced to `public/data/` via `predev` / `prebuild`):

| File | Rows | Date Coverage | Granularity |
| --- | --- | --- | --- |
| `campus_electricity_2027.csv` | 2,920 | `2027-01-01` to `2027-12-31` | Daily × 8 buildings (`B01`–`B08`) |
| `campus_transportation_2027.csv` | 2,190 | `2027-01-01` to `2027-12-31` | Daily × 6 modes (`M01`–`M06`), validated population = `2,000` |
| `campus_waste_recycling_2027.csv` | 17,520 | `2027-01-01` to `2027-12-31` | Daily × 8 locations (`W01`–`W08`) × 6 material categories |
| `campus_emission_factors_assumptions.csv` | 14 | Registry | Leading blank line + CRLF handled; `EF001`–`EF014` |

**Active factors:**
- `EF001` Electricity: `0.675 kg CO2 per kWh` (provisional CEA India v22.0 reference; unit preserved as CO2 and documented as CO2e contribution in combined estimates)
- `EF002` College Bus: `46 g CO2e per passenger-km`
- `EF003` Public Bus: `46 g CO2e per passenger-km`
- `EF004` Two-wheeler: `74 g CO2e per passenger-km`
- `EF005` Car: `162 g CO2e per passenger-km`
- `EF006` Bicycle: `0 kg CO2e per passenger-km` (operational only)
- `EF007` Walking: `0 kg CO2e per passenger-km` (operational only)
- `EF008` Organic composting: `0.32 kg CO2e per kg organic waste` (optional user scenario only)
- `EF009` Organic landfilling: `1.29 kg CO2e per kg organic waste` (optional user scenario only)

**Explicitly unassigned (`NOT_ASSIGNED`):**
- `EF010` Paper, `EF011` Plastic, `EF012` Glass, `EF013` Metal, `EF014` Other Mixed Waste — mass diversion is tracked; CO2e is **never** fabricated or defaulted to zero.

All activity data are acknowledged synthetic demonstration records for 2027 — not measured ANITS campus records.

---

## 4. Eight Navigation Modules

| # | Module | Status |
| --- | --- | --- |
| 1 | **Overview** | Live Phase 2 KPIs, dataset status strip, period filters, live charts, EcoScore, scenario comparison, insights |
| 2 | **Campus Data** | Live validation diagnostics, data quality report, population consistency check, unassigned factors |
| 3 | **Environmental Analytics** | Multi-domain filters (month, day type, building, type, mode, location, waste category, date), live charts, 8 structured hotspots |
| 4 | **Scenario Simulator** | Live electricity/commute/recycling levers, editable illustrative INR 8/kWh tariff, optional organic treatment scenario |
| 5 | **Carbon Target Planner** | Deterministic Reverse Target Planner (`3,111` grid combinations, locks, exclusions, infeasibility detection) |
| 6 | **Budget Optimizer** | Exact constrained subset enumeration (`2^14 = 16,384` portfolios, 14 illustrative interventions, 4 objectives, overlap handling) |
| 7 | **Smart Recommendations** | Rule-based recommendations, 4-stage Action Roadmap, persistent Progress Tracker & Phase 6 vs. Phase 7 Target Gap Analysis |
| 8 | **Assumptions & Reports** | Dataset-loaded factor registry (`EF001`–`EF014`), editable overrides, sensitivity analysis, and lazy-loaded Executive/Complete PDF export |

---

## 5. Modular Architecture

- `scripts/sync-datasets.mjs` — Reproducible byte-identical copy from `datasets/` → `public/data/`
- `src/services/` — `csvParsingService`, `datasetValidationService`, `dataQualityService`, `emissionFactorService`, `dataLoadingService`, `reportService` (Phase 4)
- `src/calculations/` — `electricityCalculations`, `transportationCalculations`, `wasteCalculations`, `aggregationService`, `scenarioService`, `hotspotService`
- `src/optimization/` — Reserved for Phase 3 algorithms
- `src/store/` — Zustand cached dataset bundle, filters, scenario inputs, tariff, organic assumption, overrides
- `src/hooks/` — Memoized `useCampusAnalytics`, `useThemeSync`, `useMediaQuery`
- `src/components/` — `layout/`, `charts/` (live Recharts), `ui/` (KPI cards, EcoScore, DatasetStatusStrip, ScenarioComparisonPanel, Insights, States)
- `src/pages/` — 8 module views
- `src/tests/` — Regression tests against exact 2027 dataset baselines + edge-case validation tests
