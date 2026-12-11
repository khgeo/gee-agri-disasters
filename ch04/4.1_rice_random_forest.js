// Chapter 4, Script 4.1: feature stack and Random Forest map, Battambang wet season 2024
// Data: Sentinel-1 GRD, Sentinel-2 SR Harmonized + Cloud Score+, SRTM, JRC GSW
// Inputs: training polygons with properties 'class' (0 to 4) and 'poly_id'
// Output: classified map (asset) and holdout accuracy

// ---- Parameters ----
var YEAR = 2024;
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var trainingPolygons = ee.FeatureCollection(ASSET_ROOT + 'ch4_training_battambang');
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', ['Battambang', 'Batdambang'])).geometry();  // either spelling
var CLASS_NAMES = ['rice', 'other_crop', 'trees', 'water', 'built_bare'];

// ---- Sentinel-1 monthly medians, May to December ----
function gamma0(img) {
  var cosA = img.select('angle').multiply(Math.PI / 180).cos();
  var lin = ee.Image(10).pow(img.select(['VV', 'VH']).divide(10)).divide(cosA);
  return lin.log10().multiply(10).rename(['VV', 'VH'])
            .copyProperties(img, ['system:time_start']);
}
var s1 = ee.ImageCollection('COPERNICUS/S1_GRD')
  .filterBounds(aoi)
  .filterDate(YEAR + '-05-01', YEAR + '-12-31')
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'))
  .map(gamma0);

var months = ee.List.sequence(5, 12);
var s1Monthly = ee.ImageCollection(months.map(function(m) {
  return s1.filter(ee.Filter.calendarRange(m, m, 'month')).median()
           .rename(ee.List(['VV_', 'VH_']).map(function(b) {
             return ee.String(b).cat(ee.Number(m).format('%02d'));
           }));
})).toBands().regexpRename('^[0-9]+_', '');

var vh = s1.select('VH');
var s1Stats = ee.Image.cat([
  vh.min().rename('VH_min'),
  vh.max().rename('VH_max'),
  vh.reduce(ee.Reducer.percentile([90])).subtract(vh.reduce(ee.Reducer.percentile([10])))
    .rename('VH_range'),
  s1.select('VH').mean().subtract(s1.select('VV').mean()).rename('VH_VV_ratio')
]);

// ---- Sentinel-2: dry-season composite (Chapter 2) and wet-season NDVI ----
var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
function s2Masked(start, end) {
  return ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
    .filterBounds(aoi).filterDate(start, end)
    .linkCollection(csPlus, ['cs_cdf'])
    .map(function(img) {
      var r = img.select(['B2', 'B3', 'B4', 'B8', 'B11', 'B12']).divide(10000);
      return r.addBands(r.normalizedDifference(['B8', 'B4']).rename('NDVI'))
              .updateMask(img.select('cs_cdf').gte(0.60));
    });
}
var dry = s2Masked((YEAR - 1) + '-11-01', YEAR + '-05-01').median()
  .rename(['B2_dry', 'B3_dry', 'B4_dry', 'B8_dry', 'B11_dry', 'B12_dry', 'NDVI_dry']);
var wetNdvi = s2Masked(YEAR + '-08-01', YEAR + '-12-01').select('NDVI')
  .reduce(ee.Reducer.percentile([90])).rename('NDVI_wet_p90');

// ---- Terrain and water context ----
var dem = ee.Image('USGS/SRTMGL1_003');
var context = ee.Image.cat([
  dem.rename('elev'),
  ee.Terrain.slope(dem).rename('slope'),
  ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0).rename('water_occ')
]);

var features = ee.Image.cat([s1Monthly, s1Stats, dry, wetNdvi, context])
  .clip(aoi).toFloat();
var FEATURE_NAMES = features.bandNames();
print('Features:', FEATURE_NAMES);

// ---- Split by polygon, then sample pixels ----
var polys = trainingPolygons.randomColumn('split', 42);
var trainPolys = polys.filter(ee.Filter.lt('split', 0.7));
var holdPolys = polys.filter(ee.Filter.gte('split', 0.7));

function samplePixels(fc) {
  return features.sampleRegions({
    collection: fc, properties: ['class', 'poly_id'],
    scale: 10, tileScale: 4, geometries: false
  });
}
var trainPx = samplePixels(trainPolys);
var holdPx = samplePixels(holdPolys);
print('Training pixels by class:', trainPx.aggregate_histogram('class'));

// ---- Train ----
var rf = ee.Classifier.smileRandomForest({
  numberOfTrees: 300, minLeafPopulation: 2, bagFraction: 0.5, seed: 42
}).train({features: trainPx, classProperty: 'class', inputProperties: FEATURE_NAMES});

// ---- Holdout check (for tuning only, not for reporting) ----
var holdCm = holdPx.classify(rf).errorMatrix('class', 'classification', [0, 1, 2, 3, 4]);
print('Holdout overall accuracy:', holdCm.accuracy());
print('Holdout matrix (rows: reference, cols: map):', holdCm);
print('Feature importance:', ee.Dictionary(rf.explain().get('importance')));

// ---- Classify, smooth lightly, export ----
var classified = features.classify(rf).rename('class');
var smoothed = classified.focalMode({radius: 1, kernelType: 'square', units: 'pixels'})
  .rename('class').toByte();

Map.centerObject(aoi, 9);
Map.addLayer(smoothed, {min: 0, max: 4,
  palette: ['#f2d024', '#e08a3c', '#2b7a3d', '#2c7fb8', '#bdbdbd']}, 'Wet season 2024');

Export.image.toAsset({
  image: smoothed, description: 'Battambang_rice_2024',
  assetId: ASSET_ROOT + 'Battambang_rice_2024',
  region: aoi, scale: 10, crs: 'EPSG:32648', maxPixels: 1e11,
  pyramidingPolicy: {'class': 'mode'}
});
