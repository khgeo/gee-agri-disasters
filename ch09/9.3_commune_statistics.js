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

// Chapter 9, Script 9.2: crop age at flooding and exposure classes
var firstFloodDoyAbs = firstFloodDoy;               // 2020 day of year
var cropAge = firstFloodDoyAbs.subtract(sos).rename('crop_age');
var longFlood = floodDays.gte(7);

var floodedRice = rice.and(flood);
var stage = ee.Image(4)                               // 4 = unknown (no SOS)
  .where(cropAge.lt(30), 0)
  .where(cropAge.gte(30).and(cropAge.lt(60)), 1)
  .where(cropAge.gte(60).and(cropAge.lt(100)), 2)
  .where(cropAge.gte(100), 3)
  .updateMask(floodedRice).rename('stage');

// Impact class: 1 low, 2 moderate, 3 high, 4 very high, 0 unknown
var impact = ee.Image(0)
  .where(stage.eq(0).and(longFlood.not()), 1)
  .where(stage.eq(0).and(longFlood), 2)
  .where(stage.eq(1).and(longFlood.not()), 2)
  .where(stage.eq(1).and(longFlood), 3)
  .where(stage.eq(2).and(longFlood.not()), 3)
  .where(stage.eq(2).and(longFlood), 4)
  .where(stage.eq(3).and(longFlood.not()), 2)
  .where(stage.eq(3).and(longFlood), 3)
  .updateMask(floodedRice).rename('impact').toByte();

Map.addLayer(impact, {min: 0, max: 4,
  palette: ['#bdbdbd', '#ffffb2', '#fecc5c', '#fd8d3c', '#e31a1c']}, 'Likely rice impact');

// Chapter 9, Script 9.3: commune statistics for responders
var communes = ee.FeatureCollection(ASSET_ROOT + 'KH_Khum')    // fields: PRO_NAME, DIS_NAME, KHUM_NAME
  .filterBounds(aoi);                                           // add Khmer name and code fields if available

var ha = ee.Image.pixelArea().divide(1e4);
var areaStack = ee.Image.cat([
  ha.updateMask(flood).rename('flood_ha'),
  ha.updateMask(rice).rename('rice_ha'),
  ha.updateMask(floodedRice).rename('rice_flooded_ha'),
  ha.updateMask(impact.eq(1)).rename('rice_low_ha'),
  ha.updateMask(impact.eq(2)).rename('rice_moderate_ha'),
  ha.updateMask(impact.eq(3)).rename('rice_high_ha'),
  ha.updateMask(impact.eq(4)).rename('rice_veryhigh_ha'),
  ha.updateMask(impact.eq(0)).rename('rice_unknown_ha')
]).unmask(0);

var areaStats = areaStack.reduceRegions({collection: communes, reducer: ee.Reducer.sum(),
  scale: 20, crs: 'EPSG:32648', tileScale: 8});
var withPop = popNear.unmask(0).reduceRegions({collection: areaStats,
  reducer: ee.Reducer.sum().setOutputs(['pop_near_flood']), scale: 100, crs: 'EPSG:32648'});

var table = withPop.map(function(f) {
  var riceHa = ee.Number(f.get('rice_ha'));
  return f.set('rice_flooded_pct',
    ee.Algorithms.If(riceHa.gt(0), ee.Number(f.get('rice_flooded_ha')).divide(riceHa).multiply(100), 0));
}).sort('rice_flooded_ha', false);

print('Top 20 communes by flooded rice (ha):', table.limit(20)
  .select(['PRO_NAME', 'DIS_NAME', 'KHUM_NAME', 'rice_flooded_ha', 'rice_flooded_pct', 'pop_near_flood']));

Export.table.toDrive({collection: table, description: 'NW_flood_2020_commune_impact',
  fileFormat: 'CSV'});
Export.table.toDrive({collection: table, description: 'NW_flood_2020_commune_impact_geo',
  fileFormat: 'GeoJSON'});
