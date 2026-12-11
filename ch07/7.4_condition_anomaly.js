// Script 7.4: condition anomaly (needs SOS maps for each baseline year)
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var YEAR = 2023;   // season of the household survey
var aoi = ee.FeatureCollection(ASSET_ROOT + 'KH_Khum')
  .filter(ee.Filter.eq('DIS_NAME', 'Basedth')).geometry();
var MODULE_ROOT = 'users/YOUR-USERNAME/gee-agri-disasters:modules/';  // your Earth Engine repository
var eviLib = require(MODULE_ROOT + 'stageEvi');
function stageEvi(year) {
  return eviLib.stageEvi(aoi, ee.Image(ASSET_ROOT + 'KampongSpeu_SOS_' + year + 'wet'), year);
}

// Chapter 7, Script 7.4: stage-aligned EVI anomaly against a multi-year baseline
// stageEvi(year) returns EVI_p90 at 50 to 80 days after SOS for that year (Script 7.1 as a function)
var BASE_YEARS = [2019, 2020, 2021, 2022];
var baseline = ee.ImageCollection(BASE_YEARS.map(function(y) { return stageEvi(y); }));
var baseMean = baseline.mean();
var baseSd = baseline.reduce(ee.Reducer.stdDev());
var anomaly = stageEvi(YEAR).subtract(baseMean).divide(baseSd.max(0.02)).rename('EVI_z');

Map.addLayer(anomaly, {min: -2, max: 2,
  palette: ['#b2182b', '#ef8a62', '#f7f7f7', '#67a9cf', '#2166ac']}, 'EVI anomaly (z)');
