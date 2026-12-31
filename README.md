# EcoPulse — Campus Sustainability Intelligence & Decision Support System

> **Measure Today. Simulate Tomorrow. Sustain the Future.**

Built for **SPIRIT 2027 – VIBE CODING** at **ANITS CSD**
- **Team:** Ctrl Crafters (`VC005`)
- **Problem ID:** `PS062` — Campus Sustainability Analyzer
- **Domain:** Environment and Sustainability
- **Architecture:** 100% Client-Side React + TypeScript + Vite (No backend, no database, no paid APIs, no authentication)

---

## ⚠️ Important Data & Assumption Disclosures

1. **Synthetic Activity Data:** All four CSV datasets inside `datasets/` represent **synthetic 2027 demonstration data** for an illustrative 2,000-student campus. They are **not** measured ANITS campus utility, commuting, or waste records.
2. **Quantified Scope Boundary:** By default, the quantified carbon footprint covers **grid electricity** (`EF001`, reported in `kg CO2/kWh`, treated as CO2e contribution) and **student transportation** (`EF002–EF007`, normalized from `g CO2e/passenger-km` to `kg CO2e`).
3. **Waste Emissions Are Not Fabricated:** Factors `EF010–EF014` (Paper, Plastic, Glass, Metal, Other / Mixed) are explicitly `NOT_ASSIGNED` in the provided factor file and are **never** converted to `0`. Organic treatment factors (`EF008` composting, `EF009` landfilling) apply **only** when the user explicitly supplies pathway assumptions.
4. **Illustrative Financial Assumptions:** The electricity tariff (default `₹8/kWh`) and the 14 Phase 7 intervention costs/effectiveness percentages are **editable illustrative planning assumptions**, not vendor quotations or government benchmarks.

---

## Core Modules (8 Integrated Views)

| Group | Module | Purpose |
| --- | --- | --- |
| **MONITOR** | **1. Overview** | Six executive KPI cards, EcoScore, footprint donut, monthly trend, scenario comparison, insights, Quick Actions, and Calculation Explorer drawers. |
| **MONITOR** | **2. Campus Data** | Four dataset inventory cards, paginated searchable preview tables (including 17,520 waste rows), custom CSV import with Zod validation, IndexedDB persistence, and Data Quality Center. |
| **MONITOR** | **3. Environmental Analytics** | Deep-dive Electricity, Transportation, and Waste tabs with 8-building comparisons, daily heatmaps, 6-mode passenger-km breakdown, contextual filters, and ranked hotspots. |
| **PLAN** | **4. Scenario Simulator** | Live electricity reduction (`0–50%`), recycling increase (percentage points), and green commuting shift (`0–60%`) sliders, optional organic diversion, presets, and saved scenarios. |
| **PLAN** | **5. Carbon Target Planner** | Deterministic Reverse Carbon Target optimizer (`3,111` candidate grid evaluations) with building exclusions, locks, priority weights, infeasibility detection, and Apply-to-Simulator. |
| **PLAN** | **6. Budget Optimizer** | Exact constrained subset enumeration (`2^14 = 16,384` combinations) across 14 illustrative interventions with 4 objectives (`max-carbon`, `max-financial`, `min-cost-target`, `max-waste-diversion`), overlap resolution, frontier chart, and editable assumptions. |
| **ACT** | **7. Smart Recommendations** | Deterministic rule-based recommendations, hotspots, 4-stage Action Roadmap, persistent Progress Tracker (`localStorage`), and Phase 6 vs. Phase 7 Target Gap Analysis. |
| **ACT** | **8. Assumptions & Reports** | Complete 14-row Emission Factor Library, editable overrides with audit reasons, Environmental Coverage panel, sensitivity analysis, and **Executive / Complete PDF Report Export** (`jsPDF` + `jspdf-autotable`). |

Plus:
- **Guided Competition Demo Mode** (`TopBar → Demo Mode`): 7-step interactive walkthrough with state backup and full restoration on exit.
- **Explainable Calculation Explorer**: Every KPI card opens a live step-by-step formula, substitution, source citation, and boundary drawer.

---

## Verified Full-Year 2027 Reference Metrics

*(Derived dynamically from `datasets/*.csv` — never hardcoded in production code.)*

- **Enrolled Student Population:** `2,000` (verified constant across all 365 dates)
- **Electricity Consumption:** `1,386,524.28 kWh` → `935,903.889 kg CO2` (`EF001 = 0.675 kg CO2/kWh`)
- **Transportation Emissions:** `400,109.07284 kg CO2e` (`EF002–EF007`, gram factors divided by `1,000`)
- **Combined Quantified Footprint:** `1,336,012.96184 kg CO2e` (`1,336.01 tCO2e`, `668.01 kg/student`)
- **Waste Generated / Recycled:** `9,323.458 kg` / `4,328.369 kg` → **`46.42%`** weighted recycling rate (CO2e excluded by default)
- **Sample What-If (`20%` electricity cut, `30%` private→bicycle, `+20 pp` recycling):** `243,063.92 kg CO2e` avoided (`18.19%`), projected recycling `66.42%`
- **Phase 6 Activity Model Max (`50%` elec + `60%` private→bicycle):** `~43.39%` reduction
- **Phase 7 INR 2,00,000 Exact Optimal Portfolio:** `127,950.66 kg CO2e` avoided (`9.58%`)
- **Phase 7 Full Catalog Max:** `INR 7,05,000` → `236,558.38 kg CO2e` avoided (`17.71%`)
- **30% Target Gap Classification:** `CATALOG_LIMITATION` (gap of `12.29 pp` / `164,245.51 kg CO2e` beyond current 14-intervention catalog)

---

## Original Datasets (Immutable)

`scripts/sync-datasets.mjs` copies the four source CSVs byte-for-byte from `datasets/` into `public/data/` (gitignored) automatically on `predev` and `prebuild`:

| File | Records | Notes |
| --- | ---: | --- |
| `datasets/campus_electricity_2027.csv` | 2,920 | 8 buildings × 365 days; 13 zero-occupancy rows handled safely |
| `datasets/campus_transportation_2027.csv` | 2,190 | 6 modes × 365 days; unique mode sum = 2,000 students/day |
| `datasets/campus_waste_recycling_2027.csv` | 17,520 | 8 locations × 6 categories × 365 days; weighted rate only |
| `datasets/campus_emission_factors_assumptions.csv` | 14 | Leading blank line stripped safely; `EF010–EF014` are `NOT_ASSIGNED` |

---

## Technology Stack

- **UI & Build:** React 19, TypeScript 6, Vite, Tailwind CSS, Lucide React, Motion
- **State & Storage:** Zustand, IndexedDB (imported CSVs), `localStorage` (lightweight prefs, overrides, saved scenarios, tracked actions)
- **Data & Validation:** PapaParse, Zod
- **Visualization & Reports:** Recharts, `jsPDF` + `jspdf-autotable` (lazily imported on export)
- **Testing & Quality:** Vitest, Testing Library, ESLint, `tsc --noEmit`

---

## Local Development & Verification

```bash
npm install
npm run dev          # Syncs datasets & starts Vite dev server
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint across src/
npm test             # Automated Vitest suite (calculations, optimization, UI, PDF)
npm run build        # Production build (dist/)
npm run preview      # Preview production bundle locally
```

---

## Deploying to Vercel

1. Push this repository to GitHub (make sure `datasets/` is committed; `public/data/` is regenerated automatically by `prebuild`).
2. Import the repository into [Vercel](https://vercel.com/).
3. Vercel settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. `vercel.json` is pre-configured so SPA routes resolve to `/index.html` while `/data/*.csv` and `/assets/*` serve directly as static files.
5. No environment variables or API keys are required.

---

## Project Structure

```
d:\ECOPULSE\
├── datasets/                  # Immutable original 2027 CSV files
├── scripts/sync-datasets.mjs  # Reproducible byte-identical copy to public/data/
├── src/
│   ├── calculations/          # Pure electricity, transport, waste, scenario, EcoScore & trace engines
│   ├── components/            # Layout, charts, UI primitives, ExportReportModal, DemoModeBar
│   ├── data/                  # Constants, demo presets, 14 illustrative interventions
│   ├── hooks/                 # Memoized useCampusAnalytics, theme sync, media query
│   ├── optimization/          # Phase 6 Reverse Target Planner & Phase 7 exact Budget Optimizer
│   ├── pages/                 # All 8 dashboard modules (route-level lazy loaded)
│   ├── recommendations/       # Phase 8 recommendation engine, ranker & target gap analysis
│   ├── services/              # CSV loading, Zod validation, IndexedDB, emission factors, jsPDF reports
│   ├── store/                 # Centralized Zustand store
│   ├── tests/                 # Vitest suites (calculations, optimization, phase5, budget, recommendations, phase9, app)
│   ├── types/                 # Strict TypeScript interfaces
│   └── utils/                 # Formatting, safe CSV export, className merge
├── DEMO_GUIDE.md              # Timed 3-minute live demo script
├── JUDGES_QA.md               # 22 prepared technical & methodology Q&As
├── SUBMISSION_CHECKLIST.md    # PS062 compliance & readiness matrix
├── PROJECT_SPEC.md            # Full specification
└── DEVELOPMENT_STATUS.md      # Phase-by-phase build & verification log
```

---

## License & Attribution

Developed by **Ctrl Crafters (`VC005`)** for **SPIRIT 2027 – VIBE CODING** at **ANITS CSD**.
