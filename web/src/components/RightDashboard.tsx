import { lazy, Suspense, useEffect, useMemo } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  RotateCcw,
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

const ComparePanel = lazy(() =>
  import('./ComparePanel').then((mod) => ({ default: mod.ComparePanel })),
)
const ScenarioSimulator = lazy(() =>
  import('./ScenarioSimulator').then((mod) => ({
    default: mod.ScenarioSimulator,
  })),
)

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
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs">
      <div className="flex items-center gap-2 font-semibold text-slate-900">
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ backgroundColor: cls.color_hex }}
        />
        <span>{cls.class_name}</span>
      </div>
      <div className="mt-1 space-y-0.5 text-slate-600 tabular-nums">
        <p>{formatInteger(cls.area_ha)} ha ({cls.area_pct.toFixed(1)}%)</p>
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
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs">
      <div className="flex items-center gap-2 font-semibold text-slate-900">
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ backgroundColor: cls.color_hex }}
        />
        <span>{cls.class_name}</span>
      </div>
      <div className="mt-1 space-y-0.5 text-slate-600 tabular-nums">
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
    <div className="px-4 py-3 border-b border-slate-200 bg-white shrink-0">
      <div
        role="tablist"
        aria-label="Mode Dashboard"
        className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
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
              className={`rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
    </div>
  )

  const summaryBody = (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
      {/* 2x2 KPI Grid */}
      <div className="grid grid-cols-2 gap-3">
        <article
          className="rounded-lg border border-slate-200 bg-white p-3.5"
          title={`${formatInteger(activeStats.total_area_ha)} ha`}
        >
          <p className="text-xs font-medium text-slate-500">Luas Wilayah</p>
          <p
            id="kpi-total-area"
            className="mt-1.5 text-lg font-semibold tracking-tight text-slate-900 tabular-nums"
          >
            {formatCompact(activeStats.total_area_ha)}{' '}
            <span className="text-xs font-normal text-slate-500">ha</span>
          </p>
        </article>

        <article
          className="rounded-lg border border-slate-200 bg-emerald-50/40 p-3.5"
          title={`${formatInteger(activeStats.total_agbc_tc)} tC`}
        >
          <p className="text-xs font-medium text-emerald-900">Stok Karbon</p>
          <p
            id="kpi-total-agbc"
            className="mt-1.5 text-lg font-semibold tracking-tight text-emerald-950 tabular-nums"
          >
            {formatCompact(activeStats.total_agbc_tc)}{' '}
            <span className="text-xs font-normal text-emerald-800">tC</span>
          </p>
        </article>

        <article
          className="rounded-lg border border-slate-200 bg-white p-3.5"
          title={`${formatInteger(activeStats.total_co2e_tco2e)} tCO2e`}
        >
          <p className="text-xs font-medium text-slate-500">Ekuivalen CO₂</p>
          <p
            id="kpi-total-co2e"
            className="mt-1.5 text-lg font-semibold tracking-tight text-slate-900 tabular-nums"
          >
            {formatCompact(activeStats.total_co2e_tco2e)}{' '}
            <span className="text-xs font-normal text-slate-500">tCO₂e</span>
          </p>
        </article>

        <article className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-medium text-slate-500">Densitas</p>
            {isRegionSelected && (
              <span
                className={`text-xs font-medium tabular-nums ${
                  densityDiffPct >= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {densityDiffPct >= 0 ? '+' : ''}
                {densityDiffPct.toFixed(1)}%
              </span>
            )}
          </div>
          <p
            id="kpi-mean-density"
            className="mt-1.5 text-lg font-semibold tracking-tight text-slate-900 tabular-nums"
          >
            {formatDecimal(activeStats.mean_agbc_tc_ha)}{' '}
            <span className="text-xs font-normal text-slate-500">tC/ha</span>
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-700 transition-all duration-300"
              style={{ width: `${densityPct}%` }}
            />
          </div>
        </article>
      </div>

      {/* Active Class Filter Strip */}
      {highlightedClass && (
        <div
          id="dashboard-class-highlight"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: highlightedClass.color_hex }}
              />
              <span className="text-sm font-medium text-slate-900 truncate">
                {highlightedClass.class_name}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              {highlightedClass.area_pct.toFixed(1)}% ·{' '}
              {formatInteger(highlightedClass.area_ha)} ha ·{' '}
              {formatCompact(highlightedClass.agbc_tc)} tC
            </p>
          </div>
          <button
            type="button"
            onClick={onClearHighlightClass}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      )}

      {/* Chart 1: Komposisi Tutupan Lahan */}
      <section
        id="chart-land-cover-composition"
        aria-labelledby="chart-composition-heading"
        className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
      >
        <h3
          id="chart-composition-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Komposisi Tutupan Lahan
        </h3>

        <div className="relative h-[168px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={160}>
            <PieChart>
              <Pie
                data={classesByArea}
                dataKey="area_pct"
                nameKey="class_name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={72}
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

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-12">
            {highlightedClass ? (
              <>
                <span className="text-sm font-semibold text-slate-900 tabular-nums leading-none">
                  {highlightedClass.area_pct.toFixed(1)}%
                </span>
                <span className="mt-1 text-xs text-slate-500 truncate max-w-[88px]">
                  {highlightedClass.class_name}
                </span>
              </>
            ) : (
              <>
                <span className="text-sm font-semibold text-slate-900 tabular-nums leading-none">
                  {formatCompact(activeStats.total_area_ha)}
                </span>
                <span className="mt-0.5 text-xs text-slate-500">ha</span>
              </>
            )}
          </div>
        </div>

        <div className="space-y-1">
          {classesByArea.map((cls) => {
            const isSelected = highlightedClassId === cls.class_id
            const isDimmed = highlightedClassId !== null && !isSelected
            return (
              <button
                key={cls.class_id}
                type="button"
                onClick={() => onToggleHighlightClass(cls.class_id)}
                className={`w-full flex items-center justify-between gap-2 rounded-md px-2 py-1 text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-emerald-50' : 'hover:bg-slate-50'
                } ${isDimmed ? 'opacity-45' : ''}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: cls.color_hex }}
                  />
                  <span className="text-xs text-slate-700 truncate">
                    {cls.class_name}
                  </span>
                </span>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">
                  {cls.area_pct.toFixed(1)}%
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Chart 2: Stok Karbon per Kelas */}
      <section
        id="chart-carbon-distribution"
        aria-labelledby="chart-carbon-heading"
        className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
      >
        <h3
          id="chart-carbon-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Stok Karbon per Kelas
        </h3>

        <div className="h-[208px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={200}>
            <BarChart
              data={classesByCarbon}
              layout="vertical"
              margin={{ top: 2, right: 12, left: 0, bottom: 2 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="#E2E8F0"
              />
              <XAxis
                type="number"
                tickFormatter={(value: number) => formatCompact(value)}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="class_name"
                width={108}
                tickFormatter={shortenClassLabel}
                tick={{ fontSize: 11, fill: '#334155' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#F8FAFC' }}
                content={<CarbonBarTooltip />}
              />
              <Bar
                dataKey="agbc_tc"
                radius={[0, 4, 4, 0]}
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
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            <span>Memuat perbandingan…</span>
          </div>
        }
      >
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
      </Suspense>
    ) : (
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            <span>Memuat simulasi…</span>
          </div>
        }
      >
        <ScenarioSimulator
          activeStats={activeStats}
          provinceSummary={provinceSummary}
          isRegionSelected={isRegionSelected}
          onResetToProvince={onResetToProvince}
        />
      </Suspense>
    )

  const scopeFootnote = (
    <footer
      id="mrv-caveat-note"
      className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-slate-500"
    >
      <p className="leading-snug truncate" title={metadata.mrv_caveat}>
        Estimasi karbon atas permukaan (AGBC).
      </p>
      <button
        id="mrv-caveat-methodology-link"
        type="button"
        onClick={onOpenMethodology}
        className="font-medium text-emerald-800 hover:text-emerald-950 transition-colors cursor-pointer shrink-0"
      >
        Metodologi
      </button>
    </footer>
  )

  // Mobile & Tablet (< lg): Docked Expandable Bottom Sheet
  if (isBottomSheet) {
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
            className="fixed inset-0 top-14 z-20 bg-slate-900/20"
            onClick={onCollapse}
          />
        )}

        <aside
          id="stats-dashboard"
          aria-label="Dashboard Statistik Karbon"
          className={`fixed inset-x-0 bottom-0 z-30 flex flex-col bg-white border-t border-slate-200 rounded-t-2xl shadow-[0_-6px_24px_rgba(15,23,42,0.10)] transition-[max-height] duration-300 ease-out overflow-hidden ${
            isExpanded ? 'max-h-[82dvh]' : 'max-h-[78px]'
          }`}
        >
          {/* Peek / Drag-Handle Bar */}
          <div className="shrink-0 bg-white border-b border-slate-200 px-4 pt-2 pb-3">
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

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onToggleExpanded}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <h2
                  id="dashboard-region-title"
                  className="text-sm font-semibold text-slate-900 leading-snug truncate"
                  title={mobileTitle}
                >
                  {mobileTitle}
                </h2>
                {!isExpanded && (
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums truncate">
                    {activeTab === 'compare' && compareRegionA && compareRegionB
                      ? `${formatCompact(compareRegionA.total_agbc_tc)} tC vs ${formatCompact(compareRegionB.total_agbc_tc)} tC`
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
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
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
                  className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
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
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <button
                  id="export-csv-btn"
                  type="button"
                  onClick={onExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Ekspor CSV</span>
                </button>

                {isRegionSelected && (
                  <button
                    id="reset-province-btn"
                    type="button"
                    onClick={onResetToProvince}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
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
              {scopeFootnote}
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
      {tabSwitcher}

      {activeTab === 'summary' && (
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <h2
            id="dashboard-region-title"
            className="text-base font-semibold text-slate-900 leading-snug truncate"
            title={activeStats.name}
          >
            {activeStats.name}
          </h2>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              id="export-csv-btn"
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              title="Unduh CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>CSV</span>
            </button>

            {isRegionSelected && (
              <button
                id="reset-province-btn"
                type="button"
                onClick={onResetToProvince}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                title="Reset ke Provinsi"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      )}

      {activeTabBody}
      {scopeFootnote}
    </aside>
  )
}
