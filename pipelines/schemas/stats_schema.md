# Treemetry Pre-Computed Zonal Statistics Schema (v1.0)

**Status:** Locked for v1.0 MVP  
**Consumers:** `web/` frontend (`web/src/types/treemetry.ts`)  
**Producers:** `pipelines/gee/` + `pipelines/colab/` (currently mocked in `web/public/data/kalteng_stats_mock.json`)

This document defines the strict JSON and GeoJSON join contract between the geospatial processing pipeline and the Treemetry WebGIS frontend. Real GEE/Colab outputs can replace mock files in-place without frontend refactoring as long as they satisfy this schema.

---

## 1. Root Payload (`TreemetryStatsDataset`)

```json
{
  "metadata": { ... },
  "province_summary": { ... },
  "regions": [ ... ]
}
```

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `metadata` | `StatsMetadata` | Yes | Dataset provenance, epoch, conversion constants, mock indicator, and MRV caveat. |
| `province_summary` | `RegionStats` | Yes | Province-wide aggregated statistics (`level: "province"`). Displayed as the default dashboard state. |
| `regions` | `RegionStats[]` | Yes | Array of sub-regional administrative units (`level: "kabupaten"`). |

---

## 2. `metadata` (`StatsMetadata`)

| Field | Type | Required | Example / Constraints | Description |
| --- | --- | --- | --- | --- |
| `province` | `string` | Yes | `"Kalimantan Tengah"` | Human-readable province name. |
| `epoch_year` | `number` | Yes | `2022` | Overlapping reference year between MapBiomas Indonesia and ESA CCI Biomass (integer). |
| `land_cover_source` | `string` | Yes | `"MapBiomas Indonesia"` | Land cover / land use raster dataset attribution. |
| `biomass_source` | `string` | Yes | `"ESA CCI Biomass"` | Aboveground biomass (AGB) raster dataset attribution. |
| `carbon_fraction` | `number` | Yes | `0.47` | IPCC (2006) default dry-matter carbon fraction: `AGBC = AGB * 0.47`. |
| `co2e_factor` | `number` | Yes | `3.6667` | Molecular weight ratio `44 / 12` (`3.6667` rounded to 4 d.p.): `CO2e = AGBC * (44 / 12)`. |
| `is_mock` | `boolean` | Yes | `true` / `false` | `true` for synthetic preview fixtures; `false` for validated GEE/Colab outputs. |
| `mrv_caveat` | `string` | Yes | See below | Mandatory MRV scope disclosure shown in the UI clarifying that carbon values represent **Aboveground Biomass Carbon (AGBC)** only and exclude belowground biomass and peat soil organic carbon. |

---

## 3. `RegionStats` (`province_summary` and elements of `regions[]`)

| Field | Type | Required | Units / Constraints | Description |
| --- | --- | --- | --- | --- |
| `id` | `string` | Yes | Unique slug/code (e.g. `"kalteng-prov"`, `"kt-kotawaringin-timur"`) | Primary join key matching GeoJSON `feature.properties.id`. |
| `name` | `string` | Yes | e.g. `"Kab. Kotawaringin Timur"` | Display name of the administrative unit. |
| `level` | `"province" \| "kabupaten"` | Yes | Enum | Administrative hierarchy level. |
| `total_area_ha` | `number` | Yes | Hectares (`ha`), `>= 0` | Total analyzed area of the administrative unit. |
| `total_agbc_tc` | `number` | Yes | Tonnes of Carbon (`tC`), `>= 0` | Total Aboveground Biomass Carbon stock. |
| `total_co2e_tco2e` | `number` | Yes | Tonnes of CO2 equivalent (`tCO2e`), `>= 0` | Total CO2 equivalent (`total_agbc_tc * (44 / 12)`). |
| `mean_agbc_tc_ha` | `number` | Yes | Tonnes of Carbon per hectare (`tC/ha`), `>= 0` | Area-weighted mean carbon density (`total_agbc_tc / total_area_ha`). |
| `classes` | `LandCoverClassStats[]` | Yes | Non-empty array | Cross-tabulated breakdown by MapBiomas Indonesia land cover class. |

---

## 4. `LandCoverClassStats` (`classes[]` items)

| Field | Type | Required | Units / Constraints | Description |
| --- | --- | --- | --- | --- |
| `class_id` | `number` | Yes | Integer (MapBiomas class code) | Stable numeric identifier for the land cover class. |
| `class_name` | `string` | Yes | e.g. `"Hutan Alam"` | Human-readable land cover class label. |
| `color_hex` | `string` | Yes | Hex `#RRGGBB` | Canonical cartographic color for legends and charts. |
| `area_ha` | `number` | Yes | Hectares (`ha`), `>= 0` | Total area of this class within the region (`pixelArea()`). |
| `area_pct` | `number` | Yes | Percent (`0`–`100`) | Share of region area: `(area_ha / total_area_ha) * 100`. |
| `agbc_tc` | `number` | Yes | Tonnes of Carbon (`tC`), `>= 0` | Total AGBC stored within this land cover class. |
| `co2e_tco2e` | `number` | Yes | Tonnes of CO2 equivalent (`tCO2e`), `>= 0` | CO2 equivalent stored within this class: `agbc_tc * (44 / 12)`. |
| `mean_agbc_tc_ha` | `number` | Yes | Tonnes of Carbon per hectare (`tC/ha`), `>= 0` | Mean AGBC density for this class: `agbc_tc / area_ha` (`0` when `area_ha === 0`). |

---

## 5. Mathematical & Pipeline Validation Invariants

Any dataset (mock or production) must satisfy the following checks within standard floating-point rounding tolerance:

1. **Per-class CO2e conversion:**
   `class.co2e_tco2e ≈ class.agbc_tc * (44 / 12)`
2. **Per-class mean density:**
   `class.mean_agbc_tc_ha ≈ class.area_ha > 0 ? class.agbc_tc / class.area_ha : 0`
3. **Per-class area share:**
   `class.area_pct ≈ (class.area_ha / region.total_area_ha) * 100` and `sum(classes[].area_pct) ≈ 100`
4. **Region totals:**
   - `region.total_area_ha = sum(classes[].area_ha)`
   - `region.total_agbc_tc = sum(classes[].agbc_tc)`
   - `region.total_co2e_tco2e = sum(classes[].co2e_tco2e) ≈ region.total_agbc_tc * (44 / 12)`
   - `region.mean_agbc_tc_ha ≈ region.total_agbc_tc / region.total_area_ha`
5. **Province rollup:**
   - `province_summary.total_area_ha = sum(regions[].total_area_ha)`
   - `province_summary.total_agbc_tc = sum(regions[].total_agbc_tc)`
   - `province_summary.total_co2e_tco2e = sum(regions[].total_co2e_tco2e)`
   - Each class entry in `province_summary.classes[]` equals the sum across `regions[]` for the matching `class_id`.

---

## 6. GeoJSON Join Contract (`*_admin_*.geojson`)

Administrative boundary files must be RFC 7946 `FeatureCollection` objects in WGS 84 (`EPSG:4326`) containing `Polygon` or `MultiPolygon` features with:

```json
{
  "type": "Feature",
  "id": 1,
  "properties": {
    "id": "kt-kotawaringin-timur",
    "name": "Kab. Kotawaringin Timur",
    "level": "kabupaten"
  },
  "geometry": { "type": "Polygon", "coordinates": [ ... ] }
}
```

- `properties.id` **must** match a `RegionStats.id` entry in `regions[]`.
- A stable numeric top-level `feature.id` (or `promoteId: "id"` in MapLibre GL) is used for interactive hover and selection feature-state styling.

---

## 7. Example JSON Payload (Abbreviated)

```json
{
  "metadata": {
    "province": "Kalimantan Tengah",
    "epoch_year": 2022,
    "land_cover_source": "MapBiomas Indonesia",
    "biomass_source": "ESA CCI Biomass",
    "carbon_fraction": 0.47,
    "co2e_factor": 3.6667,
    "is_mock": true,
    "mrv_caveat": "Carbon estimates represent Aboveground Biomass Carbon (AGBC) from vegetation biomass only and exclude belowground biomass and peat soil organic carbon."
  },
  "province_summary": {
    "id": "kalteng-province",
    "name": "Provinsi Kalimantan Tengah",
    "level": "province",
    "total_area_ha": 11850000,
    "total_agbc_tc": 1125400000,
    "total_co2e_tco2e": 4126466667,
    "mean_agbc_tc_ha": 94.97,
    "classes": [
      {
        "class_id": 3,
        "class_name": "Hutan Alam",
        "color_hex": "#1F6E43",
        "area_ha": 5820000,
        "area_pct": 49.11,
        "agbc_tc": 814800000,
        "co2e_tco2e": 2987600000,
        "mean_agbc_tc_ha": 140.0
      }
    ]
  },
  "regions": [
    {
      "id": "kt-kotawaringin-timur",
      "name": "Kab. Kotawaringin Timur",
      "level": "kabupaten",
      "total_area_ha": 1679600,
      "total_agbc_tc": 142766000,
      "total_co2e_tco2e": 523475333,
      "mean_agbc_tc_ha": 85.0,
      "classes": [ ... ]
    }
  ]
}
```
