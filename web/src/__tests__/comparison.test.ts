import { describe, expect, it } from 'vitest'
import type { RegionStats } from '../types/treemetry'
import { compareRegions, pickDefaultComparePair } from '../utils/comparison'

function makeRegion(overrides: Partial<RegionStats> = {}): RegionStats {
  return {
    id: 'reg-a',
    name: 'Kab. Alpha',
    level: 'kabupaten',
    total_area_ha: 1000,
    total_agbc_tc: 100000,
    total_co2e_tco2e: (100000 * 44) / 12,
    mean_agbc_tc_ha: 100,
    classes: [
      {
        class_id: 3,
        class_name: 'Hutan Alam',
        color_hex: '#14532D',
        area_ha: 600,
        area_pct: 60,
        agbc_tc: 84000,
        co2e_tco2e: (84000 * 44) / 12,
        mean_agbc_tc_ha: 140,
      },
      {
        class_id: 35,
        class_name: 'Perkebunan Sawit',
        color_hex: '#C27D2C',
        area_ha: 400,
        area_pct: 40,
        agbc_tc: 16000,
        co2e_tco2e: (16000 * 44) / 12,
        mean_agbc_tc_ha: 40,
      },
    ],
    ...overrides,
  }
}

describe('utils/comparison', () => {
  it('computes KPI absolute and percentage deltas between two regions', () => {
    const regionA = makeRegion({
      id: 'reg-a',
      name: 'Kab. Alpha',
      total_area_ha: 2000,
      total_agbc_tc: 250000,
      total_co2e_tco2e: (250000 * 44) / 12,
      mean_agbc_tc_ha: 125,
      classes: [
        {
          class_id: 3,
          class_name: 'Hutan Alam',
          color_hex: '#14532D',
          area_ha: 1500,
          area_pct: 75,
          agbc_tc: 225000,
          co2e_tco2e: (225000 * 44) / 12,
          mean_agbc_tc_ha: 150,
        },
        {
          class_id: 35,
          class_name: 'Perkebunan Sawit',
          color_hex: '#C27D2C',
          area_ha: 500,
          area_pct: 25,
          agbc_tc: 25000,
          co2e_tco2e: (25000 * 44) / 12,
          mean_agbc_tc_ha: 50,
        },
      ],
    })

    const regionB = makeRegion({
      id: 'reg-b',
      name: 'Kab. Beta',
      total_area_ha: 1000,
      total_agbc_tc: 100000,
      total_co2e_tco2e: (100000 * 44) / 12,
      mean_agbc_tc_ha: 100,
    })

    const result = compareRegions(regionA, regionB)

    expect(result.metrics.totalAreaHa.diff).toBe(1000)
    expect(result.metrics.totalAreaHa.diffPct).toBeCloseTo(100, 6)

    expect(result.metrics.totalAgbcTc.diff).toBe(150000)
    expect(result.metrics.totalAgbcTc.diffPct).toBeCloseTo(150, 6)

    expect(result.metrics.totalCo2eTco2e.diffPct).toBeCloseTo(150, 6)
    expect(result.metrics.meanAgbcTcHa.diff).toBe(25)
    expect(result.metrics.meanAgbcTcHa.diffPct).toBeCloseTo(25, 6)

    expect(result.metrics.forestAreaHa.valueA).toBe(1500)
    expect(result.metrics.forestAreaHa.valueB).toBe(600)
    expect(result.metrics.forestAreaHa.diff).toBe(900)
    expect(result.metrics.forestAreaHa.diffPct).toBeCloseTo(150, 6)

    expect(result.metrics.forestAreaPct.valueA).toBeCloseTo(75, 6)
    expect(result.metrics.forestAreaPct.valueB).toBeCloseTo(60, 6)
    expect(result.metrics.forestAreaPct.diff).toBeCloseTo(15, 6)
  })

  it('safely returns null diffPct when Region B denominator is zero', () => {
    const regionA = makeRegion({ id: 'reg-a' })
    const regionB = makeRegion({
      id: 'reg-zero',
      name: 'Kab. Zero',
      total_area_ha: 0,
      total_agbc_tc: 0,
      total_co2e_tco2e: 0,
      mean_agbc_tc_ha: 0,
      classes: [],
    })

    const result = compareRegions(regionA, regionB)

    expect(result.metrics.totalAreaHa.diffPct).toBeNull()
    expect(result.metrics.totalAgbcTc.diffPct).toBeNull()
    expect(result.metrics.totalCo2eTco2e.diffPct).toBeNull()
    expect(result.metrics.meanAgbcTcHa.diffPct).toBeNull()
    expect(result.metrics.forestAreaHa.diffPct).toBeNull()
    expect(result.metrics.forestAreaPct.diffPct).toBeNull()
  })

  it('aligns per-class rows across mismatched orderings and missing classes', () => {
    const regionA = makeRegion({
      id: 'reg-a',
      classes: [
        {
          class_id: 25,
          class_name: 'Lahan Terbuka',
          color_hex: '#B86B5E',
          area_ha: 200,
          area_pct: 20,
          agbc_tc: 800,
          co2e_tco2e: (800 * 44) / 12,
          mean_agbc_tc_ha: 4,
        },
        {
          class_id: 3,
          class_name: 'Hutan Alam',
          color_hex: '#14532D',
          area_ha: 800,
          area_pct: 80,
          agbc_tc: 112000,
          co2e_tco2e: (112000 * 44) / 12,
          mean_agbc_tc_ha: 140,
        },
      ],
    })

    const regionB = makeRegion({
      id: 'reg-b',
      classes: [
        {
          class_id: 11,
          class_name: 'Lahan Basah / Gambut',
          color_hex: '#2A7B76',
          area_ha: 500,
          area_pct: 50,
          agbc_tc: 40000,
          co2e_tco2e: (40000 * 44) / 12,
          mean_agbc_tc_ha: 80,
        },
        {
          class_id: 3,
          class_name: 'Hutan Alam',
          color_hex: '#14532D',
          area_ha: 500,
          area_pct: 50,
          agbc_tc: 65000,
          co2e_tco2e: (65000 * 44) / 12,
          mean_agbc_tc_ha: 130,
        },
      ],
    })

    const result = compareRegions(regionA, regionB)

    // Union of class IDs [3, 11, 25], sorted descending by combined AGBC
    expect(result.classes.map((c) => c.class_id)).toEqual([3, 11, 25])

    const peatRow = result.classes.find((c) => c.class_id === 11)
    expect(peatRow?.area_ha_a).toBe(0)
    expect(peatRow?.agbc_tc_a).toBe(0)
    expect(peatRow?.area_ha_b).toBe(500)
    expect(peatRow?.agbc_tc_b).toBe(40000)

    const bareRow = result.classes.find((c) => c.class_id === 25)
    expect(bareRow?.area_ha_a).toBe(200)
    expect(bareRow?.area_ha_b).toBe(0)
    expect(bareRow?.agbc_tc_b).toBe(0)
  })

  it('picks distinct default comparison pairs respecting selected region', () => {
    const r1 = makeRegion({ id: 'r-low', total_agbc_tc: 50000 })
    const r2 = makeRegion({ id: 'r-high', total_agbc_tc: 300000 })
    const r3 = makeRegion({ id: 'r-mid', total_agbc_tc: 150000 })

    expect(pickDefaultComparePair([r1], null)).toBeNull()
    expect(pickDefaultComparePair([r1, r2, r3], null)).toEqual({
      regionAId: 'r-high',
      regionBId: 'r-mid',
    })
    expect(pickDefaultComparePair([r1, r2, r3], 'r-low')).toEqual({
      regionAId: 'r-low',
      regionBId: 'r-high',
    })
  })
})
