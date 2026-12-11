// Script 4.2: stratified random sample (run after 4.1)
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', ['Battambang', 'Batdambang'])).geometry();

// Chapter 4, Script 4.2: stratified random sample for accuracy assessment
var map2024 = ee.Image(ASSET_ROOT + 'Battambang_rice_2024');
var sample = map2024.stratifiedSample({
  numPoints: 0, classBand: 'class', region: aoi,
  classValues: [0, 1, 2, 3, 4], classPoints: [150, 100, 75, 50, 50],
  scale: 10, projection: 'EPSG:32648', seed: 7, geometries: true, tileScale: 4
}).map(function(f) { return f.set('map', f.get('class')).set('ref', -1); });

Export.table.toDrive({collection: sample.select(['map', 'ref']),
  description: 'Battambang_2024_validation_points', fileFormat: 'GeoJSON'});
