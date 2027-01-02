import type { RegionConfig, RegionDataPaths } from '../types/treemetry'

export type RegionKey = 'kalteng'

export interface RegionEnvOverrides {
  VITE_KALTENG_STATS_URL?: string
  VITE_KALTENG_ADMIN_URL?: string
  VITE_KALTENG_LANDCOVER_COG_URL?: string
  VITE_KALTENG_AGBC_COG_URL?: string
}

function cleanEnvUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : undefined
}

/**
 * Resolves dataset & COG URLs for Central Kalimantan, falling back cleanly
 * to the bundled mock JSON/GeoJSON fixtures when production env vars are unset.
 */
export function resolveKaltengDataPaths(
  env: RegionEnvOverrides = import.meta.env as RegionEnvOverrides,
): RegionDataPaths {
  const stats =
    cleanEnvUrl(env.VITE_KALTENG_STATS_URL) ?? '/data/kalteng_stats_mock.json'
  const adminBoundaries =
    cleanEnvUrl(env.VITE_KALTENG_ADMIN_URL) ?? '/data/kalteng_admin_mock.geojson'
  const landCoverCog = cleanEnvUrl(env.VITE_KALTENG_LANDCOVER_COG_URL)
  const agbcCog = cleanEnvUrl(env.VITE_KALTENG_AGBC_COG_URL)

  return {
    stats,
    adminBoundaries,
    ...(landCoverCog ? { landCoverCog } : {}),
    ...(agbcCog ? { agbcCog } : {}),
  }
}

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
    dataPaths: resolveKaltengDataPaths(),
  },
}

export const DEFAULT_REGION_ID: RegionKey = 'kalteng'

export function getRegionConfig(
  regionId: RegionKey = DEFAULT_REGION_ID,
): RegionConfig {
  return REGION_REGISTRY[regionId]
}
