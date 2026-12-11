// Cloud masks for Sentinel-2 (Cloud Score+) and Landsat Collection 2 (Chapter 2)

var CLEAR_THRESHOLD = 0.60;   // 0.50 keeps more data; 0.65 is stricter

var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');

function maskS2csPlus(img) {
  return img.updateMask(img.select('cs_cdf').gte(CLEAR_THRESHOLD))
            .select('B.*')
            .divide(10000)                       // reflectance 0 to 1
            .copyProperties(img, ['system:time_start']);
}

function maskLandsatC2(img) {
  var qa = img.select('QA_PIXEL');
  var clear = qa.bitwiseAnd(1 << 1).eq(0)      // not dilated cloud
    .and(qa.bitwiseAnd(1 << 3).eq(0))          // not cloud
    .and(qa.bitwiseAnd(1 << 4).eq(0));         // not cloud shadow
  var sr = img.select('SR_B.').multiply(0.0000275).add(-0.2);   // reflectance
  var st = img.select('ST_B10').multiply(0.00341802).add(149.0); // kelvin
  return img.addBands(sr, null, true).addBands(st, null, true)
            .updateMask(clear)
            .copyProperties(img, ['system:time_start']);
}

exports.maskS2csPlus = maskS2csPlus;
exports.maskLandsatC2 = maskLandsatC2;
