/**
 * detectSOS: rice start-of-season (planting date) from Sentinel-1 VH
 * Book: Google Earth Engine for Agriculture and Disasters, Chapter 5
 *
 * Usage (paste into a script, or require() from your Earth Engine repository):
 *   var sos = detectSOS(aoi, riceMask, '2026-07-01', '2026-10-31');
 * Returns an image with bands: rise (dB), sos_doy (day of year), vh_min (dB).
 * Day of year counts from 1 January of the year of each acquisition.
 */
var DEFAULTS = {
  floodDb: -20,        // F: smoothed VH below this looks flooded
  riseDb: 4,           // R: required rise after the minimum
  riseMinDays: 20,
  riseMaxDays: 70,
  smoothDays: 8,       // +/- days for temporal median smoothing
  extraDays: 75        // data after the window end, so late crops can show their rise
};

function detectSOS(aoi, mask, start, end, params) {
  var p = {};
  Object.keys(DEFAULTS).forEach(function(k) {
    p[k] = (params && params[k] !== undefined) ? params[k] : DEFAULTS[k];
  });
  var DAY = 24 * 60 * 60 * 1000;
  var dataEnd = ee.Date(end).advance(p.extraDays, 'day');

  var vh = ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(ee.Date(start).advance(-p.smoothDays, 'day'), dataEnd)
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'))
    .map(function(img) {
      var cosA = img.select('angle').multiply(Math.PI / 180).cos();
      var g0 = ee.Image(10).pow(img.select('VH').divide(10)).divide(cosA).log10().multiply(10);
      var doy = ee.Date(img.get('system:time_start')).getRelative('day', 'year').add(1);
      return g0.rename('VH').addBands(ee.Image.constant(doy).rename('doy').toInt16())
        .updateMask(mask)
        .copyProperties(img, ['system:time_start']);
    });

  var near = ee.Filter.maxDifference({difference: p.smoothDays * DAY,
    leftField: 'system:time_start', rightField: 'system:time_start'});
  var smooth = ee.ImageCollection(ee.Join.saveAll('nb').apply(vh, vh, near).map(function(img) {
    img = ee.Image(img);
    var med = ee.ImageCollection.fromImages(img.get('nb')).select('VH').median();
    return med.rename('VHs').addBands(img.select('doy'))
      .copyProperties(img, ['system:time_start']);
  })).map(function(img) {
    var t = ee.Number(img.get('system:time_start'));
    return img.set('t_lo', t.add(p.riseMinDays * DAY), 't_hi', t.add(p.riseMaxDays * DAY));
  });

  var laterWindow = ee.Filter.and(
    ee.Filter.lessThanOrEquals({leftField: 't_lo', rightField: 'system:time_start'}),
    ee.Filter.greaterThanOrEquals({leftField: 't_hi', rightField: 'system:time_start'}));
  var joined = ee.ImageCollection(ee.Join.saveAll('after')
      .apply(smooth.filterDate(start, end), smooth, laterWindow))
    .map(function(img) { return img.set('n_after', ee.List(img.get('after')).size()); })
    .filter(ee.Filter.gte('n_after', 2));

  var candidates = joined.map(function(img) {
    img = ee.Image(img);
    var after = ee.ImageCollection.fromImages(img.get('after')).select('VHs');
    var rise = after.max().subtract(img.select('VHs'));
    var ok = img.select('VHs').lt(p.floodDb).and(rise.gte(p.riseDb)).and(after.count().gte(2));
    return rise.rename('rise')
      .addBands(img.select('doy').rename('sos_doy'))
      .addBands(img.select('VHs').rename('vh_min'))
      .updateMask(ok);
  });

  return candidates.qualityMosaic('rise').clip(aoi);
}

exports.detectSOS = detectSOS;
exports.DEFAULTS = DEFAULTS;
