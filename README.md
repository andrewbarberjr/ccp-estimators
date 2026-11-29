# CCP Estimators

Coastal Canvas Products estimators on one site, with a tab for each:
- **Metal canopies** (`public/canopy.html`)
- **Sunshades** (`public/sunshade.html`)

## How it runs
- `public/shim.js` adds the tab bar, the admin PIN dialog and the shared price list to both pages.
- `netlify/functions/api.mjs` is the server. Each estimator's price list lives in the Netlify Blobs
  store `estimator-data` (`pricebook/canopy`, `pricebook/sunshade`). Until the first save, the server
  returns the starting prices in `netlify/lib/seed.mjs`.
- Anyone who gets past the site password can quote. Changing prices, overhead or labor times needs
  the admin PIN (`Unlock price editing` in the tab bar).
- Every price save also posts a `pricebook-snapshot` Netlify form submission (15 seconds after the
  last change). The monthly Eastern Metal price request reads the newest snapshot for each estimator.
- Pushing to `main` deploys automatically through Netlify.

## Netlify settings
- Environment variable `ADMIN_PIN` (secret, functions scope): the PIN for price changes.
- Site protection: the team password (Site configuration, Access & security, Visitor access).
- Forms: form detection on (for `pricebook-snapshot`).

## Local check
`npm install`, then `ADMIN_PIN=1234 node devserver.mjs` serves the site at http://localhost:8898
with in-memory storage.
