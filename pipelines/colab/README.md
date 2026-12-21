# Python / Google Colab Pipeline

**Status:** Placeholder (Stage 0 — Setup)

## Purpose

This directory will contain reproducible Python / Google Colab notebooks for post-processing and validating outputs from `pipelines/gee/`:

- **Raster packaging:** Converting exported rasters (MapBiomas land cover and ESA CCI AGBC) into Cloud-Optimized GeoTIFFs (COGs).
- **Vector & statistics generation:** Preparing administrative boundaries (GeoJSON / PMTiles) and lightweight pre-computed cross-tabulation JSON files matching the contracts in `pipelines/schemas/`.
- **Validation:** Cross-checking aggregated KPI totals (`ha`, `tC`, `tCO2e`, `tC/ha`) against GEE outputs prior to publishing static assets to Cloudflare R2 or GitHub Releases.

Notebooks will be added in Stages 1–2. See [`docs/PRD.md`](../../docs/PRD.md) for full requirements.
