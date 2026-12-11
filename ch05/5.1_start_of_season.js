// Chapter 5, Script 5.1: rice start-of-season (planting date) from Sentinel-1
// Study area: Battambang; season: 2026 wet season
// Data: Sentinel-1 GRD (VH), rice mask from Chapter 4
// Output: SOS day of year, rise (quality) and VH minimum; asset and GeoTIFF

// ---- Parameters ----
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', ['Battambang', 'Batdambang'])).geometry();
var riceMask = ee.Image(ASSET_ROOT + 'Battambang_rice_2024').eq(0);  // use the same-year map if available

var SEASON_START = '2026-05-01';   // candidate minima searched in this window
var SEASON_END   = '2026-10-31';
var DATA_END     = '2027-01-15';   // extra data so late crops can show their rise
var FLOOD_DB = -20;                // F: VH below this looks flooded
var RISE_DB  = 4;                  // R: required rise after the minimum
var RISE_MIN_DAYS = 20, RISE_MAX_DAYS = 70;
var SMOOTH_DAYS = 8;               // +/- days for temporal median smoothing
var DAY = 24 * 60 * 60 * 1000;

// ---- Sentinel-1 VH gamma0 with day of year ----
var vh = ee.ImageCollection('COPERNICUS/S1_GRD')
  .filterBounds(aoi)
  .filterDate(SEASON_START, DATA_END)
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'))
  .map(function(img) {
    var cosA = img.select('angle').multiply(Math.PI / 180).cos();
    var g0 = ee.Image(10).pow(img.select('VH').divide(10)).divide(cosA).log10().multiply(10);
    var doy = ee.Date(img.get('system:time_start')).getRelative('day', 'year').add(1);
    return g0.rename('VH').addBands(ee.Image.constant(doy).rename('doy').toInt16())
      .updateMask(riceMask)
      .copyProperties(img, ['system:time_start']);
  });

// ---- Temporal median smoothing: combines nearby passes and reduces speckle ----
var near = ee.Filter.maxDifference({difference: SMOOTH_DAYS * DAY,
  leftField: 'system:time_start', rightField: 'system:time_start'});
var smooth = ee.ImageCollection(ee.Join.saveAll('nb').apply(vh, vh, near).map(function(img) {
  img = ee.Image(img);
  var med = ee.ImageCollection.fromImages(img.get('nb')).select('VH').median();
  return med.rename('VHs').addBands(img.select('doy'))
            .copyProperties(img, ['system:time_start']);
})).map(function(img) {
  var t = ee.Number(img.get('system:time_start'));
  return img.set('t_lo', t.add(RISE_MIN_DAYS * DAY), 't_hi', t.add(RISE_MAX_DAYS * DAY));
});

// ---- For each candidate date, attach the acquisitions 20 to 70 days later ----
var laterWindow = ee.Filter.and(
  ee.Filter.lessThanOrEquals({leftField: 't_lo', rightField: 'system:time_start'}),
  ee.Filter.greaterThanOrEquals({leftField: 't_hi', rightField: 'system:time_start'}));
var primaries = smooth.filterDate(SEASON_START, SEASON_END);
var joined = ee.ImageCollection(ee.Join.saveAll('after').apply(primaries, smooth, laterWindow))
  .map(function(img) { return img.set('n_after', ee.List(img.get('after')).size()); })
  .filter(ee.Filter.gte('n_after', 2));

// ---- Candidate test and quality score ----
var candidates = joined.map(function(img) {
  img = ee.Image(img);
  var after = ee.ImageCollection.fromImages(img.get('after')).select('VHs');
  var rise = after.max().subtract(img.select('VHs'));
  var ok = img.select('VHs').lt(FLOOD_DB)
    .and(rise.gte(RISE_DB))
    .and(after.count().gte(2));
  return rise.rename('rise')
    .addBands(img.select('doy').rename('sos_doy'))
    .addBands(img.select('VHs').rename('vh_min'))
    .updateMask(ok);
});

// ---- Pick, per pixel, the candidate with the largest rise ----
var sos = candidates.qualityMosaic('rise').clip(aoi);
var detected = sos.select('sos_doy').mask().unmask(0).and(riceMask);

print('Primary dates searched:', primaries.size());
var share = detected.multiply(ee.Image.pixelArea()).addBands(riceMask.multiply(ee.Image.pixelArea()))
  .reduceRegion({reducer: ee.Reducer.sum().repeat(2), geometry: aoi,
                 scale: 20, crs: 'EPSG:32648', maxPixels: 1e11, tileScale: 4});
print('Rice area with a detected SOS (fraction):',
  ee.Number(ee.List(share.get('sum')).get(0)).divide(ee.List(share.get('sum')).get(1)));

// ---- Display ----
var sosVis = {min: 121, max: 305,   // 1 May to 1 November
  palette: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725']};
Map.centerObject(aoi, 9);
Map.addLayer(sos.select('sos_doy'), sosVis, 'Start of season (day of year)');
Map.addLayer(sos.select('rise'), {min: 3, max: 10, palette: ['#fee8c8', '#e34a33']},
             'Rise (quality)', false);

// ---- Export ----
Export.image.toAsset({
  image: sos.toFloat(), description: 'Battambang_SOS_2026wet',
  assetId: ASSET_ROOT + 'Battambang_SOS_2026wet',
  region: aoi, scale: 20, crs: 'EPSG:32648', maxPixels: 1e11
});
Export.image.toDrive({
  image: sos.select('sos_doy').toInt16(), description: 'Battambang_SOS_2026wet_doy',
  region: aoi, scale: 20, crs: 'EPSG:32648', maxPixels: 1e11,
  fileFormat: 'GeoTIFF', formatOptions: {cloudOptimized: true}
});
