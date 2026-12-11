// Chapter 12, Script 12.1: Rice and Flood Monitor (Earth Engine App)
// Serves precomputed assets from Chapters 4, 5, 8 and 9; computes only clicked-point charts
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var LAYERS = {
  'Rice extent (wet season)': {
    image: ee.Image(ASSET_ROOT + 'Battambang_rice_2024').eq(0).selfMask(),
    vis: {palette: ['#f2d024']}},
  'Planting date (day of year)': {
    image: ee.Image(ASSET_ROOT + 'Battambang_SOS_2026wet').select('sos_doy'),
    vis: {min: 121, max: 305, palette: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725']}},
  'Flood, October 2020': {
    image: ee.Image(ASSET_ROOT + 'NW_flood_2020_10').selfMask(),
    vis: {palette: ['#00b4ff']}}
};
var communes = ee.FeatureCollection(ASSET_ROOT + 'KH_Khum')
  .filter(ee.Filter.eq('PRO_NAME', 'Battambang'));

// ---- Layout ----
var map = ui.Map();
map.setOptions('HYBRID');
map.setCenter(103.2, 13.0, 9);
var panel = ui.Panel({style: {width: '360px', padding: '8px'}});
ui.root.clear();
ui.root.add(ui.SplitPanel(panel, map));

panel.add(ui.Label('Battambang Rice and Flood Monitor',
  {fontSize: '20px', fontWeight: 'bold'}));
panel.add(ui.Label('Sentinel-1 and Sentinel-2 analysis. Click a field to see its radar profile. ' +
  'Maps are estimates; see the notes below for accuracy.', {fontSize: '12px'}));

// Layer checkboxes
Object.keys(LAYERS).forEach(function(name, i) {
  var layer = ui.Map.Layer(LAYERS[name].image, LAYERS[name].vis, name, i === 0);
  map.layers().add(layer);
  panel.add(ui.Checkbox({label: name, value: i === 0,
    onChange: function(checked) { layer.setShown(checked); }}));
});
map.layers().add(ui.Map.Layer(communes.style({color: '#ffffff', fillColor: '00000000', width: 1}),
  {}, 'Communes'));

// Chart area
var chartPanel = ui.Panel();
panel.add(ui.Label('Field profile', {fontWeight: 'bold', margin: '12px 0 4px 8px'}));
panel.add(chartPanel);

function vhProfile(point, year) {
  var col = ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(point)
    .filterDate(year + '-04-01', (year + 1) + '-01-31')
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'))
    .select('VH');
  return ui.Chart.image.series({imageCollection: col, region: point.buffer(20),
    reducer: ee.Reducer.mean(), scale: 10})
    .setOptions({title: 'Sentinel-1 VH (dB), ' + year, legend: {position: 'none'},
      vAxis: {title: 'VH (dB)'}, pointSize: 3, lineWidth: 1});
}

map.onClick(function(coords) {
  var point = ee.Geometry.Point([coords.lon, coords.lat]);
  chartPanel.clear();
  chartPanel.add(ui.Label('Loading...'));
  var commune = communes.filterBounds(point).first();
  commune.evaluate(function(f) {
    chartPanel.clear();
    if (f) {
      chartPanel.add(ui.Label('Commune: ' + f.properties.KHUM_NAME + ', district: ' +
        f.properties.DIS_NAME));
    }
    chartPanel.add(vhProfile(point, 2026));
  });
  map.layers().set(Object.keys(LAYERS).length + 1,
    ui.Map.Layer(point, {color: 'red'}, 'Selected point'));
});

// Notes on accuracy and sources
panel.add(ui.Label('About these maps', {fontWeight: 'bold', margin: '12px 0 4px 8px'}));
panel.add(ui.Label('Rice extent: user\'s accuracy for rice X%, estimated area Y ha +/- Z ha (95% CI). ' +
  'Planting date: mean absolute error N days against field records. Flood: Sentinel-1 change detection, ' +
  'acquisitions 12 to 24 October 2020; floods in villages and under trees are not detected.',
  {fontSize: '11px'}));
panel.add(ui.Label('Producer: Geoinformatics and Research Lab, Royal University of Phnom Penh',
  {fontSize: '11px', color: '#555555'}));
