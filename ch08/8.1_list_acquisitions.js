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
