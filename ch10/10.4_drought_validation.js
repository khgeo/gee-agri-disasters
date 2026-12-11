// Script 10.4: drought validation (includes 10.2 and 10.3)
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var cambodia = ee.FeatureCollection('FAO/GAUL/2015/level0')
  .filter(ee.Filter.eq('ADM0_NAME', 'Cambodia'));
Map.centerObject(cambodia, 7);

// Chapter 10, Script 10.2: MODIS VCI, TCI and VHI for a target period
// Data: MOD13Q1 (16-day NDVI, 250 m), MOD11A2 (8-day LST, 1 km)
var T_START = '-08-01', T_END = '-09-15';          // target window each year
var YEARS = ee.List.sequence(2001, 2025);

var ndviCol = ee.ImageCollection('MODIS/061/MOD13Q1').select(['NDVI', 'SummaryQA']);
var lstCol = ee.ImageCollection('MODIS/061/MOD11A2').select(['LST_Day_1km', 'QC_Day']);

function windowMean(year) {
  year = ee.Number(year).format('%d');
  var start = ee.Date(year.cat(T_START)), end = ee.Date(year.cat(T_END));
  var ndvi = ndviCol.filterDate(start, end).map(function(img) {
    return img.select('NDVI').multiply(0.0001).updateMask(img.select('SummaryQA').lte(1));
  }).max();                                         // max reduces residual cloud effects
  var lst = lstCol.filterDate(start, end).map(function(img) {
    var good = img.select('QC_Day').bitwiseAnd(3).lte(1);
    return img.select('LST_Day_1km').multiply(0.02).subtract(273.15).updateMask(good);
  }).mean();
  return ndvi.rename('NDVI').addBands(lst.rename('LST')).set('year', ee.Number.parse(year));
}
var stack = ee.ImageCollection(YEARS.map(windowMean));
var nMin = stack.select('NDVI').min(), nMax = stack.select('NDVI').max();
var tMin = stack.select('LST').min(), tMax = stack.select('LST').max();

function vhiFor(year) {
  var img = stack.filter(ee.Filter.eq('year', year)).first();
  var vci = ee.Image(img).select('NDVI').subtract(nMin).divide(nMax.subtract(nMin)).multiply(100);
  var tci = tMax.subtract(ee.Image(img).select('LST')).divide(tMax.subtract(tMin)).multiply(100);
  return vci.rename('VCI').addBands(tci.rename('TCI'))
    .addBands(vci.multiply(0.5).add(tci.multiply(0.5)).rename('VHI'));
}
var vhi2019 = vhiFor(2019).clip(cambodia);
Map.addLayer(vhi2019.select('VHI'), {min: 0, max: 80,
  palette: ['#67000d', '#d7301f', '#fc8d59', '#fdd49e', '#d9f0a3', '#41ab5d']}, 'VHI Aug to Sep 2019');

// Chapter 10, Script 10.3: field-scale VHI for Kak commune (rice pixels only)
// Data: Sentinel-2 SR Harmonized + Cloud Score+, Landsat 8/9 C2 L2, rice mask
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var kak = ee.FeatureCollection(ASSET_ROOT + 'KH_Khum')
  .filter(ee.Filter.eq('KHUM_NAME', 'Kak')).geometry().buffer(2000);
var riceMask = ee.Image(ASSET_ROOT + 'KampongSpeu_rice_wet').eq(0);
var W_START = '-08-01', W_END = '-09-30';
var YEARS = ee.List.sequence(2013, 2025);

var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
function s2Ndvi(start, end) {
  return ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED').filterBounds(kak).filterDate(start, end)
    .linkCollection(csPlus, ['cs_cdf'])
    .map(function(img) {
      // Approximate harmonisation of Sentinel-2 NDVI to Landsat OLI (check coefficients)
      return img.normalizedDifference(['B8A', 'B4']).multiply(0.9605).add(0.0029)
        .rename('NDVI').updateMask(img.select('cs_cdf').gte(0.60));
    });
}
function landsat(start, end) {
  return ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
    .merge(ee.ImageCollection('LANDSAT/LC09/C02/T1_L2'))
    .filterBounds(kak).filterDate(start, end)
    .map(function(img) {
      var qa = img.select('QA_PIXEL');
      var clear = qa.bitwiseAnd(1 << 1).eq(0).and(qa.bitwiseAnd(1 << 3).eq(0))
        .and(qa.bitwiseAnd(1 << 4).eq(0));
      var sr = img.select(['SR_B5', 'SR_B4']).multiply(0.0000275).add(-0.2);
      var ndvi = sr.normalizedDifference(['SR_B5', 'SR_B4']).rename('NDVI');
      var lst = img.select('ST_B10').multiply(0.00341802).add(149.0).subtract(273.15).rename('LST');
      return ndvi.addBands(lst).updateMask(clear);
    });
}
function yearStack(year) {
  year = ee.Number(year).format('%d');
  var start = ee.Date(year.cat(W_START)), end = ee.Date(year.cat(W_END));
  var ls = landsat(start, end);
  var ndvi = ls.select('NDVI').merge(s2Ndvi(start, end))
    .reduce(ee.Reducer.percentile([90])).rename('NDVI');
  var lst = ls.select('LST').median().rename('LST');
  return ndvi.addBands(lst).set('year', ee.Number.parse(year));
}
var stackHR = ee.ImageCollection(YEARS.map(yearStack));
var nMinHR = stackHR.select('NDVI').reduce(ee.Reducer.percentile([2]));
var nMaxHR = stackHR.select('NDVI').reduce(ee.Reducer.percentile([98]));
var tMinHR = stackHR.select('LST').reduce(ee.Reducer.percentile([2]));
var tMaxHR = stackHR.select('LST').reduce(ee.Reducer.percentile([98]));

function dVHI(year, alphaW) {
  var img = ee.Image(stackHR.filter(ee.Filter.eq('year', year)).first());
  var vci = img.select('NDVI').subtract(nMinHR).divide(nMaxHR.subtract(nMinHR)).multiply(100).clamp(0, 100);
  var tci = tMaxHR.subtract(img.select('LST')).divide(tMaxHR.subtract(tMinHR)).multiply(100).clamp(0, 100);
  return vci.multiply(alphaW).add(tci.multiply(1 - alphaW)).rename('dVHI')
    .addBands(vci.rename('VCI')).addBands(tci.rename('TCI'))
    .updateMask(riceMask).clip(kak);
}
var result = dVHI(2023, 0.5);
Map.centerObject(kak, 13);
Map.addLayer(result.select('dVHI'), {min: 0, max: 80,
  palette: ['#67000d', '#d7301f', '#fc8d59', '#fdd49e', '#d9f0a3', '#41ab5d']}, 'Field-scale VHI 2023');

// Chapter 10, Script 10.4: index values at surveyed households' fields
// fields: polygons with 'hh_id', 'drought_reported' (0/1) and 'yield_t_ha'
var fields = ee.FeatureCollection(ASSET_ROOT + 'Kak_fields_2023');
var modisVhi = vhiFor(2023).select('VHI').rename('VHI_modis');
var values = result.addBands(modisVhi).reduceRegions({
  collection: fields, reducer: ee.Reducer.mean(), scale: 10, crs: 'EPSG:32648'
});
Export.table.toDrive({collection: values, description: 'Kak_drought_validation_2023',
                      fileFormat: 'CSV'});
