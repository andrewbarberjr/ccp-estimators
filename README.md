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
- Environment variable `SQUARECOIL_API_KEY` (secret, functions scope): the SquareCoil read/write API key, for the SquareCoil button.
- Site protection: the team password (Site configuration, Access & security, Visitor access).
- Forms: form detection on (for `pricebook-snapshot`).

## Local check
`npm install`, then `ADMIN_PIN=1234 node devserver.mjs` serves the site at http://localhost:8898
with in-memory storage.

## SquareCoil (`public/squarecoil.js`, `netlify/lib/squarecoil.mjs`)
The **SquareCoil** button next to New job, on both estimators:
- **Job**: find the SquareCoil job by number or name, or create it (find the SquareCoil customer or add a new one, which syncs to QuickBooks; job name, address, salesperson, PM). The job number goes into the Job # box.
- **Estimate**: the proposal text goes in as the estimate scope (new estimate, replace, or add to the end of an existing one).
- **Materials and labor** go in as estimate lines that SquareCoil prices from its own catalog and labor rates. Labor: fabrication to Frame Bend / Cut / Weld / Grind, shop pan install to Frame Pan Install / Clean / Check / Inspect, powder coat and color match to Powder-coat, final check to Frame / Powder - Pack / Wrap / Crate, field install and drive as crew hours (man-hours divided by crew size) on the 2 or 3 man rates. *Remove the estimate's current material and labor lines first* avoids doubling up on a re-send.
- **Material links**: each estimator material links to a SquareCoil catalog item, shared per estimator in Blobs `scmap/<app>` (changing a link needs the admin PIN). Materials with an Eastern part number offer the SquareCoil item with that code. Sticks convert to feet when SquareCoil prices the item by the foot (a 24' stick = 24 ft). Unlinked materials are listed in the note, not sent.
- **Work order** posts as a note on the SquareCoil job, with the dollar items to enter by hand (hardware & sealant, powder, freight, mileage, lift truck, permit, equipment, engineering, other).
- **Lag length**: when the anchor is a 3/8" SS lag, each canopy and sunshade picks the length (3", 3.5", 4", 4.5", 5", 6", 7", 8", 10", 12"; starts at 5" for a siding wall). It shows on the work order and links to that length's SquareCoil lag (338ss through 1238ss).
- **Starting links** (in `squarecoil.js`, `DEFAULT_LINKS`; links saved on the site win): the SS lags and the thru-bolt, wedge and epoxy anchors (140006-140008) on both estimators. Canopy: gutters and pans by Eastern part number (56-63-033, -039, -047, -043, -042, -046) and the 10" fascia 52-63-14715 at 24 ft per stick, cantilever tube 19-61-340, 2x2 / 2x3 / 2x4 angle (10041, 140005, 10085), wall plates 4" / 6" / 8" (140002-140004, any shape). Sunshade: the nine blade profiles by Eastern part number (16' or 24' sticks) and the 1/4" flat bars 10-61-355 to -370 (12' sticks). Sunshade also links the canopy wall plates and tie-back parts (pipe, rod, yoke ends, hanger tab), 1/2" self-tapping blade screws (10330) and 2 x 8 rect tube (11490). Still not in SquareCoil (Nov 29, 2026): canopy column sets and cantilever and splice plates (no real price yet), and 2 x 10 rect tube (waiting on an Eastern price).
- **Unit conversions**: each link carries how many SquareCoil units one estimator unit is (`factor`). Sticks priced by the foot convert on their own. Known items: 3/8" SS threaded rod (140000) is a 10' piece, so 0.1 per foot; yoke ends (YA012000) are a pair per arm, so 0.5 per clevis (`ITEM_FACTORS` in `squarecoil.js`). Any link's conversion can be changed under Change in the SquareCoil panel (admin PIN).

### Sunshade wall plates, tie-backs and frame (Nov 29, 2026)
Wall plates and tie-backs are the metal canopy parts. The wall plate is picked by size (4", 6", 8") and shape, priced per size. A tie-back is a canopy hanger arm: 1" Sch 40 pipe and 3/8" threaded rod cut to the tie-back length (projection and plate height above the sunshade, default 36"), a yoke-end pair and a hanger tab. Framed sunshades use 2 x 8 or 2 x 10 x 1/8 rect tube (renamed from channel fascia; both on the Eastern price request with no price yet). Screwed blades use 1/2" self-tapping screws at $8.18 per 100.

### Cut plates (Nov 29, 2026)
Any water-jet-cut plate is priced like buying it from an outside cutting shop: plate area plus scrap at the sheet price per sq ft, plus cut minutes at labor ($40/hr) + water jet machine rate ($60/hr). Edit in the canopy estimator, Prices & rules tab, Cut plates table: 3/8" and 1/2" plate $/sq ft, scrap % (20), machine rate, and each part's width, height, thickness and cut minutes (splice plate, wall plates 4"/6"/8", hanger tab, cantilever mount plate). A part with a size uses the computed price on both estimators (the sunshade reads the canopy table); a blank size falls back to the old price list number. Water jet time is no longer counted again in sunshade shop labor (splice prep and wall plate fab removed; splice weld-in stays).
