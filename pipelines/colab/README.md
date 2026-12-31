# Python / Google Colab Pipeline

**Status:** Phase 1 Specification Locked (ready for notebook implementation)

## Purpose

This directory will hold reproducible Google Colab / Python notebooks that transform raw Google Earth Engine exports from [`pipelines/gee/`](../gee/README.md) into web-ready static assets matching [`pipelines/schemas/stats_schema.md`](../schemas/stats_schema.md).

## Planned Processing Steps

1. **COG Packaging (`rio-cogeo` / GDAL):**
   - Convert clipped MapBiomas 2022 and ESA CCI AGBC 2022 GeoTIFFs into Cloud-Optimized GeoTIFFs (COGs) with internal tiling (`256×256` or `512×512`), `DEFLATE`/`LZW` compression, proper `nodata` handling, and multi-level internal overviews (`nearest` resampling for categorical land cover, `average` for continuous AGBC).
   - Validate each COG with `rio cogeo validate`.
2. **Administrative GeoJSON Optimization (`geopandas` / `shapely`):**
   - Normalize `properties` to `{ id, name, level: "kabupaten" }` with stable top-level numeric `feature.id`.
   - Simplify polygon geometries topologically (keeping shared borders clean) so the output `FeatureCollection` stays **under 500 KB** in RFC 7946 WGS 84 (`EPSG:4326`).
3. **Cross-Tabulation Assembly & Invariant Verification:**
   - Assemble `kalteng_stats.json` with `metadata` (`is_mock: false`, `epoch_year: 2022`, `carbon_fraction: 0.47`, `co2e_factor: 3.6667`, mandatory `mrv_caveat`), `province_summary`, and all **14 Kabupaten/Kota** entries in `regions[]`.
   - Run automated assertions for all 5 schema invariants (per-class `CO2e ≈ AGBC * 44 / 12`, `area_pct` sums to `100%`, exact class-to-region and region-to-province rollups, and 1:1 `properties.id` join with `kalteng_admin.geojson`).

## Target Phase 1 Output Artifacts

| # | Artifact | Destination | Purpose |
| --- | --- | --- | --- |
| 1 | `kalteng_stats.json` | `web/public/data/` (or CDN) | Pre-computed 14-regency + province cross-tabulation stats (`is_mock: false`) |
| 2 | `kalteng_admin.geojson` | `web/public/data/` (or CDN) | Simplified (`< 500 KB`) 14 Kabupaten/Kota boundary polygons |
| 3 | `kalteng_mapbiomas_2022_cog.tif` | Cloudflare R2 / GitHub Releases (+ Worker proxy) | Cloud-Optimized GeoTIFF for MapBiomas Indonesia Collection 4 (2022) |
| 4 | `kalteng_agbc_2022_cog.tif` | Cloudflare R2 / GitHub Releases (+ Worker proxy) | Cloud-Optimized GeoTIFF for ESA CCI Biomass v6.0 AGBC (2022, `tC/ha`) |

See [`docs/architecture.md`](../../docs/architecture.md) for HTTP Range Request / CORS hosting requirements and [`docs/methodology.md`](../../docs/methodology.md) for carbon accounting formulas.
