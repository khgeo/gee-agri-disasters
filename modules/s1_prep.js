// Sentinel-1 preparation: gamma0 and light speckle filter (Chapter 2)

// Sentinel-1 preparation for flat agricultural land
function toLinear(db) { return ee.Image(10).pow(db.divide(10)); }
function toDb(lin)    { return lin.log10().multiply(10); }

function prepS1(img) {
  var angle = img.select('angle').multiply(Math.PI / 180);
  var lin = toLinear(img.select(['VV', 'VH']));
  var gamma0 = lin.divide(angle.cos());                     // sigma0 to gamma0
  var smooth = gamma0.focalMean({radius: 30, units: 'meters'}); // light speckle filter
  return toDb(smooth).rename(['VV', 'VH'])
    .copyProperties(img, ['system:time_start', 'orbitProperties_pass',
                          'relativeOrbitNumber_start']);
}

exports.prepS1 = prepS1;
exports.toLinear = toLinear;
exports.toDb = toDb;
