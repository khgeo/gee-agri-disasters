// Chapter 9, Script 9.1: exposure layers and flood duration, October to November 2020
// Data: Chapter 8 flood extent, Chapter 4/5 rice and SOS for 2020, Sentinel-1, WorldPop, GHSL
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var PROVINCES = ['Battambang', 'Batdambang', 'Banteay Meanchey', 'Pursat', 'Pouthisat', 'Pailin'];
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', PROVINCES)).geometry();

var flood = ee.Image(ASSET_ROOT + 'NW_flood_2020_10').eq(1);
var rice = ee.Image(ASSET_ROOT + 'NW_rice_2020wet').eq(0);
var sos = ee.Image(ASSET_ROOT + 'NW_SOS_2020wet').select('sos_doy');

var popWP = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.eq('country', 'KHM')).filter(ee.Filter.eq('year', 2020)).first();
var popGHSL = ee.Image('JRC/GHSL/P2023A/GHS_POP/2020');

// People within 500 m of mapped flooding (captures villages surrounded by water)
var nearFlood = flood.focalMax({radius: 500, units: 'meters'});
var popNear = popWP.updateMask(nearFlood.reproject(popWP.projection())).rename('pop_near_flood');

// ---- Flood duration: count flooded Sentinel-1 passes, 1 October to 30 November 2020 ----
var REF_YEARS = [2017, 2018, 2019];
var THRESH_VH = -22;      // replace with the Otsu value from Chapter 8
var s1 = ee.ImageCollection('COPERNICUS/S1_GRD').filterBounds(aoi)
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'))
  .map(function(img) {
    var cosA = img.select('angle').multiply(Math.PI / 180).cos();
    return ee.Image(10).pow(img.select('VH').divide(10)).divide(cosA)
      .focalMean({radius: 30, units: 'meters'}).log10().multiply(10).rename('VH')
      .copyProperties(img, ['system:time_start', 'relativeOrbitNumber_start']);
  });
var eventCol = s1.filterDate('2020-10-01', '2020-12-01');
var orbits = eventCol.aggregate_array('relativeOrbitNumber_start').distinct();
var refs = ee.ImageCollection(orbits.map(function(o) {
  var col = s1.filter(ee.Filter.eq('relativeOrbitNumber_start', o));
  return ee.ImageCollection(REF_YEARS.map(function(y) {
    return col.filterDate(ee.Date.fromYMD(y, 10, 1), ee.Date.fromYMD(y, 12, 1)).median();
  })).median().set('orbit', o);
}));
var floodedPasses = eventCol.map(function(img) {
  var ref = ee.Image(refs.filter(ee.Filter.eq('orbit', img.get('relativeOrbitNumber_start'))).first());
  return img.lt(THRESH_VH).and(img.subtract(ref).lte(-3)).rename('flooded')
    .copyProperties(img, ['system:time_start']);
});
var periodDays = 61;
var floodDays = floodedPasses.mean().multiply(periodDays).rename('flood_days')
  .updateMask(flood);
var firstFloodDoy = floodedPasses.map(function(img) {
  var doy = ee.Date(img.get('system:time_start')).getRelative('day', 'year').add(1);
  return ee.Image.constant(doy).toInt16().rename('first_flood_doy').updateMask(img.eq(1));
}).min();

Map.centerObject(aoi, 9);
Map.addLayer(floodDays, {min: 0, max: 40, palette: ['#deebf7', '#6baed6', '#08306b']},
             'Flood duration (days)');
