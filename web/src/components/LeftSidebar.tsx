import { useEffect, useMemo, useState } from 'react'
import { Layers, ListOrdered, Search, X } from 'lucide-react'
import type {
  LandCoverClassStats,
  LeaderboardMetric,
  MapLayerState,
  RegionStats,
  StatsMetadata,
} from '../types/treemetry'
import { formatCompact, formatDecimal } from '../utils/format'
import { AGBC_COLOR_RAMP, getNaturalForestAreaHa } from '../utils/geospatial'

type SidebarTab = 'layers' | 'leaderboard'

interface LeftSidebarProps {
  layerState: MapLayerState
  onToggleLayer: (key: keyof MapLayerState) => void
  onChangeLayerOpacity: (key: keyof MapLayerState, opacity: number) => void
  classes: LandCoverClassStats[]
  highlightedClassId: number | null
  onToggleHighlightClass: (classId: number) => void
  onClearHighlightClass: () => void
  agbcRange: { min: number; max: number }
  regions: RegionStats[]
  selectedRegionId: string | null
  onSelectRegionFromLeaderboard: (regionId: string) => void
  metadata?: StatsMetadata
  isDrawer?: boolean
  isOpen?: boolean
  onCloseDrawer?: () => void
}

const METRIC_OPTIONS: Array<{
  id: LeaderboardMetric
  label: string
}> = [
  { id: 'total_agbc_tc', label: 'Karbon' },
  { id: 'mean_agbc_tc_ha', label: 'Densitas' },
  { id: 'forest_area_ha', label: 'Hutan' },
]

function getMetricValue(region: RegionStats, metric: LeaderboardMetric): number {
  switch (metric) {
    case 'total_agbc_tc':
      return region.total_agbc_tc
    case 'mean_agbc_tc_ha':
      return region.mean_agbc_tc_ha
    case 'forest_area_ha':
      return getNaturalForestAreaHa(region)
  }
}

function formatMetricValue(value: number, metric: LeaderboardMetric): string {
  switch (metric) {
    case 'total_agbc_tc':
      return `${formatCompact(value)} tC`
    case 'mean_agbc_tc_ha':
      return `${formatDecimal(value)} tC/ha`
    case 'forest_area_ha':
      return `${formatCompact(value)} ha`
  }
}

interface ToggleSwitchProps {
  id: string
  checked: boolean
  label: string
  onToggle: () => void
}

function ToggleSwitch({ id, checked, label, onToggle }: ToggleSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
        checked ? 'bg-emerald-800' : 'bg-slate-200'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4.5' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

export function LeftSidebar({
  layerState,
  onToggleLayer,
  onChangeLayerOpacity,
  classes,
  highlightedClassId,
  onToggleHighlightClass,
  onClearHighlightClass,
  agbcRange,
  regions,
  selectedRegionId,
  onSelectRegionFromLeaderboard,
  metadata,
  isDrawer = false,
  isOpen = true,
  onCloseDrawer,
}: LeftSidebarProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>('layers')
  const [searchQuery, setSearchQuery] = useState('')
  const [leaderboardMetric, setLeaderboardMetric] =
    useState<LeaderboardMetric>('total_agbc_tc')

  useEffect(() => {
    if (!isDrawer || !isOpen || !onCloseDrawer) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseDrawer()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isDrawer, isOpen, onCloseDrawer])

  const rankedRegions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const filtered = query
      ? regions.filter((r) => r.name.toLowerCase().includes(query))
      : regions

    return [...filtered].sort(
      (a, b) =>
        getMetricValue(b, leaderboardMetric) -
        getMetricValue(a, leaderboardMetric),
    )
  }, [regions, searchQuery, leaderboardMetric])

  const maxMetricValue = useMemo(() => {
    if (regions.length === 0) return 1
    return Math.max(
      1,
      ...regions.map((r) => getMetricValue(r, leaderboardMetric)),
    )
  }, [regions, leaderboardMetric])

  const sidebarContent = (
    <aside
      id="layer-sidebar"
      role={isDrawer ? 'dialog' : undefined}
      aria-modal={isDrawer ? true : undefined}
      aria-label="Layer dan Peringkat Wilayah"
      className={
        isDrawer
          ? `relative z-10 w-[min(320px,86vw)] h-full border-r border-slate-200 bg-white shadow-xl flex flex-col overflow-hidden transition-transform duration-250 ease-out ${
              isOpen ? 'translate-x-0' : '-translate-x-full'
            }`
          : 'w-[296px] shrink-0 border-r border-slate-200 bg-white flex flex-col overflow-hidden'
      }
    >
      {isDrawer && (
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <span className="text-sm font-semibold text-slate-900">
            Layer &amp; Wilayah
          </span>
          <button
            id="close-mobile-drawer-btn"
            type="button"
            aria-label="Tutup panel"
            onClick={onCloseDrawer}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2-Tab Navigation */}
      <div className="px-4 py-3 border-b border-slate-200 shrink-0">
        <div
          role="tablist"
          aria-label="Navigasi Panel Kiri"
          className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
        >
          <button
            id="tab-layers"
            type="button"
            role="tab"
            aria-selected={activeTab === 'layers'}
            aria-controls="panel-layers"
            onClick={() => setActiveTab('layers')}
            className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'layers'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span>Layer</span>
          </button>

          <button
            id="tab-leaderboard"
            type="button"
            role="tab"
            aria-selected={activeTab === 'leaderboard'}
            aria-controls="panel-leaderboard"
            onClick={() => setActiveTab('leaderboard')}
            className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'leaderboard'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ListOrdered className="w-4 h-4 shrink-0" />
            <span>Peringkat</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Layer Controls & Legend */}
      {activeTab === 'layers' ? (
        <div
          id="panel-layers"
          role="tabpanel"
          aria-labelledby="tab-layers"
          className="flex-1 overflow-y-auto p-4 space-y-6"
        >
          <section aria-labelledby="layer-switcher-heading" className="space-y-3">
            <h2
              id="layer-switcher-heading"
              className="text-xs font-semibold text-slate-500"
            >
              Layer Peta
            </h2>

            {/* Layer 1: Tutupan Lahan */}
            <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 leading-snug">
                    Tutupan Lahan
                  </p>
                  <p className="text-xs text-slate-500">
                    {metadata?.land_cover_source ?? 'MapBiomas Indonesia'}
                  </p>
                </div>
                <ToggleSwitch
                  id="toggle-landcover-btn"
                  checked={layerState.landCover.visible}
                  label="Tampilkan Tutupan Lahan"
                  onToggle={() => onToggleLayer('landCover')}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <label htmlFor="opacity-landcover">Opasitas</label>
                  <span className="tabular-nums text-slate-700 font-medium">
                    {Math.round(layerState.landCover.opacity * 100)}%
                  </span>
                </div>
                <input
                  id="opacity-landcover"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(layerState.landCover.opacity * 100)}
                  disabled={!layerState.landCover.visible}
                  onChange={(e) =>
                    onChangeLayerOpacity('landCover', Number(e.target.value) / 100)
                  }
                  className="treemetry-slider w-full disabled:opacity-40"
                />
              </div>
            </div>

            {/* Layer 2: Densitas Karbon */}
            <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 leading-snug">
                    Densitas Karbon
                  </p>
                  <p className="text-xs text-slate-500">
                    {metadata?.biomass_source ?? 'ESA CCI Biomass'}
                  </p>
                </div>
                <ToggleSwitch
                  id="toggle-agbc-btn"
                  checked={layerState.agbc.visible}
                  label="Tampilkan Densitas Karbon"
                  onToggle={() => onToggleLayer('agbc')}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <label htmlFor="opacity-agbc">Opasitas</label>
                  <span className="tabular-nums text-slate-700 font-medium">
                    {Math.round(layerState.agbc.opacity * 100)}%
                  </span>
                </div>
                <input
                  id="opacity-agbc"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(layerState.agbc.opacity * 100)}
                  disabled={!layerState.agbc.visible}
                  onChange={(e) =>
                    onChangeLayerOpacity('agbc', Number(e.target.value) / 100)
                  }
                  className="treemetry-slider w-full disabled:opacity-40"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div
                  aria-hidden="true"
                  className="h-2 w-full rounded-full"
                  style={{
                    background: `linear-gradient(to right, ${AGBC_COLOR_RAMP.join(', ')})`,
                  }}
                />
                <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                  <span>{formatDecimal(agbcRange.min)} tC/ha</span>
                  <span>{formatDecimal(agbcRange.max)} tC/ha</span>
                </div>
              </div>
            </div>

            {/* Layer 3: Batas Administrasi */}
            <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 leading-snug">
                    Batas Administrasi
                  </p>
                  <p className="text-xs text-slate-500">
                    Kabupaten / Kota ({regions.length})
                  </p>
                </div>
                <ToggleSwitch
                  id="toggle-admin-boundary-btn"
                  checked={layerState.adminBoundaries.visible}
                  label="Tampilkan Batas Administrasi"
                  onToggle={() => onToggleLayer('adminBoundaries')}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <label htmlFor="opacity-admin">Opasitas</label>
                  <span className="tabular-nums text-slate-700 font-medium">
                    {Math.round(layerState.adminBoundaries.opacity * 100)}%
                  </span>
                </div>
                <input
                  id="opacity-admin"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(layerState.adminBoundaries.opacity * 100)}
                  disabled={!layerState.adminBoundaries.visible}
                  onChange={(e) =>
                    onChangeLayerOpacity(
                      'adminBoundaries',
                      Number(e.target.value) / 100,
                    )
                  }
                  className="treemetry-slider w-full disabled:opacity-40"
                />
              </div>
            </div>
          </section>

          {/* Interactive Land-Cover Legend */}
          <section aria-labelledby="legend-heading" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="legend-heading"
                className="text-xs font-semibold text-slate-500"
              >
                Legenda Tutupan Lahan
              </h2>

              {highlightedClassId !== null && (
                <button
                  id="clear-class-filter-btn"
                  type="button"
                  onClick={onClearHighlightClass}
                  className="text-xs font-medium text-emerald-800 hover:text-emerald-950 transition-colors cursor-pointer"
                >
                  Reset filter
                </button>
              )}
            </div>

            <div className="space-y-1">
              {classes.map((cls) => {
                const isSelected = highlightedClassId === cls.class_id
                const isDimmed = highlightedClassId !== null && !isSelected

                return (
                  <button
                    key={cls.class_id}
                    id={`legend-class-${cls.class_id}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onToggleHighlightClass(cls.class_id)}
                    className={`w-full px-2.5 py-2 rounded-md flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-950'
                        : 'hover:bg-slate-50 text-slate-700'
                    } ${isDimmed ? 'opacity-45' : ''}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: cls.color_hex }}
                      />
                      <span
                        className={`text-sm truncate ${
                          isSelected ? 'font-semibold' : 'font-normal'
                        }`}
                      >
                        {cls.class_name}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums shrink-0">
                      {cls.area_pct.toFixed(1)}%
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      ) : (
        /* Tab 2: Search & Regency Leaderboard */
        <div
          id="panel-leaderboard"
          role="tabpanel"
          aria-labelledby="tab-leaderboard"
          className="flex-1 overflow-y-auto p-4 space-y-4"
        >
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="region-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari wilayah…"
              aria-label="Cari wilayah"
              className="w-full rounded-md border border-slate-200 bg-white pl-9 pr-8 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Urutkan peringkat"
            className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
          >
            {METRIC_OPTIONS.map((option) => {
              const isActive = leaderboardMetric === option.id
              return (
                <button
                  key={option.id}
                  id={`metric-btn-${option.id}`}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setLeaderboardMetric(option.id)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>

          {rankedRegions.length === 0 ? (
            <div className="rounded-lg border border-slate-200 p-4 text-center text-sm text-slate-500">
              Wilayah tidak ditemukan.
            </div>
          ) : (
            <div className="space-y-2">
              {rankedRegions.map((region, index) => {
                const value = getMetricValue(region, leaderboardMetric)
                const barPct = Math.max(
                  4,
                  Math.min(100, (value / maxMetricValue) * 100),
                )
                const isSelected = selectedRegionId === region.id

                return (
                  <button
                    key={region.id}
                    id={`leaderboard-item-${region.id}`}
                    type="button"
                    onClick={() => onSelectRegionFromLeaderboard(region.id)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-slate-400 tabular-nums w-5 shrink-0">
                          {index + 1}
                        </span>
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {region.name}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                        {formatMetricValue(value, leaderboardMetric)}
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isSelected ? 'bg-emerald-800' : 'bg-emerald-600/75'
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </aside>
  )

  if (!isDrawer) {
    return sidebarContent
  }

  return (
    <div
      id="mobile-drawer-overlay"
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-40 flex transition-opacity duration-200 ${
        isOpen
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        id="mobile-drawer-backdrop"
        className="absolute inset-0 bg-slate-900/35"
        onClick={onCloseDrawer}
      />
      {sidebarContent}
    </div>
  )
}
