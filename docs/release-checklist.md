# DOORI release checklist

## Before public sharing

- [ ] Record the official map comparison in [map provenance](map-provenance.md). Review screenshots that show the outline too.
- [ ] Confirm the generator and applicable terms for distributing the owner’s AI-generated `src/assets/taj.png` in source, screenshots and the hosted game. Add any required credit.
- [ ] Decide whether to license the source. Keep third-party notices separate.

## Verify the release candidate

- [ ] Run `npm ci`, then `npm run check` on Node 24. Run the [browser checks](../tools/browser-checks/README.md) and review the hosted CI result after pushing.
- [ ] Run `npm run preview`. Check the artwork, both font licences in Credits, GeoNames attribution and the map in both themes.
- [ ] On a phone, finish a two-player match with the on-screen keyboard. Try blank and typed timeouts, then leave the tab for more than 20 seconds during a turn.
- [ ] Play with four names on a tablet or desktop. Check shared ranks, replay, history after reload and blocked storage.
- [ ] Review staged files and existing history for private files, credentials and old artwork before public sharing.

## Publish on Netlify after clearance

Import the GitHub repository as a new project. Select `main`, use the repository root, Node 24 from `.nvmrc`, build command `npm run build` and publish directory `dist`. Vite’s default root base works here. The app has no client-side URL routes to redirect.

After deployment, check a full match on the live URL and add the verified link to the README. With continuous deployment enabled, pushes to `main` rebuild the site. Review the deployment log and repeat the live check after each release.
