import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type {
  AdminBoundaryFeatureCollection,
  TreemetryStatsDataset,
} from '../types/treemetry'

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = resolve(CURRENT_DIR, '../../public/data')

const statsDataset = JSON.parse(
  readFileSync(resolve(DATA_DIR, 'kalteng_stats_mock.json'), 'utf-8'),
) as TreemetryStatsDataset

const adminGeoJson = JSON.parse(
  readFileSync(resolve(DATA_DIR, 'kalteng_admin_mock.geojson'), 'utf-8'),
) as AdminBoundaryFeatureCollection

const CO2E_EXACT = 44 / 12

describe('data contract (pipelines/schemas/stats_schema.md)', () => {
  it('enforces mandatory MRV metadata and IPCC (2006) carbon fraction', () => {
    const { metadata } = statsDataset

    expect(metadata.province.trim().length).toBeGreaterThan(0)
    expect(Number.isInteger(metadata.epoch_year)).toBe(true)
    expect(metadata.land_cover_source).toBe('MapBiomas Indonesia')
    expect(metadata.biomass_source).toBe('ESA CCI Biomass')
    expect(metadata.carbon_fraction).toBe(0.47)
    expect(metadata.co2e_factor).toBeCloseTo(CO2E_EXACT, 4)
    expect(typeof metadata.is_mock).toBe('boolean')
    expect(metadata.mrv_caveat.trim().length).toBeGreaterThan(20)
    expect(metadata.mrv_caveat.toLowerCase()).toContain('aboveground')
  })

  it('satisfies per-class and per-region mathematical invariants across province and all regencies', () => {
    const allUnits = [statsDataset.province_summary, ...statsDataset.regions]

    for (const unit of allUnits) {
      expect(unit.classes.length).toBeGreaterThan(0)

      let sumAreaHa = 0
      let sumAreaPct = 0
      let sumAgbcTc = 0
      let sumCo2eTco2e = 0

      for (const cls of unit.classes) {
        expect(cls.area_ha).toBeGreaterThanOrEqual(0)
        expect(cls.agbc_tc).toBeGreaterThanOrEqual(0)
        expect(cls.color_hex).toMatch(/^#[0-9A-Fa-f]{6}$/)

        // Invariant 1: class.co2e_tco2e ≈ class.agbc_tc * (44 / 12)
        expect(cls.co2e_tco2e).toBeCloseTo(cls.agbc_tc * CO2E_EXACT, 1)

        // Invariant 2: class.mean_agbc_tc_ha ≈ agbc_tc / area_ha (or 0)
        const expectedClassMean =
          cls.area_ha > 0 ? cls.agbc_tc / cls.area_ha : 0
        expect(cls.mean_agbc_tc_ha).toBeCloseTo(expectedClassMean, 1)

        // Invariant 3a: class.area_pct ≈ (area_ha / total_area_ha) * 100
        const expectedPct =
          unit.total_area_ha > 0 ? (cls.area_ha / unit.total_area_ha) * 100 : 0
        expect(Math.abs(cls.area_pct - expectedPct)).toBeLessThanOrEqual(0.05)

        sumAreaHa += cls.area_ha
        sumAreaPct += cls.area_pct
        sumAgbcTc += cls.agbc_tc
        sumCo2eTco2e += cls.co2e_tco2e
      }

      // Invariant 3b & 4: region totals match class sums and exact CO2e / density formulas
      expect(sumAreaHa).toBe(unit.total_area_ha)
      expect(sumAreaPct).toBeCloseTo(100, 2)
      expect(sumAgbcTc).toBeCloseTo(unit.total_agbc_tc, 1)
      expect(sumCo2eTco2e).toBeCloseTo(unit.total_co2e_tco2e, 1)
      expect(unit.total_co2e_tco2e).toBeCloseTo(
        unit.total_agbc_tc * CO2E_EXACT,
        1,
      )

      const expectedRegionMean =
        unit.total_area_ha > 0 ? unit.total_agbc_tc / unit.total_area_ha : 0
      expect(unit.mean_agbc_tc_ha).toBeCloseTo(expectedRegionMean, 1)
    }
  })

  it('satisfies province_summary rollup equality against sum of all regions[] overall and per class_id', () => {
    const { province_summary: province, regions } = statsDataset

    const regionsAreaSum = regions.reduce((acc, r) => acc + r.total_area_ha, 0)
    const regionsAgbcSum = regions.reduce((acc, r) => acc + r.total_agbc_tc, 0)
    const regionsCo2eSum = regions.reduce(
      (acc, r) => acc + r.total_co2e_tco2e,
      0,
    )

    expect(province.total_area_ha).toBe(regionsAreaSum)
    expect(province.total_agbc_tc).toBeCloseTo(regionsAgbcSum, 1)
    expect(province.total_co2e_tco2e).toBeCloseTo(regionsCo2eSum, 1)

    for (const provClass of province.classes) {
      let classAreaSum = 0
      let classAgbcSum = 0
      let classCo2eSum = 0

      for (const region of regions) {
        const match = region.classes.find(
          (c) => c.class_id === provClass.class_id,
        )
        if (match) {
          classAreaSum += match.area_ha
          classAgbcSum += match.agbc_tc
          classCo2eSum += match.co2e_tco2e
        }
      }

      expect(provClass.area_ha).toBe(classAreaSum)
      expect(provClass.agbc_tc).toBeCloseTo(classAgbcSum, 1)
      expect(provClass.co2e_tco2e).toBeCloseTo(classCo2eSum, 1)
    }
  })

  it('maintains 1:1 join integrity between stats regions[] and GeoJSON features (no orphans)', () => {
    expect(adminGeoJson.type).toBe('FeatureCollection')
    expect(adminGeoJson.features.length).toBeGreaterThan(0)

    const statsIds = statsDataset.regions.map((r) => r.id)
    const geoIds = adminGeoJson.features.map((f) => f.properties.id)

    // No duplicate IDs on either side
    expect(new Set(statsIds).size).toBe(statsIds.length)
    expect(new Set(geoIds).size).toBe(geoIds.length)

    // Exact 1:1 set equality (no orphan polygons or orphan stats)
    expect(new Set(geoIds)).toEqual(new Set(statsIds))
  })
})
