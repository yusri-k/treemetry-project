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
