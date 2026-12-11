# Inputs you provide as Earth Engine assets

Upload these to `projects/YOUR-PROJECT/assets/` (book, Appendix A). Names below are the ones the scripts expect; change the script parameters if you use others.

| Asset | Type | Fields | Used in |
| --- | --- | --- | --- |
| `KH_Khum` | Table: official commune boundaries | `PRO_NAME`, `DIS_NAME`, `KHUM_NAME` (add Khmer names and official codes) | 7, 9, 10, 12 |
| `ch4_training_battambang` | Table: training polygons | `class` (0 rice, 1 other crop, 2 trees, 3 water, 4 built-up/bare), `poly_id` | 4.1 |
| `Battambang_2024_validation_labelled` | Table: points from 4.2, labelled blind | `map`, `ref` | 4.3 |
| `Battambang_2026_planting_records` | Table: field points | `reported_doy`, `method` | 5.3 |
| `Kak_fields_<year>` | Table: surveyed field polygons | `hh_id`, `yield_t_ha`, `drought_reported` | 7.3, 10.4 |

Do not upload household names or exact household locations to a public asset. Share field data only as aggregated statistics, or with locations displaced by several hundred metres.
