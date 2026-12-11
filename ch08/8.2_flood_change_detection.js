// Chapter 8, Script 8.1: list Sentinel-1 acquisitions for the October 2020 event
var PROVINCES = ['Battambang', 'Batdambang', 'Banteay Meanchey', 'Pursat', 'Pouthisat', 'Pailin'];
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', PROVINCES)).geometry();
var s1Event = ee.ImageCollection('COPERNICUS/S1_GRD')
  .filterBounds(aoi).filterDate('2020-10-01', '2020-11-01')
  .filter(ee.Filter.eq('instrumentMode', 'IW'));
print(s1Event.aggregate_array('system:time_start').map(function(t) {
  return ee.Date(t).format('YYYY-MM-dd');
}).distinct(), 'Acquisition dates');
print(s1Event.aggregate_histogram('relativeOrbitNumber_start'), 'Images per relative orbit');

// Otsu threshold from a histogram dictionary (adapted from the Earth Engine documentation)
function otsu(histogram) {
  histogram = ee.Dictionary(histogram);
  var counts = ee.Array(histogram.get('histogram'));
  var means = ee.Array(histogram.get('bucketMeans'));
  var size = means.length().get([0]);
  var total = counts.reduce(ee.Reducer.sum(), [0]).get([0]);
  var sum = means.multiply(counts).reduce(ee.Reducer.sum(), [0]).get([0]);
  var mean = sum.divide(total);
  var bss = ee.List.sequence(1, size.subtract(1)).map(function(i) {
    var aCounts = counts.slice(0, 0, i);
    var aCount = aCounts.reduce(ee.Reducer.sum(), [0]).get([0]);
    var aMean = means.slice(0, 0, i).multiply(aCounts).reduce(ee.Reducer.sum(), [0])
      .get([0]).divide(aCount);
    var bCount = total.subtract(aCount);
    var bMean = sum.subtract(aCount.multiply(aMean)).divide(bCount);
    return aCount.multiply(aMean.subtract(mean).pow(2))
      .add(bCount.multiply(bMean.subtract(mean).pow(2)));
  });
  return means.sort(bss).get([-1]);   // bucket mean with the largest between-class variance
}

// Chapter 8, Script 8.2: October 2020 flood extent by change detection
// Study area: Battambang, Banteay Meanchey, Pursat, Pailin
// Data: Sentinel-1 GRD, MERIT Hydro, SRTM, JRC GSW, ESA WorldCover
// Output: flood extent (asset and GeoTIFF), water threshold, areas by province

var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var EVENT = ['2020-10-12', '2020-10-24'];         // around the reported peak
var REF_YEARS = [2017, 2018, 2019];               // same dates, earlier years
var CHANGE_DB = -3;                               // event darker than reference by 3 dB or more
var MMU_PIXELS = 8;

function prep(img) {
  var cosA = img.select('angle').multiply(Math.PI / 180).cos();
  var g0 = ee.Image(10).pow(img.select(['VV', 'VH']).divide(10)).divide(cosA)
    .focalMean({radius: 30, units: 'meters'}).log10().multiply(10);
  return g0.rename(['VV', 'VH']).copyProperties(img, ['system:time_start', 'relativeOrbitNumber_start']);
}
var s1 = ee.ImageCollection('COPERNICUS/S1_GRD')
  .filterBounds(aoi)
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'));

// Event and reference, built per relative orbit and then combined
var orbits = s1.filterDate(EVENT[0], EVENT[1]).aggregate_array('relativeOrbitNumber_start').distinct();
var perOrbit = ee.ImageCollection(orbits.map(function(o) {
  var col = s1.filter(ee.Filter.eq('relativeOrbitNumber_start', o)).map(prep);
  var event = col.filterDate(EVENT[0], EVENT[1]).min();      // darkest = most water in the window
  var ref = ee.ImageCollection(REF_YEARS.map(function(y) {
    var start = ee.Date(EVENT[0]).update({year: y});
    var end = ee.Date(EVENT[1]).update({year: y});
    return col.filterDate(start, end).median();
  })).median();
  return event.select('VH').rename('VH_event')
    .addBands(event.select('VH').subtract(ref.select('VH')).rename('VH_change'));
}));
var eventVH = perOrbit.select('VH_event').min();
var changeVH = perOrbit.select('VH_change').min();

// Otsu threshold on the event VH near water bodies
var gsw = ee.Image('JRC/GSW1_4/GlobalSurfaceWater');
var nearWater = gsw.select('occurrence').gt(0).focalMax({radius: 2000, units: 'meters'});
var hist = eventVH.updateMask(nearWater).reduceRegion({
  reducer: ee.Reducer.histogram(255, 0.1), geometry: aoi,
  scale: 60, crs: 'EPSG:32648', maxPixels: 1e10, tileScale: 4
}).get('VH_event');
var waterThreshold = ee.Number(otsu(hist));
print('Otsu water threshold, VH (dB):', waterThreshold);

// Masks
var hand = ee.Image('MERIT/Hydro/v1_0_1').select('hnd');
var slope = ee.Terrain.slope(ee.Image('USGS/SRTMGL1_003'));
var permanent = gsw.select('occurrence').unmask(0).gt(80);
var builtUp = ee.ImageCollection('ESA/WorldCover/v200').first().eq(50);
var valid = hand.lte(15).and(slope.lte(5)).and(permanent.not()).and(builtUp.not());

var water = eventVH.lt(waterThreshold);
var flood = water.and(changeVH.lte(CHANGE_DB)).and(valid);
flood = flood.updateMask(flood.connectedPixelCount(MMU_PIXELS + 1, true).gte(MMU_PIXELS))
  .rename('flood').toByte().clip(aoi);

Map.centerObject(aoi, 9);
Map.addLayer(eventVH, {min: -28, max: -8}, 'VH event (dB)', false);
Map.addLayer(changeVH, {min: -8, max: 4, palette: ['#08306b', '#f7f7f7', '#67000d']}, 'VH change (dB)', false);
Map.addLayer(permanent.selfMask(), {palette: ['#4a5fa8']}, 'Permanent water');
Map.addLayer(flood.selfMask(), {palette: ['#00b4ff']}, 'Flood, October 2020');
Map.addLayer(builtUp.selfMask().clip(aoi), {palette: ['#636363']}, 'Built-up (not assessed)', false);

Export.image.toAsset({image: flood.unmask(0).toByte(), description: 'NW_flood_2020_10',
  assetId: ASSET_ROOT + 'NW_flood_2020_10', region: aoi, scale: 20,
  crs: 'EPSG:32648', maxPixels: 1e11, pyramidingPolicy: {flood: 'max'}});
