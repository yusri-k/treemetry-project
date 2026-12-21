import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { GeoJSONSource, MapLayerMouseEvent, MapMouseEvent } from 'maplibre-gl'
import type {
  AdminBoundaryFeatureCollection,
  RegionConfig,
  RegionStats,
} from '../types/treemetry'
import { formatDecimal } from '../utils/format'

setWorkerUrl(maplibreWorkerUrl)

const ADMIN_SOURCE_ID = 'treemetry-admin-boundaries'
const ADMIN_FILL_LAYER_ID = 'treemetry-admin-fill'
const ADMIN_BORDER_LAYER_ID = 'treemetry-admin-border'
const ADMIN_SELECTED_BORDER_LAYER_ID = 'treemetry-admin-selected-border'

// Free, zero-API-key Positron vector basemap (CARTO raster tiles now require an API key)
const POSITRON_BASEMAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'

interface MapCanvasProps {
  regionConfig: RegionConfig
  adminGeoJson: AdminBoundaryFeatureCollection | null
  regionsById: ReadonlyMap<string, RegionStats>
  selectedRegionId: string | null
  adminLayerVisible: boolean
  resetViewCounter: number
  onSelectRegion: (regionId: string | null) => void
}

export function MapCanvas({
  regionConfig,
  adminGeoJson,
  regionsById,
  selectedRegionId,
  adminLayerVisible,
  resetViewCounter,
  onSelectRegion,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const hoveredIdRef = useRef<string | null>(null)
  const selectedIdRef = useRef<string | null>(null)
  const onSelectRegionRef = useRef(onSelectRegion)
  const adminVisibleRef = useRef(adminLayerVisible)

  const [isMapLoaded, setIsMapLoaded] = useState(false)
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null)

  useEffect(() => {
    onSelectRegionRef.current = onSelectRegion
    adminVisibleRef.current = adminLayerVisible
  }, [onSelectRegion, adminLayerVisible])

  const hoveredStats = useMemo(
    () => (adminLayerVisible && hoveredRegionId ? regionsById.get(hoveredRegionId) ?? null : null),
    [adminLayerVisible, hoveredRegionId, regionsById],
  )

  // Initialize MapLibre GL map once per region config
  useEffect(() => {
    if (!containerRef.current) return

    const map = new MapLibreMap({
      container: containerRef.current,
      style: POSITRON_BASEMAP_STYLE,
      center: regionConfig.center,
      zoom: regionConfig.zoom,
      minZoom: 4,
      maxZoom: 14,
      attributionControl: { compact: true },
    })

    map.addControl(
      new NavigationControl({ showCompass: true, visualizePitch: false }),
      'top-right',
    )
    map.addControl(
      new ScaleControl({ maxWidth: 110, unit: 'metric' }),
      'bottom-left',
    )

    map.on('load', () => {
      setIsMapLoaded(true)
    })

    mapRef.current = map

    return () => {
      setIsMapLoaded(false)
      hoveredIdRef.current = null
      selectedIdRef.current = null
      map.remove()
      mapRef.current = null
    }
  }, [regionConfig.id, regionConfig.center, regionConfig.zoom])

  // Attach GeoJSON source, styled layers, and pointer interactions once map & data are ready
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapLoaded || !adminGeoJson) return

    const geoJsonData = adminGeoJson as unknown as Parameters<GeoJSONSource['setData']>[0]
    const existingSource = map.getSource(ADMIN_SOURCE_ID) as GeoJSONSource | undefined
    if (existingSource) {
      existingSource.setData(geoJsonData)
      return
    }

    map.addSource(ADMIN_SOURCE_ID, {
      type: 'geojson',
      data: geoJsonData,
      promoteId: 'id',
    })

    const initialVisibility = adminVisibleRef.current ? 'visible' : 'none'

    map.addLayer({
      id: ADMIN_FILL_LAYER_ID,
      type: 'fill',
      source: ADMIN_SOURCE_ID,
      layout: {
        visibility: initialVisibility,
      },
      paint: {
        'fill-color': [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          '#065F46',
          ['boolean', ['feature-state', 'hover'], false],
          '#0D9488',
          '#0F766E',
        ],
        'fill-opacity': [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          0.32,
          ['boolean', ['feature-state', 'hover'], false],
          0.2,
          0.08,
        ],
      },
    })

    map.addLayer({
      id: ADMIN_BORDER_LAYER_ID,
      type: 'line',
      source: ADMIN_SOURCE_ID,
      layout: {
        visibility: initialVisibility,
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          '#065F46',
          '#475569',
        ],
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          2,
          1.15,
        ],
        'line-opacity': 0.9,
      },
    })

    map.addLayer({
      id: ADMIN_SELECTED_BORDER_LAYER_ID,
      type: 'line',
      source: ADMIN_SOURCE_ID,
      layout: {
        visibility: initialVisibility,
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': '#064E3B',
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          3,
          0,
        ],
        'line-opacity': [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          1,
          0,
        ],
      },
    })

    const handleMouseMove = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0]
      const featureId = typeof feature?.properties?.id === 'string'
        ? feature.properties.id
        : null

      if (!featureId) return

      map.getCanvas().style.cursor = 'pointer'

      if (hoveredIdRef.current && hoveredIdRef.current !== featureId) {
        map.setFeatureState(
          { source: ADMIN_SOURCE_ID, id: hoveredIdRef.current },
          { hover: false },
        )
      }

      hoveredIdRef.current = featureId
      map.setFeatureState({ source: ADMIN_SOURCE_ID, id: featureId }, { hover: true })
      setHoveredRegionId(featureId)
    }

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = ''
      if (hoveredIdRef.current) {
        map.setFeatureState(
          { source: ADMIN_SOURCE_ID, id: hoveredIdRef.current },
          { hover: false },
        )
        hoveredIdRef.current = null
      }
      setHoveredRegionId(null)
    }

    const handlePolygonClick = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0]
      const featureId = typeof feature?.properties?.id === 'string'
        ? feature.properties.id
        : null

      if (featureId) {
        onSelectRegionRef.current(featureId)
      }
    }

    const handleMapClick = (event: MapMouseEvent) => {
      if (!adminVisibleRef.current || !map.getLayer(ADMIN_FILL_LAYER_ID)) return
      const hits = map.queryRenderedFeatures(event.point, {
        layers: [ADMIN_FILL_LAYER_ID],
      })
      if (hits.length === 0) {
        onSelectRegionRef.current(null)
      }
    }

    map.on('mousemove', ADMIN_FILL_LAYER_ID, handleMouseMove)
    map.on('mouseleave', ADMIN_FILL_LAYER_ID, handleMouseLeave)
    map.on('click', ADMIN_FILL_LAYER_ID, handlePolygonClick)
    map.on('click', handleMapClick)

    return () => {
      map.off('mousemove', ADMIN_FILL_LAYER_ID, handleMouseMove)
      map.off('mouseleave', ADMIN_FILL_LAYER_ID, handleMouseLeave)
      map.off('click', ADMIN_FILL_LAYER_ID, handlePolygonClick)
      map.off('click', handleMapClick)
    }
  }, [isMapLoaded, adminGeoJson])

  // Sync selected polygon feature state
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapLoaded || !map.getSource(ADMIN_SOURCE_ID)) return

    if (selectedIdRef.current) {
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: selectedIdRef.current },
        { selected: false },
      )
    }

    if (selectedRegionId) {
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: selectedRegionId },
        { selected: true },
      )
    }

    selectedIdRef.current = selectedRegionId
  }, [isMapLoaded, selectedRegionId, adminGeoJson])

  // Sync Admin Boundary layer visibility
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapLoaded) return

    const visibility = adminLayerVisible ? 'visible' : 'none'
    for (const layerId of [
      ADMIN_FILL_LAYER_ID,
      ADMIN_BORDER_LAYER_ID,
      ADMIN_SELECTED_BORDER_LAYER_ID,
    ]) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibility)
      }
    }

    if (!adminLayerVisible) {
      map.getCanvas().style.cursor = ''
      if (hoveredIdRef.current && map.getSource(ADMIN_SOURCE_ID)) {
        map.setFeatureState(
          { source: ADMIN_SOURCE_ID, id: hoveredIdRef.current },
          { hover: false },
        )
        hoveredIdRef.current = null
      }
    }
  }, [isMapLoaded, adminLayerVisible, adminGeoJson])

  // Smoothly return viewport to province overview when reset is clicked
  useEffect(() => {
    if (resetViewCounter === 0) return
    const map = mapRef.current
    if (!map || !isMapLoaded) return

    map.flyTo({
      center: regionConfig.center,
      zoom: regionConfig.zoom,
      duration: 600,
      essential: true,
    })
  }, [resetViewCounter, isMapLoaded, regionConfig.center, regionConfig.zoom])

  return (
    <main
      id="map-viewport"
      aria-label="Peta Interaktif Kalimantan Tengah"
      className="relative flex-1 min-w-0 h-full bg-slate-100"
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Lightweight cartographic hover readout */}
      {adminLayerVisible && hoveredStats && (
        <div
          id="map-hover-readout"
          aria-live="polite"
          className="pointer-events-none absolute top-3 left-3 z-10 rounded-md border border-slate-300/90 bg-white/95 px-3 py-2 shadow-sm"
        >
          <p className="text-xs font-semibold text-slate-900 leading-tight">
            {hoveredStats.name}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-emerald-800 tabular-nums">
            {formatDecimal(hoveredStats.mean_agbc_tc_ha)} tC/ha · Klik untuk detail
          </p>
        </div>
      )}

      {/* Subtle hint when Admin Boundary layer is hidden */}
      {!adminLayerVisible && (
        <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-md border border-slate-300 bg-white/95 px-3 py-1.5 text-[11px] text-slate-600 shadow-xs">
          Layer Batas Administrasi disembunyikan. Aktifkan di panel kiri untuk memilih wilayah.
        </div>
      )}
    </main>
  )
}
