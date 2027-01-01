import type { LandCoverClassStats, RegionStats } from '../types/treemetry'
import { getNaturalForestAreaHa } from './geospatial'

export const COMPARE_COLOR_A = '#065F46'
export const COMPARE_COLOR_B = '#0369A1'

export interface MetricDelta {
  valueA: number
  valueB: number
  diff: number
  diffPct: number | null
}

export interface ClassComparisonRow {
  class_id: number
  class_name: string
  color_hex: string
  area_ha_a: number
  area_pct_a: number
  agbc_tc_a: number
  co2e_tco2e_a: number
  mean_agbc_tc_ha_a: number
  area_ha_b: number
  area_pct_b: number
  agbc_tc_b: number
  co2e_tco2e_b: number
  mean_agbc_tc_ha_b: number
}

export interface RegionComparisonResult {
  regionA: RegionStats
  regionB: RegionStats
  metrics: {
    totalAreaHa: MetricDelta
    totalAgbcTc: MetricDelta
    totalCo2eTco2e: MetricDelta
    meanAgbcTcHa: MetricDelta
    forestAreaHa: MetricDelta
    forestAreaPct: MetricDelta
  }
  classes: ClassComparisonRow[]
}

function computeDelta(valueA: number, valueB: number): MetricDelta {
  const diff = valueA - valueB
  const diffPct = valueB !== 0 ? (diff / valueB) * 100 : null
  return { valueA, valueB, diff, diffPct }
}

/**
 * Pure side-by-side comparison calculation between two RegionStats records.
 */
export function compareRegions(
  regionA: RegionStats,
  regionB: RegionStats,
): RegionComparisonResult {
  const forestAreaA = getNaturalForestAreaHa(regionA)
  const forestAreaB = getNaturalForestAreaHa(regionB)
  const forestPctA =
    regionA.total_area_ha > 0 ? (forestAreaA / regionA.total_area_ha) * 100 : 0
  const forestPctB =
    regionB.total_area_ha > 0 ? (forestAreaB / regionB.total_area_ha) * 100 : 0

  const mapA = new Map<number, LandCoverClassStats>()
  for (const cls of regionA.classes) {
    mapA.set(cls.class_id, cls)
  }

  const mapB = new Map<number, LandCoverClassStats>()
  for (const cls of regionB.classes) {
    mapB.set(cls.class_id, cls)
  }

  const allClassIds = new Set<number>([...mapA.keys(), ...mapB.keys()])
  const classes: ClassComparisonRow[] = []

  for (const classId of allClassIds) {
    const a = mapA.get(classId)
    const b = mapB.get(classId)
    const ref = a ?? b
    if (!ref) continue

    classes.push({
      class_id: classId,
      class_name: ref.class_name,
      color_hex: ref.color_hex,
      area_ha_a: a?.area_ha ?? 0,
      area_pct_a: a?.area_pct ?? 0,
      agbc_tc_a: a?.agbc_tc ?? 0,
      co2e_tco2e_a: a?.co2e_tco2e ?? 0,
      mean_agbc_tc_ha_a: a?.mean_agbc_tc_ha ?? 0,
      area_ha_b: b?.area_ha ?? 0,
      area_pct_b: b?.area_pct ?? 0,
      agbc_tc_b: b?.agbc_tc ?? 0,
      co2e_tco2e_b: b?.co2e_tco2e ?? 0,
      mean_agbc_tc_ha_b: b?.mean_agbc_tc_ha ?? 0,
    })
  }

  // Sort descending by combined AGBC, breaking ties by combined area share
  classes.sort((left, right) => {
    const agbcDiff =
      right.agbc_tc_a + right.agbc_tc_b - (left.agbc_tc_a + left.agbc_tc_b)
    if (Math.abs(agbcDiff) > 1e-6) return agbcDiff
    return (
      right.area_pct_a + right.area_pct_b - (left.area_pct_a + left.area_pct_b)
    )
  })

  return {
    regionA,
    regionB,
    metrics: {
      totalAreaHa: computeDelta(regionA.total_area_ha, regionB.total_area_ha),
      totalAgbcTc: computeDelta(regionA.total_agbc_tc, regionB.total_agbc_tc),
      totalCo2eTco2e: computeDelta(
        regionA.total_co2e_tco2e,
        regionB.total_co2e_tco2e,
      ),
      meanAgbcTcHa: computeDelta(
        regionA.mean_agbc_tc_ha,
        regionB.mean_agbc_tc_ha,
      ),
      forestAreaHa: computeDelta(forestAreaA, forestAreaB),
      forestAreaPct: computeDelta(forestPctA, forestPctB),
    },
    classes,
  }
}

/**
 * Picks a valid, distinct default pair of regencies for side-by-side comparison.
 */
export function pickDefaultComparePair(
  regions: RegionStats[],
  selectedRegionId: string | null,
): { regionAId: string; regionBId: string } | null {
  if (regions.length < 2) return null

  const sortedByCarbon = [...regions].sort(
    (a, b) => b.total_agbc_tc - a.total_agbc_tc,
  )

  const hasSelected =
    selectedRegionId !== null &&
    regions.some((r) => r.id === selectedRegionId)

  const regionAId = hasSelected ? selectedRegionId : sortedByCarbon[0].id
  const regionB = sortedByCarbon.find((r) => r.id !== regionAId)

  if (!regionB) return null
  return { regionAId, regionBId: regionB.id }
}
