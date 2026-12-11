// Script 6.3: cropping intensity (includes Script 6.2; run after 6.1)
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var PROVINCES = ['Battambang', 'Batdambang', 'Pursat', 'Pouthisat', 'Kampong Thom',
                 'Siem Reap', 'Banteay Meanchey', 'Kampong Chhnang'];
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', PROVINCES)).geometry();
Map.centerObject(aoi, 8);

// Chapter 6, Script 6.2: rule-based rice ecosystem map
var m = ee.Image(ASSET_ROOT + 'TonleSap_metrics_2025_26');
var wetRice = ee.Image(ASSET_ROOT + 'TonleSap_rice_2025wet').eq(0);  // Chapter 4 method, same year
var lowland = m.select('slope').lt(2);
var dryCrop = m.select('dry_crop').eq(1).and(lowland);

var eco = ee.Image(0)                                          // 0 = not rice
  .where(wetRice, 5)                                           // 5 = rainfed lowland (default)
  .where(dryCrop.and(m.select('seasonality').lt(3)), 4)        // 4 = irrigated
  .where(dryCrop.and(m.select('seasonality').gte(3)), 3)       // 3 = recession
  .where(wetRice.and(m.select('flood_days').gte(90)), 2)       // 2 = deepwater
  .where(wetRice.and(m.select('slope').gte(2)), 1)             // 1 = rainfed upland
  .rename('ecosystem').toByte().clip(aoi);

var ECO_NAMES = ['not_rice', 'upland', 'deepwater', 'recession', 'irrigated', 'rainfed_lowland'];
var ECO_PALETTE = ['#f0f0f0', '#a6611a', '#253494', '#41b6c4', '#d95f0e', '#fed976'];
Map.addLayer(eco.updateMask(eco.gt(0)), {min: 0, max: 5, palette: ECO_PALETTE}, 'Rice ecosystems');

Export.image.toAsset({image: eco, description: 'TonleSap_ecosystems_2025_26',
  assetId: ASSET_ROOT + 'TonleSap_ecosystems_2025_26', region: aoi, scale: 20,
  crs: 'EPSG:32648', maxPixels: 1e12, pyramidingPolicy: {ecosystem: 'mode'}});

var MODULE_ROOT = 'users/YOUR-USERNAME/gee-agri-disasters:modules/';  // your Earth Engine repository
var sosLib = require(MODULE_ROOT + 'detectSOS');
function detectSOS(start, end) { return sosLib.detectSOS(aoi, lowland, start, end); }

// Chapter 6, Script 6.3: cropping intensity, hydrological year 2025 to 2026
// detectSOS(start, end) from Chapter 5, applied over lowland cropland
var early = detectSOS('2025-04-01', '2025-06-30').select('sos_doy').mask();
var main  = detectSOS('2025-07-01', '2025-10-31').select('sos_doy').mask();
var dryS1 = detectSOS('2025-11-01', '2026-02-28').select('sos_doy').mask();
var dry = dryS1.or(dryCrop);                         // radar or optical evidence

var intensity = early.unmask(0).add(main.unmask(0).or(wetRice)).add(dry.unmask(0))
  .rename('crops_per_year').toByte().updateMask(eco.gt(0));

Map.addLayer(intensity, {min: 1, max: 3, palette: ['#fee391', '#fe9929', '#993404']},
             'Rice crops per year');

// Mapped area by province and intensity (ha). For reporting, estimate areas
// with a stratified sample as in Chapter 4.
var provinces = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', PROVINCES));
var byProvince = ee.Image.pixelArea().divide(1e4).addBands(intensity).reduceRegions({
  collection: provinces,
  reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'crops'}),
  scale: 20, crs: 'EPSG:32648', tileScale: 8
});
Export.table.toDrive({collection: byProvince.select(['ADM1_NAME', 'groups']),
  description: 'TonleSap_intensity_by_province_2025_26', fileFormat: 'CSV'});
