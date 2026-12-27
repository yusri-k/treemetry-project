import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Info,
  MapPin,
  Minus,
  RotateCcw,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { LandCoverClassStats, RegionStats } from '../types/treemetry'
import { formatCompact, formatDecimal, formatInteger } from '../utils/format'
import {
  getDefaultScenarioClasses,
  IPCC_CO2E_FACTOR,
  runLandUseScenario,
} from '../utils/scenario'

interface ScenarioSimulatorProps {
  activeStats: RegionStats
  provinceSummary: RegionStats
  isRegionSelected: boolean
  onResetToProvince: () => void
}

interface BaselineSimPoint {
  label: string
  agbc_tc: number
  co2e_tco2e: number
  mean_agbc_tc_ha: number
  fill: string
}

interface ScenarioTooltipProps {
  active?: boolean
  payload?: Array<{ payload: BaselineSimPoint }>
}

function ScenarioBarTooltip({ active, payload }: ScenarioTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const pt = payload[0].payload

  return (
    <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2 shadow-md text-[11px]">
      <p className="font-semibold text-slate-900">{pt.label}</p>
      <div className="mt-1 space-y-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
        <p>AGBC: {formatInteger(pt.agbc_tc)} tC</p>
        <p>CO₂e: {formatInteger(pt.co2e_tco2e)} tCO₂e</p>
        <p>Densitas: {formatDecimal(pt.mean_agbc_tc_ha)} tC/ha</p>
      </div>
    </div>
  )
}

const PRESET_PCTS = [5, 10, 25] as const
const DEFAULT_CONVERSION_PCT = 10

export function ScenarioSimulator({
  activeStats,
  provinceSummary,
  isRegionSelected,
  onResetToProvince,
}: ScenarioSimulatorProps) {
  const [selectedSourceId, setSelectedSourceId] = useState<number | null>(null)
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(null)
  const [conversionPct, setConversionPct] = useState<number>(
    DEFAULT_CONVERSION_PCT,
  )

  const validSources = useMemo(
    () =>
      activeStats.classes
        .filter((c) => c.area_ha > 0)
        .sort((a, b) => b.agbc_tc - a.agbc_tc),
    [activeStats.classes],
  )

  const defaults = useMemo(
    () => getDefaultScenarioClasses(activeStats, provinceSummary),
    [activeStats, provinceSummary],
  )

  const effectiveSourceId = useMemo(() => {
    if (
      selectedSourceId !== null &&
      validSources.some((c) => c.class_id === selectedSourceId)
    ) {
      return selectedSourceId
    }
    return defaults?.sourceClassId ?? validSources[0]?.class_id ?? null
  }, [selectedSourceId, validSources, defaults])

  const targetCandidates = useMemo(() => {
    const regionMap = new Map<number, LandCoverClassStats>()
    for (const cls of activeStats.classes) {
      regionMap.set(cls.class_id, cls)
    }

    const candidates: Array<{
      class_id: number
      class_name: string
      densityTcHa: number
      isProvinceFallback: boolean
    }> = []

    const seen = new Set<number>()
    for (const provCls of provinceSummary.classes) {
      if (provCls.class_id === effectiveSourceId) continue
      seen.add(provCls.class_id)
      const regCls = regionMap.get(provCls.class_id)
      const hasLocalArea = regCls !== undefined && regCls.area_ha > 0
      candidates.push({
        class_id: provCls.class_id,
        class_name: regCls?.class_name ?? provCls.class_name,
        densityTcHa: hasLocalArea
          ? regCls.mean_agbc_tc_ha
          : provCls.mean_agbc_tc_ha,
        isProvinceFallback: !hasLocalArea,
      })
    }

    for (const regCls of activeStats.classes) {
      if (regCls.class_id === effectiveSourceId || seen.has(regCls.class_id)) {
        continue
      }
      candidates.push({
        class_id: regCls.class_id,
        class_name: regCls.class_name,
        densityTcHa: regCls.mean_agbc_tc_ha,
        isProvinceFallback: false,
      })
    }

    return candidates
  }, [activeStats, provinceSummary, effectiveSourceId])

  const effectiveTargetId = useMemo(() => {
    if (
      selectedTargetId !== null &&
      selectedTargetId !== effectiveSourceId &&
      targetCandidates.some((c) => c.class_id === selectedTargetId)
    ) {
      return selectedTargetId
    }
    if (
      defaults &&
      defaults.targetClassId !== effectiveSourceId &&
      targetCandidates.some((c) => c.class_id === defaults.targetClassId)
    ) {
      return defaults.targetClassId
    }
    return targetCandidates[0]?.class_id ?? null
  }, [selectedTargetId, effectiveSourceId, targetCandidates, defaults])

  const result = useMemo(() => {
    if (effectiveSourceId === null || effectiveTargetId === null) return null
    return runLandUseScenario({
      region: activeStats,
      provinceSummary,
      sourceClassId: effectiveSourceId,
      targetClassId: effectiveTargetId,
      conversionPct,
      co2eFactor: IPCC_CO2E_FACTOR,
    })
  }, [
    activeStats,
    provinceSummary,
    effectiveSourceId,
    effectiveTargetId,
    conversionPct,
  ])

  const handleSourceChange = (nextSourceId: number) => {
    setSelectedSourceId(nextSourceId)
    if (nextSourceId === effectiveTargetId) {
      const nextFallback = targetCandidates.find(
        (c) => c.class_id !== nextSourceId,
      )
      setSelectedTargetId(nextFallback?.class_id ?? null)
    }
  }

  const handleResetScenario = () => {
    setSelectedSourceId(null)
    setSelectedTargetId(null)
    setConversionPct(DEFAULT_CONVERSION_PCT)
  }

  const chartData: BaselineSimPoint[] = useMemo(() => {
    if (!result) return []
    const simFill =
      result.direction === 'emission'
        ? '#E11D48'
        : result.direction === 'sequestration'
          ? '#059669'
          : '#475569'

    return [
      {
        label: 'Baseline',
        agbc_tc: result.baselineTotalAgbcTc,
        co2e_tco2e: result.baselineTotalCo2eTco2e,
        mean_agbc_tc_ha: result.baselineMeanAgbcTcHa,
        fill: '#64748B',
      },
      {
        label: 'Simulasi',
        agbc_tc: result.simulatedTotalAgbcTc,
        co2e_tco2e: result.simulatedTotalCo2eTco2e,
        mean_agbc_tc_ha: result.simulatedMeanAgbcTcHa,
        fill: simFill,
      },
    ]
  }, [result])

  const isEmission = result?.direction === 'emission'
  const isSequestration = result?.direction === 'sequestration'

  return (
    <div
      id="scenario-simulator"
      className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5"
    >
      {/* Active Simulation Scope Banner */}
      <section
        id="scenario-scope-banner"
        className="rounded-lg border border-emerald-200/80 bg-emerald-50/55 px-3 py-2.5 flex items-start justify-between gap-2"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
            <MapPin className="w-3 h-3 shrink-0" />
            <span>
              {isRegionSelected ? 'Wilayah Simulasi' : 'Simulasi Tingkat Provinsi'}
            </span>
          </div>
          <p className="mt-0.5 text-xs font-semibold text-slate-900 truncate">
            {activeStats.name}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-600">
            Klik poligon di peta untuk menguji skenario di kabupaten lain.
          </p>
        </div>

        {isRegionSelected && (
          <button
            type="button"
            onClick={onResetToProvince}
            className="inline-flex items-center gap-1 rounded border border-emerald-700/30 bg-white px-2 py-1 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-100/70 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Provinsi</span>
          </button>
        )}
      </section>

      {/* Interactive Scenario Controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Parameter Transisi Lahan
          </h3>
          <button
            id="scenario-reset-btn"
            type="button"
            onClick={handleResetScenario}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Simulasi</span>
          </button>
        </div>

        {/* Source Class */}
        <div className="space-y-1">
          <label
            htmlFor="scenario-source-select"
            className="block text-[11px] font-medium text-slate-700"
          >
            Kelas Asal (Dari)
          </label>
          <select
            id="scenario-source-select"
            value={effectiveSourceId ?? ''}
            onChange={(e) => handleSourceChange(Number(e.target.value))}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-emerald-700 focus:outline-none"
          >
            {validSources.map((cls) => (
              <option key={cls.class_id} value={cls.class_id}>
                {cls.class_name} ({formatCompact(cls.area_ha)} ha ·{' '}
                {formatDecimal(cls.mean_agbc_tc_ha)} tC/ha)
              </option>
            ))}
          </select>
        </div>

        {/* Target Class */}
        <div className="space-y-1">
          <label
            htmlFor="scenario-target-select"
            className="block text-[11px] font-medium text-slate-700"
          >
            Kelas Tujuan (Menjadi)
          </label>
          <select
            id="scenario-target-select"
            value={effectiveTargetId ?? ''}
            onChange={(e) => setSelectedTargetId(Number(e.target.value))}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-emerald-700 focus:outline-none"
          >
            {targetCandidates.map((cls) => (
              <option key={cls.class_id} value={cls.class_id}>
                {cls.class_name} ({formatDecimal(cls.densityTcHa)} tC/ha
                {cls.isProvinceFallback ? ' · ref. prov.' : ''})
              </option>
            ))}
          </select>
        </div>

        {/* Conversion Percentage Slider + Quick Presets */}
        <div className="space-y-2 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="scenario-conversion-slider"
              className="text-[11px] font-medium text-slate-700"
            >
              Persentase Konversi
            </label>
            <span
              id="scenario-conversion-pct"
              className="font-mono text-xs font-semibold text-emerald-900 tabular-nums"
            >
              {conversionPct}%
            </span>
          </div>

          <input
            id="scenario-conversion-slider"
            type="range"
            min={0}
            max={50}
            step={1}
            value={conversionPct}
            onChange={(e) => setConversionPct(Number(e.target.value))}
            className="treemetry-slider w-full"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {PRESET_PCTS.map((pct) => (
                <button
                  key={pct}
                  id={`scenario-preset-${pct}`}
                  type="button"
                  onClick={() => setConversionPct(pct)}
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums border transition-colors cursor-pointer ${
                    conversionPct === pct
                      ? 'border-emerald-700 bg-emerald-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>

            {result && (
              <span
                id="scenario-converted-area"
                className="font-mono text-[10px] text-slate-600 tabular-nums text-right"
              >
                {formatInteger(result.convertedAreaHa)} ha (
                {result.convertedRegionSharePct.toFixed(1)}% wil.)
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Impact Readout Card */}
      {result && (
        <>
          <section
            id="scenario-impact-card"
            aria-live="polite"
            className={`rounded-lg border p-3.5 space-y-3 ${
              isEmission
                ? 'border-rose-200 bg-rose-50/75 text-rose-950'
                : isSequestration
                  ? 'border-emerald-200 bg-emerald-50/75 text-emerald-950'
                  : 'border-slate-200 bg-slate-50 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                id="scenario-direction-badge"
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  isEmission
                    ? 'bg-rose-100 text-rose-900'
                    : isSequestration
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-200 text-slate-700'
                }`}
              >
                {isEmission ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : isSequestration ? (
                  <ArrowDownRight className="w-3 h-3" />
                ) : (
                  <Minus className="w-3 h-3" />
                )}
                <span>
                  {isEmission
                    ? 'Potensi Emisi'
                    : isSequestration
                      ? 'Potensi Serapan / Restorasi'
                      : 'Dampak Netral'}
                </span>
              </span>

              <span className="font-mono text-[10px] opacity-80 tabular-nums">
                Δ {result.deltaDensityTcHa >= 0 ? '+' : ''}
                {formatDecimal(result.deltaDensityTcHa)} tC/ha
              </span>
            </div>

            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide opacity-75">
                Estimasi Dampak CO₂e
              </p>
              <div className="mt-0.5 flex items-baseline gap-1.5 flex-wrap">
                <span
                  id="scenario-co2e-flux"
                  className="text-xl font-bold tracking-tight tabular-nums"
                >
                  {result.netCo2eFluxTco2e > 0 ? '+' : ''}
                  {formatInteger(result.netCo2eFluxTco2e)}
                </span>
                <span className="font-mono text-xs font-semibold opacity-80">
                  tCO₂e
                </span>
                <span className="font-mono text-[10px] opacity-70 tabular-nums">
                  ({result.netCo2eFluxTco2e > 0 ? '+' : ''}
                  {formatCompact(result.netCo2eFluxTco2e)})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-black/10 text-[11px]">
              <div>
                <p className="text-[10px] opacity-75">Luas Terkonversi</p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums">
                  {formatInteger(result.convertedAreaHa)} ha
                </p>
              </div>
              <div>
                <p className="text-[10px] opacity-75">Perubahan Stok AGBC</p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums">
                  {result.deltaAgbcTc > 0 ? '+' : ''}
                  {formatCompact(result.deltaAgbcTc)} tC (
                  {result.stockChangePct > 0 ? '+' : ''}
                  {result.stockChangePct.toFixed(2)}%)
                </p>
              </div>
            </div>

            {result.usedProvinceDensityFallback && (
              <p
                id="scenario-fallback-note"
                className="flex items-start gap-1.5 rounded bg-white/80 px-2 py-1.5 text-[10px] text-slate-700 leading-snug"
              >
                <Info className="w-3 h-3 text-emerald-800 mt-0.5 shrink-0" />
                <span>
                  Kelas tujuan tidak memiliki luas di wilayah ini; densitas
                  rata-rata tingkat provinsi (
                  {formatDecimal(result.targetDensityTcHa)} tC/ha) digunakan
                  sebagai referensi.
                </span>
              </p>
            )}
          </section>

          {/* Baseline vs Simulated Comparison Chart */}
          <section
            id="scenario-comparison-chart"
            aria-labelledby="scenario-chart-heading"
            className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3
                  id="scenario-chart-heading"
                  className="text-xs font-semibold text-slate-900"
                >
                  Baseline vs. Simulasi
                </h3>
                <p className="text-[10px] text-slate-500">
                  Total stok AGBC (tC) dan densitas rata-rata (tC/ha)
                </p>
              </div>
              <span className="font-mono text-[10px] text-slate-400">tC</span>
            </div>

            <div className="h-[144px] w-full">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={180}
                minHeight={136}
              >
                <BarChart
                  data={chartData}
                  margin={{ top: 6, right: 12, left: 4, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E2E8F0"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    width={52}
                    tickFormatter={(val: number) => formatCompact(val)}
                    tick={{
                      fontSize: 10,
                      fill: '#64748B',
                      fontFamily: 'var(--font-mono)',
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    content={<ScenarioBarTooltip />}
                  />
                  <Bar
                    dataKey="agbc_tc"
                    radius={[4, 4, 0, 0]}
                    barSize={44}
                    isAnimationActive={false}
                  >
                    {chartData.map((entry) => (
                      <Cell key={entry.label} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Paired Mean Carbon Density Comparison Strip */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <div className="rounded bg-slate-50 px-2.5 py-1.5">
                <p className="text-[10px] text-slate-500">Densitas Baseline</p>
                <p className="mt-0.5 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                  {formatDecimal(result.baselineMeanAgbcTcHa)} tC/ha
                </p>
              </div>
              <div
                className={`rounded px-2.5 py-1.5 ${
                  isEmission
                    ? 'bg-rose-50/80'
                    : isSequestration
                      ? 'bg-emerald-50/80'
                      : 'bg-slate-50'
                }`}
              >
                <p className="text-[10px] text-slate-500">Densitas Simulasi</p>
                <p
                  className={`mt-0.5 font-mono text-xs font-semibold tabular-nums ${
                    isEmission
                      ? 'text-rose-900'
                      : isSequestration
                        ? 'text-emerald-900'
                        : 'text-slate-800'
                  }`}
                >
                  {formatDecimal(result.simulatedMeanAgbcTcHa)} tC/ha
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Mandatory Scientific Disclaimer */}
      <section
        id="scenario-disclaimer"
        className="rounded-lg border border-amber-200/90 bg-amber-50/70 p-3 flex items-start gap-2"
      >
        <AlertTriangle className="w-3.5 h-3.5 text-amber-800 mt-0.5 shrink-0" />
        <div className="space-y-0.5 text-[10px] text-amber-950/90 leading-relaxed">
          <p className="font-semibold uppercase tracking-wider text-amber-900">
            Batasan Model Simulasi (First-Order AGBC)
          </p>
          <p>
            Kalkulator ini menggunakan model{' '}
            <strong>first-order steady-state AGBC stock-difference</strong>{' '}
            (transisi instan antar densitas rata-rata kelas vegetasi atas
            permukaan) dan <strong>tidak</strong> memperhitungkan emisi drainase
            atau subsidensi lahan gambut, karbon organik tanah, dinamika
            kebakaran, maupun kurva pertumbuhan ulang multi-tahun.
          </p>
        </div>
      </section>
    </div>
  )
}
