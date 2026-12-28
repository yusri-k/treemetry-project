import { useMemo, useState } from 'react'
import { RotateCcw } from 'lucide-react'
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
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs">
      <p className="font-semibold text-slate-900">{pt.label}</p>
      <div className="mt-1 space-y-0.5 text-slate-600 tabular-nums">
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
      className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4"
    >
      {/* Active Scope Header */}
      <div
        id="scenario-scope-banner"
        className="flex items-center justify-between gap-2"
      >
        <div className="min-w-0">
          <p className="text-xs text-slate-500">Wilayah simulasi</p>
          <p className="text-sm font-semibold text-slate-900 truncate">
            {activeStats.name}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isRegionSelected && (
            <button
              type="button"
              onClick={onResetToProvince}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Provinsi
            </button>
          )}
          <button
            id="scenario-reset-btn"
            type="button"
            onClick={handleResetScenario}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="scenario-source-select"
            className="block text-xs font-medium text-slate-600"
          >
            Dari kelas
          </label>
          <select
            id="scenario-source-select"
            value={effectiveSourceId ?? ''}
            onChange={(e) => handleSourceChange(Number(e.target.value))}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
          >
            {validSources.map((cls) => (
              <option key={cls.class_id} value={cls.class_id}>
                {cls.class_name} ({formatCompact(cls.area_ha)} ha ·{' '}
                {formatDecimal(cls.mean_agbc_tc_ha)} tC/ha)
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="scenario-target-select"
            className="block text-xs font-medium text-slate-600"
          >
            Menjadi kelas
          </label>
          <select
            id="scenario-target-select"
            value={effectiveTargetId ?? ''}
            onChange={(e) => setSelectedTargetId(Number(e.target.value))}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
          >
            {targetCandidates.map((cls) => (
              <option key={cls.class_id} value={cls.class_id}>
                {cls.class_name} ({formatDecimal(cls.densityTcHa)} tC/ha
                {cls.isProvinceFallback ? ' · prov.' : ''})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="scenario-conversion-slider"
              className="text-xs font-medium text-slate-600"
            >
              Konversi
            </label>
            <span
              id="scenario-conversion-pct"
              className="text-sm font-semibold text-slate-900 tabular-nums"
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

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              {PRESET_PCTS.map((pct) => (
                <button
                  key={pct}
                  id={`scenario-preset-${pct}`}
                  type="button"
                  onClick={() => setConversionPct(pct)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums border transition-colors cursor-pointer ${
                    conversionPct === pct
                      ? 'border-emerald-800 bg-emerald-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>

            {result && (
              <span
                id="scenario-converted-area"
                className="text-xs text-slate-500 tabular-nums"
              >
                {formatCompact(result.convertedAreaHa)} ha (
                {result.convertedRegionSharePct.toFixed(1)}%)
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Impact Summary */}
      {result && (
        <>
          <section
            id="scenario-impact-card"
            aria-live="polite"
            className={`rounded-lg border p-4 space-y-3 ${
              isEmission
                ? 'border-rose-200 bg-rose-50/60 text-rose-950'
                : isSequestration
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-950'
                  : 'border-slate-200 bg-slate-50 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                id="scenario-direction-badge"
                className={`text-xs font-semibold ${
                  isEmission
                    ? 'text-rose-800'
                    : isSequestration
                      ? 'text-emerald-800'
                      : 'text-slate-600'
                }`}
              >
                {isEmission
                  ? 'Potensi Emisi'
                  : isSequestration
                    ? 'Potensi Serapan'
                    : 'Netral'}
              </span>
              <span className="text-xs opacity-75 tabular-nums">
                {result.deltaDensityTcHa >= 0 ? '+' : ''}
                {formatDecimal(result.deltaDensityTcHa)} tC/ha
              </span>
            </div>

            <div title={`${formatInteger(result.netCo2eFluxTco2e)} tCO2e`}>
              <p
                id="scenario-co2e-flux"
                className="text-xl font-semibold tracking-tight tabular-nums"
              >
                {result.netCo2eFluxTco2e > 0 ? '+' : ''}
                {formatCompact(result.netCo2eFluxTco2e)}{' '}
                <span className="text-xs font-normal opacity-80">tCO₂e</span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-black/10 text-xs">
              <div>
                <p className="opacity-70">Luas terkonversi</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatInteger(result.convertedAreaHa)} ha
                </p>
              </div>
              <div>
                <p className="opacity-70">Perubahan AGBC</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {result.deltaAgbcTc > 0 ? '+' : ''}
                  {formatCompact(result.deltaAgbcTc)} tC (
                  {result.stockChangePct > 0 ? '+' : ''}
                  {result.stockChangePct.toFixed(1)}%)
                </p>
              </div>
            </div>

            {result.usedProvinceDensityFallback && (
              <p
                id="scenario-fallback-note"
                className="text-xs text-slate-700 bg-white/80 rounded-md px-2.5 py-1.5"
              >
                Menggunakan densitas rata-rata provinsi (
                {formatDecimal(result.targetDensityTcHa)} tC/ha) untuk kelas
                tujuan.
              </p>
            )}
          </section>

          {/* Baseline vs Simulated Chart */}
          <section
            id="scenario-comparison-chart"
            aria-labelledby="scenario-chart-heading"
            className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
          >
            <h3
              id="scenario-chart-heading"
              className="text-sm font-semibold text-slate-900"
            >
              Baseline vs. Simulasi
            </h3>

            <div className="h-[144px] w-full">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={180}
                minHeight={136}
              >
                <BarChart
                  data={chartData}
                  margin={{ top: 6, right: 12, left: 0, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E2E8F0"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#334155' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    width={52}
                    tickFormatter={(val: number) => formatCompact(val)}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F8FAFC' }}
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

            <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-slate-100 text-xs">
              <div>
                <p className="text-slate-500">Densitas baseline</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                  {formatDecimal(result.baselineMeanAgbcTcHa)} tC/ha
                </p>
              </div>
              <div>
                <p className="text-slate-500">Densitas simulasi</p>
                <p
                  className={`mt-0.5 text-sm font-semibold tabular-nums ${
                    isEmission
                      ? 'text-rose-800'
                      : isSequestration
                        ? 'text-emerald-800'
                        : 'text-slate-900'
                  }`}
                >
                  {formatDecimal(result.simulatedMeanAgbcTcHa)} tC/ha
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Quiet Scientific Footnote */}
      <p
        id="scenario-disclaimer"
        className="text-xs text-slate-500 leading-relaxed"
      >
        Estimasi statis berbasis selisih densitas rata-rata AGBC antar kelas;
        tidak mencakup emisi gambut, karbon tanah, kebakaran, atau pertumbuhan
        ulang multi-tahun.
      </p>
    </div>
  )
}
