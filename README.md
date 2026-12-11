# Google Earth Engine for Agriculture and Disasters: companion scripts

Earth Engine JavaScript scripts for the book *Google Earth Engine for Agriculture and Disasters: Methods and Case Studies from Cambodia* by YAM Sarath.

Every case study in the book (rice extent, planting dates, rice ecosystems, crop condition, floods, flood impact, drought and riverbank erosion) has its script here, one file per script, in a folder per chapter.

## How to use

1. Register an Earth Engine Cloud project (book, Appendix A).
2. Open a script, copy it into a new file in the [Code Editor](https://code.earthengine.google.com), and select your project.
3. Edit the parameter block at the top of the script. In particular, replace `YOUR-PROJECT` in `ASSET_ROOT` with your Cloud project ID.
4. Run. Scripts that save results do so with `Export` tasks: start them from the Tasks tab.

Scripts marked "run after" in their header read assets written by an earlier script. Run them in the order given in the table below.

## Scripts

| Chapter | Script | File | Needs |
| --- | --- | --- | --- |
| 1 | Tonle Sap open water, dry vs wet season | `ch01/1.1_tonlesap_open_water.js` | None |
| 2 | National dry-season composite and clear-observation count | `ch02/2.1_national_dry_composite.js` | None |
| 3 | Clear Sentinel-2 observations per month | `ch03/3.1_clear_obs_by_month.js` | None |
| 3 | Harmonic regression of NDVI | `ch03/3.2_harmonic_regression.js` | None |
| 3 | NDVI and VH profiles of two paddy types | `ch03/3.3_paddy_profiles.js` | Your field points |
| 4 | Feature stack and Random Forest rice map | `ch04/4.1_rice_random_forest.js` | Training polygons |
| 4 | Stratified random validation sample | `ch04/4.2_validation_sample.js` | 4.1 |
| 4 | Accuracy and area with 95% CI | `ch04/4.3_area_and_accuracy.js` | 4.2, labelled points |
| 5 | Start of season (planting date) | `ch05/5.1_start_of_season.js` | 4.1 |
| 5 | Crops per year and crop calendar | `ch05/5.2_seasons_and_calendar.js` | 5.1, `modules/detectSOS` |
| 5 | Validation against farmer records | `ch05/5.3_sos_validation.js` | 5.1, field records |
| 6 | Flood duration, seasonality, dry-season crop | `ch06/6.1_ecosystem_metrics.js` | None |
| 6 | Rule-based rice ecosystem map | `ch06/6.2_ecosystem_rules.js` | 6.1, rice map |
| 6 | Cropping intensity | `ch06/6.3_cropping_intensity.js` | 6.1, `modules/detectSOS` |
| 7 | Stage-aligned indices | `ch07/7.1_stage_indices.js` | SOS map |
| 7 | MODIS LAI and GPP by commune | `ch07/7.2_modis_lai_gpp.js` | Commune boundaries |
| 7 | Satellite metrics vs reported yield | `ch07/7.3_yield_relationship.js` | 7.1, field polygons |
| 7 | Condition anomaly | `ch07/7.4_condition_anomaly.js` | SOS maps per year, `modules/stageEvi` |
| 8 | Sentinel-1 acquisitions, October 2020 | `ch08/8.1_list_acquisitions.js` | None |
| 8 | Flood extent by change detection | `ch08/8.2_flood_change_detection.js` | None |
| 8 | Flood depth (simplified FwDET) | `ch08/8.3_flood_depth_fwdet.js` | 8.2 |
| 9 | Exposure layers and flood duration | `ch09/9.1_exposure_and_duration.js` | 8.2, 2020 rice and SOS maps |
| 9 | Likely rice impact classes | `ch09/9.2_impact_classes.js` | As 9.1 |
| 9 | Commune statistics | `ch09/9.3_commune_statistics.js` | As 9.1, commune boundaries |
| 10 | Three-month SPI from CHIRPS | `ch10/10.1_spi3_chirps.js` | None |
| 10 | MODIS VCI, TCI and VHI | `ch10/10.2_modis_vhi.js` | None |
| 10 | Field-scale VHI, Kak commune | `ch10/10.3_field_scale_vhi.js` | Rice map, commune boundaries |
| 10 | Drought index validation | `ch10/10.4_drought_validation.js` | As 10.3, field polygons |
| 11 | River corridor and reaches | `ch11/11.1_corridor_and_reaches.js` | None |
| 11 | Low-water water masks | `ch11/11.2_low_water_masks.js` | None (includes 11.1) |
| 11 | Erosion, accretion and retreat rates | `ch11/11.3_bank_change.js` | None (includes 11.1 and 11.2) |
| 12 | Rice and Flood Monitor app | `ch12/12.1_rice_flood_app.js` | 4.1, 5.1, 8.2 |

## Shared modules

`modules/` holds functions used by several scripts: `detectSOS.js` (Chapter 5), `stageEvi.js` (Chapter 7), `otsu.js` (Chapter 8), `cloud_masks.js` and `s1_prep.js` (Chapter 2), and `gapfill.js` (Chapter 3).

Scripts load them with `require()`. To make that work, copy this repository into an Earth Engine script repository named `gee-agri-disasters`, and set `MODULE_ROOT` at the top of the script to `users/<your-username>/gee-agri-disasters:modules/`. Alternatively, paste the function into the script and remove the `require` line.

## Data

The scripts use public Earth Engine datasets (book, Appendix B), plus some inputs you provide as assets: official commune boundaries, training polygons, labelled validation points, and field records. See `data/README.md` for the expected names and fields. Household survey data are not published here, to protect respondents.

## Status

The scripts follow the book's drafts and have not all been run end to end yet. Please report problems as GitHub issues.

A GitHub Actions workflow (`.github/workflows/check-scripts.yml`) checks the JavaScript syntax of every script on each push. It catches typos such as missing brackets; it does not run the scripts in Earth Engine.

## Licence

Code: MIT (see `LICENSE`). Datasets keep their own licences; cite them as listed in the book.
