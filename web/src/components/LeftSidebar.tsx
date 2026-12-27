import { useEffect, useMemo, useState } from 'react'
import {
  Eye,
  EyeOff,
  Layers,
  ListOrdered,
  Map as MapIcon,
  Search,
  Sprout,
  X,
} from 'lucide-react'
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
  shortLabel: string
}> = [
  { id: 'total_agbc_tc', label: 'Total Stok Karbon', shortLabel: 'Stok Karbon' },
  { id: 'mean_agbc_tc_ha', label: 'Densitas Karbon', shortLabel: 'Densitas' },
  { id: 'forest_area_ha', label: 'Luas Hutan Alam', shortLabel: 'Luas Hutan' },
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

  const activeLayerCount =
    Number(layerState.landCover.visible) +
    Number(layerState.agbc.visible) +
    Number(layerState.adminBoundaries.visible)

  const bothThematicVisible =
    layerState.landCover.visible && layerState.agbc.visible

  const highlightedClass = useMemo(
    () =>
      highlightedClassId !== null
        ? classes.find((c) => c.class_id === highlightedClassId) ?? null
        : null,
    [classes, highlightedClassId],
  )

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
      aria-label="Kontrol Layer, Legenda, dan Peringkat Wilayah"
      className={
        isDrawer
          ? `relative z-10 w-[min(316px,86vw)] h-full border-r border-slate-200 bg-slate-50 shadow-xl flex flex-col overflow-hidden transition-transform duration-250 ease-out ${
              isOpen ? 'translate-x-0' : '-translate-x-full'
            }`
          : 'w-[296px] shrink-0 border-r border-slate-200 bg-slate-50 flex flex-col overflow-hidden'
      }
    >
      {isDrawer && (
        <div className="px-3.5 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-4 h-4 text-emerald-800 shrink-0" />
            <span className="text-xs font-semibold text-slate-900 truncate">
              Layer &amp; Wilayah
            </span>
          </div>
          <button
            id="close-mobile-drawer-btn"
            type="button"
            aria-label="Tutup panel layer dan wilayah"
            onClick={onCloseDrawer}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact 2-Tab Navigation */}
      <div
        role="tablist"
        aria-label="Navigasi Panel Kiri"
        className="p-2 border-b border-slate-200 bg-white grid grid-cols-2 gap-1"
      >
        <button
          id="tab-layers"
          type="button"
          role="tab"
          aria-selected={activeTab === 'layers'}
          aria-controls="panel-layers"
          onClick={() => setActiveTab('layers')}
          className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'layers'
              ? 'bg-emerald-900 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>Layer &amp; Legenda</span>
        </button>

        <button
          id="tab-leaderboard"
          type="button"
          role="tab"
          aria-selected={activeTab === 'leaderboard'}
          aria-controls="panel-leaderboard"
          onClick={() => setActiveTab('leaderboard')}
          className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'leaderboard'
              ? 'bg-emerald-900 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5 shrink-0" />
          <span>Peringkat Wilayah</span>
        </button>
      </div>

      {/* Tab 1: Layer Switcher + Opacity Sliders + Interactive Legend */}
      {activeTab === 'layers' ? (
        <div
          id="panel-layers"
          role="tabpanel"
          aria-labelledby="tab-layers"
          className="flex-1 overflow-y-auto p-3.5 space-y-4"
        >
          <section aria-labelledby="layer-switcher-heading" className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2
                id="layer-switcher-heading"
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Layer Peta
              </h2>
              <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                {activeLayerCount}/3 aktif
              </span>
            </div>

            {bothThematicVisible && highlightedClass === null && (
              <p className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] text-slate-600 leading-snug">
                Dua layer tematik aktif — geser opasitas AGBC untuk memadukan di atas Tutupan Lahan.
              </p>
            )}

            {/* Layer 1: Tutupan Lahan (MapBiomas) */}
            <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <MapIcon className="w-3.5 h-3.5 text-emerald-800 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 leading-tight">
                      Tutupan Lahan
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500 leading-snug">
                      {metadata?.land_cover_source ?? 'MapBiomas Indonesia'} · Dominan
                    </p>
                  </div>
                </div>

                <button
                  id="toggle-landcover-btn"
                  type="button"
                  role="switch"
                  aria-checked={layerState.landCover.visible}
                  aria-label="Toggle Tutupan Lahan layer"
                  onClick={() => onToggleLayer('landCover')}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                    layerState.landCover.visible
                      ? 'border-emerald-700/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/70'
                      : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200/70'
                  }`}
                >
                  {layerState.landCover.visible ? (
                    <>
                      <Eye className="w-3 h-3 text-emerald-700" />
                      <span>On</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3 text-slate-400" />
                      <span>Off</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <label htmlFor="opacity-landcover">Opasitas</label>
                  <span className="font-mono tabular-nums text-slate-700">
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

            {/* Layer 2: Densitas Karbon (AGBC tC/ha) */}
            <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <Sprout className="w-3.5 h-3.5 text-emerald-800 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 leading-tight">
                      Densitas Karbon (AGBC)
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500 leading-snug">
                      {metadata?.biomass_source ?? 'ESA CCI Biomass'} (tC/ha)
                    </p>
                  </div>
                </div>

                <button
                  id="toggle-agbc-btn"
                  type="button"
                  role="switch"
                  aria-checked={layerState.agbc.visible}
                  aria-label="Toggle Densitas Karbon AGBC layer"
                  onClick={() => onToggleLayer('agbc')}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                    layerState.agbc.visible
                      ? 'border-emerald-700/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/70'
                      : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200/70'
                  }`}
                >
                  {layerState.agbc.visible ? (
                    <>
                      <Eye className="w-3 h-3 text-emerald-700" />
                      <span>On</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3 text-slate-400" />
                      <span>Off</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <label htmlFor="opacity-agbc">Opasitas</label>
                  <span className="font-mono tabular-nums text-slate-700">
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

              {/* Compact Horizontal AGBC Color Ramp Legend */}
              <div className="pt-1 border-t border-slate-100 space-y-1">
                <div
                  aria-hidden="true"
                  className="h-2 w-full rounded-xs border border-slate-200/80"
                  style={{
                    background: `linear-gradient(to right, ${AGBC_COLOR_RAMP.join(', ')})`,
                  }}
                />
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                  <span>{formatDecimal(agbcRange.min)} tC/ha</span>
                  <span>{formatDecimal(agbcRange.max)} tC/ha</span>
                </div>
              </div>
            </div>

            {/* Layer 3: Batas Administrasi */}
            <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 w-3.5 h-3.5 rounded-[3px] border-2 border-slate-700 bg-transparent shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 leading-tight">
                      Batas Administrasi
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500 leading-snug">
                      Batas &amp; label ({regions.length} wilayah)
                    </p>
                  </div>
                </div>

                <button
                  id="toggle-admin-boundary-btn"
                  type="button"
                  role="switch"
                  aria-checked={layerState.adminBoundaries.visible}
                  aria-label="Toggle Batas Administrasi layer"
                  onClick={() => onToggleLayer('adminBoundaries')}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                    layerState.adminBoundaries.visible
                      ? 'border-emerald-700/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/70'
                      : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200/70'
                  }`}
                >
                  {layerState.adminBoundaries.visible ? (
                    <>
                      <Eye className="w-3 h-3 text-emerald-700" />
                      <span>On</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3 text-slate-400" />
                      <span>Off</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <label htmlFor="opacity-admin">Opasitas</label>
                  <span className="font-mono tabular-nums text-slate-700">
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

          {/* Interactive MapBiomas Land-Cover Legend */}
          <section aria-labelledby="legend-heading" className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h2
                id="legend-heading"
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Legenda Tutupan Lahan
              </h2>
              <span className="text-[10px] text-slate-400">Klik kelas</span>
            </div>

            {highlightedClass && (
              <div
                id="active-class-filter-pill"
                className="rounded-md border border-emerald-200 bg-emerald-50/80 px-2.5 py-2 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/15"
                    style={{ backgroundColor: highlightedClass.color_hex }}
                  />
                  <span className="text-[11px] font-semibold text-emerald-950 leading-tight">
                    Filter aktif: {highlightedClass.class_name}
                  </span>
                </div>
                <button
                  id="clear-class-filter-btn"
                  type="button"
                  onClick={onClearHighlightClass}
                  className="inline-flex items-center gap-1 rounded border border-emerald-700/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-100/70 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Hapus Filter Kelas</span>
                </button>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-2xs">
              {classes.map((cls) => {
                const isSelected = highlightedClassId === cls.class_id
                const isDimmed =
                  highlightedClassId !== null && !isSelected

                return (
                  <button
                    key={cls.class_id}
                    id={`legend-class-${cls.class_id}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onToggleHighlightClass(cls.class_id)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/90'
                        : 'hover:bg-slate-50'
                    } ${isDimmed ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 rounded-[3px] shrink-0 border border-black/15"
                        style={{ backgroundColor: cls.color_hex }}
                      />
                      <span
                        className={`text-xs truncate ${
                          isSelected
                            ? 'font-semibold text-emerald-950'
                            : 'font-medium text-slate-700'
                        }`}
                      >
                        {cls.class_name}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {cls.area_pct.toFixed(1)}%
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      ) : (
        /* Tab 2: Spatial Search & Regency Leaderboard */
        <div
          id="panel-leaderboard"
          role="tabpanel"
          aria-labelledby="tab-leaderboard"
          className="flex-1 overflow-y-auto p-3.5 space-y-3.5"
        >
          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="region-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kabupaten / kota…"
              aria-label="Cari kabupaten atau kota"
              className="w-full rounded-md border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sort Metric Selector */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Urutkan Berdasarkan
            </span>
            <div
              role="group"
              aria-label="Metrik Peringkat Wilayah"
              className="grid grid-cols-3 gap-1 rounded-md bg-slate-200/70 p-1"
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
                    className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white text-emerald-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {option.shortLabel}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Ranked Regency List */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5 text-[10px] text-slate-500">
              <span>
                {METRIC_OPTIONS.find((m) => m.id === leaderboardMetric)?.label}
              </span>
              <span className="font-mono tabular-nums">
                {rankedRegions.length} wilayah
              </span>
            </div>

            {rankedRegions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                Tidak ada wilayah yang cocok dengan &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              <div className="space-y-1.5">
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
                      className={`w-full rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-emerald-700 bg-emerald-50/75'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`font-mono text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded shrink-0 ${
                              index === 0
                                ? 'bg-emerald-900 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            #{index + 1}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {region.name}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-emerald-900 tabular-nums shrink-0">
                          {formatMetricValue(value, leaderboardMetric)}
                        </span>
                      </div>

                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isSelected ? 'bg-emerald-800' : 'bg-emerald-600/80'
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
        </div>
      )}

      {/* Compact Technical Provenance Footer */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-2.5 text-[11px] text-slate-500 space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Basemap</span>
          <span className="font-medium text-slate-700">OpenFreeMap Positron</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">IPCC Factors</span>
          <span className="font-mono text-[10px] text-slate-700 tabular-nums">
            CF {metadata?.carbon_fraction ?? 0.47} · CO₂e {metadata?.co2e_factor ?? 3.6667}
          </span>
        </div>
      </div>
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
        className="absolute inset-0 bg-slate-900/40"
        onClick={onCloseDrawer}
      />
      {sidebarContent}
    </div>
  )
}
