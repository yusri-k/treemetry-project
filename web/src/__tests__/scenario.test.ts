import { describe, expect, it } from 'vitest'
import type { RegionStats } from '../types/treemetry'
import {
  getDefaultScenarioClasses,
  IPCC_CO2E_FACTOR,
  runLandUseScenario,
} from '../utils/scenario'

const PROVINCE_SUMMARY: RegionStats = {
  id: 'kalteng-province',
  name: 'Provinsi Kalimantan Tengah',
  level: 'province',
  total_area_ha: 2000,
  total_agbc_tc: 184000,
  total_co2e_tco2e: (184000 * 44) / 12,
  mean_agbc_tc_ha: 92,
  classes: [
    {
      class_id: 3,
      class_name: 'Hutan Alam',
      color_hex: '#14532D',
      area_ha: 1000,
      area_pct: 50,
      agbc_tc: 150000,
      co2e_tco2e: (150000 * 44) / 12,
      mean_agbc_tc_ha: 150,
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
    {
      class_id: 25,
      class_name: 'Lahan Terbuka',
      color_hex: '#B86B5E',
      area_ha: 200,
      area_pct: 10,
      agbc_tc: 2000,
      co2e_tco2e: (2000 * 44) / 12,
      mean_agbc_tc_ha: 10,
    },
  ],
}

describe('utils/scenario', () => {
  it('calculates deforestation/emission scenario accurately', () => {
    const result = runLandUseScenario({
      region: PROVINCE_SUMMARY,
      provinceSummary: PROVINCE_SUMMARY,
      sourceClassId: 3, // 1000 ha @ 150 tC/ha
      targetClassId: 35, // 40 tC/ha
      conversionPct: 10,
    })

    expect(result).not.toBeNull()
    if (!result) return

    expect(result.direction).toBe('emission')
    expect(result.usedProvinceDensityFallback).toBe(false)
    expect(result.convertedAreaHa).toBeCloseTo(100, 6)
    expect(result.deltaDensityTcHa).toBeCloseTo(-110, 6)
    expect(result.deltaAgbcTc).toBeCloseTo(-11000, 6)
    expect(result.netCo2eFluxTco2e).toBeCloseTo(11000 * IPCC_CO2E_FACTOR, 6)
    expect(result.netCo2eFluxTco2e).toBeGreaterThan(0)
    expect(result.simulatedTotalAgbcTc).toBeCloseTo(173000, 6)
    expect(result.simulatedTotalAgbcTc).toBeGreaterThanOrEqual(0)
    expect(result.simulatedTotalCo2eTco2e).toBeCloseTo(
      173000 * IPCC_CO2E_FACTOR,
      6,
    )
    expect(result.simulatedMeanAgbcTcHa).toBeCloseTo(173000 / 2000, 6)
    expect(result.stockChangePct).toBeCloseTo((-11000 / 184000) * 100, 6)
  })

  it('calculates restoration/sequestration scenario accurately', () => {
    const result = runLandUseScenario({
      region: PROVINCE_SUMMARY,
      provinceSummary: PROVINCE_SUMMARY,
      sourceClassId: 25, // 200 ha @ 10 tC/ha
      targetClassId: 3, // 150 tC/ha
      conversionPct: 25,
    })

    expect(result).not.toBeNull()
    if (!result) return

    expect(result.direction).toBe('sequestration')
    expect(result.convertedAreaHa).toBeCloseTo(50, 6)
    expect(result.deltaDensityTcHa).toBeCloseTo(140, 6)
    expect(result.deltaAgbcTc).toBeCloseTo(7000, 6)
    expect(result.netCo2eFluxTco2e).toBeCloseTo(-7000 * IPCC_CO2E_FACTOR, 6)
    expect(result.netCo2eFluxTco2e).toBeLessThan(0)
    expect(result.simulatedTotalAgbcTc).toBeCloseTo(191000, 6)
    expect(result.stockChangePct).toBeGreaterThan(0)
  })

  it('returns neutral direction with zero flux at 0% conversion', () => {
    const result = runLandUseScenario({
      region: PROVINCE_SUMMARY,
      provinceSummary: PROVINCE_SUMMARY,
      sourceClassId: 3,
      targetClassId: 35,
      conversionPct: 0,
    })

    expect(result).not.toBeNull()
    if (!result) return

    expect(result.direction).toBe('neutral')
    expect(result.convertedAreaHa).toBe(0)
    expect(result.deltaAgbcTc).toBeCloseTo(0, 6)
    expect(result.netCo2eFluxTco2e).toBeCloseTo(0, 6)
    expect(result.simulatedTotalAgbcTc).toBe(PROVINCE_SUMMARY.total_agbc_tc)
    expect(result.simulatedMeanAgbcTcHa).toBeCloseTo(
      PROVINCE_SUMMARY.mean_agbc_tc_ha,
      6,
    )
  })

  it('falls back to province mean density when target class has zero area in active regency', () => {
    const regencyWithoutPalm: RegionStats = {
      id: 'kt-no-palm',
      name: 'Kab. Tanpa Sawit',
      level: 'kabupaten',
      total_area_ha: 500,
      total_agbc_tc: 70000,
      total_co2e_tco2e: (70000 * 44) / 12,
      mean_agbc_tc_ha: 140,
      classes: [
        {
          class_id: 3,
          class_name: 'Hutan Alam',
          color_hex: '#14532D',
          area_ha: 500,
          area_pct: 100,
          agbc_tc: 70000,
          co2e_tco2e: (70000 * 44) / 12,
          mean_agbc_tc_ha: 140,
        },
        {
          class_id: 35,
          class_name: 'Perkebunan Sawit',
          color_hex: '#C27D2C',
          area_ha: 0,
          area_pct: 0,
          agbc_tc: 0,
          co2e_tco2e: 0,
          mean_agbc_tc_ha: 0,
        },
      ],
    }

    const result = runLandUseScenario({
      region: regencyWithoutPalm,
      provinceSummary: PROVINCE_SUMMARY,
      sourceClassId: 3,
      targetClassId: 35,
      conversionPct: 20, // 100 ha converted
    })

    expect(result).not.toBeNull()
    if (!result) return

    expect(result.usedProvinceDensityFallback).toBe(true)
    expect(result.targetDensityTcHa).toBe(40) // from PROVINCE_SUMMARY
    expect(result.deltaAgbcTc).toBeCloseTo(-10000, 6)
    expect(result.netCo2eFluxTco2e).toBeCloseTo(10000 * IPCC_CO2E_FACTOR, 6)
  })

  it('clamps conversion percentage to [0, 50], returns null when source === target, and picks sensible defaults', () => {
    expect(
      runLandUseScenario({
        region: PROVINCE_SUMMARY,
        provinceSummary: PROVINCE_SUMMARY,
        sourceClassId: 3,
        targetClassId: 3,
        conversionPct: 10,
      }),
    ).toBeNull()

    const clamped = runLandUseScenario({
      region: PROVINCE_SUMMARY,
      provinceSummary: PROVINCE_SUMMARY,
      sourceClassId: 3,
      targetClassId: 25,
      conversionPct: 90,
    })
    expect(clamped?.conversionPct).toBe(50)
    expect(clamped?.simulatedTotalAgbcTc).toBeGreaterThanOrEqual(0)

    const defaults = getDefaultScenarioClasses(
      PROVINCE_SUMMARY,
      PROVINCE_SUMMARY,
    )
    expect(defaults).toEqual({ sourceClassId: 3, targetClassId: 35 })
  })
})
