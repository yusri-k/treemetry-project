import { describe, expect, it } from 'vitest'
import type { RegionStats, StatsMetadata } from '../types/treemetry'
import { compareRegions } from '../utils/comparison'
import { buildComparisonCsv, buildRegionCsv } from '../utils/csvExport'

const METADATA: StatsMetadata = {
  province: 'Kalimantan Tengah',
  epoch_year: 2022,
  land_cover_source: 'MapBiomas Indonesia',
  biomass_source: 'ESA CCI Biomass',
  carbon_fraction: 0.47,
  co2e_factor: 3.6667,
  is_mock: true,
  mrv_caveat:
    'AGBC only, excludes belowground biomass and "peat" soil organic carbon.',
}

const REGION_A: RegionStats = {
  id: 'kt-alpha',
  name: 'Kab. Alpha, Tengah',
  level: 'kabupaten',
  total_area_ha: 1000,
  total_agbc_tc: 90000,
  total_co2e_tco2e: 330000,
  mean_agbc_tc_ha: 90,
  classes: [
    {
      class_id: 3,
      class_name: 'Hutan Alam, "Primer"',
      color_hex: '#14532D',
      area_ha: 500,
      area_pct: 50,
      agbc_tc: 70000,
      co2e_tco2e: 256666.67,
      mean_agbc_tc_ha: 140,
    },
    {
      class_id: 35,
      class_name: 'Perkebunan Sawit',
      color_hex: '#C27D2C',
      area_ha: 500,
      area_pct: 50,
      agbc_tc: 20000,
      co2e_tco2e: 73333.33,
      mean_agbc_tc_ha: 40,
    },
  ],
}

const REGION_B: RegionStats = {
  id: 'kt-beta',
  name: 'Kab. Beta',
  level: 'kabupaten',
  total_area_ha: 800,
  total_agbc_tc: 60000,
  total_co2e_tco2e: 220000,
  mean_agbc_tc_ha: 75,
  classes: [
    {
      class_id: 3,
      class_name: 'Hutan Alam, "Primer"',
      color_hex: '#14532D',
      area_ha: 300,
      area_pct: 37.5,
      agbc_tc: 42000,
      co2e_tco2e: 154000,
      mean_agbc_tc_ha: 140,
    },
    {
      class_id: 35,
      class_name: 'Perkebunan Sawit',
      color_hex: '#C27D2C',
      area_ha: 500,
      area_pct: 62.5,
      agbc_tc: 18000,
      co2e_tco2e: 66000,
      mean_agbc_tc_ha: 36,
    },
  ],
}

describe('utils/csvExport', () => {
  it('builds a UTF-8 BOM region CSV with MRV metadata, escaped cells, class rows, and KPI total row', () => {
    const csv = buildRegionCsv(REGION_A, METADATA)

    // UTF-8 BOM prefix
    expect(csv.startsWith('\uFEFF')).toBe(true)

    const lines = csv.slice(1).trim().split('\r\n')

    // #-prefixed MRV metadata header lines
    expect(lines.some((l) => l.startsWith('# Region Name,"Kab. Alpha, Tengah"'))).toBe(true)
    expect(lines.some((l) => l === '# Epoch Year,2022')).toBe(true)
    expect(lines.some((l) => l === '# Carbon Fraction (IPCC 2006),0.47')).toBe(true)
    expect(
      lines.some((l) =>
        l.includes('# MRV Caveat,"AGBC only, excludes belowground biomass and ""peat"" soil organic carbon."'),
      ),
    ).toBe(true)

    // Column header alignment
    const headerIdx = lines.indexOf(
      'class_id,class_name,area_ha,area_pct,agbc_tc,co2e_tco2e,mean_agbc_tc_ha',
    )
    expect(headerIdx).toBeGreaterThan(0)

    // Escaped class row with commas and embedded quotes
    expect(lines[headerIdx + 1]).toBe(
      '3,"Hutan Alam, ""Primer""",500,50.00,70000.00,256666.67,140.00',
    )
    expect(lines[headerIdx + 2]).toBe(
      '35,Perkebunan Sawit,500,50.00,20000.00,73333.33,40.00',
    )

    // Final TOTAL summary row matches region KPIs
    expect(lines[lines.length - 1]).toBe(
      'TOTAL,"Total (Kab. Alpha, Tengah)",1000,100.00,90000.00,330000.00,90.00',
    )
  })

  it('builds a UTF-8 BOM side-by-side comparison CSV with aligned A/B columns and TOTAL row', () => {
    const comparison = compareRegions(REGION_A, REGION_B)
    const csv = buildComparisonCsv(comparison, METADATA)

    expect(csv.startsWith('\uFEFF')).toBe(true)

    const lines = csv.slice(1).trim().split('\r\n')
    expect(lines.some((l) => l.includes('# Region A,"Kab. Alpha, Tengah" (kt-alpha)'))).toBe(true)
    expect(lines.some((l) => l.includes('# Region B,Kab. Beta (kt-beta)'))).toBe(true)

    const headerIdx = lines.indexOf(
      'class_id,class_name,a_area_ha,a_area_pct,a_agbc_tc,a_co2e_tco2e,a_mean_agbc_tc_ha,b_area_ha,b_area_pct,b_agbc_tc,b_co2e_tco2e,b_mean_agbc_tc_ha,diff_agbc_tc_a_minus_b',
    )
    expect(headerIdx).toBeGreaterThan(0)

    // Total row matches A vs B KPI totals and A - B AGBC delta (90000 - 60000 = 30000)
    expect(lines[lines.length - 1]).toBe(
      'TOTAL,"Total (Kab. Alpha, Tengah vs Kab. Beta)",1000,100.00,90000.00,330000.00,90.00,800,100.00,60000.00,220000.00,75.00,30000.00',
    )
  })
})
