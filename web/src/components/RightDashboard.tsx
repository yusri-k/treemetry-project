import { BarChart3, Info, RotateCcw } from 'lucide-react'
import type { RegionStats, StatsMetadata } from '../types/treemetry'
import { formatCompact, formatDecimal, formatInteger } from '../utils/format'

interface RightDashboardProps {
  activeStats: RegionStats
  provinceSummary: RegionStats
  metadata: StatsMetadata
  isRegionSelected: boolean
  onResetToProvince: () => void
}

const MAX_REFERENCE_DENSITY_TC_HA = 160

export function RightDashboard({
  activeStats,
  provinceSummary,
  metadata,
  isRegionSelected,
  onResetToProvince,
}: RightDashboardProps) {
  const densityPct = Math.min(
    100,
    Math.max(0, (activeStats.mean_agbc_tc_ha / MAX_REFERENCE_DENSITY_TC_HA) * 100),
  )

  const densityDiffPct =
    provinceSummary.mean_agbc_tc_ha > 0
      ? ((activeStats.mean_agbc_tc_ha - provinceSummary.mean_agbc_tc_ha) /
          provinceSummary.mean_agbc_tc_ha) *
        100
      : 0

  return (
    <aside
      id="stats-dashboard"
      aria-label="Dashboard Statistik Karbon"
      className="w-[348px] shrink-0 border-l border-slate-200 bg-white flex flex-col overflow-hidden"
    >
      {/* Active Region Header */}
      <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
              {isRegionSelected ? 'Kabupaten / Kota Terpilih' : 'Agregasi Provinsi'}
            </p>
            <h2
              id="dashboard-region-title"
              className="mt-0.5 text-[15px] font-semibold text-slate-900 leading-snug truncate"
              title={activeStats.name}
            >
              {activeStats.name}
            </h2>
          </div>

          {isRegionSelected && (
            <button
              id="reset-province-btn"
              type="button"
              onClick={onResetToProvince}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700/30 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100/80 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset ke Provinsi</span>
            </button>
          )}
        </div>

        {!isRegionSelected && (
          <p className="mt-1.5 text-[11px] text-slate-500">
            Klik poligon wilayah pada peta untuk memuat statistik kabupaten/kota secara instan.
          </p>
        )}
      </div>

      {/* KPI Metrics Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {/* KPI 1: Total Area */}
        <article className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              Total Area
            </span>
            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
              {formatCompact(activeStats.total_area_ha)} ha
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              id="kpi-total-area"
              className="text-xl font-semibold tracking-tight text-slate-900 tabular-nums"
            >
              {formatInteger(activeStats.total_area_ha)}
            </span>
            <span className="font-mono text-xs font-medium text-slate-500">ha</span>
          </div>
        </article>

        {/* KPI 2: Total AGBC (Primary Carbon Metric) */}
        <article className="rounded-lg border border-emerald-200 bg-emerald-50/45 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-emerald-900">
              Total AGBC
            </span>
            <span className="font-mono text-[10px] font-medium text-emerald-800/80 tabular-nums">
              {formatCompact(activeStats.total_agbc_tc)} tC
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              id="kpi-total-agbc"
              className="text-2xl font-bold tracking-tight text-emerald-950 tabular-nums"
            >
              {formatInteger(activeStats.total_agbc_tc)}
            </span>
            <span className="font-mono text-xs font-semibold text-emerald-800">tC</span>
          </div>
          <p className="mt-1 text-[10px] text-emerald-900/70">
            Aboveground Biomass Carbon (CF = {metadata.carbon_fraction})
          </p>
        </article>

        {/* KPI 3: CO2 Equivalent */}
        <article className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              CO₂ Equivalent
            </span>
            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
              {formatCompact(activeStats.total_co2e_tco2e)} tCO₂e
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              id="kpi-total-co2e"
              className="text-xl font-semibold tracking-tight text-slate-900 tabular-nums"
            >
              {formatInteger(activeStats.total_co2e_tco2e)}
            </span>
            <span className="font-mono text-xs font-medium text-slate-500">tCO₂e</span>
          </div>
          <p className="mt-1 font-mono text-[10px] text-slate-400">
            AGBC × 44/12 ({metadata.co2e_factor})
          </p>
        </article>

        {/* KPI 4: Mean Carbon Density */}
        <article className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              Mean Carbon Density
            </span>
            {isRegionSelected && (
              <span
                className={`font-mono text-[10px] font-medium tabular-nums ${
                  densityDiffPct >= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {densityDiffPct >= 0 ? '+' : ''}
                {densityDiffPct.toFixed(1)}% vs prov.
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              id="kpi-mean-density"
              className="text-xl font-semibold tracking-tight text-slate-900 tabular-nums"
            >
              {formatDecimal(activeStats.mean_agbc_tc_ha)}
            </span>
            <span className="font-mono text-xs font-medium text-slate-500">tC/ha</span>
          </div>
          <div className="mt-2.5">
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                style={{ width: `${densityPct}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[9px] text-slate-400 tabular-nums">
              <span>0</span>
              <span>Ref. skala hutan tropis {MAX_REFERENCE_DENSITY_TC_HA} tC/ha</span>
            </div>
          </div>
        </article>

        {/* Understated PR #2 Analytics Slot */}
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/80 p-3 flex items-start gap-2.5">
          <BarChart3 className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
          <div className="text-[11px] text-slate-500 leading-relaxed">
            <span className="font-medium text-slate-700">
              Cross-tabulation ({activeStats.classes.length} kelas lahan)
            </span>{' '}
            siap pada schema. Grafik komposisi lahan, leaderboard wilayah, dan ekspor CSV akan hadir di PR #2.
          </div>
        </div>
      </div>

      {/* Mandatory MRV Methodology Caveat Footer */}
      <footer
        id="mrv-caveat-note"
        className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-3"
      >
        <div className="flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-emerald-800 mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-700">
              Catatan Metodologi MRV (AGBC)
            </p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {metadata.mrv_caveat}
            </p>
          </div>
        </div>
      </footer>
    </aside>
  )
}
