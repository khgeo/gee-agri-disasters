// Chapter 2, Script 2.1: national dry-season composite with clear-observation count
// Study area: Cambodia
// Data: Sentinel-2 SR Harmonized, Cloud Score+
// Output: 6-band median composite and clear-count layer (asset and GeoTIFF)

// ---- Parameters ----
var START = '2024-11-01';
var END = '2025-05-01';
var CLEAR_THRESHOLD = 0.60;
var BANDS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];
var EXPORT_SCALE = 10;
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';  // change to your own project

var cambodia = ee.FeatureCollection('FAO/GAUL/2015/level0')
  .filter(ee.Filter.eq('ADM0_NAME', 'Cambodia'));
var region = cambodia.geometry();

var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');

var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(region)
  .filterDate(START, END)
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 80))
  .linkCollection(csPlus, ['cs_cdf'])
  .map(function(img) {
    return img.updateMask(img.select('cs_cdf').gte(CLEAR_THRESHOLD))
              .select(BANDS).divide(10000)
              .copyProperties(img, ['system:time_start']);
  });

print('Sentinel-2 images used:', s2.size());

var composite = s2.median().clip(region);
var clearCount = s2.select('B4').count().rename('n_clear').clip(region);

// ---- Display ----
Map.centerObject(cambodia, 7);
Map.addLayer(composite, {bands: ['B4', 'B3', 'B2'], min: 0.02, max: 0.18}, 'True colour');
Map.addLayer(composite, {bands: ['B11', 'B8', 'B4'], min: 0.02, max: 0.40}, 'SWIR false colour', false);
Map.addLayer(clearCount, {min: 0, max: 40, palette: ['#d7191c', '#fdae61', '#a6d96a', '#1a9641']},
             'Clear observations', false);

// ---- Summary of clear observations (coarse scale is enough for a summary) ----
print('Clear observations per pixel (percentiles):', clearCount.reduceRegion({
  reducer: ee.Reducer.percentile([5, 25, 50, 75, 95]),
  geometry: region, scale: 500, crs: 'EPSG:32648', maxPixels: 1e9
}));

// ---- Exports ----
Export.image.toAsset({
  image: composite.addBands(clearCount).toFloat(),
  description: 'S2_dry_2024_25_composite',
  assetId: ASSET_ROOT + 'S2_dry_2024_25_composite',
  region: region, scale: EXPORT_SCALE, crs: 'EPSG:32648', maxPixels: 1e11
});
Export.image.toDrive({
  image: composite.multiply(10000).toInt16(),       // compact integer GeoTIFF
  description: 'S2_dry_2024_25_composite_int16',
  region: region, scale: EXPORT_SCALE, crs: 'EPSG:32648', maxPixels: 1e11,
  fileFormat: 'GeoTIFF', formatOptions: {cloudOptimized: true}
});
