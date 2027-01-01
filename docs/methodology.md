# Treemetry — Carbon & Land-Cover MRV Methodology

This document defines the geospatial datasets, spatial/temporal harmonization rules, IPCC (2006) carbon accounting formulas, what-if scenario model, and mandatory MRV caveats governing Treemetry v1.0.

---

## 1. Study Area & Spatial Scope

- **Province:** Central Kalimantan (*Provinsi Kalimantan Tengah*), Indonesia.
- **v1.0 Production Target:** Province rollup + all **14 Kabupaten/Kota** administrative units.
- **Current UI-First Phase (`is_mock: true`):** 7 representative Kabupaten/Kota synthetic fixtures (`web/public/data/kalteng_stats_mock.json` and `web/public/data/kalteng_admin_mock.geojson`) strictly conforming to [`pipelines/schemas/stats_schema.md`](../pipelines/schemas/stats_schema.md).
- **Sub-district Scope:** District (*Kecamatan*) aggregation is explicitly deferred to **v1.1**.

---

## 2. Primary Datasets (Locked for Phase 1 Pipeline)

| Role | Dataset | Spatial Resolution | Locked Epoch / Band / Asset |
| --- | --- | --- | --- |
| **Land Cover / Land Use** | **MapBiomas Indonesia Collection 4** | `30 m` annual | Band `classification_2022` — GEE asset `projects/mapbiomas-public/assets/indonesia/lulc/collection4/mapbiomas_indonesia_collection4_coverage_v2` |
| **Aboveground Biomass (AGB)** | **ESA CCI Above-Ground Biomass v6.0** | `100 m` | GEE asset `ESA/CCI/Above_Ground_Biomass/V6_0/2022`, band `agb` in `Mg/ha` (`= t/ha` dry biomass) |
| **Administrative Boundaries** | **14 Kabupaten/Kota (ADM2)** | Vector polygons (WGS 84) | geoBoundaries v6.0.0 ADM2 (`WM/geoLab/geoBoundaries/600/ADM2`) or official BIG/BPS boundaries |

---

## 3. Temporal & Spatial Harmonization

1. **Temporal Alignment (Epoch 2022):**
   Both datasets are locked to calendar year **2022**—the latest overlapping epoch between MapBiomas Indonesia Collection 4 and ESA CCI Biomass v6.0—to avoid temporal mismatch between land-cover classifications and biomass density estimates.
2. **Spatial Grid Alignment (~100 m):**
   Cross-tabulation between land cover (`30 m`) and aboveground biomass (`100 m`) is harmonized on the native `~100 m` ESA CCI Biomass grid so biomass values are never artificially oversampled beyond their native spatial support.
3. **Geodesic Area Accounting:**
   All class and administrative areas are computed in Google Earth Engine using `ee.Image.pixelArea()` (converted from m² to hectares via `/ 10,000`) to avoid planar map-projection area distortion across tropical latitudes.

---

## 4. Carbon Accounting Formulas (IPCC, 2006)

Following IPCC (2006) Guidelines for National Greenhouse Gas Inventories (Volume 4, Agriculture, Forestry and Other Land Use), dry aboveground biomass (`AGB`) is converted to Aboveground Biomass Carbon (`AGBC`) and Carbon Dioxide Equivalent (`CO2e`) as follows:

- **Aboveground Biomass Carbon density:**
  `AGBC (tC/ha) = AGB (t/ha) * 0.47`
- **CO₂ Equivalent density:**
  `CO2e (tCO2e/ha) = AGBC (tC/ha) * (44 / 12)` (`≈ 3.6667`, molecular weight ratio of CO₂ to C)

For each administrative unit and each MapBiomas land-cover class:
- `agbc_tc = sum(pixel_area_ha * pixel_agbc_tc_ha)`
- `co2e_tco2e = agbc_tc * (44 / 12)`
- `mean_agbc_tc_ha = area_ha > 0 ? agbc_tc / area_ha : 0`
- `area_pct = (area_ha / total_area_ha) * 100`

Province-level totals (`province_summary`) are exact area- and stock-weighted rollups across all constituent Kabupaten/Kota units, verified programmatically by [`web/src/__tests__/dataSchema.test.ts`](../web/src/__tests__/dataSchema.test.ts).

---

## 5. What-If Land-Use Change Emissions Simulator

Implemented in [`web/src/utils/scenario.ts`](../web/src/utils/scenario.ts) (`runLandUseScenario`), the interactive **Simulasi** tool applies a **first-order steady-state AGBC stock-difference model** to the active region (either a selected regency or `province_summary`):

Given a `sourceClassId`, a distinct `targetClassId`, and a conversion percentage `conversionPct` (`0%`–`50%`):

1. **Target density lookup:** Uses `mean_agbc_tc_ha` from the active region. If the target class has `area_ha === 0` in the selected regency, the model falls back to `province_summary`'s `mean_agbc_tc_ha` for that `class_id` and flags `usedProvinceDensityFallback: true`.
2. **Stock-difference calculations:**
   - `convertedAreaHa = sourceClass.area_ha * (conversionPct / 100)`
   - `deltaDensityTcHa = targetDensityTcHa - sourceDensityTcHa`
   - `deltaAgbcTc = convertedAreaHa * deltaDensityTcHa`
   - `netCo2eFluxTco2e = -deltaAgbcTc * (44 / 12)`
     - Positive (`> 0`): potential CO₂e **emission** from carbon stock loss (`direction: 'emission'`).
     - Negative (`< 0`): potential CO₂e **sequestration** from restoration/reforestation (`direction: 'sequestration'`).
     - Zero (`|deltaAgbcTc| < 1e-6`): `'neutral'`.
   - `simulatedTotalAgbcTc = Math.max(0, region.total_agbc_tc + deltaAgbcTc)`
   - `simulatedTotalCo2eTco2e = simulatedTotalAgbcTc * (44 / 12)`
   - `simulatedMeanAgbcTcHa = region.total_area_ha > 0 ? simulatedTotalAgbcTc / region.total_area_ha : 0`
   - `stockChangePct = region.total_agbc_tc > 0 ? (deltaAgbcTc / region.total_agbc_tc) * 100 : 0`

### Simulator Limitations
- Models an **instantaneous steady-state transition** between mean class AGBC densities.
- Does **not** model peatland drainage or subsidence emissions, soil organic carbon pools, fire combustion emissions, selective logging degradation, or multi-year vegetation regrowth curves.

---

## 6. Mandatory MRV Caveats & Data Mode Disclosure

1. **Aboveground Biomass Carbon (AGBC) Scope Only:**
   All carbon stocks and CO₂e equivalents reported by Treemetry represent **Aboveground Biomass Carbon (AGBC)** stored in standing vegetation biomass only. They explicitly **exclude** belowground root biomass, dead wood/litter, and **peat soil organic carbon**—an essential distinction in Central Kalimantan, where deep tropical peatlands store substantial belowground carbon.
2. **Mock Fixtures vs. Phase 1 Production Data:**
   - The `metadata.is_mock` flag in the stats JSON distinguishes synthetic UI-first preview fixtures (`is_mock: true`, 7 representative regencies) from validated Phase 1 GEE/Colab outputs (`is_mock: false`, 14 Kabupaten/Kota + hosted COGs).
   - Both modes adhere to the identical locked contract in [`pipelines/schemas/stats_schema.md`](../pipelines/schemas/stats_schema.md).

---

## Related Documentation

- Product Requirements: [`docs/PRD.md`](PRD.md)
- System Architecture: [`docs/architecture.md`](architecture.md)
- Data Contract: [`pipelines/schemas/stats_schema.md`](../pipelines/schemas/stats_schema.md)
