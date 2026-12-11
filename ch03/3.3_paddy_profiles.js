// Chapter 3, Script 3.3: NDVI and VH profiles for two paddy types
// Data: Sentinel-2 SR Harmonized + Cloud Score+, Sentinel-1 GRD
// Output: two charts, and a CSV of values per field and date

// ---- Parameters: REPLACE these with verified field locations ----
var fields = ee.FeatureCollection([
  ee.Feature(ee.Geometry.Point([104.70, 10.95]).buffer(30), {type: 'rainfed'}),   // placeholder
  ee.Feature(ee.Geometry.Point([103.10, 13.05]).buffer(30), {type: 'irrigated'})  // placeholder
]);
var START = '2023-05-01';
var END = '2025-05-01';

// ---- Sentinel-2 NDVI ----
var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var ndvi = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(fields).filterDate(START, END)
  .linkCollection(csPlus, ['cs_cdf'])
  .map(function(img) {
    return img.normalizedDifference(['B8', 'B4']).rename('NDVI')
      .updateMask(img.select('cs_cdf').gte(0.60))
      .copyProperties(img, ['system:time_start']);
  });

// ---- Sentinel-1 VH (gamma0, one orbit direction for consistency) ----
var vh = ee.ImageCollection('COPERNICUS/S1_GRD')
  .filterBounds(fields).filterDate(START, END)
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'))
  .filter(ee.Filter.eq('orbitProperties_pass', 'DESCENDING'))
  .map(function(img) {
    var cosA = img.select('angle').multiply(Math.PI / 180).cos();
    var lin = ee.Image(10).pow(img.select('VH').divide(10)).divide(cosA);
    return lin.log10().multiply(10).rename('VH')
      .copyProperties(img, ['system:time_start']);
  });

// ---- Charts ----
print(ui.Chart.image.seriesByRegion({
  imageCollection: ndvi, regions: fields, reducer: ee.Reducer.mean(),
  band: 'NDVI', scale: 10, seriesProperty: 'type'
}).setOptions({title: 'Sentinel-2 NDVI (clear observations only)', lineWidth: 0, pointSize: 3}));

print(ui.Chart.image.seriesByRegion({
  imageCollection: vh, regions: fields, reducer: ee.Reducer.mean(),
  band: 'VH', scale: 10, seriesProperty: 'type'
}).setOptions({title: 'Sentinel-1 VH gamma0 (dB), descending', lineWidth: 1, pointSize: 2}));

// ---- Table export: one row per field and date ----
function sampleSeries(col, band) {
  return col.map(function(img) {
    return img.reduceRegions({collection: fields, reducer: ee.Reducer.mean(), scale: 10})
      .map(function(f) {
        return f.set('date', img.date().format('YYYY-MM-dd'), 'band', band)
                .setGeometry(null);
      });
  }).flatten().filter(ee.Filter.notNull(['mean']));
}
Export.table.toDrive({
  collection: sampleSeries(ndvi, 'NDVI').merge(sampleSeries(vh, 'VH')),
  description: 'Ch3_paddy_profiles', fileFormat: 'CSV'
});
