import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addProtocol,
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type {
  ExpressionSpecification,
  GeoJSONSource,
  MapLayerMouseEvent,
  MapMouseEvent,
} from 'maplibre-gl'
import { Crosshair, Layers, Loader2, X } from 'lucide-react'
import type {
  AdminBoundaryFeatureCollection,
  LandCoverClassStats,
  MapLayerState,
  RegionConfig,
  RegionStats,
} from '../types/treemetry'
import {
  buildCogTileTemplate,
  COG_TILE_SIZE,
  ensureCogProtocolRegistered,
  resolveLandCoverClassMeta,
  sampleCogPixelAtLngLat,
  updateCogLandCoverPalette,
} from '../utils/cogLayer'
import { COMPARE_COLOR_A, COMPARE_COLOR_B } from '../utils/comparison'
import { formatDecimal, formatInteger } from '../utils/format'
import {
  AGBC_COLOR_RAMP,
  buildAdminLabelPoints,
  computeCombinedBounds,
  enrichAdminGeoJson,
  getDominantClass,
  mixHexWithWhite,
} from '../utils/geospatial'

setWorkerUrl(maplibreWorkerUrl)

const ADMIN_SOURCE_ID = 'treemetry-admin-boundaries'
const ADMIN_LABELS_SOURCE_ID = 'treemetry-admin-labels'
const LANDCOVER_COG_SOURCE_ID = 'treemetry-landcover-cog-source'
const AGBC_COG_SOURCE_ID = 'treemetry-agbc-cog-source'
const INSPECT_POINT_SOURCE_ID = 'treemetry-inspect-point'

const INTERACTION_FILL_LAYER_ID = 'treemetry-interaction-fill'
const LANDCOVER_FILL_LAYER_ID = 'treemetry-landcover-fill'
const LANDCOVER_COG_LAYER_ID = 'treemetry-landcover-cog'
const AGBC_FILL_LAYER_ID = 'treemetry-agbc-fill'
const AGBC_COG_LAYER_ID = 'treemetry-agbc-cog'
const CLASS_FOCUS_FILL_LAYER_ID = 'treemetry-class-focus-fill'
const HOVER_FILL_LAYER_ID = 'treemetry-hover-fill'
const COMPARE_B_FILL_LAYER_ID = 'treemetry-admin-compare-b-fill'
const ADMIN_BORDER_LAYER_ID = 'treemetry-admin-border'
const ADMIN_SELECTED_BORDER_LAYER_ID = 'treemetry-admin-selected-border'
const COMPARE_B_BORDER_LAYER_ID = 'treemetry-admin-compare-b-border'
const ADMIN_LABEL_LAYER_ID = 'treemetry-admin-label'
const INSPECT_POINT_LAYER_ID = 'treemetry-inspect-point-circle'

const CO2E_FACTOR = 44 / 12

// Free, zero-API-key Positron vector basemap (CARTO raster tiles now require an API key)
const POSITRON_BASEMAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'

interface PixelInspectResult {
  lng: number
  lat: number
  regionName: string | null
  loading: boolean
  source: 'cog' | 'polygon'
  landCoverClass: {
    class_id: number
    class_name: string
    color_hex: string
  } | null
  agbcTcHa: number | null
  error: string | null
}

export interface CameraFocusRequest {
  regionIds: string[]
  nonce: number
}

interface MapCanvasProps {
  regionConfig: RegionConfig
  adminGeoJson: AdminBoundaryFeatureCollection | null
  regionsById: ReadonlyMap<string, RegionStats>
  landCoverClasses: LandCoverClassStats[]
  selectedRegionId: string | null
  compareRegionAId: string | null
  compareRegionBId: string | null
  layerState: MapLayerState
  agbcRange: { min: number; max: number }
  highlightedClass: LandCoverClassStats | null
  highlightedClassMaxPct: number
  cameraFocusRequest: CameraFocusRequest | null
  resetViewCounter: number
  isMobileViewport: boolean
  onSelectRegion: (regionId: string | null) => void
  onClearHighlightClass: () => void
  onOpenMobileDrawer?: () => void
}

function buildAgbcColorExpression(min: number, max: number): ExpressionSpecification {
  const span = Math.max(1, max - min)
  const s1 = min
  const s2 = min + span * 0.25
  const s3 = min + span * 0.5
  const s4 = min + span * 0.75
  const s5 = max

  return [
    'interpolate',
    ['linear'],
    ['coalesce', ['get', 'mean_agbc_tc_ha'], min],
    s1,
    AGBC_COLOR_RAMP[0],
    s2,
    AGBC_COLOR_RAMP[1],
    s3,
    AGBC_COLOR_RAMP[2],
    s4,
    AGBC_COLOR_RAMP[3],
    s5,
    AGBC_COLOR_RAMP[4],
  ]
}

function buildClassFocusColorExpression(
  classId: number,
  colorHex: string,
  maxPct: number,
): ExpressionSpecification {
  const ceiling = Math.max(5, maxPct)
  const propName = `class_pct_${classId}`

  return [
    'interpolate',
    ['linear'],
    ['coalesce', ['get', propName], 0],
    0,
    mixHexWithWhite(colorHex, 0.08),
    ceiling * 0.35,
    mixHexWithWhite(colorHex, 0.38),
    ceiling * 0.7,
    mixHexWithWhite(colorHex, 0.72),
    ceiling,
    colorHex,
  ]
}

export function MapCanvas({
  regionConfig,
  adminGeoJson,
  regionsById,
  landCoverClasses,
  selectedRegionId,
  compareRegionAId,
  compareRegionBId,
  layerState,
  agbcRange,
  highlightedClass,
  highlightedClassMaxPct,
  cameraFocusRequest,
  resetViewCounter,
  isMobileViewport,
  onSelectRegion,
  onClearHighlightClass,
  onOpenMobileDrawer,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const hoveredIdRef = useRef<string | null>(null)
  const selectedIdRef = useRef<string | null>(null)
  const compareBIdRef = useRef<string | null>(null)
  const lastHandledFocusNonceRef = useRef<number>(0)
  const onSelectRegionRef = useRef(onSelectRegion)
  const layerStateRef = useRef(layerState)
  const agbcRangeRef = useRef(agbcRange)
  const isMobileViewportRef = useRef(isMobileViewport)
  const regionsByIdRef = useRef(regionsById)
  const landCoverClassesRef = useRef(landCoverClasses)
  const isInspectModeRef = useRef(false)
  const inspectAbortRef = useRef<AbortController | null>(null)

  const [isMapLoaded, setIsMapLoaded] = useState(false)
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null)
  const [isInspectMode, setIsInspectMode] = useState(false)
  const [inspectResult, setInspectResult] = useState<PixelInspectResult | null>(
    null,
  )

  const landCoverCogUrl = regionConfig.dataPaths.landCoverCog
  const agbcCogUrl = regionConfig.dataPaths.agbcCog
  const hasAnyCog = Boolean(landCoverCogUrl || agbcCogUrl)

  useEffect(() => {
    onSelectRegionRef.current = onSelectRegion
    layerStateRef.current = layerState
    agbcRangeRef.current = agbcRange
    isMobileViewportRef.current = isMobileViewport
    regionsByIdRef.current = regionsById
    landCoverClassesRef.current = landCoverClasses
    isInspectModeRef.current = isInspectMode
  }, [
    onSelectRegion,
    layerState,
    agbcRange,
    isMobileViewport,
    regionsById,
    landCoverClasses,
    isInspectMode,
  ])

  const inspectPointAt = useCallback(
    async (lng: number, lat: number, regionId: string | null) => {
      inspectAbortRef.current?.abort()
      const regionStats = regionId
        ? regionsByIdRef.current.get(regionId) ?? null
        : null
      const dominant = regionStats ? getDominantClass(regionStats) : null

      if (!landCoverCogUrl && !agbcCogUrl) {
        setInspectResult({
          lng,
          lat,
          regionName: regionStats?.name ?? null,
          loading: false,
          source: 'polygon',
          landCoverClass: dominant
            ? {
                class_id: dominant.class_id,
                class_name: dominant.class_name,
                color_hex: dominant.color_hex,
              }
            : null,
          agbcTcHa: regionStats ? regionStats.mean_agbc_tc_ha : null,
          error: null,
        })
        return
      }

      const controller = new AbortController()
      inspectAbortRef.current = controller

      setInspectResult({
        lng,
        lat,
        regionName: regionStats?.name ?? null,
        loading: true,
        source: 'cog',
        landCoverClass: null,
        agbcTcHa: null,
        error: null,
      })

      try {
        const [sampledLc, sampledAgbc] = await Promise.all([
          landCoverCogUrl
            ? sampleCogPixelAtLngLat(landCoverCogUrl, lng, lat, {
                mode: 'landcover',
                signal: controller.signal,
              })
            : Promise.resolve(null),
          agbcCogUrl
            ? sampleCogPixelAtLngLat(agbcCogUrl, lng, lat, {
                mode: 'agbc',
                signal: controller.signal,
              })
            : Promise.resolve(null),
        ])

        if (controller.signal.aborted) return

        const resolvedLc =
          sampledLc !== null
            ? resolveLandCoverClassMeta(sampledLc, landCoverClassesRef.current)
            : dominant
              ? {
                  class_id: dominant.class_id,
                  class_name: dominant.class_name,
                  color_hex: dominant.color_hex,
                }
              : null

        setInspectResult({
          lng,
          lat,
          regionName: regionStats?.name ?? null,
          loading: false,
          source: 'cog',
          landCoverClass: resolvedLc,
          agbcTcHa:
            sampledAgbc !== null
              ? sampledAgbc
              : regionStats
                ? regionStats.mean_agbc_tc_ha
                : null,
          error: null,
        })
      } catch (err) {
        if (controller.signal.aborted) return
        setInspectResult({
          lng,
          lat,
          regionName: regionStats?.name ?? null,
          loading: false,
          source: 'cog',
          landCoverClass: null,
          agbcTcHa: null,
          error:
            err instanceof Error
              ? err.message
              : 'Gagal membaca nilai piksel raster.',
        })
      }
    },
    [landCoverCogUrl, agbcCogUrl],
  )

  const inspectPointAtRef = useRef(inspectPointAt)
  useEffect(() => {
    inspectPointAtRef.current = inspectPointAt
  }, [inspectPointAt])

  const handleToggleInspectMode = useCallback(() => {
    setIsInspectMode((prev) => {
      if (prev) {
        inspectAbortRef.current?.abort()
        setInspectResult(null)
      }
      return !prev
    })
  }, [])

  const handleClearInspectResult = useCallback(() => {
    inspectAbortRef.current?.abort()
    setInspectResult(null)
  }, [])

  useEffect(() => {
    return () => {
      inspectAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (landCoverClasses.length > 0) {
      updateCogLandCoverPalette(landCoverClasses)
    }
  }, [landCoverClasses])

  const enrichedGeoJson = useMemo(() => {
    if (!adminGeoJson) return null
    return enrichAdminGeoJson(adminGeoJson, regionsById)
  }, [adminGeoJson, regionsById])

  const labelPointsGeoJson = useMemo(() => {
    if (!adminGeoJson) return null
    return buildAdminLabelPoints(adminGeoJson)
  }, [adminGeoJson])

  const hoveredStats = useMemo(
    () => (hoveredRegionId ? regionsById.get(hoveredRegionId) ?? null : null),
    [hoveredRegionId, regionsById],
  )

  // Initialize MapLibre GL map once per region config and watch container resizes
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    if (landCoverCogUrl || agbcCogUrl) {
      ensureCogProtocolRegistered(addProtocol)
    }

    const map = new MapLibreMap({
      container,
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

    let resizeRafId: number | null = null
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (resizeRafId !== null) {
              window.cancelAnimationFrame(resizeRafId)
            }
            resizeRafId = window.requestAnimationFrame(() => {
              resizeRafId = null
              map.resize()
            })
          })
        : null

    resizeObserver?.observe(container)

    return () => {
      if (resizeRafId !== null) {
        window.cancelAnimationFrame(resizeRafId)
      }
      resizeObserver?.disconnect()
      setIsMapLoaded(false)
      hoveredIdRef.current = null
      selectedIdRef.current = null
      compareBIdRef.current = null
      lastHandledFocusNonceRef.current = 0
      map.remove()
      mapRef.current = null
    }
  }, [
    regionConfig.id,
    regionConfig.center,
    regionConfig.zoom,
    landCoverCogUrl,
    agbcCogUrl,
  ])

  // Attach GeoJSON sources, optional COG raster sources, thematic layers, and pointer handlers
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapLoaded || !enrichedGeoJson || !labelPointsGeoJson) return

    const polygonData = enrichedGeoJson as unknown as Parameters<
      GeoJSONSource['setData']
    >[0]
    const labelData = labelPointsGeoJson as unknown as Parameters<
      GeoJSONSource['setData']
    >[0]

    const existingSource = map.getSource(ADMIN_SOURCE_ID) as
      | GeoJSONSource
      | undefined
    if (existingSource) {
      existingSource.setData(polygonData)
      const existingLabels = map.getSource(ADMIN_LABELS_SOURCE_ID) as
        | GeoJSONSource
        | undefined
      existingLabels?.setData(labelData)
      return
    }

    map.addSource(ADMIN_SOURCE_ID, {
      type: 'geojson',
      data: polygonData,
      promoteId: 'id',
    })

    map.addSource(ADMIN_LABELS_SOURCE_ID, {
      type: 'geojson',
      data: labelData,
    })

    const initialLayers = layerStateRef.current
    const initialAgbc = agbcRangeRef.current
    const regionBoundsFlat: [number, number, number, number] = [
      regionConfig.bounds[0][0],
      regionConfig.bounds[0][1],
      regionConfig.bounds[1][0],
      regionConfig.bounds[1][1],
    ]

    // Transparent hit-target layer so polygon click/hover remains active regardless of thematic toggles
    map.addLayer({
      id: INTERACTION_FILL_LAYER_ID,
      type: 'fill',
      source: ADMIN_SOURCE_ID,
      paint: {
        'fill-color': '#0F766E',
        'fill-opacity': 0.001,
      },
    })

    // 1. Tutupan Lahan (MapBiomas): real COG raster when configured, polygon dominant-class fill fallback otherwise
    if (landCoverCogUrl) {
      map.addSource(LANDCOVER_COG_SOURCE_ID, {
        type: 'raster',
        tiles: [buildCogTileTemplate('landcover', landCoverCogUrl)],
        tileSize: COG_TILE_SIZE,
        bounds: regionBoundsFlat,
      })

      map.addLayer({
        id: LANDCOVER_COG_LAYER_ID,
        type: 'raster',
        source: LANDCOVER_COG_SOURCE_ID,
        layout: {
          visibility: initialLayers.landCover.visible ? 'visible' : 'none',
        },
        paint: {
          'raster-opacity': initialLayers.landCover.opacity * 0.88,
          'raster-resampling': 'nearest',
        },
      })
    }

    map.addLayer({
      id: LANDCOVER_FILL_LAYER_ID,
      type: 'fill',
      source: ADMIN_SOURCE_ID,
      layout: {
        visibility:
          !landCoverCogUrl && initialLayers.landCover.visible
            ? 'visible'
            : 'none',
      },
      paint: {
        'fill-color': ['coalesce', ['get', 'dominant_class_color'], '#94A3B8'],
        'fill-opacity': initialLayers.landCover.opacity * 0.82,
      },
    })

    // 2. Densitas Karbon (ESA CCI AGBC tC/ha): real COG raster when configured, polygon choropleth fallback otherwise
    if (agbcCogUrl) {
      map.addSource(AGBC_COG_SOURCE_ID, {
        type: 'raster',
        tiles: [
          buildCogTileTemplate('agbc', agbcCogUrl, {
            agbcMin: 0,
            agbcMax: 180,
          }),
        ],
        tileSize: COG_TILE_SIZE,
        bounds: regionBoundsFlat,
      })

      map.addLayer({
        id: AGBC_COG_LAYER_ID,
        type: 'raster',
        source: AGBC_COG_SOURCE_ID,
        layout: {
          visibility: initialLayers.agbc.visible ? 'visible' : 'none',
        },
        paint: {
          'raster-opacity': initialLayers.agbc.opacity * 0.88,
          'raster-resampling': 'linear',
        },
      })
    }

    map.addLayer({
      id: AGBC_FILL_LAYER_ID,
      type: 'fill',
      source: ADMIN_SOURCE_ID,
      layout: {
        visibility:
          !agbcCogUrl && initialLayers.agbc.visible ? 'visible' : 'none',
      },
      paint: {
        'fill-color': buildAgbcColorExpression(initialAgbc.min, initialAgbc.max),
        'fill-opacity': initialLayers.agbc.opacity * 0.82,
      },
    })

    // Interactive class-share intensity layer shown when a user selects a specific MapBiomas class
    map.addLayer({
      id: CLASS_FOCUS_FILL_LAYER_ID,
      type: 'fill',
      source: ADMIN_SOURCE_ID,
      layout: {
        visibility: 'none',
      },
      paint: {
        'fill-color': '#14532D',
        'fill-opacity': 0.82,
      },
    })

    // Crisp hover highlight fill overlay
    map.addLayer({
      id: HOVER_FILL_LAYER_ID,
      type: 'fill',
      source: ADMIN_SOURCE_ID,
      paint: {
        'fill-color': '#0F172A',
        'fill-opacity': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          0.1,
          0,
        ],
      },
    })

    // Subtle distinct tint for Compare Region B when side-by-side comparison mode is active
    map.addLayer({
      id: COMPARE_B_FILL_LAYER_ID,
      type: 'fill',
      source: ADMIN_SOURCE_ID,
      paint: {
        'fill-color': COMPARE_COLOR_B,
        'fill-opacity': [
          'case',
          ['boolean', ['feature-state', 'compareB'], false],
          0.16,
          0,
        ],
      },
    })

    // Admin boundary borders
    map.addLayer({
      id: ADMIN_BORDER_LAYER_ID,
      type: 'line',
      source: ADMIN_SOURCE_ID,
      layout: {
        visibility: initialLayers.adminBoundaries.visible ? 'visible' : 'none',
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          '#064E3B',
          '#334155',
        ],
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          2,
          1.15,
        ],
        'line-opacity': initialLayers.adminBoundaries.opacity,
      },
    })

    // Crisp selected polygon / Compare Region A outline
    map.addLayer({
      id: ADMIN_SELECTED_BORDER_LAYER_ID,
      type: 'line',
      source: ADMIN_SOURCE_ID,
      layout: {
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': '#064E3B',
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          3.2,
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

    // Distinct Compare Region B outline (only active during Compare mode)
    map.addLayer({
      id: COMPARE_B_BORDER_LAYER_ID,
      type: 'line',
      source: ADMIN_SOURCE_ID,
      layout: {
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': COMPARE_COLOR_B,
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'compareB'], false],
          3.2,
          0,
        ],
        'line-opacity': [
          'case',
          ['boolean', ['feature-state', 'compareB'], false],
          1,
          0,
        ],
      },
    })

    // Regency text labels (controlled alongside Admin Boundaries)
    map.addLayer({
      id: ADMIN_LABEL_LAYER_ID,
      type: 'symbol',
      source: ADMIN_LABELS_SOURCE_ID,
      layout: {
        visibility: initialLayers.adminBoundaries.visible ? 'visible' : 'none',
        'text-field': ['get', 'short_label'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 11,
        'text-letter-spacing': 0.02,
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': '#0F172A',
        'text-halo-color': 'rgba(255, 255, 255, 0.92)',
        'text-halo-width': 1.5,
        'text-opacity': initialLayers.adminBoundaries.opacity,
      },
    })

    // Pin marker rendered when Pixel Inspector samples a coordinate on the map
    map.addSource(INSPECT_POINT_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    })

    map.addLayer({
      id: INSPECT_POINT_LAYER_ID,
      type: 'circle',
      source: INSPECT_POINT_SOURCE_ID,
      paint: {
        'circle-radius': 6,
        'circle-color': '#065F46',
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 2.5,
      },
    })

    const handleMouseMove = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0]
      const featureId =
        typeof feature?.properties?.id === 'string' ? feature.properties.id : null

      if (!featureId) return

      map.getCanvas().style.cursor = isInspectModeRef.current
        ? 'crosshair'
        : 'pointer'

      if (hoveredIdRef.current && hoveredIdRef.current !== featureId) {
        map.setFeatureState(
          { source: ADMIN_SOURCE_ID, id: hoveredIdRef.current },
          { hover: false },
        )
      }

      hoveredIdRef.current = featureId
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: featureId },
        { hover: true },
      )
      setHoveredRegionId(featureId)
    }

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = isInspectModeRef.current ? 'crosshair' : ''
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
      if (isInspectModeRef.current) return
      const feature = event.features?.[0]
      const featureId =
        typeof feature?.properties?.id === 'string' ? feature.properties.id : null

      if (featureId) {
        onSelectRegionRef.current(featureId)
      }
    }

    const handleMapClick = (event: MapMouseEvent) => {
      if (!map.getLayer(INTERACTION_FILL_LAYER_ID)) return
      const hits = map.queryRenderedFeatures(event.point, {
        layers: [INTERACTION_FILL_LAYER_ID],
      })

      if (isInspectModeRef.current) {
        const hitFeature = hits[0]
        const hitRegionId =
          typeof hitFeature?.properties?.id === 'string'
            ? hitFeature.properties.id
            : null
        void inspectPointAtRef.current(
          event.lngLat.lng,
          event.lngLat.lat,
          hitRegionId,
        )
        return
      }

      if (hits.length === 0) {
        onSelectRegionRef.current(null)
      }
    }

    map.on('mousemove', INTERACTION_FILL_LAYER_ID, handleMouseMove)
    map.on('mouseleave', INTERACTION_FILL_LAYER_ID, handleMouseLeave)
    map.on('click', INTERACTION_FILL_LAYER_ID, handlePolygonClick)
    map.on('click', handleMapClick)

    return () => {
      map.off('mousemove', INTERACTION_FILL_LAYER_ID, handleMouseMove)
      map.off('mouseleave', INTERACTION_FILL_LAYER_ID, handleMouseLeave)
      map.off('click', INTERACTION_FILL_LAYER_ID, handlePolygonClick)
      map.off('click', handleMapClick)
    }
  }, [
    isMapLoaded,
    enrichedGeoJson,
    labelPointsGeoJson,
    regionConfig.bounds,
    landCoverCogUrl,
    agbcCogUrl,
  ])

  // Sync selected polygon (or Compare Region A) and Compare Region B feature states
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapLoaded || !map.getSource(ADMIN_SOURCE_ID)) return

    const primaryHighlightId = compareRegionAId ?? selectedRegionId

    if (selectedIdRef.current && selectedIdRef.current !== primaryHighlightId) {
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: selectedIdRef.current },
        { selected: false },
      )
    }

    if (primaryHighlightId) {
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: primaryHighlightId },
        { selected: true },
      )
    }

    selectedIdRef.current = primaryHighlightId

    if (compareBIdRef.current && compareBIdRef.current !== compareRegionBId) {
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: compareBIdRef.current },
        { compareB: false },
      )
    }

    if (compareRegionBId) {
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: compareRegionBId },
        { compareB: true },
      )
    }

    compareBIdRef.current = compareRegionBId
  }, [
    isMapLoaded,
    selectedRegionId,
    compareRegionAId,
    compareRegionBId,
    enrichedGeoJson,
  ])

  // Live sync layer visibility, opacity sliders, AGBC ramp, and interactive class highlight
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapLoaded || !map.getLayer(LANDCOVER_FILL_LAYER_ID)) return

    const isClassFiltered = highlightedClass !== null
    const hasLandCoverCog = Boolean(map.getLayer(LANDCOVER_COG_LAYER_ID))
    const hasAgbcCog = Boolean(map.getLayer(AGBC_COG_LAYER_ID))

    // 1. Tutupan Lahan (MapBiomas COG raster or polygon fallback)
    if (hasLandCoverCog) {
      map.setLayoutProperty(
        LANDCOVER_COG_LAYER_ID,
        'visibility',
        layerState.landCover.visible && !isClassFiltered ? 'visible' : 'none',
      )
      map.setPaintProperty(
        LANDCOVER_COG_LAYER_ID,
        'raster-opacity',
        layerState.landCover.opacity * 0.88,
      )
      map.setLayoutProperty(LANDCOVER_FILL_LAYER_ID, 'visibility', 'none')
    } else {
      map.setLayoutProperty(
        LANDCOVER_FILL_LAYER_ID,
        'visibility',
        layerState.landCover.visible && !isClassFiltered ? 'visible' : 'none',
      )
      map.setPaintProperty(
        LANDCOVER_FILL_LAYER_ID,
        'fill-opacity',
        layerState.landCover.opacity * 0.82,
      )
    }

    // 2. Densitas Karbon (ESA CCI AGBC COG raster or polygon fallback)
    if (hasAgbcCog) {
      map.setLayoutProperty(
        AGBC_COG_LAYER_ID,
        'visibility',
        layerState.agbc.visible && !isClassFiltered ? 'visible' : 'none',
      )
      map.setPaintProperty(
        AGBC_COG_LAYER_ID,
        'raster-opacity',
        layerState.agbc.opacity * 0.88,
      )
      map.setLayoutProperty(AGBC_FILL_LAYER_ID, 'visibility', 'none')
    } else {
      map.setLayoutProperty(
        AGBC_FILL_LAYER_ID,
        'visibility',
        layerState.agbc.visible && !isClassFiltered ? 'visible' : 'none',
      )
      map.setPaintProperty(
        AGBC_FILL_LAYER_ID,
        'fill-color',
        buildAgbcColorExpression(agbcRange.min, agbcRange.max),
      )
      map.setPaintProperty(
        AGBC_FILL_LAYER_ID,
        'fill-opacity',
        layerState.agbc.opacity * 0.82,
      )
    }

    // 2b. Interactive Class-Share Intensity Overlay
    if (highlightedClass) {
      map.setLayoutProperty(CLASS_FOCUS_FILL_LAYER_ID, 'visibility', 'visible')
      map.setPaintProperty(
        CLASS_FOCUS_FILL_LAYER_ID,
        'fill-color',
        buildClassFocusColorExpression(
          highlightedClass.class_id,
          highlightedClass.color_hex,
          highlightedClassMaxPct,
        ),
      )
      const focusOpacity =
        layerState.landCover.opacity > 0.15 ? layerState.landCover.opacity * 0.88 : 0.8
      map.setPaintProperty(CLASS_FOCUS_FILL_LAYER_ID, 'fill-opacity', focusOpacity)
    } else {
      map.setLayoutProperty(CLASS_FOCUS_FILL_LAYER_ID, 'visibility', 'none')
    }

    // 3. Batas Administrasi (Borders + Labels)
    const adminVis = layerState.adminBoundaries.visible ? 'visible' : 'none'
    map.setLayoutProperty(ADMIN_BORDER_LAYER_ID, 'visibility', adminVis)
    map.setPaintProperty(
      ADMIN_BORDER_LAYER_ID,
      'line-opacity',
      layerState.adminBoundaries.opacity,
    )
    map.setLayoutProperty(ADMIN_LABEL_LAYER_ID, 'visibility', adminVis)
    map.setPaintProperty(
      ADMIN_LABEL_LAYER_ID,
      'text-opacity',
      layerState.adminBoundaries.opacity,
    )
  }, [
    isMapLoaded,
    layerState,
    agbcRange,
    highlightedClass,
    highlightedClassMaxPct,
    enrichedGeoJson,
  ])

  // Smoothly fit camera bounds to one or multiple regencies (leaderboard, initial URL, or Compare focus)
  useEffect(() => {
    if (!cameraFocusRequest || !adminGeoJson) return
    const map = mapRef.current
    if (!map || !isMapLoaded || !map.getSource(ADMIN_SOURCE_ID)) return
    if (lastHandledFocusNonceRef.current === cameraFocusRequest.nonce) return

    const idSet = new Set(cameraFocusRequest.regionIds)
    const targetFeatures = adminGeoJson.features.filter((f) =>
      idSet.has(f.properties.id),
    )
    const bounds = computeCombinedBounds(targetFeatures)
    if (!bounds) return

    lastHandledFocusNonceRef.current = cameraFocusRequest.nonce
    const isMobile = isMobileViewportRef.current

    map.fitBounds(bounds, {
      padding: isMobile
        ? { top: 72, bottom: 124, left: 28, right: 28 }
        : { top: 72, bottom: 56, left: 56, right: 56 },
      maxZoom: targetFeatures.length > 1 ? 8.2 : 8.5,
      duration: 650,
      essential: true,
    })
  }, [cameraFocusRequest, adminGeoJson, isMapLoaded, enrichedGeoJson])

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

  const hoveredHighlightedClass = useMemo(() => {
    if (!hoveredStats || !highlightedClass) return null
    return (
      hoveredStats.classes.find((c) => c.class_id === highlightedClass.class_id) ??
      null
    )
  }, [hoveredStats, highlightedClass])

  const hoveredDominantClass = useMemo(
    () => (hoveredStats ? getDominantClass(hoveredStats) : null),
    [hoveredStats],
  )

  const compareRegionA = useMemo(
    () => (compareRegionAId ? regionsById.get(compareRegionAId) ?? null : null),
    [compareRegionAId, regionsById],
  )
  const compareRegionB = useMemo(
    () => (compareRegionBId ? regionsById.get(compareRegionBId) ?? null : null),
    [compareRegionBId, regionsById],
  )

  // Sync map cursor & inspected coordinate pin marker
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapLoaded) return
    map.getCanvas().style.cursor = isInspectMode ? 'crosshair' : ''
  }, [isMapLoaded, isInspectMode])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapLoaded) return
    const source = map.getSource(INSPECT_POINT_SOURCE_ID) as
      | GeoJSONSource
      | undefined
    if (!source) return

    const pointCollection = {
      type: 'FeatureCollection' as const,
      features: inspectResult
        ? [
            {
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'Point' as const,
                coordinates: [inspectResult.lng, inspectResult.lat],
              },
            },
          ]
        : [],
    }
    source.setData(pointCollection)
  }, [isMapLoaded, inspectResult])

  return (
    <main
      id="map-viewport"
      aria-label="Peta Interaktif Kalimantan Tengah"
      className="relative flex-1 min-w-0 h-full bg-slate-100"
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Map HUD Stack */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-col items-start gap-2 max-w-[min(320px,calc(100vw-80px))]">
        <div className="flex items-center gap-2">
          {isMobileViewport && onOpenMobileDrawer && (
            <button
              id="mobile-drawer-trigger"
              type="button"
              onClick={onOpenMobileDrawer}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-sm font-medium text-slate-900 shadow-sm hover:bg-white transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>Layer &amp; Wilayah</span>
              {highlightedClass && (
                <span
                  id="mobile-drawer-filter-indicator"
                  aria-label="Filter kelas aktif"
                  className="w-2 h-2 rounded-full bg-emerald-700 shrink-0"
                />
              )}
            </button>
          )}

          <button
            id="map-inspect-toggle"
            type="button"
            aria-pressed={isInspectMode}
            onClick={handleToggleInspectMode}
            title={
              hasAnyCog
                ? 'Inspeksi nilai piksel tutupan lahan & AGBC'
                : 'Inspeksi koordinat & statistik lokasi'
            }
            className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium shadow-sm transition-colors cursor-pointer ${
              isInspectMode
                ? 'border-emerald-800 bg-emerald-800 text-white hover:bg-emerald-900'
                : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white hover:text-slate-900'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Inspeksi</span>
          </button>
        </div>

        {compareRegionA && compareRegionB && (
          <div
            id="map-compare-legend"
            className="pointer-events-auto rounded-lg border border-slate-200 bg-white/95 px-3 py-2 shadow-sm flex items-center gap-2.5 text-xs"
          >
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-sm border-2 shrink-0"
                style={{ borderColor: COMPARE_COLOR_A }}
              />
              <span className="truncate max-w-[116px]">
                {compareRegionA.name}
              </span>
            </span>
            <span className="text-slate-300">vs</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-sm border-2 shrink-0"
                style={{
                  borderColor: COMPARE_COLOR_B,
                  backgroundColor: 'rgba(3, 105, 161, 0.14)',
                }}
              />
              <span className="truncate max-w-[116px]">
                {compareRegionB.name}
              </span>
            </span>
          </div>
        )}

        {highlightedClass && (
          <div
            id="map-class-filter-badge"
            className="pointer-events-auto rounded-lg border border-slate-200 bg-white/95 px-3 py-2.5 shadow-sm space-y-2 min-w-[200px]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: highlightedClass.color_hex }}
                />
                <span className="text-xs font-semibold text-slate-900 truncate">
                  {highlightedClass.class_name}
                </span>
              </div>
              <button
                type="button"
                onClick={onClearHighlightClass}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
            <div className="space-y-1">
              <div
                aria-hidden="true"
                className="h-1.5 w-full rounded-full"
                style={{
                  background: `linear-gradient(to right, ${mixHexWithWhite(highlightedClass.color_hex, 0.08)}, ${highlightedClass.color_hex})`,
                }}
              />
              <div className="flex justify-between text-xs text-slate-500 tabular-nums">
                <span>0%</span>
                <span>{highlightedClassMaxPct.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        )}

        {inspectResult ? (
          <div
            id="map-pixel-inspector"
            aria-live="polite"
            className="pointer-events-auto rounded-lg border border-slate-200 bg-white/95 px-3 py-2.5 shadow-sm min-w-[228px] space-y-1.5"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-slate-900 tabular-nums">
                {inspectResult.lat.toFixed(4)}, {inspectResult.lng.toFixed(4)}
              </p>
              <button
                id="map-pixel-inspector-close"
                type="button"
                aria-label="Tutup inspeksi lokasi"
                onClick={handleClearInspectResult}
                className="p-0.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {inspectResult.regionName && (
              <p className="text-xs font-medium text-slate-700">
                {inspectResult.regionName}
              </p>
            )}

            {inspectResult.loading ? (
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                <span>Membaca nilai piksel…</span>
              </div>
            ) : inspectResult.error ? (
              <p className="text-xs text-red-600">{inspectResult.error}</p>
            ) : inspectResult.landCoverClass || inspectResult.agbcTcHa !== null ? (
              <div className="space-y-1 text-xs text-slate-600 tabular-nums">
                {inspectResult.landCoverClass && (
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{
                        backgroundColor: inspectResult.landCoverClass.color_hex,
                      }}
                    />
                    <span className="text-slate-900 font-medium">
                      {inspectResult.landCoverClass.class_name}
                    </span>
                  </div>
                )}
                {inspectResult.agbcTcHa !== null && (
                  <p>
                    {formatDecimal(inspectResult.agbcTcHa)} tC/ha ·{' '}
                    {formatDecimal(inspectResult.agbcTcHa * CO2E_FACTOR)} tCO₂e/ha
                  </p>
                )}
                <p className="text-xs text-slate-400">
                  {inspectResult.source === 'cog'
                    ? 'Nilai piksel raster'
                    : 'Rata-rata wilayah'}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Di luar cakupan wilayah analisis.
              </p>
            )}
          </div>
        ) : (
          hoveredStats && (
            <div
              id="map-hover-readout"
              aria-live="polite"
              className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 shadow-sm"
            >
              <p className="text-sm font-medium text-slate-900 leading-snug">
                {hoveredStats.name}
              </p>
              {highlightedClass && hoveredHighlightedClass ? (
                <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                  {highlightedClass.class_name}:{' '}
                  {hoveredHighlightedClass.area_pct.toFixed(1)}% (
                  {formatInteger(hoveredHighlightedClass.area_ha)} ha)
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                  {formatDecimal(hoveredStats.mean_agbc_tc_ha)} tC/ha
                  {hoveredDominantClass
                    ? ` · ${hoveredDominantClass.class_name}`
                    : ''}
                </p>
              )}
            </div>
          )
        )}
      </div>
    </main>
  )
}
