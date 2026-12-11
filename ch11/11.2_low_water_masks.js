// Chapter 11, Script 11.1: river corridor and reaches
// Data: JRC Global Surface Water, HydroSHEDS free-flowing rivers
var cambodia = ee.FeatureCollection('FAO/GAUL/2015/level0')
  .filter(ee.Filter.eq('ADM0_NAME', 'Cambodia')).geometry();

// Main rivers: large discharge reaches of the HydroSHEDS network
var rivers = ee.FeatureCollection('WWF/HydroSHEDS/v1/FreeFlowingRivers')
  .filterBounds(cambodia)
  .filter(ee.Filter.gte('DIS_AV_CMS', 5000));       // mean discharge in m3/s; adjust to select rivers

// Channel = pixels that were water in at least 50 percent of observations, near the main rivers
var gsw = ee.Image('JRC/GSW1_4/GlobalSurfaceWater');
var nearRivers = ee.Image().paint(rivers, 1).unmask(0)
  .focalMax({radius: 3000, units: 'meters'});
var channel = gsw.select('max_extent').eq(1).and(gsw.select('occurrence').gte(50)).and(nearRivers);

// Corridor = channel plus a 2.5 km buffer on each side
var BUFFER_M = 2500;
var corridorImg = channel.focalMax({radius: BUFFER_M, units: 'meters'}).selfMask().clip(cambodia);
var corridor = corridorImg.reduceToVectors({
  geometry: cambodia, scale: 100, crs: 'EPSG:32648', maxPixels: 1e10, geometryType: 'polygon'
}).geometry();

// Reaches: 5 km grid cells intersected with the corridor
var reaches = corridor.coveringGrid(ee.Projection('EPSG:32648'), 5000)
  .map(function(cell) {
    return cell.intersection(corridor, ee.ErrorMargin(10)).set('reach_id', cell.get('system:index'));
  });
reaches = reaches.map(function(f) { return f.set('area_m2', f.geometry().area(10)); })
  .filter(ee.Filter.gt('area_m2', 1e6));

Map.centerObject(cambodia, 8);
Map.addLayer(corridorImg, {palette: ['#fdd49e']}, 'Corridor');
Map.addLayer(reaches.style({color: '#636363', fillColor: '00000000', width: 1}), {}, 'Reaches (5 km)');

// Chapter 11, Script 11.2: low-water masks for one year (Sentinel-2 + Sentinel-1, 10 m)
var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');

function waterMask(year) {
  var start = ee.Date.fromYMD(year, 2, 1), end = ee.Date.fromYMD(year, 5, 1);
  var mndwi = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
    .filterBounds(corridor).filterDate(start, end)
    .linkCollection(csPlus, ['cs_cdf'])
    .map(function(img) {
      return img.normalizedDifference(['B3', 'B11']).rename('MNDWI')
        .updateMask(img.select('cs_cdf').gte(0.60));
    }).median();
  var vv = ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(corridor).filterDate(start, end)
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .select('VV').median().focalMedian({radius: 20, units: 'meters'});
  // Water if the optical index is clearly water, or both sensors agree at a looser level
  var water = mndwi.gt(0.2).or(mndwi.gt(0).and(vv.lt(-16)));
  return water.unmask(vv.lt(-18))           // fall back to radar where optical is missing
    .rename('water').toByte().clip(corridor).set('year', year);
}

var w2017 = waterMask(2017);
var w2025 = waterMask(2025);
Map.addLayer(w2017.selfMask(), {palette: ['#6baed6']}, 'Water 2017', false);
Map.addLayer(w2025.selfMask(), {palette: ['#08519c']}, 'Water 2025', false);
