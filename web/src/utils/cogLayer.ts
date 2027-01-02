import type { AddProtocolAction } from 'maplibre-gl'
import type { GeoTIFF } from 'geotiff'
import type { LandCoverClassStats } from '../types/treemetry'
import { AGBC_COLOR_RAMP } from './geospatial'

export const TREEMETRY_COG_PROTOCOL = 'treemetry-cog'
export const COG_TILE_SIZE = 256
export const WEB_MERCATOR_HALF_WORLD = 20037508.342789244

export type CogLayerMode = 'landcover' | 'agbc'
export type RgbColor = readonly [number, number, number]

export interface ParsedCogTileRequest {
  mode: CogLayerMode
  z: number
  x: number
  y: number
  cogUrl: string
  highlightClassId: number | null
  agbcMin: number
  agbcMax: number
}

/**
 * Fallback palette for official MapBiomas Indonesia Collection 4 leaf classes
 * (used if a COG tile renders before stats JSON finishes hydrating).
 */
export const DEFAULT_LANDCOVER_COLORS: Readonly<Record<number, string>> = {
  3: '#14532D',
  76: '#1F6E5A',
  5: '#0D4F3C',
  13: '#7BA05B',
  35: '#C27D2C',
  9: '#8B6B2E',
  40: '#D9A84E',
  21: '#E0C56E',
  30: '#8C3B4A',
  24: '#C45B4D',
  25: '#B88472',
  31: '#2A6B8F',
  33: '#3B82A6',
}

export const DEFAULT_LANDCOVER_NAMES: Readonly<Record<number, string>> = {
  3: 'Hutan Alam',
  76: 'Hutan Rawa Gambut',
  5: 'Mangrove',
  13: 'Vegetasi Alami Non-Hutan',
  35: 'Perkebunan Sawit',
  9: 'Hutan Tanaman',
  40: 'Sawah',
  21: 'Pertanian Lainnya',
  30: 'Area Pertambangan',
  24: 'Permukiman',
  25: 'Lahan Terbuka',
  31: 'Tambak',
  33: 'Badan Air',
}

export function resolveLandCoverClassMeta(
  classId: number,
  classes: readonly Pick<
    LandCoverClassStats,
    'class_id' | 'class_name' | 'color_hex'
  >[],
): { class_id: number; class_name: string; color_hex: string } {
  const fromDataset = classes.find((cls) => cls.class_id === classId)
  if (fromDataset) {
    return {
      class_id: fromDataset.class_id,
      class_name: fromDataset.class_name,
      color_hex: fromDataset.color_hex,
    }
  }
  return {
    class_id: classId,
    class_name: DEFAULT_LANDCOVER_NAMES[classId] ?? `Kelas ${classId}`,
    color_hex: DEFAULT_LANDCOVER_COLORS[classId] ?? '#64748B',
  }
}

// 1x1 transparent PNG returned immediately for out-of-bounds or empty COG tiles
const EMPTY_PNG_BYTES = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0,
  0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120,
  156, 99, 248, 255, 255, 63, 0, 5, 254, 2, 254, 167, 53, 129, 132, 0, 0, 0, 0,
  73, 69, 78, 68, 174, 66, 96, 130,
])

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return [100, 116, 139]
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return [100, 116, 139]
  }
  return [r, g, b]
}

const AGBC_RAMP_RGB: readonly RgbColor[] = AGBC_COLOR_RAMP.map(hexToRgb)

export function buildLandCoverColorLookup(
  classes: readonly Pick<LandCoverClassStats, 'class_id' | 'color_hex'>[],
): Map<number, RgbColor> {
  const map = new Map<number, RgbColor>()
  for (const [idStr, hex] of Object.entries(DEFAULT_LANDCOVER_COLORS)) {
    map.set(Number(idStr), hexToRgb(hex))
  }
  for (const cls of classes) {
    map.set(cls.class_id, hexToRgb(cls.color_hex))
  }
  return map
}

const MAX_MERCATOR_LAT = 85.05112878

/**
 * Projects a WGS 84 `(lng, lat)` coordinate into Web Mercator (`EPSG:3857`) meters.
 */
export function lngLatToWebMercator(
  lng: number,
  lat: number,
): [number, number] {
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat))
  const x = (lng * WEB_MERCATOR_HALF_WORLD) / 180
  const y =
    Math.log(Math.tan(((90 + clampedLat) * Math.PI) / 360)) *
    (WEB_MERCATOR_HALF_WORLD / Math.PI)
  return [x, y]
}

export function pointInBbox(
  x: number,
  y: number,
  bbox: readonly [number, number, number, number],
): boolean {
  return x >= bbox[0] && x <= bbox[2] && y >= bbox[1] && y <= bbox[3]
}

export function buildPointSampleWindow(
  x: number,
  y: number,
  halfSpanMeters = 60,
): [number, number, number, number] {
  return [
    x - halfSpanMeters,
    y - halfSpanMeters,
    x + halfSpanMeters,
    y + halfSpanMeters,
  ]
}

/**
 * Converts XYZ slippy tile indices to a Web Mercator (EPSG:3857) bounding box
 * matching `rio-cogeo --web-optimized` COGs.
 */
export function tileToWebMercatorBbox(
  z: number,
  x: number,
  y: number,
): [number, number, number, number] {
  const tilesPerAxis = 2 ** z
  const tileSpan = (2 * WEB_MERCATOR_HALF_WORLD) / tilesPerAxis
  const minX = -WEB_MERCATOR_HALF_WORLD + x * tileSpan
  const maxX = minX + tileSpan
  const maxY = WEB_MERCATOR_HALF_WORLD - y * tileSpan
  const minY = maxY - tileSpan
  return [minX, minY, maxX, maxY]
}

export function bboxesOverlap(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
): boolean {
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]
}

export function buildCogTileTemplate(
  mode: CogLayerMode,
  cogUrl: string,
  options?: {
    highlightClassId?: number | null
    agbcMin?: number
    agbcMax?: number
  },
): string {
  const params = new URLSearchParams()
  params.set('url', cogUrl)
  if (mode === 'landcover' && options?.highlightClassId != null) {
    params.set('highlight', String(options.highlightClassId))
  }
  if (mode === 'agbc') {
    params.set('min', String(options?.agbcMin ?? 0))
    params.set('max', String(options?.agbcMax ?? 180))
  }
  return `${TREEMETRY_COG_PROTOCOL}://${mode}/{z}/{x}/{y}?${params.toString()}`
}

export function parseCogTileUrl(url: string): ParsedCogTileRequest | null {
  const prefix = `${TREEMETRY_COG_PROTOCOL}://`
  if (!url.startsWith(prefix)) return null

  const rest = url.slice(prefix.length)
  const [pathPart, queryPart = ''] = rest.split('?')
  const segments = pathPart.split('/')
  if (segments.length !== 4) return null

  const [modeRaw, zRaw, xRaw, yRaw] = segments
  if (modeRaw !== 'landcover' && modeRaw !== 'agbc') return null

  const z = Number.parseInt(zRaw, 10)
  const x = Number.parseInt(xRaw, 10)
  const y = Number.parseInt(yRaw, 10)
  if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y)) {
    return null
  }
  if (z < 0 || x < 0 || y < 0) return null

  const params = new URLSearchParams(queryPart)
  const cogUrl = params.get('url')?.trim()
  if (!cogUrl) return null

  const highlightParam = params.get('highlight')
  const parsedHighlight =
    highlightParam !== null ? Number.parseInt(highlightParam, 10) : null
  const highlightClassId =
    parsedHighlight !== null && Number.isInteger(parsedHighlight)
      ? parsedHighlight
      : null

  const parsedMin = Number(params.get('min'))
  const parsedMax = Number(params.get('max'))
  const agbcMin = Number.isFinite(parsedMin) ? parsedMin : 0
  const agbcMax =
    Number.isFinite(parsedMax) && parsedMax > agbcMin ? parsedMax : 180

  return {
    mode: modeRaw,
    z,
    x,
    y,
    cogUrl,
    highlightClassId,
    agbcMin,
    agbcMax,
  }
}

/**
 * Maps categorical MapBiomas class codes (`uint8`) to RGBA pixels.
 * Nodata (0) and Not Observed / Cloud (27) render fully transparent.
 */
export function colorizeLandCoverBuffer(
  values: ArrayLike<number>,
  colorLookup: ReadonlyMap<number, RgbColor>,
  options?: {
    nodata?: number
    highlightClassId?: number | null
  },
): Uint8ClampedArray {
  const nodata = options?.nodata ?? 0
  const highlightClassId = options?.highlightClassId ?? null
  const rgba = new Uint8ClampedArray(values.length * 4)

  for (let i = 0; i < values.length; i++) {
    const code = values[i]
    if (!Number.isFinite(code) || code === nodata || code === 0 || code === 27) {
      continue
    }

    const offset = i * 4
    if (highlightClassId !== null && code !== highlightClassId) {
      rgba[offset] = 148
      rgba[offset + 1] = 163
      rgba[offset + 2] = 184
      rgba[offset + 3] = 56
      continue
    }

    const rgb = colorLookup.get(code)
    if (rgb) {
      rgba[offset] = rgb[0]
      rgba[offset + 1] = rgb[1]
      rgba[offset + 2] = rgb[2]
      rgba[offset + 3] = 255
    } else {
      rgba[offset] = 100
      rgba[offset + 1] = 116
      rgba[offset + 2] = 139
      rgba[offset + 3] = 215
    }
  }

  return rgba
}

/**
 * Maps continuous AGBC density (`float32`, tC/ha) across the 5-stop emerald ramp.
 * Values matching nodata (`-9999`), non-finite, or `< 0` render fully transparent.
 */
export function colorizeAgbcBuffer(
  values: ArrayLike<number>,
  min: number,
  max: number,
  nodata = -9999,
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(values.length * 4)
  const span = Math.max(1, max - min)
  const stopCount = AGBC_RAMP_RGB.length - 1

  for (let i = 0; i < values.length; i++) {
    const val = values[i]
    if (!Number.isFinite(val) || val < 0 || Math.abs(val - nodata) < 0.5) {
      continue
    }

    const t = Math.min(1, Math.max(0, (val - min) / span))
    const scaled = t * stopCount
    const idx = Math.min(stopCount - 1, Math.floor(scaled))
    const frac = scaled - idx
    const c0 = AGBC_RAMP_RGB[idx]
    const c1 = AGBC_RAMP_RGB[idx + 1]

    const offset = i * 4
    rgba[offset] = Math.round(c0[0] + (c1[0] - c0[0]) * frac)
    rgba[offset + 1] = Math.round(c0[1] + (c1[1] - c0[1]) * frac)
    rgba[offset + 2] = Math.round(c0[2] + (c1[2] - c0[2]) * frac)
    rgba[offset + 3] = 255
  }

  return rgba
}

interface CachedCogHandle {
  tiff: GeoTIFF
  bbox: [number, number, number, number]
  nodata: number | null
}

const cogHandleCache = new Map<string, Promise<CachedCogHandle>>()
let activeLandCoverPalette: Map<number, RgbColor> = buildLandCoverColorLookup([])
let isProtocolRegistered = false

export function updateCogLandCoverPalette(
  classes: readonly Pick<LandCoverClassStats, 'class_id' | 'color_hex'>[],
): void {
  activeLandCoverPalette = buildLandCoverColorLookup(classes)
}

async function getCachedCogHandle(cogUrl: string): Promise<CachedCogHandle> {
  const existing = cogHandleCache.get(cogUrl)
  if (existing) return existing

  const promise = (async () => {
    // Dynamically import geotiff so mock-mode sessions download 0 KB of GeoTIFF code
    const { fromUrl } = await import('geotiff')
    const tiff = await fromUrl(cogUrl)
    const image = await tiff.getImage()
    const rawBbox = image.getBoundingBox()
    const bbox: [number, number, number, number] = [
      rawBbox[0],
      rawBbox[1],
      rawBbox[2],
      rawBbox[3],
    ]
    const nodata = image.getGDALNoData()
    return { tiff, bbox, nodata }
  })().catch((err: unknown) => {
    cogHandleCache.delete(cogUrl)
    throw err
  })

  cogHandleCache.set(cogUrl, promise)
  return promise
}

async function rgbaToPngArrayBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(rgba)
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')
    if (!ctx) return EMPTY_PNG_BYTES.slice().buffer
    ctx.putImageData(new ImageData(pixels, width, height), 0, 0)
    const blob = await canvas.convertToBlob({ type: 'image/png' })
    return blob.arrayBuffer()
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return EMPTY_PNG_BYTES.slice().buffer
  ctx.putImageData(new ImageData(pixels, width, height), 0, 0)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  )
  return blob ? blob.arrayBuffer() : EMPTY_PNG_BYTES.slice().buffer
}

const cogProtocolHandler: AddProtocolAction = async (
  requestParameters,
  abortController,
) => {
  const parsed = parseCogTileUrl(requestParameters.url)
  if (!parsed) {
    return { data: EMPTY_PNG_BYTES.slice().buffer }
  }

  const tileBbox = tileToWebMercatorBbox(parsed.z, parsed.x, parsed.y)
  const handle = await getCachedCogHandle(parsed.cogUrl)

  if (!bboxesOverlap(tileBbox, handle.bbox)) {
    return { data: EMPTY_PNG_BYTES.slice().buffer }
  }

  const rasters = await handle.tiff.readRasters({
    bbox: tileBbox,
    width: COG_TILE_SIZE,
    height: COG_TILE_SIZE,
    samples: [0],
    resampleMethod: parsed.mode === 'landcover' ? 'nearest' : 'bilinear',
    fillValue: handle.nodata ?? (parsed.mode === 'landcover' ? 0 : -9999),
    signal: abortController.signal,
  })

  const band0 = rasters[0] as ArrayLike<number> | undefined
  if (!band0 || band0.length !== COG_TILE_SIZE * COG_TILE_SIZE) {
    return { data: EMPTY_PNG_BYTES.slice().buffer }
  }

  const rgba =
    parsed.mode === 'landcover'
      ? colorizeLandCoverBuffer(band0, activeLandCoverPalette, {
          nodata: handle.nodata ?? 0,
          highlightClassId: parsed.highlightClassId,
        })
      : colorizeAgbcBuffer(
          band0,
          parsed.agbcMin,
          parsed.agbcMax,
          handle.nodata ?? -9999,
        )

  const pngBuffer = await rgbaToPngArrayBuffer(
    rgba,
    COG_TILE_SIZE,
    COG_TILE_SIZE,
  )
  return { data: pngBuffer }
}

/**
 * Registers the `treemetry-cog://` custom MapLibre protocol once per app session.
 * Safe to call repeatedly; no-ops if already registered.
 */
export function ensureCogProtocolRegistered(
  registerFn: (protocol: string, handler: AddProtocolAction) => void,
): void {
  if (isProtocolRegistered) return
  registerFn(TREEMETRY_COG_PROTOCOL, cogProtocolHandler)
  isProtocolRegistered = true
}

/**
 * Samples a single 1x1 pixel value from a Web Mercator COG at `(lng, lat)` via HTTP Range Requests.
 * Returns `null` when out of bounds or when the pixel equals nodata (or cloud class 27 for landcover).
 */
export async function sampleCogPixelAtLngLat(
  cogUrl: string,
  lng: number,
  lat: number,
  options: {
    mode: CogLayerMode
    signal?: AbortSignal
  },
): Promise<number | null> {
  const [mx, my] = lngLatToWebMercator(lng, lat)
  const handle = await getCachedCogHandle(cogUrl)

  if (!pointInBbox(mx, my, handle.bbox)) {
    return null
  }

  const defaultNoData = options.mode === 'landcover' ? 0 : -9999
  const nodata = handle.nodata ?? defaultNoData

  const rasters = await handle.tiff.readRasters({
    bbox: buildPointSampleWindow(mx, my, options.mode === 'landcover' ? 20 : 60),
    width: 1,
    height: 1,
    samples: [0],
    resampleMethod: 'nearest',
    fillValue: nodata,
    signal: options.signal,
  })

  const band0 = rasters[0] as ArrayLike<number> | undefined
  if (!band0 || band0.length === 0) return null

  const rawValue = band0[0]
  if (!Number.isFinite(rawValue)) return null

  if (options.mode === 'landcover') {
    const code = Math.round(rawValue)
    if (code === 0 || code === 27 || code === nodata) return null
    return code
  }

  if (rawValue < 0 || Math.abs(rawValue - nodata) < 0.5) return null
  return rawValue
}

