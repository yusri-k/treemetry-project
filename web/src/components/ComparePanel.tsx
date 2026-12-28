import { useMemo, useState } from 'react'
import { ArrowLeftRight, Crosshair, Download } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { RegionStats, StatsMetadata } from '../types/treemetry'
import {
  compareRegions,
  type ClassComparisonRow,
  type MetricDelta,
} from '../utils/comparison'
import { downloadComparisonCsv } from '../utils/csvExport'
import { formatCompact, formatDecimal } from '../utils/format'

export const COMPARE_COLOR_A = '#065F46'
export const COMPARE_COLOR_B = '#0369A1'

type CompareChartMetric = 'area_pct' | 'agbc_tc'

interface ComparePanelProps {
  regions: RegionStats[]
  regionAId: string | null
  regionBId: string | null
  metadata: StatsMetadata
  onChangeRegionA: (regionId: string) => void
  onChangeRegionB: (regionId: string) => void
  onSwapRegions: () => void
  onFocusBothOnMap: () => void
}

function shortenClassLabel(label: string): string {
  if (label.length <= 15) return label
  return `${label.slice(0, 14)}…`
}

function formatDeltaPct(delta: MetricDelta): string {
  if (delta.diffPct === null) return '—'
  const sign = delta.diffPct > 0 ? '+' : ''
  return `${sign}${delta.diffPct.toFixed(1)}%`
}

interface CompareTooltipProps {
  active?: boolean
  payload?: Array<{ payload: ClassComparisonRow }>
  metric: CompareChartMetric
  nameA: string
  nameB: string
}

function CompareBarTooltip({
  active,
  payload,
  metric,
  nameA,
  nameB,
}: CompareTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const row = payload[0].payload

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs max-w-[240px]">
      <div className="flex items-center gap-2 font-semibold text-slate-900">
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ backgroundColor: row.color_hex }}
        />
        <span className="truncate">{row.class_name}</span>
      </div>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-3 text-emerald-900">
          <span className="truncate">{nameA}</span>
          <span className="shrink-0 font-semibold">
            {metric === 'area_pct'
              ? `${row.area_pct_a.toFixed(1)}%`
              : `${formatCompact(row.agbc_tc_a)} tC`}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 text-sky-900">
          <span className="truncate">{nameB}</span>
          <span className="shrink-0 font-semibold">
            {metric === 'area_pct'
              ? `${row.area_pct_b.toFixed(1)}%`
              : `${formatCompact(row.agbc_tc_b)} tC`}
          </span>
        </div>
      </div>
    </div>
  )
}

export function ComparePanel({
  regions,
  regionAId,
  regionBId,
  metadata,
  onChangeRegionA,
  onChangeRegionB,
  onSwapRegions,
  onFocusBothOnMap,
}: ComparePanelProps) {
  const [chartMetric, setChartMetric] = useState<CompareChartMetric>('area_pct')

  const regionA = useMemo(
    () => regions.find((r) => r.id === regionAId) ?? null,
    [regions, regionAId],
  )
  const regionB = useMemo(
    () => regions.find((r) => r.id === regionBId) ?? null,
    [regions, regionBId],
  )

  const comparison = useMemo(() => {
    if (!regionA || !regionB) return null
    return compareRegions(regionA, regionB)
  }, [regionA, regionB])

  if (regions.length < 2) {
    return (
      <div className="flex-1 overflow-y-auto p-4 text-sm text-slate-500">
        Minimal dua wilayah diperlukan untuk perbandingan.
      </div>
    )
  }

  const handleExportCsv = () => {
    if (!comparison) return
    downloadComparisonCsv(comparison, metadata)
  }

  const kpiRows: Array<{
    key: string
    label: string
    delta: MetricDelta
    formatValue: (val: number) => string
    subA?: string
    subB?: string
  }> = comparison
    ? [
        {
          key: 'area',
          label: 'Luas',
          delta: comparison.metrics.totalAreaHa,
          formatValue: (v) => `${formatCompact(v)} ha`,
        },
        {
          key: 'agbc',
          label: 'Stok Karbon',
          delta: comparison.metrics.totalAgbcTc,
          formatValue: (v) => `${formatCompact(v)} tC`,
        },
        {
          key: 'co2e',
          label: 'Ekuivalen CO₂',
          delta: comparison.metrics.totalCo2eTco2e,
          formatValue: (v) => `${formatCompact(v)} tCO₂e`,
        },
        {
          key: 'density',
          label: 'Densitas',
          delta: comparison.metrics.meanAgbcTcHa,
          formatValue: (v) => `${formatDecimal(v)} tC/ha`,
        },
        {
          key: 'forest',
          label: 'Hutan Alam',
          delta: comparison.metrics.forestAreaHa,
          formatValue: (v) => `${formatCompact(v)} ha`,
          subA: `${comparison.metrics.forestAreaPct.valueA.toFixed(1)}%`,
          subB: `${comparison.metrics.forestAreaPct.valueB.toFixed(1)}%`,
        },
      ]
    : []

  return (
    <div
      id="compare-panel"
      className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4"
    >
      {/* Region Selectors */}
      <section className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="compare-select-a"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600"
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: COMPARE_COLOR_A }}
              />
              <span>Wilayah A</span>
            </label>
            <select
              id="compare-select-a"
              value={regionAId ?? ''}
              onChange={(e) => onChangeRegionA(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-emerald-700 focus:outline-none truncate"
            >
              {regions.map((region) => (
                <option
                  key={region.id}
                  value={region.id}
                  disabled={region.id === regionBId}
                >
                  {region.name}
                </option>
              ))}
            </select>
          </div>

          <button
            id="compare-swap-btn"
            type="button"
            onClick={onSwapRegions}
            aria-label="Tukar Wilayah A dan Wilayah B"
            title="Tukar"
            className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="compare-select-b"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600"
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: COMPARE_COLOR_B }}
              />
              <span>Wilayah B</span>
            </label>
            <select
              id="compare-select-b"
              value={regionBId ?? ''}
              onChange={(e) => onChangeRegionB(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-sky-700 focus:outline-none truncate"
            >
              {regions.map((region) => (
                <option
                  key={region.id}
                  value={region.id}
                  disabled={region.id === regionAId}
                >
                  {region.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="compare-focus-both-btn"
            type="button"
            onClick={onFocusBothOnMap}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5 text-emerald-800" />
            <span>Fokus Peta</span>
          </button>

          <button
            id="compare-export-csv-btn"
            type="button"
            onClick={handleExportCsv}
            disabled={!comparison}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </section>

      {comparison && (
        <>
          {/* KPI Matrix */}
          <section
            id="compare-kpi-matrix"
            aria-label="Matriks Perbandingan"
            className="rounded-lg border border-slate-200 bg-white overflow-hidden"
          >
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-3.5 pr-2">Metrik</th>
                  <th className="py-2.5 px-2 text-right">
                    <span className="inline-flex items-center gap-1 text-slate-700">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: COMPARE_COLOR_A }}
                      />
                      A
                    </span>
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    <span className="inline-flex items-center gap-1 text-slate-700">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: COMPARE_COLOR_B }}
                      />
                      B
                    </span>
                  </th>
                  <th className="py-2.5 pl-2 pr-3.5 text-right">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {kpiRows.map((row) => {
                  const aLeads = row.delta.diff > 0
                  const bLeads = row.delta.diff < 0

                  return (
                    <tr key={row.key}>
                      <td className="py-2.5 pl-3 pr-1.5 font-medium text-slate-700 whitespace-nowrap">
                        {row.label}
                      </td>
                      <td
                        className={`py-2.5 px-1.5 text-right tabular-nums whitespace-nowrap ${
                          aLeads
                            ? 'font-semibold text-slate-900'
                            : 'text-slate-600'
                        }`}
                      >
                        <div>{row.formatValue(row.delta.valueA)}</div>
                        {row.subA && (
                          <div className="text-slate-400">{row.subA}</div>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-1.5 text-right tabular-nums whitespace-nowrap ${
                          bLeads
                            ? 'font-semibold text-slate-900'
                            : 'text-slate-600'
                        }`}
                      >
                        <div>{row.formatValue(row.delta.valueB)}</div>
                        {row.subB && (
                          <div className="text-slate-400">{row.subB}</div>
                        )}
                      </td>
                      <td className="py-2.5 pl-1.5 pr-3 text-right tabular-nums whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            aLeads
                              ? 'text-emerald-800'
                              : bLeads
                                ? 'text-sky-800'
                                : 'text-slate-500'
                          }`}
                        >
                          {formatDeltaPct(row.delta)}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>

          {/* Grouped Bar Chart */}
          <section
            id="compare-class-chart"
            aria-labelledby="compare-chart-heading"
            className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="compare-chart-heading"
                className="text-sm font-semibold text-slate-900"
              >
                Perbandingan Kelas
              </h3>

              <div
                role="group"
                aria-label="Metrik grafik perbandingan"
                className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs font-medium shrink-0"
              >
                <button
                  id="compare-chart-area-btn"
                  type="button"
                  aria-pressed={chartMetric === 'area_pct'}
                  onClick={() => setChartMetric('area_pct')}
                  className={`rounded px-2 py-1 transition-colors cursor-pointer ${
                    chartMetric === 'area_pct'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  % Luas
                </button>
                <button
                  id="compare-chart-carbon-btn"
                  type="button"
                  aria-pressed={chartMetric === 'agbc_tc'}
                  onClick={() => setChartMetric('agbc_tc')}
                  className={`rounded px-2 py-1 transition-colors cursor-pointer ${
                    chartMetric === 'agbc_tc'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Karbon
                </button>
              </div>
            </div>

            <div className="h-[236px] w-full">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={180}
                minHeight={220}
              >
                <BarChart
                  data={comparison.classes}
                  layout="vertical"
                  margin={{ top: 2, right: 12, left: 0, bottom: 2 }}
                  barGap={2}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="#E2E8F0"
                  />
                  <XAxis
                    type="number"
                    tickFormatter={(val: number) =>
                      chartMetric === 'area_pct'
                        ? `${val}%`
                        : formatCompact(val)
                    }
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="class_name"
                    width={104}
                    tickFormatter={shortenClassLabel}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F8FAFC' }}
                    content={
                      <CompareBarTooltip
                        metric={chartMetric}
                        nameA={comparison.regionA.name}
                        nameB={comparison.regionB.name}
                      />
                    }
                  />
                  <Bar
                    dataKey={
                      chartMetric === 'area_pct' ? 'area_pct_a' : 'agbc_tc_a'
                    }
                    name={comparison.regionA.name}
                    fill={COMPARE_COLOR_A}
                    radius={[0, 3, 3, 0]}
                    barSize={8}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey={
                      chartMetric === 'area_pct' ? 'area_pct_b' : 'agbc_tc_b'
                    }
                    name={comparison.regionB.name}
                    fill={COMPARE_COLOR_B}
                    radius={[0, 3, 3, 0]}
                    barSize={8}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
