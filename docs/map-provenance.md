# Map outline: provenance and checks

## Source and format

`src/data/indiaOutline.json` provides the outline drawn on the round-reveal map:

- **Source**: Natural Earth 1:10m country polygons, India point of view (`ne_10m_admin_0_countries_ind`), public domain ([Natural Earth terms](https://www.naturalearthdata.com/about/)).
- **Geometry**: Simplified to `0.01°`; 35 closed rings (mainland, coastal islands, Lakshadweep, and Andaman & Nicobar), 2,752 points (~37 KB).
- **Schema**: `{ source, simplifiedToDegrees, rings }`, where each ring is a flat `[lon, lat, lon, lat, ...]` array starting and ending on the same coordinate pair.
- **Extent**: Longitude `68.143°E` to `97.362°E`, latitude `6.746°N` to `37.054°N`.

The in-app Credits screen attributes Natural Earth and notes that the outline was simplified.

## Automated structural checks

`tests/mapRepository.test.js` and `tests/startup.test.js` verify on every test run:

- 35 rings, each closed and containing an even number of finite numeric coordinates.
- Every coordinate falls within India's surrounding bounds (`60°E–100°E`, `0°N–40°N`).
- Every city in `src/data/cities.json` lies within the outline's bounding extent.
- An invalid or missing outline never crashes startup; the reveal screen falls back to displaying the distance as text.

## Reference comparison (pending)

Structural tests confirm internal geometry validity, not official boundary compliance. Because the original Natural Earth archive version and simplification script are not stored in this repository, a manual visual comparison against an official reference map remains pending:

1. Compare the rendered outline against the current [Survey of India political map](https://surveyofindia.gov.in/pages/political-map-of-india) across Jammu and Kashmir, Ladakh, Arunachal Pradesh, the coastline, and the island groups.
2. Record the check date, reference used, reviewer, and result in the table below.
3. If any discrepancy is found, update the ring coordinates (preserving the JSON schema), document the verified source, and re-run `npm test`.

| Date | Reference map | Checked by | Result |
| --- | --- | --- | --- |
| — | — | — | Pending |
