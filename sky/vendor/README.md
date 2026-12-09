# Vendored reckonings for the Celestial Dome

Borrowed, not rebuilt — per the Plunder Law. Both libraries are loaded as
plain files beside the page; the dome makes no runtime network calls.

## suncalc.js — SunCalc 1.9.0
- Source: https://github.com/mourner/suncalc (tag 1.9.0, via jsDelivr GH mirror)
- Author: Vladimir Agafonkin
- License: BSD-2-Clause — see LICENSE-suncalc.txt
- Used for: Sun/Moon rise & set times, Moon illumination & phase.
- NOTE: the npm "suncalc@1.1.0" file is a stripped lineage without
  getMoonIllumination; the GitHub tag above is the canonical library.

## astronomy.browser.min.js — Astronomy Engine 2.1.19
- Source: https://www.npmjs.com/package/astronomy-engine (astronomy-engine@2.1.19, via jsDelivr)
- Author: Don Cross (cosinekitty)
- License: MIT — see LICENSE-astronomy-engine.txt
- Used for: topocentric RA/Dec and alt/az of Sun, Moon and the planets,
  magnitudes, planet rise/set searches.

## Verification (2026-12-09, Bucksport 44.5733,-68.7957, 2026-12-09T14:30Z)
SunCalc vs Astronomy Engine, Sun: dAlt 0.030 deg, dAz 0.047 deg.
Moon positions differ by ~0.4-0.7 deg: SunCalc getMoonPosition carries no
full topocentric parallax, so the dome places ALL bodies by Astronomy
Engine (topocentric) and keeps SunCalc for times and phase.
Both checked against Skyfield + JPL DE421 — see the build note.
