import type {
  AdminBoundaryFeature,
  AdminBoundaryFeatureCollection,
  LandCoverClassStats,
  RegionStats,
} from '../types/treemetry'

export const NATURAL_FOREST_CLASS_ID = 3

/** Sequential 5-stop emerald ramp for Aboveground Biomass Carbon (AGBC) choropleth */
export const AGBC_COLOR_RAMP = [
  '#ECFDF5',
  '#A7F3D0',
  '#34D399',
  '#059669',
  '#064E3B',
] as const

export interface EnrichedAdminFeatureProperties {
  id: string
  name: string
  level: 'province' | 'kabupaten'
  total_area_ha: number
  total_agbc_tc: number
  mean_agbc_tc_ha: number
  dominant_class_id: number
  dominant_class_name: string
  dominant_class_color: string
  [key: `class_pct_${number}`]: number
}

export interface EnrichedAdminFeature {
  type: 'Feature'
  id: number
  properties: EnrichedAdminFeatureProperties
  geometry: AdminBoundaryFeature['geometry']
}

export interface EnrichedAdminFeatureCollection {
  type: 'FeatureCollection'
  features: EnrichedAdminFeature[]
}

export interface RegionLabelPointCollection {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    id: number
    properties: {
      id: string
      name: string
      short_label: string
    }
    geometry: {
      type: 'Point'
      coordinates: [number, number]
    }
  }>
}

export function getNaturalForestAreaHa(region: RegionStats): number {
  const byId = region.classes.find((c) => c.class_id === NATURAL_FOREST_CLASS_ID)
  if (byId) return byId.area_ha
  const byName = region.classes.find((c) =>
    c.class_name.toLowerCase().includes('hutan alam'),
  )
  return byName?.area_ha ?? 0
}

export function getDominantClass(region: RegionStats): LandCoverClassStats | null {
  if (region.classes.length === 0) return null
  return region.classes.reduce((best, current) =>
    current.area_ha > best.area_ha ? current : best,
  )
}

export function getAgbcMinMax(regions: RegionStats[]): { min: number; max: number } {
  if (regions.length === 0) return { min: 0, max: 160 }
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const r of regions) {
    if (r.mean_agbc_tc_ha < min) min = r.mean_agbc_tc_ha
    if (r.mean_agbc_tc_ha > max) max = r.mean_agbc_tc_ha
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 160 }
  if (min === max) return { min: Math.max(0, min - 10), max: max + 10 }
  return { min, max }
}

export function getClassShareMax(regions: RegionStats[], classId: number): number {
  let max = 0
  for (const r of regions) {
    const cls = r.classes.find((c) => c.class_id === classId)
    if (cls && cls.area_pct > max) {
      max = cls.area_pct
    }
  }
  return max > 0 ? max : 100
}

/**
 * Joins pre-computed region statistics onto admin polygon properties so MapLibre GL
 * expressions can render data-driven thematic fills natively on the GPU.
 */
export function enrichAdminGeoJson(
  geoJson: AdminBoundaryFeatureCollection,
  regionsById: ReadonlyMap<string, RegionStats>,
): EnrichedAdminFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: geoJson.features.map((feature) => {
      const stats = regionsById.get(feature.properties.id)
      const dominant = stats ? getDominantClass(stats) : null

      const props: EnrichedAdminFeatureProperties = {
        id: feature.properties.id,
        name: feature.properties.name,
        level: feature.properties.level,
        total_area_ha: stats?.total_area_ha ?? 0,
        total_agbc_tc: stats?.total_agbc_tc ?? 0,
        mean_agbc_tc_ha: stats?.mean_agbc_tc_ha ?? 0,
        dominant_class_id: dominant?.class_id ?? 0,
        dominant_class_name: dominant?.class_name ?? 'N/A',
        dominant_class_color: dominant?.color_hex ?? '#94A3B8',
      }

      if (stats) {
        for (const cls of stats.classes) {
          props[`class_pct_${cls.class_id}`] = cls.area_pct
        }
      }

      return {
        type: 'Feature',
        id: feature.id,
        properties: props,
        geometry: feature.geometry,
      }
    }),
  }
}

function getExteriorRings(geometry: AdminBoundaryFeature['geometry']): number[][][] {
  if (geometry.type === 'Polygon') {
    return geometry.coordinates.length > 0 ? [geometry.coordinates[0]] : []
  }
  return geometry.coordinates
    .filter((poly) => poly.length > 0)
    .map((poly) => poly[0])
}

export function computeFeatureBounds(
  feature: AdminBoundaryFeature,
): [[number, number], [number, number]] {
  let minLng = Number.POSITIVE_INFINITY
  let minLat = Number.POSITIVE_INFINITY
  let maxLng = Number.NEGATIVE_INFINITY
  let maxLat = Number.NEGATIVE_INFINITY

  for (const ring of getExteriorRings(feature.geometry)) {
    for (const [lng, lat] of ring) {
      if (lng < minLng) minLng = lng
      if (lng > maxLng) maxLng = lng
      if (lat < minLat) minLat = lat
      if (lat > maxLat) maxLat = lat
    }
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ]
}

export function computeCombinedBounds(
  features: AdminBoundaryFeature[],
): [[number, number], [number, number]] | null {
  if (features.length === 0) return null

  let minLng = Number.POSITIVE_INFINITY
  let minLat = Number.POSITIVE_INFINITY
  let maxLng = Number.NEGATIVE_INFINITY
  let maxLat = Number.NEGATIVE_INFINITY

  for (const feature of features) {
    const [[fMinLng, fMinLat], [fMaxLng, fMaxLat]] = computeFeatureBounds(feature)
    if (fMinLng < minLng) minLng = fMinLng
    if (fMinLat < minLat) minLat = fMinLat
    if (fMaxLng > maxLng) maxLng = fMaxLng
    if (fMaxLat > maxLat) maxLat = fMaxLat
  }

  if (!Number.isFinite(minLng) || !Number.isFinite(minLat)) return null

  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ]
}

function computeRingCentroid(ring: number[][]): [number, number] {
  if (ring.length === 0) return [0, 0]
  // Area-weighted polygon centroid (falls back to vertex average if degenerate)
  let signedArea = 0
  let cx = 0
  let cy = 0

  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i]
    const [x1, y1] = ring[i + 1]
    const cross = x0 * y1 - x1 * y0
    signedArea += cross
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  }

  if (Math.abs(signedArea) < 1e-9) {
    const count = Math.max(1, ring.length - 1)
    let sumX = 0
    let sumY = 0
    for (let i = 0; i < count; i++) {
      sumX += ring[i][0]
      sumY += ring[i][1]
    }
    return [sumX / count, sumY / count]
  }

  const factor = 1 / (3 * signedArea)
  return [cx * factor, cy * factor]
}

function formatShortAdminLabel(name: string): string {
  return name.replace(/^Kab\.\s+/i, '').replace(/^Kota\s+/i, '')
}

export function buildAdminLabelPoints(
  geoJson: AdminBoundaryFeatureCollection,
): RegionLabelPointCollection {
  return {
    type: 'FeatureCollection',
    features: geoJson.features.map((feature) => {
      const rings = getExteriorRings(feature.geometry)
      const centroid = rings.length > 0 ? computeRingCentroid(rings[0]) : ([0, 0] as [number, number])
      return {
        type: 'Feature',
        id: feature.id,
        properties: {
          id: feature.properties.id,
          name: feature.properties.name,
          short_label: formatShortAdminLabel(feature.properties.name),
        },
        geometry: {
          type: 'Point',
          coordinates: centroid,
        },
      }
    }),
  }
}

/** Blend a hex color toward crisp off-white for smooth class-intensity ramps */
export function mixHexWithWhite(hex: string, weightColor: number): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return hex
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  const mix = (channel: number) =>
    Math.round(248 * (1 - weightColor) + channel * weightColor)
      .toString(16)
      .padStart(2, '0')
  return `#${mix(r)}${mix(g)}${mix(b)}`
}
