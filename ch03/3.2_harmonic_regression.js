// Script 3.2 (self-contained version): harmonic regression of NDVI
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.eq('ADM1_NAME', 'Takeo')).geometry();
var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var s2ndvi = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi).filterDate('2023-01-01', '2025-01-01')
  .linkCollection(csPlus, ['cs_cdf'])
  .map(function(img) {
    return img.normalizedDifference(['B8', 'B4']).rename('NDVI')
      .updateMask(img.select('cs_cdf').gte(0.60))
      .copyProperties(img, ['system:time_start']);
  });

// Chapter 3, Script 3.2: harmonic regression of NDVI
// Input: s2ndvi, masked Sentinel-2 with an NDVI band (see Chapter 2)
var HARMONICS = 2;
var T0 = ee.Date('2023-01-01');

var names = ['constant', 't'];
for (var k = 1; k <= HARMONICS; k++) { names.push('cos' + k, 'sin' + k); }

function addTerms(img) {
  var t = ee.Date(img.get('system:time_start')).difference(T0, 'year');
  var terms = ee.Image.constant(1).addBands(ee.Image.constant(t));
  for (var k = 1; k <= HARMONICS; k++) {
    var w = ee.Number(t).multiply(2 * Math.PI * k);
    terms = terms.addBands(ee.Image.constant(w.cos())).addBands(ee.Image.constant(w.sin()));
  }
  return terms.rename(names).toFloat().addBands(img.select('NDVI'))
              .updateMask(img.select('NDVI').mask());
}

var withTerms = s2ndvi.filterDate('2023-01-01', '2025-01-01').map(addTerms);
var fit = withTerms.select(names.concat(['NDVI']))
  .reduce(ee.Reducer.linearRegression({numX: names.length, numY: 1}));
var coefs = fit.select('coefficients').arrayProject([0]).arrayFlatten([names]);

// Phenology metrics from the first harmonic
var amplitude1 = coefs.select('cos1').hypot(coefs.select('sin1')).rename('amp1');
var phase1 = coefs.select('sin1').atan2(coefs.select('cos1')).rename('phase1');
// Peak timing as day of year (0 to 365)
var peakDoy = phase1.divide(2 * Math.PI).multiply(365).add(365).mod(365).rename('peak_doy');

Map.centerObject(aoi, 10);
Map.addLayer(amplitude1.clip(aoi), {min: 0, max: 0.3, palette: ['white', 'darkgreen']}, 'Amplitude (1st harmonic)');
Map.addLayer(peakDoy.clip(aoi), {min: 0, max: 365, palette: ['blue', 'cyan', 'yellow', 'red']}, 'Peak day of year', false);
