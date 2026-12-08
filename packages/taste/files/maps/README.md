# Map outlines

- World countries and territories use the 242 records in [Natural Earth 1:50m Admin 0 Countries v5.1.2](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_50m_admin_0_countries.geojson), keyed by `ADM0_A3`. Natural Earth is [public domain](https://www.naturalearthdata.com/about/terms-of-use/) and depicts de facto boundaries.
- The 12 UK regions use [ONS January 2025 ITL1 BUC boundaries](https://services1.arcgis.com/ESMARspQHYMw9BZ9/ArcGIS/rest/services/ITL1_JAN_2025_UK_BUC/FeatureServer/0), keyed by `ITL125CD`. Source: Office for National Statistics licensed under the [Open Government Licence v.3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Contains OS data © Crown copyright and database right 2025.

Mapshaper 0.8.16 cleaned overlaps and simplified the world to 3% of vertices and the UK with a 3,800 m interval, preserving shared edges and retaining every record. Coordinates in WGS84 were rounded to 0.01° for the world and 0.001° for the UK. The stored paths retain polygon and hole winding. Vertices are normalized within each region's bounds and rounded to four decimal places.

For world country maps, call `worldCountriesFor(viewport)` from `packages/taste/src/map-outlines.ts` with the plot's WGS84 bounds. When both spans are at most 5,000 km it uses the detailed outlines from the same Natural Earth release. East–west span is measured along the viewport's center latitude. Detailed outlines are cropped just beyond the plot edges, so set `clip: true` on the plot frame. When the paths exceed Doom's 4,000-character limit, the viewport uses the smallest additional simplification that makes them fit, using the same arcs on both sides of a border. Use `worldCountries` for overview bounds or a country list.

Detailed outlines store shared arcs as longitude and latitude deltas in thousandths of a degree. To regenerate them, download the pinned Natural Earth GeoJSON above as `source.geojson` and run these commands from this directory:

```sh
mapshaper source.geojson -filter-fields ADM0_A3 -clean -simplify dp interval=2km keep-shapes -o format=topojson no-quantization precision=0.001 detail.topojson
node pack-world-detail.mjs detail.topojson world-detail.json
pnpm exec oxfmt world-detail.json
```

Import the outlines through `packages/taste/src/tree/map-geography.ts` when building a map. Set each region to fill its plot ranges. Give the `region` part its `outline` and plot ranges `x: [west, east]` and `y: [south, north]`. Use the same plot for pins with longitude as x and latitude as y. The pin's bottom-center anchor puts its tip at that point. Give the UK map a source line using `ukMapAttribution`.
