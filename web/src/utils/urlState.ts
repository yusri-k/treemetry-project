import type { MapLayerState, TreemetryStatsDataset } from '../types/treemetry'

export type UrlLayerKey = 'landcover' | 'agbc' | 'admin'

export interface LayerVisibilityState {
  landCover: boolean
  agbc: boolean
  adminBoundaries: boolean
}

export interface ParsedUrlState {
  regionId: string | null
  classId: number | null
  layers: LayerVisibilityState | null
}

export interface HydratedUrlState {
  regionId: string | null
  classId: number | null
  layers: LayerVisibilityState | null
}

export interface SyncableUrlState {
  selectedRegionId: string | null
  highlightedClassId: number | null
  layerState: MapLayerState
}

const DEFAULT_LAYER_VISIBILITY: LayerVisibilityState = {
  landCover: false,
  agbc: true,
  adminBoundaries: true,
}

const VALID_LAYER_KEYS = new Set<UrlLayerKey>(['landcover', 'agbc', 'admin'])

export function parseUrlState(search: string): ParsedUrlState {
  const params = new URLSearchParams(search)

  const rawRegion = params.get('region')?.trim() ?? ''
  const regionId = rawRegion.length > 0 ? rawRegion : null

  const rawClass = params.get('class')?.trim() ?? ''
  const classId = /^\d+$/.test(rawClass) ? Number.parseInt(rawClass, 10) : null

  const rawLayers = params.get('layers')?.trim().toLowerCase() ?? ''
  let layers: LayerVisibilityState | null = null

  if (rawLayers === 'none') {
    layers = {
      landCover: false,
      agbc: false,
      adminBoundaries: false,
    }
  } else if (rawLayers.length > 0) {
    const tokens = rawLayers
      .split(',')
      .map((token) => token.trim())
      .filter((token): token is UrlLayerKey =>
        VALID_LAYER_KEYS.has(token as UrlLayerKey),
      )

    if (tokens.length > 0) {
      const tokenSet = new Set<UrlLayerKey>(tokens)
      layers = {
        landCover: tokenSet.has('landcover'),
        agbc: tokenSet.has('agbc'),
        adminBoundaries: tokenSet.has('admin'),
      }
    }
  }

  return { regionId, classId, layers }
}

export function hydrateUrlState(
  parsed: ParsedUrlState,
  dataset: TreemetryStatsDataset,
): HydratedUrlState {
  const validRegionId =
    parsed.regionId !== null &&
    dataset.regions.some((region) => region.id === parsed.regionId)
      ? parsed.regionId
      : null

  const validClassId =
    parsed.classId !== null &&
    dataset.province_summary.classes.some(
      (cls) => cls.class_id === parsed.classId,
    )
      ? parsed.classId
      : null

  return {
    regionId: validRegionId,
    classId: validClassId,
    layers: parsed.layers,
  }
}

export function serializeLayersParam(layerState: MapLayerState): string | null {
  const landCover = layerState.landCover.visible
  const agbc = layerState.agbc.visible
  const adminBoundaries = layerState.adminBoundaries.visible

  if (
    landCover === DEFAULT_LAYER_VISIBILITY.landCover &&
    agbc === DEFAULT_LAYER_VISIBILITY.agbc &&
    adminBoundaries === DEFAULT_LAYER_VISIBILITY.adminBoundaries
  ) {
    return null
  }

  const activeKeys: UrlLayerKey[] = []
  if (landCover) activeKeys.push('landcover')
  if (agbc) activeKeys.push('agbc')
  if (adminBoundaries) activeKeys.push('admin')

  return activeKeys.length === 0 ? 'none' : activeKeys.join(',')
}

export function syncUrlState(state: SyncableUrlState): void {
  if (typeof window === 'undefined') return

  const params = new URLSearchParams(window.location.search)

  if (state.selectedRegionId) {
    params.set('region', state.selectedRegionId)
  } else {
    params.delete('region')
  }

  if (state.highlightedClassId !== null) {
    params.set('class', String(state.highlightedClassId))
  } else {
    params.delete('class')
  }

  const layersValue = serializeLayersParam(state.layerState)
  if (layersValue !== null) {
    params.set('layers', layersValue)
  } else {
    params.delete('layers')
  }

  const queryString = params.toString()
  const nextUrl = `${window.location.pathname}${queryString ? `?${queryString}` : ''}${window.location.hash}`
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`

  if (nextUrl !== currentUrl) {
    window.history.replaceState(null, '', nextUrl)
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to textarea fallback when clipboard permissions are unavailable
    }
  }

  if (typeof document === 'undefined') return false

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    textarea.style.left = '-9999px'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    return copied
  } catch {
    return false
  }
}
