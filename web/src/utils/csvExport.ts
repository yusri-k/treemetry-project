import type { RegionStats, StatsMetadata } from '../types/treemetry'

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function toCsvLine(cells: Array<string | number | boolean>): string {
  return cells.map(escapeCsvCell).join(',')
}

export function buildRegionCsv(region: RegionStats, metadata: StatsMetadata): string {
  const lines: string[] = [
    '# Treemetry MRV Land Cover & Aboveground Biomass Carbon (AGBC) Summary',
    `# Region Name,${escapeCsvCell(region.name)}`,
    `# Region ID,${escapeCsvCell(region.id)}`,
    `# Admin Level,${escapeCsvCell(region.level)}`,
    `# Province,${escapeCsvCell(metadata.province)}`,
    `# Epoch Year,${metadata.epoch_year}`,
    `# Land Cover Source,${escapeCsvCell(metadata.land_cover_source)}`,
    `# Biomass Source,${escapeCsvCell(metadata.biomass_source)}`,
    `# Carbon Fraction (IPCC 2006),${metadata.carbon_fraction}`,
    `# CO2e Conversion Factor (44/12),${metadata.co2e_factor}`,
    `# Dataset Mode,${metadata.is_mock ? 'Mock Data Preview' : 'Validated Pipeline Output'}`,
    `# MRV Caveat,${escapeCsvCell(metadata.mrv_caveat)}`,
    '',
    toCsvLine([
      'class_id',
      'class_name',
      'area_ha',
      'area_pct',
      'agbc_tc',
      'co2e_tco2e',
      'mean_agbc_tc_ha',
    ]),
  ]

  for (const cls of region.classes) {
    lines.push(
      toCsvLine([
        cls.class_id,
        cls.class_name,
        cls.area_ha,
        cls.area_pct.toFixed(2),
        cls.agbc_tc.toFixed(2),
        cls.co2e_tco2e.toFixed(2),
        cls.mean_agbc_tc_ha.toFixed(2),
      ]),
    )
  }

  lines.push(
    toCsvLine([
      'TOTAL',
      `Total (${region.name})`,
      region.total_area_ha,
      '100.00',
      region.total_agbc_tc.toFixed(2),
      region.total_co2e_tco2e.toFixed(2),
      region.mean_agbc_tc_ha.toFixed(2),
    ]),
  )

  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export function downloadRegionCsv(
  region: RegionStats,
  metadata: StatsMetadata,
  regionKey: string,
): void {
  const csv = buildRegionCsv(region, metadata)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = `treemetry_${regionKey}_${region.id}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function buildComparisonCsv(
  comparison: import('./comparison').RegionComparisonResult,
  metadata: StatsMetadata,
): string {
  const { regionA, regionB, metrics, classes } = comparison

  const lines: string[] = [
    '# Treemetry MRV Side-by-Side 2-Regency Comparison Export',
    `# Region A,${escapeCsvCell(regionA.name)} (${escapeCsvCell(regionA.id)})`,
    `# Region B,${escapeCsvCell(regionB.name)} (${escapeCsvCell(regionB.id)})`,
    `# Province,${escapeCsvCell(metadata.province)}`,
    `# Epoch Year,${metadata.epoch_year}`,
    `# Land Cover Source,${escapeCsvCell(metadata.land_cover_source)}`,
    `# Biomass Source,${escapeCsvCell(metadata.biomass_source)}`,
    `# Carbon Fraction (IPCC 2006),${metadata.carbon_fraction}`,
    `# CO2e Conversion Factor (44/12),${metadata.co2e_factor}`,
    `# Dataset Mode,${metadata.is_mock ? 'Mock Data Preview' : 'Validated Pipeline Output'}`,
    `# MRV Caveat,${escapeCsvCell(metadata.mrv_caveat)}`,
    '',
    toCsvLine([
      'class_id',
      'class_name',
      'a_area_ha',
      'a_area_pct',
      'a_agbc_tc',
      'a_co2e_tco2e',
      'a_mean_agbc_tc_ha',
      'b_area_ha',
      'b_area_pct',
      'b_agbc_tc',
      'b_co2e_tco2e',
      'b_mean_agbc_tc_ha',
      'diff_agbc_tc_a_minus_b',
    ]),
  ]

  for (const row of classes) {
    lines.push(
      toCsvLine([
        row.class_id,
        row.class_name,
        row.area_ha_a,
        row.area_pct_a.toFixed(2),
        row.agbc_tc_a.toFixed(2),
        row.co2e_tco2e_a.toFixed(2),
        row.mean_agbc_tc_ha_a.toFixed(2),
        row.area_ha_b,
        row.area_pct_b.toFixed(2),
        row.agbc_tc_b.toFixed(2),
        row.co2e_tco2e_b.toFixed(2),
        row.mean_agbc_tc_ha_b.toFixed(2),
        (row.agbc_tc_a - row.agbc_tc_b).toFixed(2),
      ]),
    )
  }

  lines.push(
    toCsvLine([
      'TOTAL',
      `Total (${regionA.name} vs ${regionB.name})`,
      metrics.totalAreaHa.valueA,
      '100.00',
      metrics.totalAgbcTc.valueA.toFixed(2),
      metrics.totalCo2eTco2e.valueA.toFixed(2),
      metrics.meanAgbcTcHa.valueA.toFixed(2),
      metrics.totalAreaHa.valueB,
      '100.00',
      metrics.totalAgbcTc.valueB.toFixed(2),
      metrics.totalCo2eTco2e.valueB.toFixed(2),
      metrics.meanAgbcTcHa.valueB.toFixed(2),
      metrics.totalAgbcTc.diff.toFixed(2),
    ]),
  )

  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export function downloadComparisonCsv(
  comparison: import('./comparison').RegionComparisonResult,
  metadata: StatsMetadata,
): void {
  const csv = buildComparisonCsv(comparison, metadata)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = `treemetry_compare_${comparison.regionA.id}_vs_${comparison.regionB.id}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

