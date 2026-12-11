// Script 8.3: flood depth (run after 8.2)
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var PROVINCES = ['Battambang', 'Batdambang', 'Banteay Meanchey', 'Pursat', 'Pouthisat', 'Pailin'];
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', PROVINCES)).geometry();
var permanent = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0).gt(80);
Map.centerObject(aoi, 9);

// Chapter 8, Script 8.3: simplified FwDET flood depth (30 m)
var dem = ee.ImageCollection('projects/sat-io/open-datasets/FABDEM').mosaic()
  .setDefaultProjection('EPSG:4326', null, 30);
var fl = ee.Image(ASSET_ROOT + 'NW_flood_2020_10').eq(1);
var proj = ee.Projection('EPSG:32648').atScale(30);

// Flood edge: flooded pixels next to a dry, non-permanent-water pixel
var flood30 = fl.reduceResolution({reducer: ee.Reducer.max(), maxPixels: 16}).reproject(proj);
var edge = flood30.and(flood30.focalMin({radius: 1, kernelType: 'square', units: 'pixels'}).not())
  .and(permanent.reproject(proj).focalMax({radius: 1, units: 'pixels'}).not());
var edgeElev = dem.updateMask(edge).reproject(proj);

// Spread edge elevations inward with focal medians of growing radius
var surface = edgeElev;
[3, 10, 30, 100].forEach(function(r) {
  surface = surface.unmask(edgeElev.focalMedian({radius: r, kernelType: 'circle', units: 'pixels'})
    .reproject(proj));
});
var depth = surface.subtract(dem.reproject(proj)).max(0).updateMask(flood30).rename('depth_m');

Map.addLayer(depth, {min: 0, max: 3, palette: ['#c6dbef', '#4292c6', '#08306b']}, 'Flood depth (m)');
Export.image.toDrive({image: depth.toFloat(), description: 'NW_flood_depth_2020_10',
  region: aoi, scale: 30, crs: 'EPSG:32648', maxPixels: 1e10,
  fileFormat: 'GeoTIFF', formatOptions: {cloudOptimized: true}});
