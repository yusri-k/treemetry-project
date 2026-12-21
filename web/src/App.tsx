import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Header } from './components/Header'
import { LeftSidebar } from './components/LeftSidebar'
import { MapCanvas } from './components/MapCanvas'
import { RightDashboard } from './components/RightDashboard'
import { DEFAULT_REGION_ID, getRegionConfig } from './config/regions'
import type {
  AdminBoundaryFeatureCollection,
  RegionStats,
  TreemetryStatsDataset,
} from './types/treemetry'

export default function App() {
  const regionConfig = getRegionConfig(DEFAULT_REGION_ID)

  const [dataset, setDataset] = useState<TreemetryStatsDataset | null>(null)
  const [adminGeoJson, setAdminGeoJson] = useState<AdminBoundaryFeatureCollection | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null)
  const [adminLayerVisible, setAdminLayerVisible] = useState(true)
  const [resetViewCounter, setResetViewCounter] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadRegionData() {
      try {
        setIsLoading(true)
        setError(null)

        const [statsRes, geoRes] = await Promise.all([
          fetch(regionConfig.dataPaths.stats, { signal: controller.signal }),
          fetch(regionConfig.dataPaths.adminBoundaries, { signal: controller.signal }),
        ])

        if (!statsRes.ok) {
          throw new Error(`Failed to load stats data (HTTP ${statsRes.status})`)
        }
        if (!geoRes.ok) {
          throw new Error(`Failed to load boundary GeoJSON (HTTP ${geoRes.status})`)
        }

        const [statsJson, geoJson] = (await Promise.all([
          statsRes.json(),
          geoRes.json(),
        ])) as [TreemetryStatsDataset, AdminBoundaryFeatureCollection]

        setDataset(statsJson)
        setAdminGeoJson(geoJson)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Unable to load geospatial datasets.')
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

  const handleToggleAdminLayer = useCallback(() => {
    setAdminLayerVisible((prev) => !prev)
  }, [])

  const handleResetToProvince = useCallback(() => {
    setSelectedRegionId(null)
    setResetViewCounter((count) => count + 1)
  }, [])

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900">
      <Header
        regionName={regionConfig.shortName}
        epochYear={dataset?.metadata.epoch_year}
        isMock={dataset?.metadata.is_mock ?? true}
      />

      {error ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md rounded-lg border border-red-200 bg-white p-5 shadow-xs flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Gagal Memuat Data Wilayah
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{error}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <LeftSidebar
            adminLayerVisible={adminLayerVisible}
            onToggleAdminLayer={handleToggleAdminLayer}
            regionCount={dataset?.regions.length ?? 0}
            metadata={dataset?.metadata}
          />

          <MapCanvas
            regionConfig={regionConfig}
            adminGeoJson={adminGeoJson}
            regionsById={regionsById}
            selectedRegionId={selectedRegionId}
            adminLayerVisible={adminLayerVisible}
            resetViewCounter={resetViewCounter}
            onSelectRegion={setSelectedRegionId}
          />

          {isLoading || !dataset || !activeStats ? (
            <aside className="w-[348px] shrink-0 border-l border-slate-200 bg-white flex items-center justify-center">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                <span>Memuat statistik wilayah…</span>
              </div>
            </aside>
          ) : (
            <RightDashboard
              activeStats={activeStats}
              provinceSummary={dataset.province_summary}
              metadata={dataset.metadata}
              isRegionSelected={selectedRegionId !== null}
              onResetToProvince={handleResetToProvince}
            />
          )}
        </div>
      )}
    </div>
  )
}
