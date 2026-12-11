// Chapter 7, Script 7.1: stage-aligned indices using the Chapter 5 planting date
// Study area: Kak commune and surrounding communes, Basedth district, Kampong Speu
// Data: Sentinel-2 SR Harmonized + Cloud Score+, SOS from Chapter 5
// Output: peak-stage NDVI, EVI, NDRE and observation counts (asset)

var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var YEAR = 2023;                                   // season of the household survey
var aoi = ee.FeatureCollection(ASSET_ROOT + 'KH_Khum')   // or the official commune layer
  .filter(ee.Filter.eq('DIS_NAME', 'Basedth')).geometry();
var sos = ee.Image(ASSET_ROOT + 'KampongSpeu_SOS_' + YEAR + 'wet').select('sos_doy');
var STAGE_START = 50, STAGE_END = 80;              // days after SOS: panicle initiation to heading

var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi)
  .filterDate(YEAR + '-06-01', (YEAR + 1) + '-01-31')
  .linkCollection(csPlus, ['cs_cdf'])
  .map(function(img) {
    var r = img.select(['B2', 'B4', 'B5', 'B8', 'B8A', 'B11']).divide(10000);
    var ndvi = r.normalizedDifference(['B8', 'B4']).rename('NDVI');
    var evi = r.expression('2.5 * (N - R) / (N + 6 * R - 7.5 * B + 1)',
      {N: r.select('B8'), R: r.select('B4'), B: r.select('B2')}).rename('EVI');
    var ndre = r.normalizedDifference(['B8A', 'B5']).rename('NDRE');
    var doy = ee.Date(img.get('system:time_start')).difference(ee.Date(YEAR + '-01-01'), 'day').add(1);
    var daysAfterSos = ee.Image.constant(doy).subtract(sos);
    var inStage = daysAfterSos.gte(STAGE_START).and(daysAfterSos.lte(STAGE_END));
    return ee.Image.cat([ndvi, evi, ndre])
      .updateMask(img.select('cs_cdf').gte(0.60))
      .updateMask(inStage);
  });

var stage = ee.Image.cat([
  s2.select(['NDVI', 'EVI', 'NDRE']).reduce(ee.Reducer.percentile([90]))
    .rename(['NDVI_p90', 'EVI_p90', 'NDRE_p90']),
  s2.select('NDVI').count().rename('n_obs')
]).updateMask(sos.mask()).clip(aoi);

Map.centerObject(aoi, 11);
Map.addLayer(stage.select('EVI_p90'), {min: 0.2, max: 0.7, palette: ['#d7191c', '#ffffbf', '#1a9641']},
             'EVI at panicle initiation to heading');
Map.addLayer(stage.select('n_obs'), {min: 0, max: 4, palette: ['#d7191c', '#1a9641']}, 'Clear observations', false);

Export.image.toAsset({image: stage.toFloat(), description: 'Basedth_stage_indices_' + YEAR,
  assetId: ASSET_ROOT + 'Basedth_stage_indices_' + YEAR, region: aoi,
  scale: 10, crs: 'EPSG:32648', maxPixels: 1e10});
