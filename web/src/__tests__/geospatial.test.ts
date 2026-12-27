import { describe, expect, it } from 'vitest'
import type {
  AdminBoundaryFeature,
  AdminBoundaryFeatureCollection,
  RegionStats,
} from '../types/treemetry'
import {
  buildAdminLabelPoints,
  computeCombinedBounds,
  computeFeatureBounds,
  enrichAdminGeoJson,
  getAgbcMinMax,
  getDominantClass,
  getNaturalForestAreaHa,
} from '../utils/geospatial'

const SAMPLE_REGIONS: RegionStats[] = [
  {
    id: 'kt-alpha',
    name: 'Kab. Alpha',
    level: 'kabupaten',
    total_area_ha: 1000,
    total_agbc_tc: 120000,
    total_co2e_tco2e: (120000 * 44) / 12,
    mean_agbc_tc_ha: 120,
    classes: [
      {
        class_id: 3,
        class_name: 'Hutan Alam',
        color_hex: '#14532D',
        area_ha: 700,
        area_pct: 70,
        agbc_tc: 105000,
        co2e_tco2e: (105000 * 44) / 12,
        mean_agbc_tc_ha: 150,
      },
      {
        class_id: 35,
        class_name: 'Perkebunan Sawit',
        color_hex: '#C27D2C',
        area_ha: 300,
        area_pct: 30,
        agbc_tc: 15000,
        co2e_tco2e: (15000 * 44) / 12,
        mean_agbc_tc_ha: 50,
      },
    ],
  },
  {
    id: 'kt-beta',
    name: 'Kota Beta',
    level: 'kabupaten',
    total_area_ha: 500,
    total_agbc_tc: 35000,
    total_co2e_tco2e: (35000 * 44) / 12,
    mean_agbc_tc_ha: 70,
    classes: [
      {
        class_id: 3,
        class_name: 'Hutan Alam',
        color_hex: '#14532D',
        area_ha: 150,
        area_pct: 30,
        agbc_tc: 21000,
        co2e_tco2e: (21000 * 44) / 12,
        mean_agbc_tc_ha: 140,
      },
      {
        class_id: 35,
        class_name: 'Perkebunan Sawit',
        color_hex: '#C27D2C',
        area_ha: 350,
        area_pct: 70,
        agbc_tc: 14000,
        co2e_tco2e: (14000 * 44) / 12,
        mean_agbc_tc_ha: 40,
      },
    ],
  },
]

const POLYGON_FEATURE: AdminBoundaryFeature = {
  type: 'Feature',
  id: 1,
  properties: { id: 'kt-alpha', name: 'Kab. Alpha', level: 'kabupaten' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [112.0, -2.0],
        [114.0, -2.0],
        [114.0, 0.0],
        [112.0, 0.0],
        [112.0, -2.0],
      ],
    ],
  },
}

const MULTIPOLYGON_FEATURE: AdminBoundaryFeature = {
  type: 'Feature',
  id: 2,
  properties: { id: 'kt-beta', name: 'Kota Beta', level: 'kabupaten' },
  geometry: {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [111.0, -3.0],
          [111.5, -3.0],
          [111.5, -2.5],
          [111.0, -2.5],
          [111.0, -3.0],
        ],
      ],
      [
        [
          [114.5, -1.0],
          [115.0, -1.0],
          [115.0, -0.5],
          [114.5, -0.5],
          [114.5, -1.0],
        ],
      ],
    ],
  },
}

const SAMPLE_FC: AdminBoundaryFeatureCollection = {
  type: 'FeatureCollection',
  features: [POLYGON_FEATURE, MULTIPOLYGON_FEATURE],
}

describe('utils/geospatial', () => {
  it('enriches admin GeoJSON features by joining region stats on id', () => {
    const regionsById = new Map(SAMPLE_REGIONS.map((r) => [r.id, r]))
    const enriched = enrichAdminGeoJson(SAMPLE_FC, regionsById)

    expect(enriched.features).toHaveLength(2)

    const alpha = enriched.features[0].properties
    expect(alpha.mean_agbc_tc_ha).toBe(120)
    expect(alpha.dominant_class_id).toBe(3)
    expect(alpha.dominant_class_name).toBe('Hutan Alam')
    expect(alpha.dominant_class_color).toBe('#14532D')
    expect(alpha['class_pct_3']).toBe(70)
    expect(alpha['class_pct_35']).toBe(30)

    const beta = enriched.features[1].properties
    expect(beta.mean_agbc_tc_ha).toBe(70)
    expect(beta.dominant_class_id).toBe(35)
    expect(beta.dominant_class_color).toBe('#C27D2C')
  })

  it('computes dominant class, natural forest area, and AGBC min-max range', () => {
    expect(getDominantClass(SAMPLE_REGIONS[0])?.class_id).toBe(3)
    expect(getDominantClass(SAMPLE_REGIONS[1])?.class_id).toBe(35)
    expect(getNaturalForestAreaHa(SAMPLE_REGIONS[0])).toBe(700)
    expect(getNaturalForestAreaHa(SAMPLE_REGIONS[1])).toBe(150)

    expect(getAgbcMinMax(SAMPLE_REGIONS)).toEqual({ min: 70, max: 120 })
    expect(getAgbcMinMax([])).toEqual({ min: 0, max: 160 })
  })

  it('computes accurate bounding boxes for Polygon, MultiPolygon, and combined features', () => {
    expect(computeFeatureBounds(POLYGON_FEATURE)).toEqual([
      [112.0, -2.0],
      [114.0, 0.0],
    ])

    expect(computeFeatureBounds(MULTIPOLYGON_FEATURE)).toEqual([
      [111.0, -3.0],
      [115.0, -0.5],
    ])

    expect(
      computeCombinedBounds([POLYGON_FEATURE, MULTIPOLYGON_FEATURE]),
    ).toEqual([
      [111.0, -3.0],
      [115.0, 0.0],
    ])

    expect(computeCombinedBounds([])).toBeNull()
  })

  it('computes area-weighted polygon centroids and clean short labels', () => {
    const labels = buildAdminLabelPoints(SAMPLE_FC)
    expect(labels.features).toHaveLength(2)

    // Square [112..114, -2..0] has exact centroid [113, -1]
    const alphaLabel = labels.features[0]
    expect(alphaLabel.properties.short_label).toBe('Alpha')
    expect(alphaLabel.geometry.coordinates[0]).toBeCloseTo(113.0, 6)
    expect(alphaLabel.geometry.coordinates[1]).toBeCloseTo(-1.0, 6)

    // First ring of MultiPolygon [111..111.5, -3..-2.5] has centroid [111.25, -2.75]
    const betaLabel = labels.features[1]
    expect(betaLabel.properties.short_label).toBe('Beta')
    expect(betaLabel.geometry.coordinates[0]).toBeCloseTo(111.25, 6)
    expect(betaLabel.geometry.coordinates[1]).toBeCloseTo(-2.75, 6)
  })
})
