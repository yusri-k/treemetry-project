import { describe, expect, it } from 'vitest'
import { resolveKaltengDataPaths } from '../config/regions'
import {
  bboxesOverlap,
  buildCogTileTemplate,
  buildLandCoverColorLookup,
  buildPointSampleWindow,
  colorizeAgbcBuffer,
  colorizeLandCoverBuffer,
  hexToRgb,
  lngLatToWebMercator,
  parseCogTileUrl,
  pointInBbox,
  resolveLandCoverClassMeta,
  tileToWebMercatorBbox,
  WEB_MERCATOR_HALF_WORLD,
} from '../utils/cogLayer'

describe('resolveKaltengDataPaths', () => {
  it('falls back to local mock fixtures when env overrides are unset or blank', () => {
    const resolved = resolveKaltengDataPaths({
      VITE_KALTENG_STATS_URL: '   ',
      VITE_KALTENG_ADMIN_URL: '',
      VITE_KALTENG_LANDCOVER_COG_URL: undefined,
    })

    expect(resolved.stats).toBe('/data/kalteng_stats_mock.json')
    expect(resolved.adminBoundaries).toBe('/data/kalteng_admin_mock.geojson')
    expect(resolved.landCoverCog).toBeUndefined()
    expect(resolved.agbcCog).toBeUndefined()
  })

  it('resolves trimmed production stats, GeoJSON, and COG URLs from env overrides', () => {
    const resolved = resolveKaltengDataPaths({
      VITE_KALTENG_STATS_URL: ' /data/kalteng_stats.json ',
      VITE_KALTENG_ADMIN_URL: '/data/kalteng_admin.geojson',
      VITE_KALTENG_LANDCOVER_COG_URL:
        'https://cdn.example.com/kalteng_mapbiomas_2022_cog.tif',
      VITE_KALTENG_AGBC_COG_URL:
        'https://cdn.example.com/kalteng_agbc_2022_cog.tif',
    })

    expect(resolved).toEqual({
      stats: '/data/kalteng_stats.json',
      adminBoundaries: '/data/kalteng_admin.geojson',
      landCoverCog: 'https://cdn.example.com/kalteng_mapbiomas_2022_cog.tif',
      agbcCog: 'https://cdn.example.com/kalteng_agbc_2022_cog.tif',
    })
  })
})

describe('COG tile protocol & Web Mercator math', () => {
  it('computes exact full-world Web Mercator bounds at zoom 0 and positive tile spans', () => {
    const z0 = tileToWebMercatorBbox(0, 0, 0)
    expect(z0[0]).toBeCloseTo(-WEB_MERCATOR_HALF_WORLD, 3)
    expect(z0[1]).toBeCloseTo(-WEB_MERCATOR_HALF_WORLD, 3)
    expect(z0[2]).toBeCloseTo(WEB_MERCATOR_HALF_WORLD, 3)
    expect(z0[3]).toBeCloseTo(WEB_MERCATOR_HALF_WORLD, 3)

    // Tile covering Central Kalimantan (~113.4E, -1.6S) at z=6
    const tile = tileToWebMercatorBbox(6, 52, 32)
    expect(tile[2]).toBeGreaterThan(tile[0])
    expect(tile[3]).toBeGreaterThan(tile[1])
    expect(bboxesOverlap(tile, z0)).toBe(true)
    expect(bboxesOverlap([0, 0, 10, 10], [20, 20, 30, 30])).toBe(false)
  })

  it('projects WGS 84 lng/lat into Web Mercator meters and builds centered sample windows', () => {
    const [originX, originY] = lngLatToWebMercator(0, 0)
    expect(originX).toBeCloseTo(0, 6)
    expect(originY).toBeCloseTo(0, 6)

    // Palangka Raya (~113.92E, -2.21S)
    const [prX, prY] = lngLatToWebMercator(113.92, -2.21)
    expect(prX).toBeGreaterThan(12_600_000)
    expect(prY).toBeLessThan(-240_000)

    const win = buildPointSampleWindow(prX, prY, 50)
    expect(win[2] - win[0]).toBeCloseTo(100, 6)
    expect(win[3] - win[1]).toBeCloseTo(100, 6)
    expect(pointInBbox(prX, prY, win)).toBe(true)
    expect(pointInBbox(prX + 100, prY, win)).toBe(false)
  })

  it('round-trips landcover and agbc COG tile URLs and rejects malformed URLs', () => {
    const lcTemplate = buildCogTileTemplate(
      'landcover',
      'https://cdn.example.com/lc.tif',
      { highlightClassId: 3 },
    )
    const lcUrl = lcTemplate
      .replace('{z}', '7')
      .replace('{x}', '104')
      .replace('{y}', '64')

    expect(parseCogTileUrl(lcUrl)).toEqual({
      mode: 'landcover',
      z: 7,
      x: 104,
      y: 64,
      cogUrl: 'https://cdn.example.com/lc.tif',
      highlightClassId: 3,
      agbcMin: 0,
      agbcMax: 180,
    })

    const agbcTemplate = buildCogTileTemplate(
      'agbc',
      'https://cdn.example.com/agbc.tif',
      { agbcMin: 10, agbcMax: 160 },
    )
    const agbcUrl = agbcTemplate
      .replace('{z}', '6')
      .replace('{x}', '52')
      .replace('{y}', '32')

    expect(parseCogTileUrl(agbcUrl)).toEqual({
      mode: 'agbc',
      z: 6,
      x: 52,
      y: 32,
      cogUrl: 'https://cdn.example.com/agbc.tif',
      highlightClassId: null,
      agbcMin: 10,
      agbcMax: 160,
    })

    expect(parseCogTileUrl('https://example.com/tile.png')).toBeNull()
    expect(parseCogTileUrl('treemetry-cog://unknown/1/2/3?url=x')).toBeNull()
    expect(parseCogTileUrl('treemetry-cog://agbc/1/2/3')).toBeNull()
  })
})

describe('COG pixel colorizers & class lookup', () => {
  it('resolves class metadata from dataset first, then Collection 4 fallback, then generic label', () => {
    const datasetClasses = [
      { class_id: 3, class_name: 'Hutan Alam', color_hex: '#14532D' },
    ]
    expect(resolveLandCoverClassMeta(3, datasetClasses)).toEqual({
      class_id: 3,
      class_name: 'Hutan Alam',
      color_hex: '#14532D',
    })
    expect(resolveLandCoverClassMeta(76, datasetClasses)).toEqual({
      class_id: 76,
      class_name: 'Hutan Rawa Gambut',
      color_hex: '#1F6E5A',
    })
    expect(resolveLandCoverClassMeta(99, datasetClasses)).toEqual({
      class_id: 99,
      class_name: 'Kelas 99',
      color_hex: '#64748B',
    })
  })

  it('colorizes MapBiomas classes, masks nodata/cloud, and dims non-highlighted pixels', () => {
    const palette = buildLandCoverColorLookup([
      { class_id: 3, color_hex: '#14532D' },
      { class_id: 35, color_hex: '#C27D2C' },
    ])

    // Pixels: [nodata=0, cloud=27, forest=3, palm=35]
    const values = new Uint8Array([0, 27, 3, 35])
    const rgba = colorizeLandCoverBuffer(values, palette)

    // 0 and 27 are fully transparent
    expect(rgba[3]).toBe(0)
    expect(rgba[7]).toBe(0)

    // Class 3 -> #14532D (20, 83, 45, 255)
    expect([rgba[8], rgba[9], rgba[10], rgba[11]]).toEqual([20, 83, 45, 255])
    // Class 35 -> #C27D2C (194, 125, 44, 255)
    expect([rgba[12], rgba[13], rgba[14], rgba[15]]).toEqual([
      194, 125, 44, 255,
    ])

    // With highlightClassId=3: class 3 stays vivid, class 35 dims to muted slate alpha 56
    const highlighted = colorizeLandCoverBuffer(values, palette, {
      highlightClassId: 3,
    })
    expect([highlighted[8], highlighted[9], highlighted[10], highlighted[11]]).toEqual(
      [20, 83, 45, 255],
    )
    expect(highlighted[15]).toBe(56)
  })

  it('interpolates continuous AGBC densities and masks nodata (-9999) and NaN', () => {
    const values = new Float32Array([-9999, Number.NaN, 0, 180])
    const rgba = colorizeAgbcBuffer(values, 0, 180, -9999)

    // nodata & NaN transparent
    expect(rgba[3]).toBe(0)
    expect(rgba[7]).toBe(0)

    // 0 -> start of emerald ramp (#ECFDF5)
    expect([rgba[8], rgba[9], rgba[10], rgba[11]]).toEqual([
      ...hexToRgb('#ECFDF5'),
      255,
    ])

    // 180 -> end of emerald ramp (#064E3B)
    expect([rgba[12], rgba[13], rgba[14], rgba[15]]).toEqual([
      ...hexToRgb('#064E3B'),
      255,
    ])
  })
})
