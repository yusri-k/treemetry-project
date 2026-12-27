import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Header } from './components/Header'
import { LeftSidebar } from './components/LeftSidebar'
import { MapCanvas } from './components/MapCanvas'
import { MethodologyModal } from './components/MethodologyModal'
import { RightDashboard } from './components/RightDashboard'
import { DEFAULT_REGION_ID, getRegionConfig } from './config/regions'
import type {
  AdminBoundaryFeatureCollection,
  MapLayerState,
  RegionStats,
  TreemetryStatsDataset,
} from './types/treemetry'
import { downloadRegionCsv } from './utils/csvExport'
import { getAgbcMinMax, getClassShareMax } from './utils/geospatial'
import { hydrateUrlState, parseUrlState, syncUrlState } from './utils/urlState'
import { useMediaQuery } from './utils/useMediaQuery'

const INITIAL_LAYER_STATE: MapLayerState = {
  landCover: { visible: false, opacity: 0.75 },
  agbc: { visible: true, opacity: 0.78 },
  adminBoundaries: { visible: true, opacity: 0.9 },
}

export default function App() {
  const regionConfig = getRegionConfig(DEFAULT_REGION_ID)
  const isDesktop = useMediaQuery('(min-width: 1024px)')

  const [dataset, setDataset] = useState<TreemetryStatsDataset | null>(null)
  const [adminGeoJson, setAdminGeoJson] =
    useState<AdminBoundaryFeatureCollection | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isUrlHydrated, setIsUrlHydrated] = useState(false)

  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null)
  const [highlightedClassId, setHighlightedClassId] = useState<number | null>(
    null,
  )
  const [layerState, setLayerState] =
    useState<MapLayerState>(INITIAL_LAYER_STATE)
  const [cameraFocusRequest, setCameraFocusRequest] = useState<{
    regionId: string
    nonce: number
  } | null>(null)
  const [resetViewCounter, setResetViewCounter] = useState(0)
  const [isMethodologyOpen, setIsMethodologyOpen] = useState(false)
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false)
  const [isBottomSheetExpanded, setIsBottomSheetExpanded] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const initialParsedUrl = parseUrlState(window.location.search)

    async function loadRegionData() {
      try {
        setIsLoading(true)
        setError(null)

        const [statsRes, geoRes] = await Promise.all([
          fetch(regionConfig.dataPaths.stats, { signal: controller.signal }),
          fetch(regionConfig.dataPaths.adminBoundaries, {
            signal: controller.signal,
          }),
        ])

        if (!statsRes.ok) {
          throw new Error(`Failed to load stats data (HTTP ${statsRes.status})`)
        }
        if (!geoRes.ok) {
          throw new Error(
            `Failed to load boundary GeoJSON (HTTP ${geoRes.status})`,
          )
        }

        const [statsJson, geoJson] = (await Promise.all([
          statsRes.json(),
          geoRes.json(),
        ])) as [TreemetryStatsDataset, AdminBoundaryFeatureCollection]

        const hydrated = hydrateUrlState(initialParsedUrl, statsJson)

        setDataset(statsJson)
        setAdminGeoJson(geoJson)
        setSelectedRegionId(hydrated.regionId)
        setHighlightedClassId(hydrated.classId)

        if (hydrated.layers) {
          const hydratedLayers = hydrated.layers
          setLayerState((prev) => ({
            landCover: { ...prev.landCover, visible: hydratedLayers.landCover },
            agbc: { ...prev.agbc, visible: hydratedLayers.agbc },
            adminBoundaries: {
              ...prev.adminBoundaries,
              visible: hydratedLayers.adminBoundaries,
            },
          }))
        }

        if (hydrated.regionId) {
          const targetRegionId = hydrated.regionId
          setCameraFocusRequest((prev) => ({
            regionId: targetRegionId,
            nonce: (prev?.nonce ?? 0) + 1,
          }))
        }

        setIsUrlHydrated(true)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load geospatial datasets.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadRegionData()

    return () => controller.abort()
  }, [regionConfig.dataPaths.stats, regionConfig.dataPaths.adminBoundaries])

  // Keep browser URL in sync via replaceState once initial URL parameters are hydrated
  useEffect(() => {
    if (!isUrlHydrated) return
    syncUrlState({
      selectedRegionId,
      highlightedClassId,
      layerState,
    })
  }, [isUrlHydrated, selectedRegionId, highlightedClassId, layerState])

  const regionsById = useMemo(() => {
    const map = new Map<string, RegionStats>()
    if (dataset) {
      for (const region of dataset.regions) {
        map.set(region.id, region)
      }
    }
    return map
  }, [dataset])

  const activeStats = useMemo(() => {
    if (!dataset) return null
    if (selectedRegionId) {
      return regionsById.get(selectedRegionId) ?? dataset.province_summary
    }
    return dataset.province_summary
  }, [dataset, selectedRegionId, regionsById])

  const agbcRange = useMemo(
    () => getAgbcMinMax(dataset?.regions ?? []),
    [dataset],
  )

  const highlightedClass = useMemo(() => {
    if (!dataset || highlightedClassId === null) return null
    return (
      dataset.province_summary.classes.find(
        (c) => c.class_id === highlightedClassId,
      ) ?? null
    )
  }, [dataset, highlightedClassId])

  const highlightedClassMaxPct = useMemo(() => {
    if (!dataset || highlightedClassId === null) return 100
    return getClassShareMax(dataset.regions, highlightedClassId)
  }, [dataset, highlightedClassId])

  const handleToggleLayer = useCallback((key: keyof MapLayerState) => {
    setLayerState((prev) => ({
      ...prev,
      [key]: { ...prev[key], visible: !prev[key].visible },
    }))
  }, [])

  const handleChangeLayerOpacity = useCallback(
    (key: keyof MapLayerState, opacity: number) => {
      const clamped = Math.min(1, Math.max(0, opacity))
      setLayerState((prev) => ({
        ...prev,
        [key]: { ...prev[key], opacity: clamped },
      }))
    },
    [],
  )

  const handleToggleHighlightClass = useCallback((classId: number) => {
    setHighlightedClassId((prev) => (prev === classId ? null : classId))
  }, [])

  const handleClearHighlightClass = useCallback(() => {
    setHighlightedClassId(null)
  }, [])

  const handleSelectRegionFromLeaderboard = useCallback(
    (regionId: string) => {
      setSelectedRegionId(regionId)
      setCameraFocusRequest((prev) => ({
        regionId,
        nonce: (prev?.nonce ?? 0) + 1,
      }))
      if (!isDesktop) {
        setIsMobileDrawerOpen(false)
        setIsBottomSheetExpanded(false)
      }
    },
    [isDesktop],
  )

  const handleResetToProvince = useCallback(() => {
    setSelectedRegionId(null)
    setResetViewCounter((count) => count + 1)
  }, [])

  const handleExportCsv = useCallback(() => {
    if (!activeStats || !dataset) return
    downloadRegionCsv(activeStats, dataset.metadata, regionConfig.id)
  }, [activeStats, dataset, regionConfig.id])

  const handleOpenMethodology = useCallback(() => {
    setIsMethodologyOpen(true)
  }, [])

  const handleCloseMethodology = useCallback(() => {
    setIsMethodologyOpen(false)
  }, [])

  const handleOpenMobileDrawer = useCallback(() => {
    setIsBottomSheetExpanded(false)
    setIsMobileDrawerOpen(true)
  }, [])

  const handleCloseMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen(false)
  }, [])

  const handleToggleBottomSheet = useCallback(() => {
    setIsBottomSheetExpanded((prev) => !prev)
  }, [])

  const handleCollapseBottomSheet = useCallback(() => {
    setIsBottomSheetExpanded(false)
  }, [])

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900">
      <Header
        regionName={regionConfig.shortName}
        epochYear={dataset?.metadata.epoch_year}
        isMock={dataset?.metadata.is_mock ?? true}
        onOpenMethodology={handleOpenMethodology}
      />

      {error ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md rounded-lg border border-red-200 bg-white p-5 shadow-xs flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Gagal Memuat Data Wilayah
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {error}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative flex-1 min-h-0 flex overflow-hidden">
          <LeftSidebar
            layerState={layerState}
            onToggleLayer={handleToggleLayer}
            onChangeLayerOpacity={handleChangeLayerOpacity}
            classes={dataset?.province_summary.classes ?? []}
            highlightedClassId={highlightedClassId}
            onToggleHighlightClass={handleToggleHighlightClass}
            onClearHighlightClass={handleClearHighlightClass}
            agbcRange={agbcRange}
            regions={dataset?.regions ?? []}
            selectedRegionId={selectedRegionId}
            onSelectRegionFromLeaderboard={handleSelectRegionFromLeaderboard}
            metadata={dataset?.metadata}
            isDrawer={!isDesktop}
            isOpen={isDesktop || isMobileDrawerOpen}
            onCloseDrawer={handleCloseMobileDrawer}
          />

          <MapCanvas
            regionConfig={regionConfig}
            adminGeoJson={adminGeoJson}
            regionsById={regionsById}
            selectedRegionId={selectedRegionId}
            layerState={layerState}
            agbcRange={agbcRange}
            highlightedClass={highlightedClass}
            highlightedClassMaxPct={highlightedClassMaxPct}
            cameraFocusRequest={cameraFocusRequest}
            resetViewCounter={resetViewCounter}
            isMobileViewport={!isDesktop}
            onSelectRegion={setSelectedRegionId}
            onClearHighlightClass={handleClearHighlightClass}
            onOpenMobileDrawer={handleOpenMobileDrawer}
          />

          {isLoading || !dataset || !activeStats ? (
            isDesktop ? (
              <aside className="w-[388px] shrink-0 border-l border-slate-200 bg-white flex items-center justify-center">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                  <span>Memuat statistik wilayah…</span>
                </div>
              </aside>
            ) : (
              <aside className="fixed inset-x-0 bottom-0 z-30 h-[76px] border-t border-slate-200 bg-white rounded-t-2xl shadow-[0_-6px_24px_rgba(15,23,42,0.12)] flex items-center justify-center">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                  <span>Memuat statistik wilayah…</span>
                </div>
              </aside>
            )
          ) : (
            <RightDashboard
              activeStats={activeStats}
              provinceSummary={dataset.province_summary}
              metadata={dataset.metadata}
              isRegionSelected={selectedRegionId !== null}
              highlightedClassId={highlightedClassId}
              onToggleHighlightClass={handleToggleHighlightClass}
              onClearHighlightClass={handleClearHighlightClass}
              onResetToProvince={handleResetToProvince}
              onExportCsv={handleExportCsv}
              onOpenMethodology={handleOpenMethodology}
              isBottomSheet={!isDesktop}
              isExpanded={isDesktop || isBottomSheetExpanded}
              onToggleExpanded={handleToggleBottomSheet}
              onCollapse={handleCollapseBottomSheet}
            />
          )}
        </div>
      )}

      <MethodologyModal
        isOpen={isMethodologyOpen}
        metadata={dataset?.metadata ?? null}
        onClose={handleCloseMethodology}
      />
    </div>
  )
}
