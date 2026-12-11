// Script 5.2: seasons per year and crop calendar
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', ['Battambang', 'Batdambang'])).geometry();
var MODULE_ROOT = 'users/YOUR-USERNAME/gee-agri-disasters:modules/';  // your Earth Engine repository
var sosLib = require(MODULE_ROOT + 'detectSOS');
var riceMask = ee.Image(ASSET_ROOT + 'Battambang_rice_2024').eq(0);  // use an all-season rice mask for full counts
function detectSOS(start, end) { return sosLib.detectSOS(aoi, riceMask, start, end); }

// Chapter 5, Script 5.2: seasons per year and a dekadal crop calendar
// detectSOS(start, end) wraps the candidate and qualityMosaic steps of Script 5.1
// and returns an image with sos_doy, rise and vh_min for that window.
var windows = [
  {name: 'early_wet', start: '2026-04-01', end: '2026-06-30'},
  {name: 'main_wet',  start: '2026-07-01', end: '2026-10-31'},
  {name: 'dry',       start: '2026-11-01', end: '2027-02-28'}
];
var nSeasons = ee.Image(0);
windows.forEach(function(w) {
  var s = detectSOS(w.start, w.end);
  nSeasons = nSeasons.add(s.select('sos_doy').mask().unmask(0));
});
Map.addLayer(nSeasons.updateMask(nSeasons.gt(0)),
  {min: 1, max: 3, palette: ['#fee391', '#fe9929', '#993404']}, 'Rice crops per year');

// Dekadal calendar for the main wet season, by district
var districts = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filterBounds(aoi);
var mainSos = detectSOS('2026-07-01', '2026-10-31').select('sos_doy');
var dekad = mainSos.subtract(1).divide(10).floor().add(1).toInt().rename('dekad');
var calendar = dekad.reduceRegions({
  collection: districts, reducer: ee.Reducer.frequencyHistogram(),
  scale: 20, crs: 'EPSG:32648', tileScale: 4
});
Export.table.toDrive({collection: calendar.select(['ADM2_NAME', 'histogram']),
  description: 'Battambang_SOS_calendar_2026', fileFormat: 'CSV'});

print(ui.Chart.image.histogram({image: mainSos, region: aoi, scale: 100,
  minBucketWidth: 10}).setOptions({title: 'Main wet-season planting dates (day of year)',
  hAxis: {title: 'Day of year'}, vAxis: {title: 'Pixels (100 m sample)'}}));
