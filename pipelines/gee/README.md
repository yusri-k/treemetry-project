# Google Earth Engine (GEE) Pipeline

**Status:** Phase 1 Script Ready (`kalteng_2022_export.js`) — ready to run in Google Earth Engine Code Editor

## Files

- [`kalteng_2022_export.js`](kalteng_2022_export.js) — Reproducible GEE JavaScript script for Central Kalimantan (`Kalimantan Tengah`, 14 Kabupaten/Kota, Epoch 2022).

## Locked Input Assets (Epoch 2022)

| Layer | Dataset | GEE Asset / Band | Resolution |
| --- | --- | --- | --- |
| **Land Cover** | MapBiomas Indonesia Collection 4 | `projects/mapbiomas-public/assets/indonesia/lulc/collection4/mapbiomas_indonesia_collection4_coverage_v2` — band `classification_2022` | `30 m` |
| **Aboveground Biomass (AGB)** | ESA CCI Above-Ground Biomass v6.0 | `ESA/CCI/Above_Ground_Biomass/V6_0/2022` — band `agb` (`Mg/ha` = `t/ha`) | `100 m` |
| **Administrative Boundaries** | 14 Kabupaten/Kota (ADM2, Central Kalimantan) | `WM/geoLab/geoBoundaries/600/ADM2` (geoBoundaries v6.0.0) or optional `CUSTOM_ADM2_ASSET` (BIG/BPS) | Vector (WGS 84) |

## Processing Rules

1. **Temporal & Spatial Alignment:** Both rasters are locked to **2022**; zonal cross-tabulation runs at the native `~100 m` ESA CCI Biomass grid using geodesic `ee.Image.pixelArea()` (hectares = `m² / 10,000`).
2. **Nodata / Cloud Masking:** Excludes MapBiomas `0` (nodata) and `27` (Not Observed / Cloud).
3. **IPCC (2006) Carbon Conversion:** `AGBC (tC/ha) = AGB (t/ha) * 0.47` (`CO2e = AGBC * 44 / 12` is finalized and verified in [`pipelines/colab/`](../colab/README.md)).
4. **Boundary Filtering:** Filters Indonesia ADM2 by centroid containment inside Kalimantan Tengah ADM1 so neighboring Kalimantan provinces are excluded, and normalizes names to canonical `kt-*` IDs.

## How to Run (Google Earth Engine Code Editor)

1. Open [Google Earth Engine Code Editor](https://code.earthengine.google.com/) and paste [`kalteng_2022_export.js`](kalteng_2022_export.js).
2. *(Optional)* To use an uploaded BIG/BPS boundary asset instead of geoBoundaries, set `CONFIG.CUSTOM_ADM2_ASSET` and `CONFIG.CUSTOM_ADM2_NAME_FIELD`.
3. Click **Run** and verify in the **Console** that `Matched Kabupaten/Kota count (expected 14)` equals `14` and the preview map layers look clean.
4. Open the **Tasks** tab and click **Run** on all 4 export tasks to Google Drive (`treemetry_exports_kalteng_2022/`):
   - `kalteng_crosstab_2022_raw.csv`
   - `kalteng_admin_2022_raw.geojson`
   - `kalteng_mapbiomas_2022_raw*.tif`
   - `kalteng_agbc_2022_raw*.tif`
5. Once exports finish, continue in [`pipelines/colab/kalteng_2022_pipeline.ipynb`](../colab/kalteng_2022_pipeline.ipynb).

Do not commit raw `.tif` exports to Git (`.gitignore` excludes `*.tif` and `data/exports/`). See [`docs/methodology.md`](../../docs/methodology.md) and [`pipelines/schemas/stats_schema.md`](../schemas/stats_schema.md) for full methodology and contract invariants.
