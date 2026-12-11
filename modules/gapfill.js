// Regular composites and temporal gap-filling (Chapter 3)

// Regular 16-day NDVI composites from masked Sentinel-2 (s2ndvi has an NDVI band)
function regularComposites(collection, start, end, stepDays) {
  var startDate = ee.Date(start);
  var nSteps = ee.Date(end).difference(startDate, 'day').divide(stepDays).floor();
  return ee.ImageCollection(ee.List.sequence(0, nSteps.subtract(1)).map(function(i) {
    var t0 = startDate.advance(ee.Number(i).multiply(stepDays), 'day');
    var t1 = t0.advance(stepDays, 'day');
    return collection.filterDate(t0, t1).median()
      .set('system:time_start', t0.advance(stepDays / 2, 'day').millis())
      .set('n_images', collection.filterDate(t0, t1).size());
  }));
}

// Gap-fill a regular series by linear interpolation within +/- MAX_GAP days
var MAX_GAP = 45;
var ms = MAX_GAP * 24 * 60 * 60 * 1000;

function gapFill(series, band) {
  series = series.map(function(img) {
    var t = ee.Image.constant(img.get('system:time_start')).toFloat().rename('t');
    return img.select(band).addBands(t.updateMask(img.select(band).mask()));
  });
  var before = ee.Join.saveAll({matchesKey: 'before', ordering: 'system:time_start',
                                ascending: false})
    .apply(series, series, ee.Filter.and(
      ee.Filter.maxDifference({difference: ms, leftField: 'system:time_start',
                               rightField: 'system:time_start'}),
      ee.Filter.greaterThan({leftField: 'system:time_start',
                             rightField: 'system:time_start'})));
  var both = ee.Join.saveAll({matchesKey: 'after', ordering: 'system:time_start',
                              ascending: true})
    .apply(before, series, ee.Filter.and(
      ee.Filter.maxDifference({difference: ms, leftField: 'system:time_start',
                               rightField: 'system:time_start'}),
      ee.Filter.lessThan({leftField: 'system:time_start',
                          rightField: 'system:time_start'})));
  return ee.ImageCollection(both.map(function(img) {
    img = ee.Image(img);
    var prev = ee.ImageCollection.fromImages(img.get('before')).mosaic();  // most recent first
    var next = ee.ImageCollection.fromImages(img.get('after')).mosaic();   // nearest first
    var t = ee.Image.constant(img.get('system:time_start')).toFloat();
    var w = t.subtract(prev.select('t')).divide(next.select('t').subtract(prev.select('t')));
    var interp = prev.select(band).add(next.select(band).subtract(prev.select(band)).multiply(w));
    var filled = img.select(band).unmask(interp);
    return filled.rename(band)
      .addBands(img.select(band).mask().not().rename('interpolated').toByte())
      .copyProperties(img, ['system:time_start']);
  }));
}

exports.regularComposites = regularComposites;
exports.gapFill = gapFill;
