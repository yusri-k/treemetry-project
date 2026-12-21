# Treemetry

Modular cloud-native WebGIS platform for tropical forestry, land cover, and aboveground carbon (MRV) monitoring.

**Status:** Stage 0 — Setup (Planning & Data Schema Lock)  
**Product Spec:** [docs/PRD.md](docs/PRD.md)

---

## Overview (v1.0 MVP)

Treemetry v1.0 MVP focuses on fast, methodologically transparent cross-tabulation analysis of land cover and aboveground biomass carbon (AGBC) for **Central Kalimantan (Kalimantan Tengah)**:

- **Map Layers:** MapBiomas Indonesia land cover, ESA CCI Biomass AGBC density, and interactive administrative boundaries (Province and Regency/City; District TBD in Stage 1).
- **Core Analytics:** Pre-computed cross-tabulation of land cover classes and carbon stocks (`ha`, `tC`, `tCO2e`, `tC/ha`) on a ~100 m aligned grid using IPCC (2006) conversion factors (`AGBC = AGB * 0.47`, `CO2e = AGBC * 44 / 12`).
- **Interactive WebGIS:** Single full-screen layout with layer controls & interactive legend, clickable map query & regional leaderboard, KPI/chart dashboard, CSV export, and MRV methodology disclosure.

> **MRV Methodology Note:** Carbon figures represent **Aboveground Biomass Carbon (AGBC)** from vegetation biomass only and do **not** include belowground biomass or peat soil organic carbon.

---

## Planned Architecture & Tech Stack

| Layer | Technology / Format |
| --- | --- |
| **Data Processing & Zonal Stats** | Google Earth Engine (GEE) + Python (Google Colab) |
| **Static Geospatial Assets** | Cloud-Optimized GeoTIFF (COG `.tif`), GeoJSON / PMTiles, pre-computed JSON |
| **Asset Hosting** | Cloudflare R2 or GitHub Releases |
| **Frontend WebGIS** *(after Stage 1–2)* | Vite + React + TypeScript + MapLibre GL JS + Tailwind CSS + Recharts / Apache ECharts |
| **CI & Deployment** | GitHub Actions (build & type-check) + Vercel or Cloudflare Pages |

---

## Repository Structure

```text
treemetry-project/
├── docs/
│   └── PRD.md                 # Lean Product Requirements Document (v1.0 MVP)
└── pipelines/
    ├── gee/                   # Google Earth Engine processing & zonal stats scripts
    ├── colab/                 # Python / Colab post-processing, COG & validation notebooks
    └── schemas/               # Locked geospatial & pre-computed JSON data contracts
```

> **Note:** The `web/` frontend application is intentionally not scaffolded yet; it will be initialized once the geospatial data schemas are locked in Stages 1–2.

---

## License

This project is licensed under the [MIT License](LICENSE).
