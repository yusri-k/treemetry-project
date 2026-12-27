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
import { formatCompact, formatDecimal, formatInteger } from '../utils/format'

export const COMPARE_COLOR_A = '#065F46' // Deep forest emerald
export const COMPARE_COLOR_B = '#0369A1' // Contrasting cartographic slate-blue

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
    <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2 shadow-md text-[11px] max-w-[240px]">
      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
        <span
          className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/10"
          style={{ backgroundColor: row.color_hex }}
        />
        <span className="truncate">{row.class_name}</span>
      </div>
      <div className="mt-1.5 space-y-1 font-mono text-[10px] tabular-nums">
        <div className="flex items-center justify-between gap-2 text-emerald-900">
          <span className="truncate font-sans font-medium">A · {nameA}</span>
          <span className="shrink-0 font-semibold">
            {metric === 'area_pct'
              ? `${row.area_pct_a.toFixed(1)}% (${formatCompact(row.area_ha_a)} ha)`
              : `${formatCompact(row.agbc_tc_a)} tC`}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-sky-900">
          <span className="truncate font-sans font-medium">B · {nameB}</span>
          <span className="shrink-0 font-semibold">
            {metric === 'area_pct'
              ? `${row.area_pct_b.toFixed(1)}% (${formatCompact(row.area_ha_b)} ha)`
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
      <div className="flex-1 overflow-y-auto p-4 text-xs text-slate-500">
        Minimal dua kabupaten/kota diperlukan untuk fitur perbandingan.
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
          label: 'Luas Total',
          delta: comparison.metrics.totalAreaHa,
          formatValue: (v) => `${formatCompact(v)} ha`,
        },
        {
          key: 'agbc',
          label: 'Total AGBC',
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
          label: 'Densitas Karbon',
          delta: comparison.metrics.meanAgbcTcHa,
          formatValue: (v) => `${formatDecimal(v)} tC/ha`,
        },
        {
          key: 'forest',
          label: 'Luas Hutan',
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
      className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5"
    >
      {/* Region A & Region B Selectors */}
      <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
          {/* Region A */}
          <div className="min-w-0 space-y-1">
            <label
              htmlFor="compare-select-a"
              className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-900"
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
              className="w-full rounded-md border border-emerald-700/35 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-900 focus:border-emerald-700 focus:outline-none truncate"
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

          {/* Swap Button */}
          <button
            id="compare-swap-btn"
            type="button"
            onClick={onSwapRegions}
            aria-label="Tukar Wilayah A dan Wilayah B"
            title="Tukar (A ↔ B)"
            className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          {/* Region B */}
          <div className="min-w-0 space-y-1">
            <label
              htmlFor="compare-select-b"
              className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-900"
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
              className="w-full rounded-md border border-sky-700/35 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-900 focus:border-sky-700 focus:outline-none truncate"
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

        {/* Map Focus & CSV Actions */}
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          <button
            id="compare-focus-both-btn"
            type="button"
            onClick={onFocusBothOnMap}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-700/30 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100/80 transition-colors cursor-pointer"
          >
            <Crosshair className="w-3 h-3" />
            <span>Fokus Peta ke Keduanya</span>
          </button>

          <button
            id="compare-export-csv-btn"
            type="button"
            onClick={handleExportCsv}
            disabled={!comparison}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3 h-3 text-emerald-800" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </section>

      {comparison && (
        <>
          {/* Compact Side-by-Side KPI Matrix */}
          <section
            id="compare-kpi-matrix"
            aria-label="Matriks Perbandingan KPI"
            className="rounded-lg border border-slate-200 bg-white overflow-hidden"
          >
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pl-3 pr-1.5">Metrik</th>
                  <th className="py-2 px-1.5 text-right text-emerald-900">
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: COMPARE_COLOR_A }}
                      />
                      A
                    </span>
                  </th>
                  <th className="py-2 px-1.5 text-right text-sky-900">
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: COMPARE_COLOR_B }}
                      />
                      B
                    </span>
                  </th>
                  <th className="py-2 pl-1.5 pr-3 text-right">Δ (A vs B)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px]">
                {kpiRows.map((row) => {
                  const aLeads = row.delta.diff > 0
                  const bLeads = row.delta.diff < 0

                  return (
                    <tr key={row.key} className="hover:bg-slate-50/70">
                      <td className="py-2 pl-3 pr-1.5 font-medium text-slate-700">
                        {row.label}
                      </td>
                      <td
                        className={`py-2 px-1.5 text-right font-mono tabular-nums ${
                          aLeads
                            ? 'font-semibold text-emerald-950'
                            : 'text-slate-600'
                        }`}
                      >
                        <div>{row.formatValue(row.delta.valueA)}</div>
                        {row.subA && (
                          <div className="text-[9px] text-slate-400">
                            {row.subA}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-2 px-1.5 text-right font-mono tabular-nums ${
                          bLeads
                            ? 'font-semibold text-sky-950'
                            : 'text-slate-600'
                        }`}
                      >
                        <div>{row.formatValue(row.delta.valueB)}</div>
                        {row.subB && (
                          <div className="text-[9px] text-slate-400">
                            {row.subB}
                          </div>
                        )}
                      </td>
                      <td className="py-2 pl-1.5 pr-3 text-right font-mono text-[10px] tabular-nums">
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 font-semibold ${
                            aLeads
                              ? 'bg-emerald-50 text-emerald-800'
                              : bLeads
                                ? 'bg-sky-50 text-sky-800'
                                : 'bg-slate-100 text-slate-500'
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
            <div className="border-t border-slate-100 bg-slate-50/60 px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
              <span className="truncate">
                <strong className="text-emerald-900">A:</strong>{' '}
                {comparison.regionA.name}
              </span>
              <span className="truncate">
                <strong className="text-sky-900">B:</strong>{' '}
                {comparison.regionB.name}
              </span>
            </div>
          </section>

          {/* Grouped Horizontal Bar Chart */}
          <section
            id="compare-class-chart"
            aria-labelledby="compare-chart-heading"
            className="rounded-lg border border-slate-200 bg-white p-3.5"
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div>
                <h3
                  id="compare-chart-heading"
                  className="text-xs font-semibold text-slate-900"
                >
                  Perbandingan per Kelas Lahan
                </h3>
                <p className="text-[10px] text-slate-500">
                  {chartMetric === 'area_pct'
                    ? 'Proporsi luas kelas (%)'
                    : 'Total stok karbon AGBC (tC)'}
                </p>
              </div>

              <div
                role="group"
                aria-label="Metrik grafik perbandingan"
                className="inline-flex rounded-md bg-slate-100 p-0.5 text-[10px] font-medium shrink-0"
              >
                <button
                  id="compare-chart-area-btn"
                  type="button"
                  aria-pressed={chartMetric === 'area_pct'}
                  onClick={() => setChartMetric('area_pct')}
                  className={`rounded px-2 py-0.5 transition-colors cursor-pointer ${
                    chartMetric === 'area_pct'
                      ? 'bg-white text-slate-900 shadow-2xs font-semibold'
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
                  className={`rounded px-2 py-0.5 transition-colors cursor-pointer ${
                    chartMetric === 'agbc_tc'
                      ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Stok Karbon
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
                  margin={{ top: 2, right: 12, left: 4, bottom: 2 }}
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
                    tick={{
                      fontSize: 10,
                      fill: '#64748B',
                      fontFamily: 'var(--font-mono)',
                    }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="class_name"
                    width={102}
                    tickFormatter={shortenClassLabel}
                    tick={{ fontSize: 10, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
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

            <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-600 pt-2 border-t border-slate-100">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: COMPARE_COLOR_A }}
                />
                <span className="truncate">
                  {comparison.regionA.name} (
                  {formatInteger(comparison.regionA.total_area_ha)} ha)
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: COMPARE_COLOR_B }}
                />
                <span className="truncate">
                  {comparison.regionB.name} (
                  {formatInteger(comparison.regionB.total_area_ha)} ha)
                </span>
              </span>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
