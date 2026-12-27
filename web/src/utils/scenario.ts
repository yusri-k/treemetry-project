import type { LandCoverClassStats, RegionStats } from '../types/treemetry'
import { NATURAL_FOREST_CLASS_ID } from './geospatial'

export const IPCC_CO2E_FACTOR = 44 / 12

export type ScenarioDirection = 'emission' | 'sequestration' | 'neutral'

export interface LandUseScenarioInput {
  region: RegionStats
  provinceSummary: RegionStats
  sourceClassId: number
  targetClassId: number
  conversionPct: number
  co2eFactor?: number
}

export interface LandUseScenarioResult {
  regionId: string
  regionName: string
  sourceClass: LandCoverClassStats
  targetClass: LandCoverClassStats
  conversionPct: number
  convertedAreaHa: number
  convertedRegionSharePct: number
  sourceDensityTcHa: number
  targetDensityTcHa: number
  usedProvinceDensityFallback: boolean
  deltaDensityTcHa: number
  deltaAgbcTc: number
  netCo2eFluxTco2e: number
  baselineTotalAgbcTc: number
  simulatedTotalAgbcTc: number
  baselineTotalCo2eTco2e: number
  simulatedTotalCo2eTco2e: number
  baselineMeanAgbcTcHa: number
  simulatedMeanAgbcTcHa: number
  stockChangePct: number
  direction: ScenarioDirection
}

/**
 * First-order steady-state AGBC stock-difference land-use change calculator.
 * Positive netCo2eFluxTco2e indicates potential CO2e emission (carbon loss);
 * negative netCo2eFluxTco2e indicates potential CO2e sequestration (carbon gain).
 */
export function runLandUseScenario(
  input: LandUseScenarioInput,
): LandUseScenarioResult | null {
  const {
    region,
    provinceSummary,
    sourceClassId,
    targetClassId,
    co2eFactor = IPCC_CO2E_FACTOR,
  } = input

  if (sourceClassId === targetClassId) return null

  const sourceClass = region.classes.find((c) => c.class_id === sourceClassId)
  if (!sourceClass) return null

  const regionTarget = region.classes.find((c) => c.class_id === targetClassId)
  const provinceTarget = provinceSummary.classes.find(
    (c) => c.class_id === targetClassId,
  )
  const targetClass = regionTarget ?? provinceTarget
  if (!targetClass) return null

  const clampedPct = Math.min(50, Math.max(0, input.conversionPct))

  const sourceDensityTcHa = sourceClass.mean_agbc_tc_ha
  let targetDensityTcHa = targetClass.mean_agbc_tc_ha
  let usedProvinceDensityFallback = false

  if ((!regionTarget || regionTarget.area_ha <= 0) && provinceTarget) {
    targetDensityTcHa = provinceTarget.mean_agbc_tc_ha
    usedProvinceDensityFallback = true
  }

  const convertedAreaHa = sourceClass.area_ha * (clampedPct / 100)
  const convertedRegionSharePct =
    region.total_area_ha > 0
      ? (convertedAreaHa / region.total_area_ha) * 100
      : 0

  const deltaDensityTcHa = targetDensityTcHa - sourceDensityTcHa
  const deltaAgbcTc = convertedAreaHa * deltaDensityTcHa
  const netCo2eFluxTco2e = -deltaAgbcTc * co2eFactor

  const baselineTotalAgbcTc = region.total_agbc_tc
  const simulatedTotalAgbcTc = Math.max(0, baselineTotalAgbcTc + deltaAgbcTc)
  const baselineTotalCo2eTco2e = region.total_co2e_tco2e
  const simulatedTotalCo2eTco2e = simulatedTotalAgbcTc * co2eFactor
  const baselineMeanAgbcTcHa = region.mean_agbc_tc_ha
  const simulatedMeanAgbcTcHa =
    region.total_area_ha > 0 ? simulatedTotalAgbcTc / region.total_area_ha : 0
  const stockChangePct =
    baselineTotalAgbcTc > 0 ? (deltaAgbcTc / baselineTotalAgbcTc) * 100 : 0

  let direction: ScenarioDirection = 'neutral'
  if (Math.abs(deltaAgbcTc) >= 1e-6) {
    direction = netCo2eFluxTco2e > 0 ? 'emission' : 'sequestration'
  }

  return {
    regionId: region.id,
    regionName: region.name,
    sourceClass,
    targetClass,
    conversionPct: clampedPct,
    convertedAreaHa,
    convertedRegionSharePct,
    sourceDensityTcHa,
    targetDensityTcHa,
    usedProvinceDensityFallback,
    deltaDensityTcHa,
    deltaAgbcTc,
    netCo2eFluxTco2e,
    baselineTotalAgbcTc,
    simulatedTotalAgbcTc,
    baselineTotalCo2eTco2e,
    simulatedTotalCo2eTco2e,
    baselineMeanAgbcTcHa,
    simulatedMeanAgbcTcHa,
    stockChangePct,
    direction,
  }
}

export function getDefaultScenarioClasses(
  region: RegionStats,
  provinceSummary: RegionStats,
): { sourceClassId: number; targetClassId: number } | null {
  const validSources = region.classes.filter((c) => c.area_ha > 0)
  if (validSources.length === 0) return null

  // Prefer natural forest class (class_id 3) if present with positive area, else highest-AGBC class
  const preferredForest = validSources.find(
    (c) =>
      c.class_id === NATURAL_FOREST_CLASS_ID ||
      c.class_name.toLowerCase().includes('hutan alam'),
  )
  const sortedByAgbc = [...validSources].sort((a, b) => b.agbc_tc - a.agbc_tc)
  const sourceClass = preferredForest ?? sortedByAgbc[0]

  // Build candidate target pool from region + province classes distinct from source
  const targetMap = new Map<number, LandCoverClassStats>()
  for (const cls of provinceSummary.classes) {
    if (cls.class_id !== sourceClass.class_id) {
      targetMap.set(cls.class_id, cls)
    }
  }
  for (const cls of region.classes) {
    if (cls.class_id !== sourceClass.class_id) {
      targetMap.set(cls.class_id, cls)
    }
  }

  const targets = [...targetMap.values()]
  if (targets.length === 0) return null

  // Prefer Perkebunan Sawit (35) or Lahan Terbuka (25), otherwise lowest carbon density
  const preferredTarget =
    targets.find((c) => c.class_id === 35) ??
    targets.find((c) => c.class_id === 25) ??
    [...targets].sort((a, b) => a.mean_agbc_tc_ha - b.mean_agbc_tc_ha)[0]

  return {
    sourceClassId: sourceClass.class_id,
    targetClassId: preferredTarget.class_id,
  }
}
