// Chapter 1, Script 1.1: Tonle Sap open water, dry vs wet season
// Study area: Tonle Sap lake and floodplain
// Data: Sentinel-1 GRD (VV, dB)
// Output: two water maps and their areas in km2

// ---- Parameters ----
var aoi = ee.Geometry.Rectangle([103.4, 12.2, 104.7, 13.5]);
var threshold = -18;   // dB; VV below this is treated as open water
var scale = 30;        // metres, for the area calculation

// ---- Function: median VV and open-water area for a date range ----
function openWater(start, end) {
  var vv = ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(start, end)
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
    .select('VV')
    .median()
    .clip(aoi);
  var water = vv.lt(threshold).selfMask();
  var areaKm2 = water.multiply(ee.Image.pixelArea()).divide(1e6)
    .reduceRegion({
      reducer: ee.Reducer.sum(),
      geometry: aoi,
      scale: scale,
      maxPixels: 1e10
    }).get('VV');
  return {vv: vv, water: water, areaKm2: areaKm2};
}

var dry = openWater('2024-03-01', '2024-04-01');
var wet = openWater('2024-10-01', '2024-11-01');

print('Open water, March 2024 (km2):', dry.areaKm2);
print('Open water, October 2024 (km2):', wet.areaKm2);

// ---- Display ----
Map.centerObject(aoi, 9);
Map.addLayer(wet.vv, {min: -25, max: 0}, 'VV October 2024', false);
Map.addLayer(dry.water, {palette: ['#1f78b4']}, 'Water March 2024');
Map.addLayer(wet.water, {palette: ['#a6cee3']}, 'Water October 2024', true, 0.7);

// ---- Export the October water map ----
Export.image.toDrive({
  image: wet.water.unmask(0).toByte(),
  description: 'TonleSap_water_2024_10',
  region: aoi,
  scale: scale,
  crs: 'EPSG:32648',
  maxPixels: 1e10
});
