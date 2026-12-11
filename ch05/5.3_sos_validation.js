// Script 5.3: SOS validation
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';

// Chapter 5, Script 5.3: validation against farmer-reported planting dates
// fieldRecords: points with 'reported_doy' (day of year) and 'method'
var fieldRecords = ee.FeatureCollection(ASSET_ROOT + 'Battambang_2026_planting_records');
var sosImg = ee.Image(ASSET_ROOT + 'Battambang_SOS_2026wet');
var compared = sosImg.select(['sos_doy', 'rise']).sampleRegions({
  collection: fieldRecords, properties: ['reported_doy', 'method'], scale: 20, geometries: true
}).map(function(f) {
  return f.set('error', ee.Number(f.get('sos_doy')).subtract(f.get('reported_doy')));
});

var errors = compared.aggregate_array('error');
var absErr = errors.map(function(e) { return ee.Number(e).abs(); });
print('Matched fields:', compared.size(), 'of', fieldRecords.size());
print('Bias (days, + means detected later):', errors.reduce(ee.Reducer.mean()));
print('Mean absolute error (days):', absErr.reduce(ee.Reducer.mean()));
print('Within +/- 12 days (fraction):',
  compared.filter(ee.Filter.rangeContains('error', -12, 12)).size().divide(compared.size()));
print('Errors by planting method:', compared.reduceColumns({
  reducer: ee.Reducer.mean().group({groupField: 1, groupName: 'method'}),
  selectors: ['error', 'method']
}));
