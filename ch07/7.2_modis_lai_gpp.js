// Script 7.2: MODIS LAI and GPP
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var YEAR = 2023;   // season of the household survey
var aoi = ee.FeatureCollection(ASSET_ROOT + 'KH_Khum')
  .filter(ee.Filter.eq('DIS_NAME', 'Basedth')).geometry();

// Chapter 7, Script 7.2: seasonal LAI peak and cumulative GPP (MODIS, 500 m)
var lai = ee.ImageCollection('MODIS/061/MCD15A3H')       // 4-day LAI
  .filterDate(YEAR + '-07-01', YEAR + '-12-31')
  .select('Lai').map(function(img) {
    return img.multiply(0.1).copyProperties(img, ['system:time_start']);  // scale factor
  });
var gpp = ee.ImageCollection('MODIS/061/MOD17A2HGF')      // 8-day gap-filled GPP
  .filterDate(YEAR + '-07-01', YEAR + '-12-31')
  .select('Gpp').map(function(img) {
    return img.multiply(0.0001).multiply(1000)              // kg C/m2 to g C/m2 per 8 days
              .copyProperties(img, ['system:time_start']);
  });
var seasonal = ee.Image.cat([
  lai.max().rename('LAI_peak'),
  gpp.sum().rename('GPP_season_gC_m2')
]);
var communes = ee.FeatureCollection(ASSET_ROOT + 'KH_Khum').filterBounds(aoi);
var byCommune = seasonal.reduceRegions({collection: communes,
  reducer: ee.Reducer.mean(), scale: 500, crs: 'EPSG:32648'});
Export.table.toDrive({collection: byCommune, description: 'Basedth_LAI_GPP_' + YEAR,
                      fileFormat: 'CSV'});
