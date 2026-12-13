# Map outline: provenance and checks

## What it is

`src/data/indiaOutline.json` is the outline the reveal screen zooms into.

- Source: Natural Earth 1:10m country polygons, India point of view (`ne_10m_admin_0_countries_ind`). Natural Earth data is in the public domain.
- Simplified to 0.01 degrees. 35 rings (the mainland and islands), 2,752 points, 37 KB.
- Shape: `{ source, simplifiedToDegrees, rings }`, each ring a flat `[lon, lat, lon, lat, ...]` array that starts and ends on the same point.
- Extent: longitude 68.143 to 97.362, latitude 6.746 to 37.054.

The Credits screen names Natural Earth and says the outline was simplified.

## What is checked automatically

`tests/mapRepository.test.js` and `tests/startup.test.js`: 35 rings, every ring closed, an even number of numbers, every point inside longitude 60 to 100 and latitude 0 to 40, every city inside the outline's extent, and a broken outline never stops the game (the reveal falls back to text).

## Reference comparison pending

The bundled metadata identifies the [Natural Earth country layer](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/). Its [public-domain terms](https://www.naturalearthdata.com/about/) allow reuse. The original archive, exact upstream version and simplification script were not supplied. The geometry has not been independently reproduced. Structural checks cannot establish official boundary accuracy.

Before release the owner should:

1. Compare the outline with the current [Survey of India political map](https://surveyofindia.gov.in/pages/political-map-of-india), region by region: Jammu and Kashmir, Ladakh, Arunachal Pradesh, the coast, and the island groups.
2. Record the date, the reference used, who checked, and the result below.
3. If something differs, document the discrepancy and verify the replacement source and its permissions before changing any rings (keep the same JSON shape) and re-run `npm test`, which re-checks the structure.

| Date | Reference map | Checked by | Result |
| --- | --- | --- | --- |
| | | | not done |
