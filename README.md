# Treemetry

Modular cloud-native WebGIS platform for tropical forestry, land-cover cross-tabulation, and aboveground biomass carbon (MRV) analytics.

[![Web CI](https://github.com/yusri-k/treemetry-project/actions/workflows/web-ci.yml/badge.svg)](https://github.com/yusri-k/treemetry-project/actions/workflows/web-ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-065F46.svg)](LICENSE)

<!-- Update the URL below if the deployed Vercel production URL differs -->
> **Live Demo:** [https://treemetry.vercel.app](https://treemetry.vercel.app)

> **Current Project Status:** The **v1.0 MVP frontend** is feature-complete and running against schema-validated mock fixtures (`is_mock: true`, 7 representative Central Kalimantan regencies) built on a locked pipeline-to-frontend data contract ([`pipelines/schemas/stats_schema.md`](pipelines/schemas/stats_schema.md)). **Phase 1 real Central Kalimantan GEE + Colab data integration** (MapBiomas + ESA CCI Cloud-Optimized GeoTIFFs and all 14 Kabupaten/Kota) is next and drops in without frontend refactoring.

---

## Visual Preview

<!--
Upload desktop/mobile screenshots to docs/assets/ and uncomment below:

![Treemetry Desktop WebGIS Overview](docs/assets/treemetry-desktop-overview.png)
![Treemetry Side-by-Side Comparison & Simulator](docs/assets/treemetry-compare-simulator.png)
-->

*Screenshots will be added under `docs/assets/` upon Phase 1 COG raster integration.*

---

## Key Features (v1.0 MVP)

- **Interactive MapLibre GL JS Canvas:** Zero-API-key OpenFreeMap Positron vector basemap, `ResizeObserver` viewport handling, hover telemetry readout, selected polygon highlighting, and smooth `fitBounds` camera navigation.
- **Layer Switcher, Live Opacity & Interactive Legend:** Independent visibility toggles and live `0–100%` opacity sliders for Land Cover (**MapBiomas Indonesia**), Carbon Density (**ESA CCI AGBC** with min–max sequential ramp), and Administrative Boundaries (crisp borders + centroid labels). Clicking any MapBiomas class switches the map to a per-regency class-share (`area_pct`) intensity choropleth synced with the dashboard charts.
- **Spatial Search & Regency Leaderboard:** Filter regencies by name, rank by **Total Carbon Stock (`tC`)**, **Mean Carbon Density (`tC/ha`)**, or **Natural Forest Area (`ha`)**, and click any entry to select and fly directly to its bounds.
- **Side-by-Side 2-Regency Comparison:** Compare any two regencies across 5 core KPIs with absolute/percentage deltas, a grouped Recharts horizontal bar chart (`% Luas` vs. `Stok Karbon`), dual-region MapLibre highlighting (emerald Region A + slate-blue Region B), combined-bounds camera focus, and comparison CSV export.
- **What-If Land-Use Change Emissions Simulator:** First-order steady-state AGBC stock-difference calculator (`0–50%` conversion slider + `5%`/`10%`/`25%` presets) supporting both deforestation emission and restoration sequestration scenarios with province-level density fallback and Baseline vs. Simulated Recharts comparison.
- **Zero-Dependency URL State Sharing (Permalink):** Keeps `region`, `class`, and `layers` query parameters in sync via `window.history.replaceState`, safely validates and hydrates URL state on startup with auto `fitBounds`, and provides one-click **Salin Tautan** clipboard copy.
- **Responsive Mobile & Tablet Layout (`< 1024px`):** Adapts into a `100dvh` layout with a floating slide-over **Layer & Wilayah** drawer and an expandable bottom sheet (peek bar + `82dvh` analytics panel) while keeping map gestures and scale controls unobstructed.
- **UTF-8 MRV CSV Export & Methodology Modal:** Exports region summaries (`treemetry_kalteng_<region_id>.csv`) and 2-regency comparisons (`treemetry_compare_<idA>_vs_<idB>.csv`) with UTF-8 BOM, `#`-prefixed MRV metadata headers, class-level breakdowns, and KPI-reconciled `TOTAL` rows.

---

## Methodology & MRV Transparency

| Parameter | Specification |
| --- | --- |
| **Study Area (v1.0)** | Central Kalimantan Province (*Provinsi Kalimantan Tengah* — 14 Kabupaten/Kota target; 7 mock regencies active) |
| **Locked Epoch** | **2022** (latest overlap between land cover and biomass products) |
| **Land Cover Dataset** | MapBiomas Indonesia Collection 4 (`30 m`, `classification_2022`) |
| **Biomass Dataset** | ESA CCI Above-Ground Biomass v6.0 (`100 m`, `agb` in `Mg/ha`) |
| **Spatial Harmonization** | Aligned `~100 m` grid (matching ESA CCI native resolution) with geodesic `ee.Image.pixelArea()` accounting |
| **Carbon Conversion (IPCC, 2006)** | `AGBC (tC/ha) = AGB (t/ha) × 0.47` |
| **CO₂ Equivalent Conversion** | `CO₂e (tCO₂e/ha) = AGBC (tC/ha) × (44 / 12)` (`3.6667`) |

> **MRV Scope Disclaimer:** All carbon figures represent **Aboveground Biomass Carbon (AGBC)** from vegetation biomass only. Values do **not** include belowground biomass or **peat soil organic carbon** (nor peat drainage/subsidence emissions in the What-If simulator). See [`docs/methodology.md`](docs/methodology.md) for full details.

---

## Cloud-Native Architecture & Tech Stack

| Layer | Technology & Role |
| --- | --- |
| **Frontend WebGIS** | React 19, TypeScript 7, Vite 8, Tailwind CSS v4, MapLibre GL JS v6, Recharts v3, `lucide-react` ([`web/`](web/README.md)) |
| **Data Contract** | Locked JSON & RFC 7946 GeoJSON schema ([`pipelines/schemas/stats_schema.md`](pipelines/schemas/stats_schema.md)) mirrored in [`web/src/types/treemetry.ts`](web/src/types/treemetry.ts) |
| **Quality & CI** | Strict `tsc -b --noEmit`, `oxlint`, Vitest unit + schema contract tests (`22 tests`), and GitHub Actions ([`.github/workflows/web-ci.yml`](.github/workflows/web-ci.yml)) |
| **Geospatial Pipeline *(Phase 1)*** | Google Earth Engine ([`pipelines/gee/`](pipelines/gee/README.md)) + Python / Google Colab ([`pipelines/colab/`](pipelines/colab/README.md)) exporting COGs (`.tif`), simplified GeoJSON (`< 500 KB`), and pre-computed zonal JSON |
| **Hosting** | Static frontend on Vercel; raster/vector assets on Cloudflare R2 or GitHub Releases (+ Worker proxy) |

---

## Documentation & References

- **Product Requirements (PRD):** [`docs/PRD.md`](docs/PRD.md)
- **MRV Methodology & Formulas:** [`docs/methodology.md`](docs/methodology.md)
- **System Architecture & COG Hosting:** [`docs/architecture.md`](docs/architecture.md)
- **Locked Data Contract:** [`pipelines/schemas/stats_schema.md`](pipelines/schemas/stats_schema.md)
- **Package & Pipeline Guides:** [`web/README.md`](web/README.md) · [`pipelines/gee/README.md`](pipelines/gee/README.md) · [`pipelines/colab/README.md`](pipelines/colab/README.md) · [`pipelines/schemas/README.md`](pipelines/schemas/README.md)

---

## Modular Platform Roadmap

| Version | Scope |
| --- | --- |
| **v1.0 (MVP)** | Central Kalimantan WebGIS, locked cross-tab schema, interactive layers/legend, leaderboard, 2-regency comparison, What-If AGBC simulator, CSV export, URL permalink, responsive UI, automated CI & tests |
| **v1.1** | Real GEE/Colab COG integration (all 14 Kabupaten/Kota + Kecamatan TBD), two-epoch map swipe comparison, and client-side freehand AOI query |
| **v1.2** | Multi-province expansion across Kalimantan using the modular [`REGION_REGISTRY`](web/src/config/regions.ts) |
| **v2.0+** | Custom GEDI L4A LiDAR + Sentinel-2/SAR carbon modeling, NASA FIRMS + H3 fire hotspot portal, peatland/drought risk, blue carbon, and EUDR Compliance Checker |

---

## Local Development & Verification

Requires **Node.js 22+**.

```bash
cd web
npm ci
npm run dev
```

Run the full CI verification suite locally before opening a PR:

```bash
cd web
npx tsc -b --noEmit
npm run lint
npm run test
npm run build
```

---

## License

Licensed under the [MIT License](LICENSE).
