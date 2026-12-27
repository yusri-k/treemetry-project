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
  it('parses valid region, class, and layers query parameters accurately', () => {
    const parsed = parseUrlState(
      '?region=kt-murung-raya&class=3&layers=landcover,admin',
    )

    expect(parsed).toEqual({
      regionId: 'kt-murung-raya',
      classId: 3,
      layers: {
        landCover: true,
        agbc: false,
        adminBoundaries: true,
      },
    })

    const hydrated = hydrateUrlState(parsed, MOCK_DATASET)
    expect(hydrated.regionId).toBe('kt-murung-raya')
    expect(hydrated.classId).toBe(3)
    expect(hydrated.layers).toEqual({
      landCover: true,
      agbc: false,
      adminBoundaries: true,
    })
  })

  it('omits default layers (agbc,admin) and serializes non-default or none states cleanly', () => {
    // Default visibility -> omitted (null)
    expect(serializeLayersParam(makeLayerState(false, true, true))).toBeNull()

    // All off -> 'none'
    expect(serializeLayersParam(makeLayerState(false, false, false))).toBe(
      'none',
    )

    // Custom combination -> canonical order landcover,agbc,admin
    expect(serializeLayersParam(makeLayerState(true, false, true))).toBe(
      'landcover,admin',
    )
    expect(serializeLayersParam(makeLayerState(true, true, true))).toBe(
      'landcover,agbc,admin',
    )

    // Round-trip 'none'
    const parsedNone = parseUrlState('?layers=none')
    expect(parsedNone.layers).toEqual({
      landCover: false,
      agbc: false,
      adminBoundaries: false,
    })
  })

  it('gracefully ignores invalid, unknown, or malformed URL parameters', () => {
    const parsedMalformed = parseUrlState(
      '?region=unknown-regency&class=abc&layers=invalid,foo',
    )
    expect(parsedMalformed.classId).toBeNull()
    expect(parsedMalformed.layers).toBeNull()

    const hydratedMalformed = hydrateUrlState(parsedMalformed, MOCK_DATASET)
    expect(hydratedMalformed.regionId).toBeNull()
    expect(hydratedMalformed.classId).toBeNull()
    expect(hydratedMalformed.layers).toBeNull()

    // Numeric but non-existent class_id is rejected during hydration
    const parsedUnknownClass = parseUrlState('?class=999')
    expect(parsedUnknownClass.classId).toBe(999)
    expect(hydrateUrlState(parsedUnknownClass, MOCK_DATASET).classId).toBeNull()
  })
})
