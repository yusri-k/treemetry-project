# Python / Google Colab Pipeline

**Status:** Phase 1 Notebook & Validator Ready — ready to run on GEE exports

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/yusri-k/treemetry-project/blob/main/pipelines/colab/kalteng_2022_pipeline.ipynb)

## Files

- [`kalteng_2022_pipeline.ipynb`](kalteng_2022_pipeline.ipynb) — End-to-end Google Colab notebook (Drive mount → `kalteng_stats.json` assembly → `< 500 KB` GeoJSON simplification → strict 5-invariant validation → `rio-cogeo` COG build & validation).
- [`treemetry_pipeline.py`](treemetry_pipeline.py) — Reusable Python post-processing, MapBiomas Indonesia Collection 4 class mapping, GeoJSON normalization/simplification, and schema contract validator.
- [`test_treemetry_pipeline.py`](test_treemetry_pipeline.py) — Unit tests verifying 14-regency rollup math, Vitest-equivalent rounding tolerances, mock fixture parity, and notebook syntax.

## Processing Steps (Automated in Notebook)

1. **Cross-Tabulation Assembly (`treemetry_pipeline.py`):**
   - Reads `kalteng_crosstab_2022_raw.csv`, excludes nodata/cloud codes (`0`, `27`), maps official MapBiomas Indonesia Collection 4 classes, rounds `area_ha` to integer hectares and `co2e_tco2e` to 3 d.p., reconciles `area_pct` to exact `100.00%`, and builds `kalteng_stats.json` (`is_mock: false`).
2. **Administrative GeoJSON Optimization (`geopandas` / `topojson`):**
   - Normalizes `properties` to `{ id, name, level: "kabupaten" }` with stable 1-indexed numeric `feature.id`, rounds WGS 84 coordinates to 5 d.p., and simplifies polygon topology until the output `kalteng_admin.geojson` fits **under 500 KB**.
3. **Strict Data-Contract Validation:**
   - Runs `validate_dataset_contract()` enforcing all 5 mathematical invariants from [`pipelines/schemas/stats_schema.md`](../schemas/stats_schema.md) plus 1:1 `properties.id` join integrity with `kalteng_admin.geojson`.
4. **COG Packaging & Validation (`rio-cogeo` / GDAL):**
   - Automatically mosaics multi-tile GEE GeoTIFFs (`gdalbuildvrt` with `rasterio.merge` fallback) and builds web-optimized `EPSG:3857` COGs (`256×256` internal tiling, `DEFLATE` compression, `nearest` resampling/overviews for categorical MapBiomas, `bilinear`/`average` for continuous AGBC).
   - Validates each COG with `rio cogeo validate`.

## Target Phase 1 Output Artifacts

| # | Artifact | Destination | Purpose |
| --- | --- | --- | --- |
| 1 | `kalteng_stats.json` | `web/public/data/` (or CDN) | Pre-computed 14-regency + province cross-tabulation stats (`is_mock: false`) |
| 2 | `kalteng_admin.geojson` | `web/public/data/` (or CDN) | Simplified (`< 500 KB`) 14 Kabupaten/Kota boundary polygons |
| 3 | `kalteng_mapbiomas_2022_cog.tif` | Cloudflare R2 / GitHub Releases (+ Worker proxy) | Cloud-Optimized GeoTIFF for MapBiomas Indonesia Collection 4 (2022) |
| 4 | `kalteng_agbc_2022_cog.tif` | Cloudflare R2 / GitHub Releases (+ Worker proxy) | Cloud-Optimized GeoTIFF for ESA CCI Biomass v6.0 AGBC (2022, `tC/ha`) |

## Local Verification

```bash
python3 -m unittest discover -s pipelines/colab -p "test_*.py" -v
```

See [`docs/architecture.md`](../../docs/architecture.md) for HTTP Range Request / CORS hosting requirements and [`docs/methodology.md`](../../docs/methodology.md) for carbon accounting formulas.
