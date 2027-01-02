import { describe, expect, it } from 'vitest'
import type { MapLayerState, TreemetryStatsDataset } from '../types/treemetry'
import {
  hydrateUrlState,
  parseUrlState,
  serializeLayersParam,
} from '../utils/urlState'

const MOCK_DATASET: TreemetryStatsDataset = {
  metadata: {
    province: 'Kalimantan Tengah',
    epoch_year: 2022,
    land_cover_source: 'MapBiomas Indonesia',
    biomass_source: 'ESA CCI Biomass',
    carbon_fraction: 0.47,
    co2e_factor: 3.6667,
    is_mock: true,
    mrv_caveat: 'AGBC only.',
  },
  province_summary: {
    id: 'kalteng-province',
    name: 'Provinsi Kalimantan Tengah',
    level: 'province',
    total_area_ha: 2000,
    total_agbc_tc: 180000,
    total_co2e_tco2e: (180000 * 44) / 12,
    mean_agbc_tc_ha: 90,
    classes: [
      {
        class_id: 3,
        class_name: 'Hutan Alam',
        color_hex: '#14532D',
        area_ha: 1200,
        area_pct: 60,
        agbc_tc: 148000,
        co2e_tco2e: (148000 * 44) / 12,
        mean_agbc_tc_ha: 123.33,
      },
      {
        class_id: 35,
        class_name: 'Perkebunan Sawit',
        color_hex: '#C27D2C',
        area_ha: 800,
        area_pct: 40,
        agbc_tc: 32000,
        co2e_tco2e: (32000 * 44) / 12,
        mean_agbc_tc_ha: 40,
      },
    ],
  },
  regions: [
    {
      id: 'kt-murung-raya',
      name: 'Kab. Murung Raya',
      level: 'kabupaten',
      total_area_ha: 1000,
      total_agbc_tc: 100000,
      total_co2e_tco2e: (100000 * 44) / 12,
      mean_agbc_tc_ha: 100,
      classes: [],
    },
    {
      id: 'kt-kapuas',
      name: 'Kab. Kapuas',
      level: 'kabupaten',
      total_area_ha: 1000,
      total_agbc_tc: 80000,
      total_co2e_tco2e: (80000 * 44) / 12,
      mean_agbc_tc_ha: 80,
      classes: [],
    },
  ],
}

function makeLayerState(
  landCover: boolean,
  agbc: boolean,
  adminBoundaries: boolean,
): MapLayerState {
  return {
    landCover: { visible: landCover, opacity: 0.75 },
    agbc: { visible: agbc, opacity: 0.78 },
    adminBoundaries: { visible: adminBoundaries, opacity: 0.9 },
  }
}

describe('utils/urlState', () => {
  it('parses valid region, class, layers, tab, and compare pair parameters accurately', () => {
    const parsed = parseUrlState(
      '?region=kt-murung-raya&class=3&layers=landcover,admin&tab=compare&cmpA=kt-murung-raya&cmpB=kt-kapuas',
    )

    expect(parsed).toEqual({
      regionId: 'kt-murung-raya',
      classId: 3,
      layers: {
        landCover: true,
        agbc: false,
        adminBoundaries: true,
      },
      tab: 'compare',
      compareAId: 'kt-murung-raya',
      compareBId: 'kt-kapuas',
    })

    const hydrated = hydrateUrlState(parsed, MOCK_DATASET)
    expect(hydrated).toEqual({
      regionId: 'kt-murung-raya',
      classId: 3,
      layers: {
        landCover: true,
        agbc: false,
        adminBoundaries: true,
      },
      tab: 'compare',
      compareAId: 'kt-murung-raya',
      compareBId: 'kt-kapuas',
    })
  })

  it('omits default layers (agbc,admin) and serializes non-default or none states cleanly', () => {
    expect(serializeLayersParam(makeLayerState(false, true, true))).toBeNull()
    expect(serializeLayersParam(makeLayerState(false, false, false))).toBe(
      'none',
    )
    expect(serializeLayersParam(makeLayerState(true, false, true))).toBe(
      'landcover,admin',
    )
    expect(serializeLayersParam(makeLayerState(true, true, true))).toBe(
      'landcover,agbc,admin',
    )

    const parsedNone = parseUrlState('?layers=none')
    expect(parsedNone.layers).toEqual({
      landCover: false,
      agbc: false,
      adminBoundaries: false,
    })
  })

  it('gracefully ignores invalid, unknown, duplicate, or malformed URL parameters', () => {
    const parsedMalformed = parseUrlState(
      '?region=unknown-regency&class=abc&layers=invalid,foo&tab=bogus&cmpA=kt-murung-raya&cmpB=kt-murung-raya',
    )
    expect(parsedMalformed.classId).toBeNull()
    expect(parsedMalformed.layers).toBeNull()
    expect(parsedMalformed.tab).toBeNull()

    const hydratedMalformed = hydrateUrlState(parsedMalformed, MOCK_DATASET)
    expect(hydratedMalformed.regionId).toBeNull()
    expect(hydratedMalformed.classId).toBeNull()
    expect(hydratedMalformed.layers).toBeNull()
    expect(hydratedMalformed.tab).toBe('summary')
    expect(hydratedMalformed.compareAId).toBe('kt-murung-raya')
    // Duplicate cmpB matching cmpA is rejected cleanly
    expect(hydratedMalformed.compareBId).toBeNull()

    const parsedUnknownClass = parseUrlState('?class=999&tab=simulate')
    expect(parsedUnknownClass.classId).toBe(999)
    const hydratedUnknown = hydrateUrlState(parsedUnknownClass, MOCK_DATASET)
    expect(hydratedUnknown.classId).toBeNull()
    expect(hydratedUnknown.tab).toBe('simulate')
  })
})
