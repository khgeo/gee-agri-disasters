// Chapter 3, Script 3.1: clear Sentinel-2 observations per month
// Study area: Takeo province (change ADM1_NAME to test others)
// Data: Sentinel-2 SR Harmonized, Cloud Score+
// Output: chart and CSV of the median monthly clear-observation count

var YEAR = 2024;
var CLEAR_THRESHOLD = 0.60;
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.eq('ADM1_NAME', 'Takeo')).geometry();

var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi)
  .filterDate(YEAR + '-01-01', (YEAR + 1) + '-01-01')
  .linkCollection(csPlus, ['cs_cdf'])
  .map(function(img) {
    return img.select('cs_cdf').gte(CLEAR_THRESHOLD).selfMask().rename('clear')
              .copyProperties(img, ['system:time_start']);
  });

var months = ee.List.sequence(1, 12);
var monthly = ee.FeatureCollection(months.map(function(m) {
  var count = s2.filter(ee.Filter.calendarRange(m, m, 'month')).count();
  var median = count.reduceRegion({
    reducer: ee.Reducer.median(), geometry: aoi,
    scale: 200, crs: 'EPSG:32648', maxPixels: 1e9
  }).get('clear');
  return ee.Feature(null, {month: m, median_clear: median});
}));

print(ui.Chart.feature.byFeature(monthly, 'month', 'median_clear')
  .setChartType('ColumnChart')
  .setOptions({title: 'Median clear Sentinel-2 observations per pixel, ' + YEAR,
               hAxis: {title: 'Month'}, vAxis: {title: 'Clear observations'},
               legend: {position: 'none'}}));

Export.table.toDrive({collection: monthly, description: 'S2_clear_by_month_' + YEAR,
                      fileFormat: 'CSV'});
