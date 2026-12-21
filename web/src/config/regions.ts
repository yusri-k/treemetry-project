import type { RegionConfig } from '../types/treemetry'

export type RegionKey = 'kalteng'

export const REGION_REGISTRY: Record<RegionKey, RegionConfig> = {
  kalteng: {
    id: 'kalteng',
    name: 'Provinsi Kalimantan Tengah',
    shortName: 'Kalimantan Tengah',
    center: [113.4, -1.6],
    zoom: 6.5,
    bounds: [
      [110.8, -3.4],
      [115.7, 0.5],
    ],
    dataPaths: {
      stats: '/data/kalteng_stats_mock.json',
      adminBoundaries: '/data/kalteng_admin_mock.geojson',
    },
  },
}

export const DEFAULT_REGION_ID: RegionKey = 'kalteng'

export function getRegionConfig(regionId: RegionKey = DEFAULT_REGION_ID): RegionConfig {
  return REGION_REGISTRY[regionId]
}
