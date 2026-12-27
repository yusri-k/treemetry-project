import { useEffect, useMemo } from 'react'
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  FlaskConical,
  GitCompareArrows,
  Info,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  DashboardTab,
  LandCoverClassStats,
  RegionStats,
  StatsMetadata,
} from '../types/treemetry'
import { formatCompact, formatDecimal, formatInteger } from '../utils/format'
import { ComparePanel } from './ComparePanel'
import { ScenarioSimulator } from './ScenarioSimulator'

interface RightDashboardProps {
  activeTab: DashboardTab
  onChangeTab: (tab: DashboardTab) => void
  activeStats: RegionStats
  provinceSummary: RegionStats
  regions: RegionStats[]
  metadata: StatsMetadata
  isRegionSelected: boolean
  highlightedClassId: number | null
  compareRegionAId: string | null
  compareRegionBId: string | null
  onChangeCompareRegionA: (regionId: string) => void
  onChangeCompareRegionB: (regionId: string) => void
  onSwapCompareRegions: () => void
  onFocusCompareBoth: () => void
  onToggleHighlightClass: (classId: number) => void
  onClearHighlightClass: () => void
  onResetToProvince: () => void
  onExportCsv: () => void
  onOpenMethodology: () => void
  isBottomSheet?: boolean
  isExpanded?: boolean
  onToggleExpanded?: () => void
  onCollapse?: () => void
}

const MAX_REFERENCE_DENSITY_TC_HA = 160

const DASHBOARD_TABS: Array<{
  id: DashboardTab
  label: string
}> = [
  { id: 'summary', label: 'Ringkasan' },
  { id: 'compare', label: 'Bandingkan' },
  { id: 'simulate', label: 'Simulasi' },
]

interface DonutTooltipProps {
  active?: boolean
  payload?: Array<{ payload: LandCoverClassStats }>
}

function LandCoverTooltip({ active, payload }: DonutTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const cls = payload[0].payload

  return (
    <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2 shadow-md text-[11px]">
      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
        <span
          className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/10"
          style={{ backgroundColor: cls.color_hex }}
        />
        <span>{cls.class_name}</span>
      </div>
      <div className="mt-1 space-y-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
        <p>Luas: {formatInteger(cls.area_ha)} ha</p>
        <p>Proporsi: {cls.area_pct.toFixed(2)}%</p>
      </div>
    </div>
  )
}

interface CarbonTooltipProps {
  active?: boolean
  payload?: Array<{ payload: LandCoverClassStats }>
}

function CarbonBarTooltip({ active, payload }: CarbonTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const cls = payload[0].payload

  return (
    <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2 shadow-md text-[11px]">
      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
        <span
          className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/10"
          style={{ backgroundColor: cls.color_hex }}
        />
        <span>{cls.class_name}</span>
      </div>
      <div className="mt-1 space-y-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
        <p>AGBC: {formatInteger(cls.agbc_tc)} tC</p>
        <p>CO₂e: {formatInteger(cls.co2e_tco2e)} tCO₂e</p>
        <p>Densitas: {formatDecimal(cls.mean_agbc_tc_ha)} tC/ha</p>
      </div>
    </div>
  )
}

function shortenClassLabel(label: string): string {
  if (label.length <= 16) return label
  return `${label.slice(0, 15)}…`
}

export function RightDashboard({
  activeTab,
  onChangeTab,
  activeStats,
  provinceSummary,
  regions,
  metadata,
  isRegionSelected,
  highlightedClassId,
  compareRegionAId,
  compareRegionBId,
  onChangeCompareRegionA,
  onChangeCompareRegionB,
  onSwapCompareRegions,
  onFocusCompareBoth,
  onToggleHighlightClass,
  onClearHighlightClass,
  onResetToProvince,
  onExportCsv,
  onOpenMethodology,
  isBottomSheet = false,
  isExpanded = true,
  onToggleExpanded,
  onCollapse,
}: RightDashboardProps) {
  useEffect(() => {
    if (!isBottomSheet || !isExpanded || !onCollapse) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCollapse()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBottomSheet, isExpanded, onCollapse])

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

  const classesByArea = useMemo(
    () => [...activeStats.classes].sort((a, b) => b.area_ha - a.area_ha),
    [activeStats.classes],
  )

  const classesByCarbon = useMemo(
    () => [...activeStats.classes].sort((a, b) => b.agbc_tc - a.agbc_tc),
    [activeStats.classes],
  )

  const highlightedClass = useMemo(
    () =>
      highlightedClassId !== null
        ? activeStats.classes.find((c) => c.class_id === highlightedClassId) ?? null
        : null,
    [activeStats.classes, highlightedClassId],
  )

  const compareRegionA = useMemo(
    () => regions.find((r) => r.id === compareRegionAId) ?? null,
    [regions, compareRegionAId],
  )
  const compareRegionB = useMemo(
    () => regions.find((r) => r.id === compareRegionBId) ?? null,
    [regions, compareRegionBId],
  )

  const showDetailedBody = !isBottomSheet || isExpanded

  const tabSwitcher = (
    <div
      role="tablist"
      aria-label="Mode Dashboard Analitik"
      className="p-2 border-b border-slate-200 bg-white grid grid-cols-3 gap-1 shrink-0"
    >
      {DASHBOARD_TABS.map((tab) => {
        const isActive = activeTab === tab.id
        return (
          <button
            key={tab.id}
            id={`dashboard-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChangeTab(tab.id)}
            className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
              isActive
                ? 'bg-emerald-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.id === 'summary' && <BarChart3 className="w-3.5 h-3.5 shrink-0" />}
            {tab.id === 'compare' && (
              <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
            )}
            {tab.id === 'simulate' && (
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{tab.label}</span>
          </button>
        )
      })}
    </div>
  )

  const summaryBody = (
    <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5">
      {/* Compact 2x2 KPI Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* KPI 1: Total Area */}
        <article className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
              Total Area
            </span>
            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
              {formatCompact(activeStats.total_area_ha)}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span
              id="kpi-total-area"
              className="text-base font-semibold tracking-tight text-slate-900 tabular-nums"
            >
              {formatInteger(activeStats.total_area_ha)}
            </span>
            <span className="font-mono text-[10px] font-medium text-slate-500">ha</span>
          </div>
        </article>

        {/* KPI 2: Total AGBC */}
        <article className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-900">
              Total AGBC
            </span>
            <span className="font-mono text-[10px] font-medium text-emerald-800/80 tabular-nums">
              {formatCompact(activeStats.total_agbc_tc)}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span
              id="kpi-total-agbc"
              className="text-base font-bold tracking-tight text-emerald-950 tabular-nums"
            >
              {formatInteger(activeStats.total_agbc_tc)}
            </span>
            <span className="font-mono text-[10px] font-semibold text-emerald-800">tC</span>
          </div>
        </article>

        {/* KPI 3: CO2 Equivalent */}
        <article className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
              CO₂ Equivalent
            </span>
            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
              {formatCompact(activeStats.total_co2e_tco2e)}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span
              id="kpi-total-co2e"
              className="text-base font-semibold tracking-tight text-slate-900 tabular-nums"
            >
              {formatInteger(activeStats.total_co2e_tco2e)}
            </span>
            <span className="font-mono text-[10px] font-medium text-slate-500">tCO₂e</span>
          </div>
        </article>

        {/* KPI 4: Mean Carbon Density */}
        <article className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
              Mean Density
            </span>
            {isRegionSelected && (
              <span
                className={`font-mono text-[10px] font-medium tabular-nums ${
                  densityDiffPct >= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {densityDiffPct >= 0 ? '+' : ''}
                {densityDiffPct.toFixed(1)}%
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span
              id="kpi-mean-density"
              className="text-base font-semibold tracking-tight text-slate-900 tabular-nums"
            >
              {formatDecimal(activeStats.mean_agbc_tc_ha)}
            </span>
            <span className="font-mono text-[10px] font-medium text-slate-500">tC/ha</span>
          </div>
          <div className="mt-1.5 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-700 transition-all duration-300"
              style={{ width: `${densityPct}%` }}
            />
          </div>
        </article>
      </div>

      {/* Highlighted Class Quick Readout Strip */}
      {highlightedClass && (
        <div
          id="dashboard-class-highlight"
          className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/15"
                style={{ backgroundColor: highlightedClass.color_hex }}
              />
              <span className="text-[11px] font-semibold text-emerald-950 truncate">
                {highlightedClass.class_name}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10px] text-emerald-900 tabular-nums">
              {highlightedClass.area_pct.toFixed(1)}% ·{' '}
              {formatInteger(highlightedClass.area_ha)} ha ·{' '}
              {formatCompact(highlightedClass.agbc_tc)} tC
            </p>
          </div>
          <button
            type="button"
            onClick={onClearHighlightClass}
            className="inline-flex items-center gap-1 rounded border border-emerald-700/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-100/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      )}

      {/* Chart 1: Komposisi Tutupan Lahan (Donut Chart) */}
      <section
        id="chart-land-cover-composition"
        aria-labelledby="chart-composition-heading"
        className="rounded-lg border border-slate-200 bg-white p-3.5"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <h3
              id="chart-composition-heading"
              className="text-xs font-semibold text-slate-900"
            >
              Komposisi Tutupan Lahan
            </h3>
            <p className="text-[10px] text-slate-500">
              Proporsi luas (% area) · Klik segmen untuk filter
            </p>
          </div>
          <span className="font-mono text-[10px] text-slate-400">
            {activeStats.classes.length} kelas
          </span>
        </div>

        <div className="relative h-[168px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={160}>
            <PieChart>
              <Pie
                data={classesByArea}
                dataKey="area_pct"
                nameKey="class_name"
                cx="50%"
                cy="50%"
                innerRadius={46}
                outerRadius={70}
                paddingAngle={1.5}
                isAnimationActive={false}
                onClick={(_entry, index) => {
                  const clicked = classesByArea[index]
                  if (clicked) {
                    onToggleHighlightClass(clicked.class_id)
                  }
                }}
              >
                {classesByArea.map((cls) => {
                  const isSelected = highlightedClassId === cls.class_id
                  const isDimmed = highlightedClassId !== null && !isSelected
                  return (
                    <Cell
                      key={cls.class_id}
                      fill={cls.color_hex}
                      fillOpacity={isDimmed ? 0.22 : 0.95}
                      stroke={isSelected ? '#0F172A' : '#FFFFFF'}
                      strokeWidth={isSelected ? 2 : 1}
                      className="cursor-pointer outline-none"
                    />
                  )
                })}
              </Pie>
              <Tooltip content={<LandCoverTooltip />} />
            </PieChart>
          </ResponsiveContainer>

          {/* Center Donut Metric Readout */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-12">
            {highlightedClass ? (
              <>
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums leading-none">
                  {highlightedClass.area_pct.toFixed(1)}%
                </span>
                <span className="mt-1 text-[9px] font-medium text-slate-500 truncate max-w-[82px]">
                  {highlightedClass.class_name}
                </span>
              </>
            ) : (
              <>
                <span className="font-mono text-xs font-bold text-slate-900 tabular-nums leading-none">
                  100%
                </span>
                <span className="mt-0.5 text-[9px] text-slate-500">
                  {formatCompact(activeStats.total_area_ha)} ha
                </span>
              </>
            )}
          </div>
        </div>

        {/* Scannable Interactive Class Legend Chips */}
        <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1">
          {classesByArea.map((cls) => {
            const isSelected = highlightedClassId === cls.class_id
            const isDimmed = highlightedClassId !== null && !isSelected
            return (
              <button
                key={cls.class_id}
                type="button"
                onClick={() => onToggleHighlightClass(cls.class_id)}
                className={`flex items-center justify-between gap-1.5 rounded px-1.5 py-0.5 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50 ring-1 ring-emerald-700/30'
                    : 'hover:bg-slate-50'
                } ${isDimmed ? 'opacity-45' : ''}`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: cls.color_hex }}
                  />
                  <span className="text-[10px] text-slate-700 truncate">
                    {cls.class_name}
                  </span>
                </span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                  {cls.area_pct.toFixed(1)}%
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Chart 2: Distribusi Stok Karbon per Kelas (Horizontal Bar Chart) */}
      <section
        id="chart-carbon-distribution"
        aria-labelledby="chart-carbon-heading"
        className="rounded-lg border border-slate-200 bg-white p-3.5"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <h3
              id="chart-carbon-heading"
              className="text-xs font-semibold text-slate-900"
            >
              Distribusi Stok Karbon per Kelas
            </h3>
            <p className="text-[10px] text-slate-500">
              AGBC (tC) diurutkan menurun · Klik batang untuk filter
            </p>
          </div>
          <span className="font-mono text-[10px] text-slate-400">tC</span>
        </div>

        <div className="h-[208px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={200}>
            <BarChart
              data={classesByCarbon}
              layout="vertical"
              margin={{ top: 2, right: 12, left: 4, bottom: 2 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="#E2E8F0"
              />
              <XAxis
                type="number"
                tickFormatter={(value: number) => formatCompact(value)}
                tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'var(--font-mono)' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="class_name"
                width={106}
                tickFormatter={shortenClassLabel}
                tick={{ fontSize: 10, fill: '#334155' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#F1F5F9' }}
                content={<CarbonBarTooltip />}
              />
              <Bar
                dataKey="agbc_tc"
                radius={[0, 3, 3, 0]}
                barSize={16}
                isAnimationActive={false}
                onClick={(entry) => {
                  const payload = entry?.payload as LandCoverClassStats | undefined
                  if (payload && typeof payload.class_id === 'number') {
                    onToggleHighlightClass(payload.class_id)
                  }
                }}
              >
                {classesByCarbon.map((cls) => {
                  const isSelected = highlightedClassId === cls.class_id
                  const isDimmed = highlightedClassId !== null && !isSelected
                  return (
                    <Cell
                      key={cls.class_id}
                      fill={cls.color_hex}
                      fillOpacity={isDimmed ? 0.24 : 0.92}
                      stroke={isSelected ? '#0F172A' : 'none'}
                      strokeWidth={isSelected ? 1.5 : 0}
                      className="cursor-pointer"
                    />
                  )
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  )

  const activeTabBody =
    activeTab === 'summary' ? (
      summaryBody
    ) : activeTab === 'compare' ? (
      <ComparePanel
        regions={regions}
        regionAId={compareRegionAId}
        regionBId={compareRegionBId}
        metadata={metadata}
        onChangeRegionA={onChangeCompareRegionA}
        onChangeRegionB={onChangeCompareRegionB}
        onSwapRegions={onSwapCompareRegions}
        onFocusBothOnMap={onFocusCompareBoth}
      />
    ) : (
      <ScenarioSimulator
        activeStats={activeStats}
        provinceSummary={provinceSummary}
        isRegionSelected={isRegionSelected}
        onResetToProvince={onResetToProvince}
      />
    )

  const mrvFooter = (
    <footer
      id="mrv-caveat-note"
      className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-2.5"
    >
      <div className="flex items-start gap-2">
        <Info className="w-3.5 h-3.5 text-emerald-800 mt-0.5 shrink-0" />
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-700">
              Catatan Metodologi MRV (AGBC)
            </p>
            <button
              id="mrv-caveat-methodology-link"
              type="button"
              onClick={onOpenMethodology}
              className="text-[10px] font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2 cursor-pointer shrink-0"
            >
              Detail Metodologi
            </button>
          </div>
          <p className="text-[10px] text-slate-600 leading-relaxed">
            {metadata.mrv_caveat}
          </p>
        </div>
      </div>
    </footer>
  )

  // Mobile & Tablet (< lg): Docked Expandable Bottom Sheet
  if (isBottomSheet) {
    const mobileEyebrow =
      activeTab === 'compare'
        ? 'Perbandingan Wilayah'
        : activeTab === 'simulate'
          ? 'Simulasi Emisi'
          : isRegionSelected
            ? 'Kabupaten / Kota'
            : 'Provinsi'

    const mobileTitle =
      activeTab === 'compare' && compareRegionA && compareRegionB
        ? `${compareRegionA.name} vs ${compareRegionB.name}`
        : activeStats.name

    return (
      <>
        {isExpanded && (
          <div
            id="mobile-sheet-backdrop"
            aria-hidden="true"
            className="fixed inset-0 top-12 z-20 bg-slate-900/20"
            onClick={onCollapse}
          />
        )}

        <aside
          id="stats-dashboard"
          aria-label="Dashboard Statistik Karbon"
          className={`fixed inset-x-0 bottom-0 z-30 flex flex-col bg-white border-t border-slate-200 rounded-t-2xl shadow-[0_-6px_24px_rgba(15,23,42,0.12)] transition-[max-height] duration-300 ease-out overflow-hidden ${
            isExpanded ? 'max-h-[82dvh]' : 'max-h-[80px]'
          }`}
        >
          {/* Peek / Drag-Handle Bar */}
          <div className="shrink-0 bg-slate-50/90 border-b border-slate-200/80 px-4 pt-2 pb-2.5">
            <button
              id="mobile-sheet-drag-handle"
              type="button"
              onClick={onToggleExpanded}
              aria-label={
                isExpanded ? 'Ciutkan panel statistik' : 'Perluas panel statistik'
              }
              className="mx-auto mb-2 flex w-16 items-center justify-center py-0.5 cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="h-1 w-9 rounded-full bg-slate-300"
              />
            </button>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onToggleExpanded}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="flex items-center gap-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800 truncate">
                    {mobileEyebrow}
                  </p>
                  {isExpanded && metadata.is_mock && (
                    <span className="sm:hidden inline-flex items-center gap-1 rounded border border-amber-300/80 bg-amber-50 px-1.5 py-0.2 text-[9px] font-medium text-amber-900">
                      <FlaskConical className="w-2.5 h-2.5 text-amber-700" />
                      <span>Mock · {metadata.epoch_year}</span>
                    </span>
                  )}
                </div>
                <h2
                  id="dashboard-region-title"
                  className="text-sm font-semibold text-slate-900 leading-tight truncate"
                  title={mobileTitle}
                >
                  {mobileTitle}
                </h2>
                {!isExpanded && (
                  <p className="mt-0.5 font-mono text-[11px] text-emerald-900 tabular-nums truncate">
                    {activeTab === 'compare' && compareRegionA && compareRegionB
                      ? `A: ${formatCompact(compareRegionA.total_agbc_tc)} tC · B: ${formatCompact(compareRegionB.total_agbc_tc)} tC`
                      : `${formatCompact(activeStats.total_agbc_tc)} tC · ${formatDecimal(activeStats.mean_agbc_tc_ha)} tC/ha`}
                  </p>
                )}
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {isRegionSelected && !isExpanded && activeTab !== 'compare' && (
                  <button
                    id="mobile-reset-province-btn"
                    type="button"
                    onClick={onResetToProvince}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-700/30 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100/80 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}

                <button
                  id="mobile-sheet-toggle-btn"
                  type="button"
                  aria-expanded={isExpanded}
                  aria-label={
                    isExpanded ? 'Ciutkan statistik' : 'Lihat detail statistik'
                  }
                  onClick={onToggleExpanded}
                  className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronUp className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {isExpanded && activeTab === 'summary' && (
              <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                <button
                  id="export-csv-btn"
                  type="button"
                  onClick={onExportCsv}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer"
                  title="Unduh rincian kelas tutupan lahan dan karbon (CSV UTF-8)"
                >
                  <Download className="w-3 h-3 text-emerald-800" />
                  <span>Ekspor CSV</span>
                </button>

                {isRegionSelected && (
                  <button
                    id="reset-province-btn"
                    type="button"
                    onClick={onResetToProvince}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-700/30 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100/80 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset ke Provinsi</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {showDetailedBody && (
            <>
              {tabSwitcher}
              {activeTabBody}
              {mrvFooter}
            </>
          )}
        </aside>
      </>
    )
  }

  // Desktop (>= lg): Fixed 388px Right Dashboard Panel
  return (
    <aside
      id="stats-dashboard"
      aria-label="Dashboard Statistik Karbon"
      className="w-[388px] shrink-0 border-l border-slate-200 bg-white flex flex-col overflow-hidden"
    >
      {/* 3-Tab Mode Switcher */}
      {tabSwitcher}

      {/* Summary Region Header & Actions (shown in Ringkasan tab) */}
      {activeTab === 'summary' && (
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 space-y-2 shrink-0">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
              {isRegionSelected ? 'Kabupaten / Kota Terpilih' : 'Agregasi Provinsi'}
            </p>
            <h2
              id="dashboard-region-title"
              className="mt-0.5 text-[15px] font-semibold text-slate-900 leading-snug"
              title={activeStats.name}
            >
              {activeStats.name}
            </h2>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                id="export-csv-btn"
                type="button"
                onClick={onExportCsv}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer"
                title="Unduh rincian kelas tutupan lahan dan karbon (CSV UTF-8)"
              >
                <Download className="w-3 h-3 text-emerald-800" />
                <span>Ekspor CSV</span>
              </button>

              {isRegionSelected && (
                <button
                  id="reset-province-btn"
                  type="button"
                  onClick={onResetToProvince}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-700/30 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100/80 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset ke Provinsi</span>
                </button>
              )}
            </div>

            {!isRegionSelected && (
              <span className="text-[10px] text-slate-500">
                Klik peta / peringkat untuk filter wilayah
              </span>
            )}
          </div>
        </div>
      )}

      {activeTabBody}
      {mrvFooter}
    </aside>
  )
}
