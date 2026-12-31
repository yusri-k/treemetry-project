# Google Earth Engine (GEE) Pipeline

**Status:** Phase 1 Specification Locked (ready for script implementation)

## Purpose

This directory will hold reproducible Google Earth Engine (JavaScript / Python API) scripts for generating the raw Central Kalimantan (`Kalimantan Tengah`) v1.0 geospatial exports prior to post-processing in [`pipelines/colab/`](../colab/README.md).

## Locked Input Assets (Epoch 2022)

| Layer | Dataset | GEE Asset / Band | Resolution |
| --- | --- | --- | --- |
| **Land Cover** | MapBiomas Indonesia Collection 4 | `projects/mapbiomas-public/assets/indonesia/lulc/collection4/mapbiomas_indonesia_collection4_coverage_v2` — band `classification_2022` | `30 m` |
| **Aboveground Biomass (AGB)** | ESA CCI Above-Ground Biomass v6.0 | `ESA/CCI/Above_Ground_Biomass/V6_0/2022` — band `agb` (`Mg/ha` = `t/ha`) | `100 m` |
| **Administrative Boundaries** | 14 Kabupaten/Kota (ADM2, Central Kalimantan) | `WM/geoLab/geoBoundaries/600/ADM2` (geoBoundaries v6.0.0) or uploaded official BIG/BPS shapefile/table | Vector (WGS 84) |

## Processing Rules & Planned Exports to Google Drive

1. **Temporal & Spatial Alignment:** Lock both rasters to **2022** and harmonize cross-tabulation at the native `~100 m` ESA CCI Biomass grid using geodesic `ee.Image.pixelArea()` (hectares = `m² / 10,000`).
2. **IPCC (2006) Carbon Conversion:**
   - `AGBC (tC/ha) = AGB (t/ha) * 0.47`
   - `CO2e (tCO2e/ha) = AGBC (tC/ha) * (44 / 12)`
3. **Planned Google Drive Exports:**
   - Zonal cross-tabulation table (CSV / GeoJSON properties) grouped by `adm2_id` × MapBiomas `class_id` (`area_ha`, `agbc_tc`).
   - Clipped Central Kalimantan `classification_2022` GeoTIFF (`EPSG:4326` or `EPSG:3857` for COG conversion).
   - Clipped Central Kalimantan `agbc_2022` (`tC/ha`) GeoTIFF for COG conversion.
   - Filtered 14 Kabupaten/Kota boundary `FeatureCollection` (GeoJSON) with canonical `id`, `name`, and `level: "kabupaten"` properties.

## Execution Notes

- Run inside Google Earth Engine Code Editor (or via `earthengine-api` in Colab) and export tasks to a dedicated Google Drive folder (e.g. `treemetry_exports/kalteng_2022/`).
- Do not commit raw `.tif` exports to Git (`.gitignore` excludes `*.tif` and `data/exports/`). Hand off Drive outputs to [`pipelines/colab/`](../colab/README.md) for COG packaging and schema validation.

See [`docs/methodology.md`](../../docs/methodology.md) and [`pipelines/schemas/stats_schema.md`](../schemas/stats_schema.md) for full methodology and contract invariants.
