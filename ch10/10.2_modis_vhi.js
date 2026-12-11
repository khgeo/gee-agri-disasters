// Script 10.2: MODIS VCI, TCI and VHI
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
