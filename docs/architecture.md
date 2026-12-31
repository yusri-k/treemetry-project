# Treemetry — System Architecture

This document describes the cloud-native serverless architecture, data contract, frontend GIS design decisions, COG hosting requirements, and CI/CD workflow implemented in `treemetry-project`.

---

## 1. Cloud-Native Serverless Pipeline Overview

Treemetry avoids always-on geospatial servers or paid PostGIS instances for v1.0 by pre-computing zonal cross-tabulation tables offline and serving cloud-optimized static assets directly to the browser.

| Stage | Environment / Location | Responsibilities | Primary Outputs |
| --- | --- | --- | --- |
| **1. Zonal Processing** | Google Earth Engine ([`pipelines/gee/`](../pipelines/gee/README.md)) | Harmonize MapBiomas Indonesia Collection 4 (`classification_2022`) and ESA CCI Biomass v6.0 (`agb`, 2022) at `~100 m` using `ee.Image.pixelArea()`, compute IPCC (2006) AGBC/CO₂e cross-tabulation per ADM2 regency, and export rasters/tables to Google Drive. | Raw clipped GeoTIFFs, zonal CSV/FeatureCollection, ADM2 GeoJSON |
| **2. Packaging & Validation** | Python / Google Colab ([`pipelines/colab/`](../pipelines/colab/README.md)) | Convert rasters into internally tiled COGs with overviews, simplify ADM2 polygons (`< 500 KB`), assemble `kalteng_stats.json`, and verify all mathematical invariants in [`stats_schema.md`](../pipelines/schemas/stats_schema.md). | `kalteng_stats.json`, `kalteng_admin.geojson`, `kalteng_mapbiomas_2022_cog.tif`, `kalteng_agbc_2022_cog.tif` |
| **3. Static Hosting** | Cloudflare R2 (or GitHub Releases + Worker proxy) & `web/public/data/` | Serve lightweight JSON + GeoJSON directly alongside the frontend (or CDN) and serve multi-megabyte COGs via HTTP Range Requests with CORS enabled. | Public HTTPS URLs referenced in [`web/src/config/regions.ts`](../web/src/config/regions.ts) |
| **4. WebGIS Frontend** | Vercel (`web/` — React 19 + Vite 8 + MapLibre GL JS v6) | Render interactive vector/thematic layers, KPI summaries, Recharts analytics, 2-regency comparison, What-If simulator, URL permalink sharing, and client-side UTF-8 CSV export with zero backend API calls. | Static SPA bundle (`web/dist/`) |

---

## 2. Pipeline-to-Frontend Data Contract

A strict, versioned schema decouples geospatial data engineering from frontend UI development:

1. **Specification:** [`pipelines/schemas/stats_schema.md`](../pipelines/schemas/stats_schema.md) defines `TreemetryStatsDataset` (`metadata`, `province_summary`, `regions[]`, `classes[]`), mathematical invariants (`CO2e ≈ AGBC * 44 / 12`, area/stock sums, province rollups), and the GeoJSON `properties.id` 1:1 join key.
2. **Compile-Time Types:** [`web/src/types/treemetry.ts`](../web/src/types/treemetry.ts) mirrors the schema strictly so TypeScript (`tsc -b --noEmit`) catches contract drift at build time.
3. **Automated Contract & Logic Tests:** Six Vitest suites under `web/src/__tests__/` (22 tests total) run in CI, including [`dataSchema.test.ts`](../web/src/__tests__/dataSchema.test.ts), which reads `kalteng_stats_mock.json` and `kalteng_admin_mock.geojson` from disk and asserts all 5 schema invariants and 1:1 join integrity.

Replacing mock fixtures with Phase 1 real Kalimantan Tengah outputs requires updating only the asset URLs in [`REGION_REGISTRY`](../web/src/config/regions.ts) and swapping the two explicitly commented COG swap-in layers in [`MapCanvas.tsx`](../web/src/components/MapCanvas.tsx).

---

## 3. Key Frontend & GIS Engineering Decisions

### Zero-Backend Performance Strategy
- Zonal statistics are pre-computed into a compact JSON payload (`< 50 KB` for 14 regencies) and joined to polygon features in memory via [`enrichAdminGeoJson`](../web/src/utils/geospatial.ts). MapLibre GL expressions execute styling (`mean_agbc_tc_ha` ramp, dominant class fill, per-class `area_pct` intensity) directly on the GPU without network round-trips.
- Raster overlays (`MapBiomas` and `ESA CCI AGBC`) are designed for client-side Cloud-Optimized GeoTIFF (COG) streaming rather than a dedicated tile server.

### MapLibre GL v6 + Vite Worker Bundling & Zero-Key Basemap
- **Basemap:** Uses the zero-API-key **OpenFreeMap Positron** vector style (`https://tiles.openfreemap.org/styles/positron`), chosen after verifying that CARTO's public raster endpoint now returns `"API KEY REQUIRED"` watermark tiles.
- **Worker Asset:** MapLibre GL v6 separates its Web Worker module (`maplibre-gl-worker.mjs`). [`MapCanvas.tsx`](../web/src/components/MapCanvas.tsx) imports `maplibre-gl/dist/maplibre-gl-worker.mjs?url` and registers it with `setWorkerUrl()` so Vite bundles and serves the worker with the correct JavaScript MIME type in both dev and production builds.
- **Viewport Resilience:** A `ResizeObserver` on the map container calls `map.resize()` smoothly across desktop/mobile orientation and layout transitions.

### Modular Multi-Province Registry
- [`web/src/config/regions.ts`](../web/src/config/regions.ts) centralizes region metadata (`center`, `zoom`, `bounds`, and `dataPaths` for `stats`, `adminBoundaries`, `landCoverCog`, and `agbcCog`) in `REGION_REGISTRY`, starting with `kalteng`. Adding future Kalimantan or Indonesia provinces requires registering a new `RegionConfig` entry rather than duplicating components.

### Implemented UX & Application Structure (`web/src/`)
- **Responsive Layout (`useMediaQuery.ts`):**
  - Desktop (`>= 1024px`): 3-column shell (`296px` `LeftSidebar` + fluid `MapCanvas` + `388px` `RightDashboard`) under a `56px` `Header`.
  - Mobile/Tablet (`< 1024px`): `100dvh` viewport with a floating top-left **Layer & Wilayah** trigger opening `LeftSidebar` as a slide-over drawer (with `Escape`/backdrop dismissal and auto-close on leaderboard selection), paired with a docked expandable bottom sheet (`RightDashboard` peeking at `78px` and expanding to `82dvh`). Conditional rendering prevents duplicate DOM IDs and hidden `0×0` Recharts `ResponsiveContainer` mounts.
- **Left Sidebar (`LeftSidebar.tsx`):** Two tabs (**Layer** with toggle switches, live `0–100%` opacity sliders, AGBC ramp, and interactive MapBiomas class legend; **Peringkat** with search, `Karbon`/`Densitas`/`Hutan` ranking, and camera `fitBounds`).
- **Right Dashboard (`RightDashboard.tsx`):** Three compact tabs sharing a persistent AGBC scope footnote:
  - **Ringkasan:** 2×2 KPI cards, Recharts Donut (`Komposisi Tutupan Lahan`), Recharts Horizontal Bar (`Stok Karbon per Kelas`), and UTF-8 BOM CSV export ([`csvExport.ts`](../web/src/utils/csvExport.ts)).
  - **Bandingkan (`ComparePanel.tsx` + [`comparison.ts`](../web/src/utils/comparison.ts)):** Side-by-side 2-regency KPI delta table, grouped Recharts bar chart (`% Luas` / `Karbon`), comparison CSV export, combined-bounds `fitBounds`, and simultaneous dual-region MapLibre highlighting (emerald Region A + slate-blue Region B).
  - **Simulasi (`ScenarioSimulator.tsx` + [`scenario.ts`](../web/src/utils/scenario.ts)):** First-order AGBC land-use change calculator (`0–50%` slider + `5%`/`10%`/`25%` presets, emission vs. sequestration impact card, and Baseline vs. Simulated Recharts bar chart).
- **URL State Sharing ([`urlState.ts`](../web/src/utils/urlState.ts)):** Zero-router permalink synchronization of `region`, `class`, and `layers` (`landcover`, `agbc`, `admin`, or `none`; defaults omitted) via `window.history.replaceState`, with safe startup hydration, automatic `fitBounds` on valid initial `region`, and clipboard copy (**Salin Tautan** in `Header.tsx`).
- **Design System (`index.css`, `index.html`):** Single unified `Inter` font family with `tabular-nums`, standardized 4-step type scale (`text-xs` through `text-xl`), neutral slate surfaces, and deep forest-emerald primary accents.

---

## 4. COG Hosting Requirements (Phase 1)

When hosting `kalteng_mapbiomas_2022_cog.tif` and `kalteng_agbc_2022_cog.tif` (on Cloudflare R2, or GitHub Releases behind a Cloudflare Worker proxy), the object endpoint must satisfy:

1. **HTTP Range Requests:** Must support byte-range reads (`Range: bytes=...`) returning `206 Partial Content` so the client fetches only visible COG internal tiles/overviews rather than the full file.
2. **CORS Configuration:**
   - Allowed origins: production Vercel domain, preview deployments, and `http://localhost:*` for local development.
   - Allowed methods: `GET`, `HEAD`, `OPTIONS`.
   - Allowed request headers: `Range`.
   - Exposed response headers: `Accept-Ranges`, `Content-Range`, `Content-Length`, `ETag`.

---

## 5. Cloud-First Workflow & CI/CD

- **Source of Truth:** GitHub (`yusri-k/treemetry-project`) with feature-branch PR workflow into `main`.
- **Development Workflow:** Antigravity Remote Agent for frontend, testing, and documentation iterations; GEE Code Editor + Google Colab for cloud geospatial processing.
- **Automated CI ([`.github/workflows/web-ci.yml`](../.github/workflows/web-ci.yml)):** Triggers on `push` and `pull_request` touching `web/**`, `pipelines/schemas/**`, or the workflow file itself. Runs inside `web/` on Node.js 22:
  1. `npm ci`
  2. `npx tsc -b --noEmit` (checks `tsconfig.app.json`, `tsconfig.node.json`, and `tsconfig.test.json`)
  3. `npm run lint` (`oxlint`)
  4. `npm run test` (`vitest run` — unit & data schema contract tests)
  5. `npm run build` (`tsc -b && vite build`)
- **Deployment:** Vercel automatically builds and deploys `web/` for production (`main`) and per-PR preview URLs.

---

## Related Documentation

- Product Requirements: [`docs/PRD.md`](PRD.md)
- MRV Methodology: [`docs/methodology.md`](methodology.md)
- Data Contract: [`pipelines/schemas/stats_schema.md`](../pipelines/schemas/stats_schema.md)
