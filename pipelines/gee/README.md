# Google Earth Engine (GEE) Pipeline

**Status:** Placeholder (Stage 0 — Setup)

## Purpose

This directory will contain Google Earth Engine scripts for the Treemetry v1.0 MVP data pipeline (Central Kalimantan):

- **Temporal & spatial alignment:** Aligning MapBiomas Indonesia land cover with ESA CCI Biomass on a consistent ~100 m grid using `pixelArea()` for area calculation.
- **Carbon conversion (IPCC, 2006):**
  - `AGBC (tC/ha) = AGB (t/ha) * 0.47`
  - `CO2e (tCO2e/ha) = AGBC (tC/ha) * (44 / 12)`
- **Zonal cross-tabulation & exports:** Exporting raw rasters and per-unit administrative cross-tabulation tables for downstream post-processing in `pipelines/colab/`.

Scripts will be added in Stages 1–2 once data epochs and administrative levels are confirmed. See [`docs/PRD.md`](../../docs/PRD.md) for full scope and methodology requirements.
