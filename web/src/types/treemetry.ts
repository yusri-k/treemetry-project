/**
 * Strict data contract matching `pipelines/schemas/stats_schema.md` (v1.0).
 * Real GEE/Colab pipeline outputs swap in directly against these interfaces.
 */

export type AdminLevel = 'province' | 'kabupaten'

export interface StatsMetadata {
  province: string
  epoch_year: number
  land_cover_source: string
  biomass_source: string
  carbon_fraction: number
  co2e_factor: number
  is_mock: boolean
  mrv_caveat: string
}

export interface LandCoverClassStats {
  class_id: number
  class_name: string
  color_hex: string
  area_ha: number
  area_pct: number
  agbc_tc: number
  co2e_tco2e: number
  mean_agbc_tc_ha: number
}

export interface RegionStats {
  id: string
  name: string
  level: AdminLevel
  total_area_ha: number
  total_agbc_tc: number
  total_co2e_tco2e: number
  mean_agbc_tc_ha: number
  classes: LandCoverClassStats[]
}

export interface TreemetryStatsDataset {
  metadata: StatsMetadata
  province_summary: RegionStats
  regions: RegionStats[]
}

export interface AdminFeatureProperties {
  id: string
  name: string
  level: AdminLevel
}

export interface AdminPolygonGeometry {
  type: 'Polygon'
  coordinates: number[][][]
}

export interface AdminMultiPolygonGeometry {
  type: 'MultiPolygon'
  coordinates: number[][][][]
}

export interface AdminBoundaryFeature {
  type: 'Feature'
  id: number
  properties: AdminFeatureProperties
  geometry: AdminPolygonGeometry | AdminMultiPolygonGeometry
}

export interface AdminBoundaryFeatureCollection {
  type: 'FeatureCollection'
  features: AdminBoundaryFeature[]
}

export interface RegionDataPaths {
  stats: string
  adminBoundaries: string
  landCoverCog?: string
  agbcCog?: string
}

export interface RegionConfig {
  id: string
  name: string
  shortName: string
  center: [number, number]
  zoom: number
  bounds: [[number, number], [number, number]]
  dataPaths: RegionDataPaths
}

export interface LayerToggleState {
  visible: boolean
  opacity: number
}

export interface MapLayerState {
  landCover: LayerToggleState
  agbc: LayerToggleState
  adminBoundaries: LayerToggleState
}

export type LeaderboardMetric = 'total_agbc_tc' | 'mean_agbc_tc_ha' | 'forest_area_ha'

export type DashboardTab = 'summary' | 'compare' | 'simulate'


