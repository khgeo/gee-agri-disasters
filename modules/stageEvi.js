/**
 * stageEvi: EVI (90th percentile) at a fixed growth stage after each pixel's start of season
 * Book: Google Earth Engine for Agriculture and Disasters, Chapter 7
 *
 * Usage:
 *   var evi2023 = stageEvi(aoi, sosImage2023, 2023);
 * sosImage: image with band 'sos_doy' (from detectSOS or Script 5.1) for the same season.
 * Returns one band, 'EVI_p90'.
 */
function stageEvi(aoi, sosImage, year, stageStart, stageEnd, clearThreshold) {
  stageStart = stageStart || 50;
  stageEnd = stageEnd || 80;
  clearThreshold = clearThreshold || 0.60;
  var sos = ee.Image(sosImage).select('sos_doy');
  var yearStart = ee.Date.fromYMD(year, 1, 1);
  var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
  var col = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
    .filterBounds(aoi)
    .filterDate(ee.Date.fromYMD(year, 6, 1), ee.Date.fromYMD(year + 1, 1, 31))
    .linkCollection(csPlus, ['cs_cdf'])
    .map(function(img) {
      var r = img.select(['B2', 'B4', 'B8']).divide(10000);
      var evi = r.expression('2.5 * (N - R) / (N + 6 * R - 7.5 * B + 1)',
        {N: r.select('B8'), R: r.select('B4'), B: r.select('B2')}).rename('EVI');
      var doy = ee.Date(img.get('system:time_start')).difference(yearStart, 'day').add(1);
      var dAfter = ee.Image.constant(doy).subtract(sos);
      return evi.updateMask(img.select('cs_cdf').gte(clearThreshold))
                .updateMask(dAfter.gte(stageStart).and(dAfter.lte(stageEnd)));
    });
  return col.reduce(ee.Reducer.percentile([90])).rename('EVI_p90').clip(aoi);
}

exports.stageEvi = stageEvi;
