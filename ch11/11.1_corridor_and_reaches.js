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
