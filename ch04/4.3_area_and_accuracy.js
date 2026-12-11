// Script 4.3: accuracy and area estimates (run after 4.2 and labelling)
// Companion script for: Google Earth Engine for Agriculture and Disasters (YAM Sarath)
var ASSET_ROOT = 'projects/YOUR-PROJECT/assets/';
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.inList('ADM1_NAME', ['Battambang', 'Batdambang'])).geometry();
var map2024 = ee.Image(ASSET_ROOT + 'Battambang_rice_2024');
var CLASS_NAMES = ['rice', 'other_crop', 'trees', 'water', 'built_bare'];

// Chapter 4, Script 4.3: accuracy and area estimates with 95% confidence intervals
var labelled = ee.FeatureCollection(ASSET_ROOT + 'Battambang_2024_validation_labelled');
var ORDER = [0, 1, 2, 3, 4];
var k = ORDER.length;
var idx = ee.List.sequence(0, k - 1);

// Mapped area per class (ha), in the order of ORDER
var groups = ee.List(ee.Image.pixelArea().divide(1e4).addBands(map2024).reduceRegion({
  reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
  geometry: aoi, scale: 10, crs: 'EPSG:32648', maxPixels: 1e12, tileScale: 4
}).get('groups'));
var areaDict = ee.Dictionary.fromLists(
  groups.map(function(d) { return ee.Number(ee.Dictionary(d).get('class')).format('%d'); }),
  groups.map(function(d) { return ee.Dictionary(d).get('sum'); }));
var mappedHa = ee.List(ORDER).map(function(c) {
  return areaDict.getNumber(ee.Number(c).format('%d'));
});
var totalHa = ee.Number(mappedHa.reduce(ee.Reducer.sum()));
var W = mappedHa.map(function(a) { return ee.Number(a).divide(totalHa); });

// Sample counts: rows = map class (stratum), columns = reference class
var M = ee.List(labelled.errorMatrix('map', 'ref', ORDER).array().toList());
function cell(i, j) { return ee.Number(ee.List(M.get(i)).get(j)); }
var nI = idx.map(function(i) { return ee.Number(ee.List(M.get(i)).reduce(ee.Reducer.sum())); });
function q(i, j) { return cell(i, j).divide(nI.get(i)); }

var results = ee.FeatureCollection(idx.map(function(j) {
  var terms = idx.map(function(i) {
    var w = ee.Number(W.get(i));
    var qij = q(i, j);
    return ee.List([
      w.multiply(qij),                                               // p_ij
      w.pow(2).multiply(qij).multiply(ee.Number(1).subtract(qij))
        .divide(ee.Number(nI.get(i)).subtract(1))                    // variance term
    ]);
  });
  var pj = ee.Number(terms.map(function(t) { return ee.List(t).get(0); }).reduce(ee.Reducer.sum()));
  var vj = ee.Number(terms.map(function(t) { return ee.List(t).get(1); }).reduce(ee.Reducer.sum()));
  var pjj = ee.Number(W.get(j)).multiply(q(j, j));
  return ee.Feature(null, {
    class: ee.List(CLASS_NAMES).get(j),
    mapped_ha: mappedHa.get(j),
    estimated_ha: pj.multiply(totalHa),
    ci95_ha: vj.sqrt().multiply(1.96).multiply(totalHa),
    users_acc: q(j, j),
    producers_acc: pjj.divide(pj),
    p_jj: pjj
  });
}));
print('Overall accuracy:', results.aggregate_sum('p_jj'));
print(results);
Export.table.toDrive({collection: results, description: 'Battambang_2024_area_accuracy',
                      fileFormat: 'CSV'});
