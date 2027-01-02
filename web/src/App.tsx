import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Header } from './components/Header'
import { LeftSidebar } from './components/LeftSidebar'
import { MapCanvas, type CameraFocusRequest } from './components/MapCanvas'
import { RightDashboard } from './components/RightDashboard'

const MethodologyModal = lazy(() =>
  import('./components/MethodologyModal').then((mod) => ({
    default: mod.MethodologyModal,
  })),
)
import { DEFAULT_REGION_ID, getRegionConfig } from './config/regions'
import type {
  AdminBoundaryFeatureCollection,
  DashboardTab,
  MapLayerState,
  RegionStats,
  TreemetryStatsDataset,
} from './types/treemetry'
import { pickDefaultComparePair } from './utils/comparison'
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

  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('summary')
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null)
  const [compareRegionAId, setCompareRegionAId] = useState<string | null>(null)
  const [compareRegionBId, setCompareRegionBId] = useState<string | null>(null)
  const [highlightedClassId, setHighlightedClassId] = useState<number | null>(
    null,
  )
  const [layerState, setLayerState] =
    useState<MapLayerState>(INITIAL_LAYER_STATE)
  const [cameraFocusRequest, setCameraFocusRequest] =
    useState<CameraFocusRequest | null>(null)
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
        setDashboardTab(hydrated.tab)
        if (hydrated.compareAId) {
          setCompareRegionAId(hydrated.compareAId)
        }
        if (hydrated.compareBId) {
          setCompareRegionBId(hydrated.compareBId)
        }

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

        if (
          hydrated.tab === 'compare' &&
          hydrated.compareAId &&
          hydrated.compareBId
        ) {
          const targetCompareIds = [hydrated.compareAId, hydrated.compareBId]
          setCameraFocusRequest((prev) => ({
            regionIds: targetCompareIds,
            nonce: (prev?.nonce ?? 0) + 1,
          }))
        } else if (hydrated.regionId) {
          const targetRegionId = hydrated.regionId
          setCameraFocusRequest((prev) => ({
            regionIds: [targetRegionId],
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

  const defaultComparePair = useMemo(
    () => pickDefaultComparePair(dataset?.regions ?? [], selectedRegionId),
    [dataset, selectedRegionId],
  )

  const effectiveCompareAId = useMemo(() => {
    if (compareRegionAId && regionsById.has(compareRegionAId)) {
      return compareRegionAId
    }
    return defaultComparePair?.regionAId ?? null
  }, [compareRegionAId, regionsById, defaultComparePair])

  const effectiveCompareBId = useMemo(() => {
    if (
      compareRegionBId &&
      regionsById.has(compareRegionBId) &&
      compareRegionBId !== effectiveCompareAId
    ) {
      return compareRegionBId
    }
    if (
      defaultComparePair &&
      defaultComparePair.regionBId !== effectiveCompareAId
    ) {
      return defaultComparePair.regionBId
    }
    const fallback = dataset?.regions.find(
      (r) => r.id !== effectiveCompareAId,
    )
    return fallback?.id ?? null
  }, [compareRegionBId, regionsById, effectiveCompareAId, defaultComparePair, dataset])

  // Keep browser URL in sync via replaceState once initial URL parameters are hydrated
  useEffect(() => {
    if (!isUrlHydrated) return
    syncUrlState({
      selectedRegionId,
      highlightedClassId,
      layerState,
      dashboardTab,
      compareRegionAId: effectiveCompareAId,
      compareRegionBId: effectiveCompareBId,
    })
  }, [
    isUrlHydrated,
    selectedRegionId,
    highlightedClassId,
    layerState,
    dashboardTab,
    effectiveCompareAId,
    effectiveCompareBId,
  ])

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

  const handleChangeDashboardTab = useCallback(
    (nextTab: DashboardTab) => {
      if (nextTab === 'compare' && dataset) {
        const pair = pickDefaultComparePair(dataset.regions, selectedRegionId)
        if (pair) {
          if (selectedRegionId && regionsById.has(selectedRegionId)) {
            setCompareRegionAId(selectedRegionId)
            setCompareRegionBId((prevB) =>
              prevB && prevB !== selectedRegionId && regionsById.has(prevB)
                ? prevB
                : pair.regionBId,
            )
          } else {
            setCompareRegionAId((prevA) =>
              prevA && regionsById.has(prevA) ? prevA : pair.regionAId,
            )
            setCompareRegionBId((prevB) =>
              prevB && regionsById.has(prevB) ? prevB : pair.regionBId,
            )
          }
        }
      }
      setDashboardTab(nextTab)
    },
    [dataset, selectedRegionId, regionsById],
  )

  const handleChangeCompareRegionA = useCallback(
    (nextA: string) => {
      if (nextA === effectiveCompareBId) return
      setCompareRegionAId(nextA)
    },
    [effectiveCompareBId],
  )

  const handleChangeCompareRegionB = useCallback(
    (nextB: string) => {
      if (nextB === effectiveCompareAId) return
      setCompareRegionBId(nextB)
    },
    [effectiveCompareAId],
  )

  const handleSwapCompareRegions = useCallback(() => {
    if (!effectiveCompareAId || !effectiveCompareBId) return
    setCompareRegionAId(effectiveCompareBId)
    setCompareRegionBId(effectiveCompareAId)
  }, [effectiveCompareAId, effectiveCompareBId])

  const handleFocusCompareBoth = useCallback(() => {
    if (!effectiveCompareAId || !effectiveCompareBId) return
    setCameraFocusRequest((prev) => ({
      regionIds: [effectiveCompareAId, effectiveCompareBId],
      nonce: (prev?.nonce ?? 0) + 1,
    }))
    if (!isDesktop) {
      setIsBottomSheetExpanded(false)
    }
  }, [effectiveCompareAId, effectiveCompareBId, isDesktop])

  const handleMapSelectRegion = useCallback(
    (regionId: string | null) => {
      if (dashboardTab === 'compare') {
        if (!regionId) return
        if (regionId === effectiveCompareBId && effectiveCompareAId) {
          setCompareRegionAId(effectiveCompareBId)
          setCompareRegionBId(effectiveCompareAId)
          return
        }
        setCompareRegionAId(regionId)
        return
      }
      setSelectedRegionId(regionId)
    },
    [dashboardTab, effectiveCompareAId, effectiveCompareBId],
  )

  const handleSelectRegionFromLeaderboard = useCallback(
    (regionId: string) => {
      setSelectedRegionId(regionId)
      if (dashboardTab === 'compare') {
        if (regionId === effectiveCompareBId && effectiveCompareAId) {
          setCompareRegionAId(effectiveCompareBId)
          setCompareRegionBId(effectiveCompareAId)
        } else {
          setCompareRegionAId(regionId)
        }
      }
      setCameraFocusRequest((prev) => ({
        regionIds: [regionId],
        nonce: (prev?.nonce ?? 0) + 1,
      }))
      if (!isDesktop) {
        setIsMobileDrawerOpen(false)
        setIsBottomSheetExpanded(false)
      }
    },
    [isDesktop, dashboardTab, effectiveCompareAId, effectiveCompareBId],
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
            landCoverClasses={dataset?.province_summary.classes ?? []}
            selectedRegionId={selectedRegionId}
            compareRegionAId={
              dashboardTab === 'compare' ? effectiveCompareAId : null
            }
            compareRegionBId={
              dashboardTab === 'compare' ? effectiveCompareBId : null
            }
            layerState={layerState}
            agbcRange={agbcRange}
            highlightedClass={highlightedClass}
            highlightedClassMaxPct={highlightedClassMaxPct}
            cameraFocusRequest={cameraFocusRequest}
            resetViewCounter={resetViewCounter}
            isMobileViewport={!isDesktop}
            onSelectRegion={handleMapSelectRegion}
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
              activeTab={dashboardTab}
              onChangeTab={handleChangeDashboardTab}
              activeStats={activeStats}
              provinceSummary={dataset.province_summary}
              regions={dataset.regions}
              metadata={dataset.metadata}
              isRegionSelected={selectedRegionId !== null}
              highlightedClassId={highlightedClassId}
              compareRegionAId={effectiveCompareAId}
              compareRegionBId={effectiveCompareBId}
              onChangeCompareRegionA={handleChangeCompareRegionA}
              onChangeCompareRegionB={handleChangeCompareRegionB}
              onSwapCompareRegions={handleSwapCompareRegions}
              onFocusCompareBoth={handleFocusCompareBoth}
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

      {isMethodologyOpen && (
        <Suspense fallback={null}>
          <MethodologyModal
            isOpen={isMethodologyOpen}
            metadata={dataset?.metadata ?? null}
            onClose={handleCloseMethodology}
          />
        </Suspense>
      )}
    </div>
  )
}
