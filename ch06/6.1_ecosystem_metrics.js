// Chapter 6, Script 6.1: flood duration, seasonality and dry-season crop presence
// Study area: Tonle Sap floodplain provinces; hydrological year June 2025 to May 2026
// Data: Sentinel-1 GRD, Sentinel-2 SR Harmonized + Cloud Score+, JRC GSW, SRTM
// Output: metric stack for the rule-based classification (asset)

var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var PROVINCES = ['Battambang', 'Batdambang', 'Pursat', 'Pouthisat', 'Kampong Thom',
                 'Siem Reap', 'Banteay Meanchey', 'Kampong Chhnang'];  // English and GAUL spellings
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', PROVINCES)).geometry();

var WET_START = '2025-06-01', WET_END = '2026-01-31';
var DRY_START = '2025-11-01', DRY_END = '2026-05-01';
var WATER_VV = -17, WATER_VH = -24;   // open-water thresholds (dB); calibrate locally

// ---- 1. Flood duration from Sentinel-1 ----
var s1 = ee.ImageCollection('COPERNICUS/S1_GRD')
  .filterBounds(aoi).filterDate(WET_START, WET_END)
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'))
  .map(function(img) {
    var smooth = img.select(['VV', 'VH']).focalMedian({radius: 20, units: 'meters'});
    return smooth.select('VV').lt(WATER_VV).and(smooth.select('VH').lt(WATER_VH))
      .rename('water');
  });
var periodDays = ee.Date(WET_END).difference(ee.Date(WET_START), 'day');
var floodDays = s1.mean().multiply(periodDays).rename('flood_days');   // share of passes x days

// ---- 2. Flood seasonality from the Landsat record (months of water per year) ----
var seasonality = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('seasonality')
  .unmask(0).rename('seasonality');

// ---- 3. Dry-season crop presence from Sentinel-2 NDVI ----
var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var ndvi = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi).filterDate(DRY_START, DRY_END)
  .linkCollection(csPlus, ['cs_cdf'])
  .map(function(img) {
    return img.normalizedDifference(['B8', 'B4']).rename('NDVI')
      .updateMask(img.select('cs_cdf').gte(0.60));
  });
var ndviMax = ndvi.reduce(ee.Reducer.percentile([95])).rename('ndvi_dry_max');
var ndviMin = ndvi.reduce(ee.Reducer.percentile([5])).rename('ndvi_dry_min');
// A crop grows if the field goes from bare or flooded (low NDVI) to a full canopy
var dryCrop = ndviMax.gt(0.60).and(ndviMin.lt(0.30)).rename('dry_crop');

// ---- 4. Terrain ----
var dem = ee.Image('USGS/SRTMGL1_003');
var slope = ee.Terrain.slope(dem).rename('slope');

var metrics = ee.Image.cat([floodDays, seasonality, ndviMax, ndviMin, dryCrop,
                            slope, dem.rename('elev')]).clip(aoi).toFloat();

Map.centerObject(aoi, 8);
Map.addLayer(floodDays, {min: 0, max: 180, palette: ['#ffffcc', '#41b6c4', '#081d58']},
             'Flood duration (days)');
Map.addLayer(dryCrop.selfMask(), {palette: ['#d95f0e']}, 'Dry-season crop', false);

Export.image.toAsset({image: metrics, description: 'TonleSap_metrics_2025_26',
  assetId: ASSET_ROOT + 'TonleSap_metrics_2025_26',
  region: aoi, scale: 20, crs: 'EPSG:32648', maxPixels: 1e12});
