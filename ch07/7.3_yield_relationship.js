// Script 7.3: yield relationship (run after 7.1)
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var YEAR = 2023;   // season of the household survey
var aoi = ee.FeatureCollection(ASSET_ROOT + 'KH_Khum')
  .filter(ee.Filter.eq('DIS_NAME', 'Basedth')).geometry();

// Chapter 7, Script 7.3: satellite metrics per surveyed field and a quick linear fit
// fields: polygons with 'hh_id' and 'yield_t_ha' (reported wet-season yield)
var fields = ee.FeatureCollection(ASSET_ROOT + 'Kak_fields_' + YEAR);
var stageImg = ee.Image(ASSET_ROOT + 'Basedth_stage_indices_' + YEAR);
var rise = ee.Image(ASSET_ROOT + 'KampongSpeu_SOS_' + YEAR + 'wet').select('rise');

var table = stageImg.addBands(rise).reduceRegions({
  collection: fields, reducer: ee.Reducer.mean(), scale: 10, crs: 'EPSG:32648'
}).filter(ee.Filter.notNull(['EVI_p90', 'yield_t_ha']));

print('Fields with satellite data:', table.size(), 'of', fields.size());
var fit = table.reduceColumns(ee.Reducer.linearFit(), ['EVI_p90', 'yield_t_ha']);
print('Yield = scale x EVI + offset:', fit);
print(ui.Chart.feature.byFeature(table, 'EVI_p90', 'yield_t_ha')
  .setChartType('ScatterChart')
  .setOptions({title: 'Reported yield vs stage EVI', hAxis: {title: 'EVI (p90, 50 to 80 days after SOS)'},
               vAxis: {title: 'Yield (t/ha)'}, trendlines: {0: {showR2: true}}}));

Export.table.toDrive({collection: table, description: 'Kak_fields_metrics_' + YEAR,
                      fileFormat: 'CSV'});
