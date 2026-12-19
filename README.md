# Loudspeaker Designer for Expo

From the repository root, use Node.js 24 and run `npm ci` on a clean checkout.
Run `npm start` for Expo, or `npm run web` for the browser.
Use an SDK 58 compatible Expo client or development build for device testing.

## Website deployment

Pushes to `main` and manual runs of the GitHub Actions workflow run the checks,
export the site with `WEB_BASE_PATH=/LSD npm run build`, and upload `dist/`
to `/LSD/` using the FTP_SERVER, FTP_USERNAME and FTP_PASSWORD repository secrets.
The web server must serve directory indexes for direct links and refreshes.
When adding a new tab, include its path in `scripts/web-routes.cjs`.
For hosting at the domain root, run `npm run build` without WEB_BASE_PATH.

## Transfer a library

In the original web app, export all drivers and designs together as JSON.
In Expo, open Settings → Import JSON, review the totals, then choose Merge.
The import replaces matching IDs and keeps other records. The original site
assigns timestamped IDs to sample drivers, so those may appear twice.
Back up the library before merging. Storage is local to each browser or device.

## Enclosure models

In Designs, choose a driver, enclosure and mounting. Sealed presets calculate
volume for Butterworth B2, Bessel or critical damping. Ported presets calculate
volume and tuning for B4 or QB3. Try the Eminence 3012LF-4 for either. B4
displays the required series resistance per driver if the original Qts is low.
For sealed boxes, Recommended starts at Butterworth B2 (Qtc ≈ 0.707) and allows
volume edits. Tap Recommended again to reset the volume. When Qts is at or above
the target, the starting volume is 1.5 × effective Vas. Isobaric counts physical drivers,
with each pair contributing half a single driver's Vas.

Bandpass 4 has a sealed rear chamber. Bandpass 6 parallel vents both chambers
outside. Bandpass 6 series vents the rear into the front. Its nominal rear
tuning uses the rear volume alone. Enter net litres. Check physical duct lengths,
displacement and clearance independently. Infinite baffle assumes perfect
isolation. Passive radiator estimates the mass for one radiator, without a curve.

The Design preview and the default Simulate view both show Max SPL.
Each frequency uses the lower of the rated
power estimate and the one-way Xmax limit in half-space at 1 m. The model
uses net radiated flow, including vents. It assumes coherent drivers, ideal
ports and no amplifier clipping, power compression or nonlinear losses.
This is a sine-wave envelope, not a safe continuous operating level. Check Sd
in older libraries, which may have stored nominal cone areas.
Simulate → SPL shows the 1 W total at 1 m estimate.
Simulate → Relative shows 10–500 Hz ideal small-signal response with no leakage,
inductance, port losses, room gain or power limits. Bandpass edges use the peak
within this sweep. Other edges use the 0 dB mass-controlled reference.
Existing backups import into Expo. New
enclosure types require the Expo app to read them.

## Checks

- `npm test` compares against independent complex-network reference data
  and checks alignment constraints and backup migration.

- `npx tsc --noEmit` and `npm run lint`
- `npx expo export --platform all` builds JS bundles in dist, not signed apps.
- On a phone, create a ported and a sealed design, compare them in Simulate,
  restart the app, and share and reimport a backup through Settings.
