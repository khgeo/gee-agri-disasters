// Chapter 10, Script 10.1: three-month SPI from CHIRPS (gamma method)
// Study area: Cambodia; target: July to September of TARGET_YEAR
// Baseline: 1991 to 2020
var TARGET_YEAR = 2023;
var START_MONTH = 7, N_MONTHS = 3;
var BASE_START = 1991, BASE_END = 2020;
var cambodia = ee.FeatureCollection('FAO/GAUL/2015/level0')
  .filter(ee.Filter.eq('ADM0_NAME', 'Cambodia'));

var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY').select('precipitation');
function periodTotal(year) {
  var start = ee.Date.fromYMD(year, START_MONTH, 1);
  return chirps.filterDate(start, start.advance(N_MONTHS, 'month')).sum()
    .rename('P').set('year', year);
}
var baseline = ee.ImageCollection(ee.List.sequence(BASE_START, BASE_END).map(periodTotal));
var target = periodTotal(TARGET_YEAR);

// Gamma parameters by maximum likelihood (Thom approximation), ignoring zero totals
var pos = baseline.map(function(img) { return img.updateMask(img.gt(0)); });
var meanP = pos.mean();
var meanLn = pos.map(function(img) { return img.log(); }).mean();
var A = meanP.log().subtract(meanLn);
var alpha = A.multiply(4).divide(3).add(1).sqrt().add(1).divide(A.multiply(4));
var beta = meanP.divide(alpha);
var q = baseline.map(function(img) { return img.eq(0); }).mean();

// Gamma CDF via the regularised lower incomplete gamma function, then to a normal deviate
var G = alpha.gammainc(target.divide(beta));     // check argument order in the API docs
var H = q.add(q.multiply(-1).add(1).multiply(G));
var spi = H.multiply(2).subtract(1).clamp(-0.9999, 0.9999).erfInv().multiply(Math.SQRT2)
  .rename('SPI3').clip(cambodia);

Map.centerObject(cambodia, 7);
Map.addLayer(spi, {min: -2.5, max: 2.5,
  palette: ['#8c510a', '#d8b365', '#f6e8c3', '#f5f5f5', '#c7eae5', '#5ab4ac', '#01665e']},
  'SPI-3, Jul to Sep ' + TARGET_YEAR);
