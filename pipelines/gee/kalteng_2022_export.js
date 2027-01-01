/**
 * Treemetry — Phase 1 Google Earth Engine Export Pipeline
 * Study Area : Provinsi Kalimantan Tengah (14 Kabupaten/Kota)
 * Epoch      : 2022 (MapBiomas Indonesia Collection 4 × ESA CCI Biomass v6.0)
 *
 * Outputs exported to Google Drive (`CONFIG.DRIVE_FOLDER`):
 *   1. kalteng_crosstab_2022_raw.csv   — ADM2 × MapBiomas class zonal sums (area_ha, agbc_tc)
 *   2. kalteng_admin_2022_raw.geojson  — 14 Kabupaten/Kota boundaries with canonical properties
 *   3. kalteng_mapbiomas_2022_raw.tif  — Clipped MapBiomas Indonesia 2022 raster (uint8, nodata=0)
 *   4. kalteng_agbc_2022_raw.tif       — Clipped AGBC 2022 raster in tC/ha (float32, nodata=-9999)
 *
 * Methodology & Data Contract:
 *   - docs/methodology.md
 *   - pipelines/schemas/stats_schema.md
 *
 * How to run:
 *   1. Open https://code.earthengine.google.com/ and paste this script.
 *   2. Click "Run" and verify the Console shows 14 Kabupaten/Kota matched and preview layers look clean.
 *   3. Open the "Tasks" tab and run all 4 export tasks to Google Drive.
 *   4. Hand off the exported Drive folder to `pipelines/colab/kalteng_2022_pipeline.ipynb`.
 */

// ============================================================================
// 1. CONFIGURATION (Locked Phase 1 Parameters)
// ============================================================================

var CONFIG = {
  EPOCH_YEAR: 2022,
  PROVINCE_NAME: 'Kalimantan Tengah',

  // Primary GEE Assets
  MAPBIOMAS_ASSET:
    'projects/mapbiomas-public/assets/indonesia/lulc/collection4/mapbiomas_indonesia_collection4_coverage_v2',
  MAPBIOMAS_BAND: 'classification_2022',
  ESA_CCI_AGB_ASSET: 'ESA/CCI/Above_Ground_Biomass/V6_0/2022',
  ESA_CCI_AGB_BAND: 'agb',

  // Administrative Boundaries
  // Default: geoBoundaries v6.0.0 ADM1 & ADM2 (CC BY 4.0)
  // Optional: set CUSTOM_ADM2_ASSET to an uploaded BIG/BPS FeatureCollection asset path
  // and update CUSTOM_ADM2_NAME_FIELD (e.g. 'WADMKK' for BIG RBI or 'KAB_KOTA' for BPS).
  GEOBOUNDARIES_ADM1: 'WM/geoLab/geoBoundaries/600/ADM1',
  GEOBOUNDARIES_ADM2: 'WM/geoLab/geoBoundaries/600/ADM2',
  CUSTOM_ADM2_ASSET: null,
  CUSTOM_ADM2_NAME_FIELD: 'WADMKK',

  // IPCC (2006) Carbon Fraction: AGBC (tC/ha) = AGB (Mg/ha) * 0.47
  CARBON_FRACTION: 0.47,

  // MapBiomas class codes to exclude from land accounting (0 = nodata, 27 = Not Observed / Cloud)
  EXCLUDED_CLASSES: [0, 27],

  // Google Drive Export Settings
  DRIVE_FOLDER: 'treemetry_exports_kalteng_2022',
  // Land cover COG export resolution (30m native MapBiomas; change to 100 for lighter web COG)
  EXPORT_LANDCOVER_SCALE: 30,
  // AGBC COG export resolution (100m native ESA CCI Biomass v6.0)
  EXPORT_AGBC_SCALE: 100,
  // Output CRS for raster exports (EPSG:4326 matches WGS 84; Colab can reproject to EPSG:3857 if desired)
  EXPORT_CRS: 'EPSG:4326',
  // NoData sentinel for float32 AGBC GeoTIFF
  AGBC_NODATA: -9999,
};

// Canonical lookup for Central Kalimantan's 14 Kabupaten/Kota.
// Keys are normalized lowercase names stripped of administrative prefixes.
var KALTENG_REGENCY_LOOKUP = ee.Dictionary({
  'barito selatan': { id: 'kt-barito-selatan', name: 'Kab. Barito Selatan' },
  'barito timur': { id: 'kt-barito-timur', name: 'Kab. Barito Timur' },
  'barito utara': { id: 'kt-barito-utara', name: 'Kab. Barito Utara' },
  'gunung mas': { id: 'kt-gunung-mas', name: 'Kab. Gunung Mas' },
  'kapuas': { id: 'kt-kapuas', name: 'Kab. Kapuas' },
  'katingan': { id: 'kt-katingan', name: 'Kab. Katingan' },
  'kotawaringin barat': { id: 'kt-kotawaringin-barat', name: 'Kab. Kotawaringin Barat' },
  'kotawaringin timur': { id: 'kt-kotawaringin-timur', name: 'Kab. Kotawaringin Timur' },
  'lamandau': { id: 'kt-lamandau', name: 'Kab. Lamandau' },
  'murung raya': { id: 'kt-murung-raya', name: 'Kab. Murung Raya' },
  'palangka raya': { id: 'kt-palangka-raya', name: 'Kota Palangka Raya' },
  'palangkaraya': { id: 'kt-palangka-raya', name: 'Kota Palangka Raya' },
  'pulang pisau': { id: 'kt-pulang-pisau', name: 'Kab. Pulang Pisau' },
  'seruyan': { id: 'kt-seruyan', name: 'Kab. Seruyan' },
  'sukamara': { id: 'kt-sukamara', name: 'Kab. Sukamara' },
});

// ============================================================================
// 2. LOAD & NORMALIZE ADMINISTRATIVE BOUNDARIES (14 KABUPATEN/KOTA)
// ============================================================================

function loadRawAdm2() {
  if (CONFIG.CUSTOM_ADM2_ASSET) {
    return ee.FeatureCollection(CONFIG.CUSTOM_ADM2_ASSET);
  }

  // Select Provinsi Kalimantan Tengah polygon from geoBoundaries ADM1
  var kaltengAdm1 = ee
    .FeatureCollection(CONFIG.GEOBOUNDARIES_ADM1)
    .filter(ee.Filter.eq('shapeGroup', 'IDN'))
    .filter(
      ee.Filter.or(
        ee.Filter.eq('shapeName', 'Kalimantan Tengah'),
        ee.Filter.eq('shapeName', 'Central Kalimantan')
      )
    );

  var provinceGeom = kaltengAdm1.geometry();

  // Filter Indonesia ADM2 by centroid-inside-province to avoid pulling bordering
  // regencies from Kalimantan Barat, Kalimantan Selatan, or Kalimantan Timur.
  var idnAdm2 = ee
    .FeatureCollection(CONFIG.GEOBOUNDARIES_ADM2)
    .filter(ee.Filter.eq('shapeGroup', 'IDN'))
    .filterBounds(provinceGeom);

  return idnAdm2
    .map(function (feature) {
      var isInside = feature.geometry().centroid(1000).intersects(provinceGeom, 1000);
      return feature.set('_in_kalteng', isInside);
    })
    .filter(ee.Filter.eq('_in_kalteng', true));
}

function normalizeAdminFeature(feature) {
  var nameField = CONFIG.CUSTOM_ADM2_ASSET ? CONFIG.CUSTOM_ADM2_NAME_FIELD : 'shapeName';
  var rawName = ee.String(feature.get(nameField)).trim();

  // Normalize key: lowercase, strip "kabupaten"/"kab."/"kota" prefix, collapse whitespace
  var normalizedKey = rawName
    .toLowerCase()
    .replace('^(kabupaten|kab\\.?|kota)\\s+', '', 'i')
    .replace('[^a-z0-9\\s]', ' ', 'g')
    .replace('\\s+', ' ', 'g')
    .trim();

  var fallbackSlug = ee.String('kt-').cat(normalizedKey.replace('\\s+', '-', 'g'));
  var fallbackRecord = ee.Dictionary({
    id: fallbackSlug,
    name: rawName,
  });

  var matched = ee.Dictionary(
    ee.Algorithms.If(
      KALTENG_REGENCY_LOOKUP.contains(normalizedKey),
      KALTENG_REGENCY_LOOKUP.get(normalizedKey),
      fallbackRecord
    )
  );

  return ee.Feature(feature.geometry(), {
    id: matched.get('id'),
    name: matched.get('name'),
    level: 'kabupaten',
    source_name: rawName,
  });
}

var adminRegions = loadRawAdm2().map(normalizeAdminFeature).sort('id');
var studyAreaGeom = adminRegions.geometry().dissolve(100);
var exportBounds = studyAreaGeom.bounds(100);

// Sanity check in GEE Console before launching exports
print('Matched Kabupaten/Kota count (expected 14):', adminRegions.size());
print('Matched region IDs:', adminRegions.aggregate_array('id'));
print('Matched region names:', adminRegions.aggregate_array('name'));

// ============================================================================
// 3. LOAD & HARMONIZE RASTERS (EPOCH 2022)
// ============================================================================

// Land Cover: MapBiomas Indonesia Collection 4 (30 m, uint8)
var landCoverRaw = ee
  .Image(CONFIG.MAPBIOMAS_ASSET)
  .select(CONFIG.MAPBIOMAS_BAND)
  .rename('class_id')
  .toUint8();

// Mask out nodata (0) and Not Observed / Cloud (27)
var validLcMask = landCoverRaw.neq(0);
CONFIG.EXCLUDED_CLASSES.forEach(function (excludedCode) {
  validLcMask = validLcMask.and(landCoverRaw.neq(excludedCode));
});

var landCover = landCoverRaw.updateMask(validLcMask).clip(studyAreaGeom);

// Aboveground Biomass: ESA CCI Biomass v6.0 (2022, 100 m, Mg/ha = t/ha)
var agbImage = ee.Image(CONFIG.ESA_CCI_AGB_ASSET).select(CONFIG.ESA_CCI_AGB_BAND);
var agbProj = agbImage.projection();
var agbScale = agbProj.nominalScale();

// Convert AGB (t/ha) -> AGBC (tC/ha) using IPCC (2006) carbon fraction 0.47.
// Non-forest/water pixels with null AGB inside valid land cover are treated as 0 tC/ha
// so area accounting stays complete across all MapBiomas classes.
var agbcDensity = agbImage
  .unmask(0)
  .max(0)
  .multiply(CONFIG.CARBON_FRACTION)
  .updateMask(validLcMask)
  .clip(studyAreaGeom)
  .rename('agbc_tc_ha')
  .toFloat();

print('ESA CCI native CRS & nominal scale (m):', agbProj.crs(), agbScale);

// ============================================================================
// 4. GEODESIC CROSS-TABULATION AT NATIVE ~100 m BIOMASS GRID
// ============================================================================

// Geodesic pixel area in hectares (m^2 / 10,000)
var pixelAreaHa = ee.Image.pixelArea().divide(1e4).updateMask(validLcMask).rename('area_ha');

// Per-pixel AGBC stock in tonnes of carbon (tC = ha * tC/ha)
var pixelAgbcTc = pixelAreaHa.multiply(agbcDensity).rename('agbc_tc');

// Stack [area_ha, agbc_tc, class_id] for grouped sum reduction
var crossTabStack = ee.Image.cat([pixelAreaHa, pixelAgbcTc, landCover]);

var groupedReducer = ee.Reducer.sum().repeat(2).group({
  groupField: 2,
  groupName: 'class_id',
});

var reducedRegions = crossTabStack.reduceRegions({
  collection: adminRegions,
  reducer: groupedReducer,
  crs: agbProj.crs(),
  scale: agbScale,
  tileScale: 4,
});

// Flatten nested group lists into a clean tabular FeatureCollection for CSV export
var crossTabTable = reducedRegions
  .map(function (regionFeature) {
    var regionId = regionFeature.get('id');
    var regionName = regionFeature.get('name');
    var regionLevel = regionFeature.get('level');
    var groups = ee.List(ee.Algorithms.If(regionFeature.get('groups'), regionFeature.get('groups'), []));

    return ee.FeatureCollection(
      groups.map(function (item) {
        var dict = ee.Dictionary(item);
        var sums = ee.List(dict.get('sum'));
        return ee.Feature(null, {
          region_id: regionId,
          region_name: regionName,
          level: regionLevel,
          class_id: ee.Number(dict.get('class_id')).toInt(),
          area_ha: ee.Number(sums.get(0)),
          agbc_tc: ee.Number(sums.get(1)),
        });
      })
    );
  })
  .flatten();

print('Sample cross-tab rows (first 10):', crossTabTable.limit(10));

// ============================================================================
// 5. VISUAL QC PREVIEW IN GEE CODE EDITOR
// ============================================================================

Map.centerObject(adminRegions, 7);

var mapbiomasPalette = [
  '#1F8D49', // 3  Forest Formation
  '#04381D', // 5  Mangrove
  '#7A5900', // 9  Pulpwood Plantation
  '#D89F5C', // 13 Non-Forest Natural Vegetation
  '#FFEFC3', // 21 Other Agriculture
  '#D4271E', // 24 Urban Area
  '#DB4D4F', // 25 Other Non-Vegetation
  '#9C0027', // 30 Mining Pit
  '#091077', // 31 Aquaculture
  '#2532E4', // 33 Water Body
  '#9065D0', // 35 Oil Palm
  '#F272C2', // 40 Rice Paddy
  '#2F7360', // 76 Peat Swamp Forest
];

var mapbiomasClasses = [3, 5, 9, 13, 21, 24, 25, 30, 31, 33, 35, 40, 76];
var remappedLc = landCover.remap(
  mapbiomasClasses,
  ee.List.sequence(0, mapbiomasClasses.length - 1)
);

Map.addLayer(
  remappedLc,
  { min: 0, max: mapbiomasClasses.length - 1, palette: mapbiomasPalette },
  'MapBiomas Indonesia 2022 (Col 4)',
  true
);

Map.addLayer(
  agbcDensity,
  { min: 0, max: 180, palette: ['#ECFDF5', '#A7F3D0', '#34D399', '#059669', '#064E3B'] },
  'ESA CCI AGBC 2022 (tC/ha)',
  false
);

Map.addLayer(
  adminRegions.style({ color: '#0F172A', width: 1.5, fillColor: '00000000' }),
  {},
  'Kalimantan Tengah — 14 Kabupaten/Kota',
  true
);

// ============================================================================
// 6. GOOGLE DRIVE EXPORT TASKS (4 RAW ARTIFACTS FOR COLAB)
// ============================================================================

// Task 1: Zonal Cross-Tabulation Table (CSV)
Export.table.toDrive({
  collection: crossTabTable,
  description: 'kalteng_crosstab_2022_raw',
  folder: CONFIG.DRIVE_FOLDER,
  fileNamePrefix: 'kalteng_crosstab_2022_raw',
  fileFormat: 'CSV',
  selectors: ['region_id', 'region_name', 'level', 'class_id', 'area_ha', 'agbc_tc'],
});

// Task 2: Administrative Boundaries (GeoJSON)
Export.table.toDrive({
  collection: adminRegions.select(['id', 'name', 'level']),
  description: 'kalteng_admin_2022_raw',
  folder: CONFIG.DRIVE_FOLDER,
  fileNamePrefix: 'kalteng_admin_2022_raw',
  fileFormat: 'GeoJSON',
});

// Task 3: Clipped MapBiomas 2022 Land Cover GeoTIFF (uint8, nodata = 0)
Export.image.toDrive({
  image: landCover.unmask(0).toUint8(),
  description: 'kalteng_mapbiomas_2022_raw',
  folder: CONFIG.DRIVE_FOLDER,
  fileNamePrefix: 'kalteng_mapbiomas_2022_raw',
  region: exportBounds,
  scale: CONFIG.EXPORT_LANDCOVER_SCALE,
  crs: CONFIG.EXPORT_CRS,
  maxPixels: 1e10,
  fileFormat: 'GeoTIFF',
  formatOptions: {
    cloudOptimized: false,
    noData: 0,
  },
});

// Task 4: Clipped ESA CCI AGBC 2022 GeoTIFF (float32, tC/ha, nodata = -9999)
Export.image.toDrive({
  image: agbcDensity.unmask(CONFIG.AGBC_NODATA).toFloat(),
  description: 'kalteng_agbc_2022_raw',
  folder: CONFIG.DRIVE_FOLDER,
  fileNamePrefix: 'kalteng_agbc_2022_raw',
  region: exportBounds,
  scale: CONFIG.EXPORT_AGBC_SCALE,
  crs: CONFIG.EXPORT_CRS,
  maxPixels: 1e10,
  fileFormat: 'GeoTIFF',
  formatOptions: {
    cloudOptimized: false,
    noData: CONFIG.AGBC_NODATA,
  },
});
