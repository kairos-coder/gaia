// ═══ sky.js — the house ephemeris, shared by every room (v2.2) ═══
// Extracted unchanged from the Classic Draw page, where it has powered
// the natal chart since the web build. Paul Schlyter's public-domain
// low-precision method; all computation happens on this device.
// === ASTRO MODULE BEGIN ===
// ─── NATAL ASTRONOMY ─────────────────────────────────────────────────────────
// Ecliptic longitudes after Paul Schlyter's well-known low-precision method
// ("How to compute planetary positions" — a public-domain algorithm).
// Accuracy: Sun ~0.01°, Moon a few arc-minutes with the principal perturbation
// terms included, planets a few arc-minutes — far inside the ±2° sign-level
// requirement. Plain JS, no libraries.
const Astro = (() => {
  const D2R = Math.PI / 180;
  const rev = x => x - Math.floor(x / 360) * 360;              // normalize to 0..360
  const sind = x => Math.sin(x * D2R), cosd = x => Math.cos(x * D2R), tand = x => Math.tan(x * D2R);
  const atan2d = (y, x) => rev(Math.atan2(y, x) / D2R);

  // Kepler's equation by iteration (Schlyter's form, degrees throughout)
  function kepler(M, e) {
    const eDeg = e * (180 / Math.PI);
    let E = M + eDeg * sind(M) * (1 + e * cosd(M));
    for (let k = 0; k < 8; k++) E = E - (E - eDeg * sind(E) - M) / (1 - e * cosd(E));
    return E;
  }

  // Geocentric ecliptic position of the Sun; xs/ys are its rectangular coords
  function sunPos(d) {
    const w = 282.9404 + 4.70935e-5 * d;                       // longitude of perihelion
    const e = 0.016709 - 1.151e-9 * d;                         // eccentricity
    const M = rev(356.0470 + 0.9856002585 * d);                // mean anomaly
    const E = kepler(M, e);
    const xv = cosd(E) - e, yv = Math.sqrt(1 - e * e) * sind(E);
    const v = atan2d(yv, xv), r = Math.hypot(xv, yv);
    const lon = rev(v + w);
    return { lon, M, meanLon: rev(M + w), xs: r * cosd(lon), ys: r * sind(lon) };
  }

  // Geocentric ecliptic longitude of the Moon, with Schlyter's principal
  // perturbation terms (evection, variation, yearly equation, …)
  function moonPos(d, sun) {
    const N = rev(125.1228 - 0.0529538083 * d);                // longitude of ascending node
    const i = 5.1454;                                          // inclination
    const w = rev(318.0634 + 0.1643573223 * d);                // argument of perigee
    const a = 60.2666, e = 0.054900;                           // semi-major axis (Earth radii), eccentricity
    const M = rev(115.3654 + 13.0649929509 * d);               // mean anomaly
    const E = kepler(M, e);
    const xv = a * (cosd(E) - e), yv = a * (Math.sqrt(1 - e * e) * sind(E));
    const v = atan2d(yv, xv), r = Math.hypot(xv, yv);
    const cw = cosd(v + w), sw = sind(v + w);
    const x = r * (cosd(N) * cw - sind(N) * sw * cosd(i));
    const y = r * (sind(N) * cw + cosd(N) * sw * cosd(i));
    const z = r * (sw * sind(i));
    let lon = atan2d(y, x);
    const lat = Math.atan2(z, Math.hypot(x, y)) / D2R;
    const Ms = sun.M, Mm = M;
    const Lm = rev(N + w + M);                                 // Moon's mean longitude
    const D = rev(Lm - sun.meanLon);                           // mean elongation
    const F = rev(Lm - N);                                     // argument of latitude
    lon = rev(lon
      - 1.274 * sind(Mm - 2 * D) + 0.658 * sind(2 * D) - 0.186 * sind(Ms)
      - 0.059 * sind(2 * Mm - 2 * D) - 0.057 * sind(Mm - 2 * D + Ms)
      + 0.053 * sind(Mm + 2 * D) + 0.046 * sind(2 * D - Ms)
      + 0.041 * sind(Mm - Ms) - 0.035 * sind(D) - 0.031 * sind(Mm + Ms)
      - 0.015 * sind(2 * F - 2 * D) + 0.011 * sind(Mm - 4 * D));
    return { lon, lat };
  }

  // Orbital elements [value at day 0, change per day] — Schlyter's table.
  // Day number d = days since 2000 Jan 0.0 (1999 Dec 31, 0h UT).
  const PLANETS = {
    Mercury: { N: [48.3313, 3.24587e-5],  i: [7.0047, 5.00e-8],   w: [29.1241, 1.01444e-5],  a: [0.387098], e: [0.205635, 5.59e-10],  M: [168.6562, 4.0923344368] },
    Venus:   { N: [76.6799, 2.46590e-5],  i: [3.3946, 2.75e-8],   w: [54.8910, 1.38374e-5],  a: [0.723330], e: [0.006773, -1.302e-9], M: [48.0052, 1.6021302244] },
    Mars:    { N: [49.5574, 2.11081e-5],   i: [1.8497, -1.78e-8],  w: [286.5016, 2.92961e-5], a: [1.523688], e: [0.093405, 2.516e-9],  M: [18.6021, 0.5240207766] },
    Jupiter: { N: [100.4542, 2.76854e-5], i: [1.3032, -1.557e-7], w: [273.8777, 1.64505e-5], a: [5.20256],  e: [0.048498, 4.469e-9],  M: [19.8950, 0.0830853001] },
    Saturn:  { N: [113.6634, 2.38980e-5], i: [2.4886, -1.081e-7], w: [339.3939, 2.97661e-5], a: [9.55475],  e: [0.055546, -9.499e-9], M: [316.9670, 0.0334442282] },
    Uranus:  { N: [74.0005, 1.3978e-5],   i: [0.7733, 1.9e-8],    w: [96.6612, 3.0565e-5],  a: [19.18171], e: [0.047318, 7.45e-9],  M: [142.5905, 0.011725806] },
    Neptune: { N: [131.7806, 3.0173e-5],  i: [1.7700, -2.55e-7],  w: [272.8461, -6.027e-6], a: [30.05826], e: [0.008606, 2.15e-9],  M: [260.2471, 0.005995147] }
  };

  // Heliocentric ecliptic rectangular coordinates of a planet
  function helio(d, el) {
    const N = rev(el.N[0] + el.N[1] * d), i = el.i[0] + el.i[1] * d;
    const w = rev(el.w[0] + el.w[1] * d), a = el.a[0];
    const e = el.e[0] + el.e[1] * d, M = rev(el.M[0] + el.M[1] * d);
    const E = kepler(M, e);
    const xv = a * (cosd(E) - e), yv = a * (Math.sqrt(1 - e * e) * sind(E));
    const v = atan2d(yv, xv), r = Math.hypot(xv, yv);
    const cw = cosd(v + w), sw = sind(v + w);
    return {
      x: r * (cosd(N) * cw - sind(N) * sw * cosd(i)),
      y: r * (sind(N) * cw + cosd(N) * sw * cosd(i)),
      z: r * (sw * sind(i))
    };
  }

  // Pluto has no Keplerian element set; Schlyter gives a dedicated routine
  // instead — a Fourier fit (to JPL numerical integrations, valid c. 1800–
  // 2100) for heliocentric longitude, latitude and distance from two angles
  // S and P — which we turn into a geocentric longitude the same way as the
  // others. Pluto crawls, so the fit's arc-minute slop never moves its sign.
  function plutoPos(d, sun) {
    const S = 50.03 + 0.033459652 * d;
    const P = 238.95 + 0.003968789 * d;
    const lon = 238.9508 + 0.00400703 * d
      - 19.799 * sind(P) + 19.848 * cosd(P)
      + 0.897 * sind(2 * P) - 4.956 * cosd(2 * P)
      + 0.610 * sind(3 * P) + 1.211 * cosd(3 * P)
      - 0.341 * sind(4 * P) - 0.190 * cosd(4 * P)
      + 0.128 * sind(5 * P) - 0.034 * cosd(5 * P)
      - 0.038 * sind(6 * P) + 0.031 * cosd(6 * P)
      + 0.020 * sind(S - P) - 0.010 * cosd(S - P);
    const lat = -3.9082
      - 5.453 * sind(P) - 14.975 * cosd(P)
      + 3.527 * sind(2 * P) + 1.673 * cosd(2 * P)
      - 1.051 * sind(3 * P) + 0.328 * cosd(3 * P)
      + 0.179 * sind(4 * P) - 0.292 * cosd(4 * P)
      + 0.019 * sind(5 * P) + 0.100 * cosd(5 * P)
      - 0.031 * sind(6 * P) - 0.026 * cosd(6 * P)
      + 0.011 * cosd(S - P);
    const r = 40.72
      + 6.68 * sind(P) + 6.90 * cosd(P)
      - 1.18 * sind(2 * P) - 0.03 * cosd(2 * P)
      + 0.15 * sind(3 * P) - 0.14 * cosd(3 * P);
    const xh = r * cosd(lat) * cosd(lon), yh = r * cosd(lat) * sind(lon);
    return atan2d(yh + sun.ys, xh + sun.xs);
  }

  const SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const wrap = lon => { const L = rev(lon); return { lon: L, sign: SIGNS[Math.floor(L / 30) % 12], degree: L % 30 }; };

  // Full natal chart for a UT instant. lat/lonEast (degrees, east positive)
  // are optional; the Ascendant and Midheaven are computed only when both
  // are known.
  function chart(year, month, day, utHours, lat, lonEast) {
    const d = Date.UTC(year, month - 1, day) / 86400000 + utHours / 24 - 10956;
    const sun = sunPos(d);
    const moon = moonPos(d, sun);
    const out = { sun: wrap(sun.lon), moon: wrap(moon.lon), planets: {}, asc: null, mc: null };
    for (const name in PLANETS) {
      const h = helio(d, PLANETS[name]);
      out.planets[name] = wrap(atan2d(h.y + sun.ys, h.x + sun.xs));   // geocentric
    }
    out.planets.Pluto = wrap(plutoPos(d, sun));
    if (lat != null && lonEast != null) {
      // Local sidereal time from the Sun's mean longitude at 0h UT that day
      const d0 = Math.floor(d);
      const gmst = rev(sunPos(d0).meanLon + 180 + (d - d0) * 360.98564736629);
      const lst = rev(gmst + lonEast);                               // RAMC, degrees
      const eps = 23.4393 - 3.563e-7 * d;                            // obliquity
      const asc = atan2d(cosd(lst), -(sind(lst) * cosd(eps) + tand(lat) * sind(eps)));
      out.asc = wrap(asc);
      // Midheaven: the ecliptic degree culminating at this sidereal time.
      // atan2(sin LST, cos LST · cos ε) is the quadrant-safe form of
      // tan MC = tan LST / cos ε.
      out.mc = wrap(atan2d(sind(lst), cosd(lst) * cosd(eps)));
    }
    return out;
  }

  // ── WALL CLOCK → UT, BY REAL TIMEZONE ────────────────────────────────
  // A birth time is wall-clock time in the birthplace's timezone, and a
  // timezone's meridian rarely matches the place's own longitude — mean
  // solar time (longitude / 15) can be an hour out, enough to flip the
  // Ascendant's sign. So the conversion goes through Intl with the real
  // IANA zone: read the zone's wall clock at a guessed instant, derive
  // its offset there, correct, and read once more to settle DST edges.
  function zoneOffsetMs(zone, utcMs) {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    const parts = {};
    for (const p of dtf.formatToParts(new Date(utcMs))) parts[p.type] = p.value;
    const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day,
                          (+parts.hour) % 24, +parts.minute, +parts.second);
    return wall - Math.floor(utcMs / 1000) * 1000;
  }
  function zonedTimeToUtc(zone, y, mo, d, h, mi) {
    const wall = Date.UTC(y, mo - 1, d, h, mi);
    const utc = wall - zoneOffsetMs(zone, wall);
    return wall - zoneOffsetMs(zone, utc);   // second pass settles DST edges
  }
  // The same two-pass conversion in the device's own timezone (Intl with
  // no timeZone) — the fallback when the birthplace's zone is unknown.
  function deviceOffsetMs(utcMs) {
    const dt = new Date(utcMs);
    const wall = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate(),
                          dt.getHours(), dt.getMinutes(), dt.getSeconds());
    return wall - Math.floor(utcMs / 1000) * 1000;
  }
  function deviceZonedTimeToUtc(y, mo, d, h, mi) {
    const wall = Date.UTC(y, mo - 1, d, h, mi);
    const utc = wall - deviceOffsetMs(wall);
    return wall - deviceOffsetMs(utc);
  }

  return { chart, SIGNS, zonedTimeToUtc, deviceZonedTimeToUtc };
})();
// === ASTRO MODULE END ===

// ─── SKY-NOW HELPERS (v2.2) ─────────────────────────────────────────────
// The current sky is the natal computation with "now" as the instant.
const SkyNow = (() => {
  const PHASES = ['New Moon','Waxing Crescent','First Quarter','Waxing Gibbous',
                  'Full Moon','Waning Gibbous','Last Quarter','Waning Crescent'];
  function chartNow(lat, lonEast) {
    const n = new Date();
    const utH = n.getUTCHours() + n.getUTCMinutes() / 60 + n.getUTCSeconds() / 3600;
    return Astro.chart(n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate(), utH,
                       (lat != null && lonEast != null) ? lat : null,
                       (lat != null && lonEast != null) ? lonEast : null);
  }
  function moonPhase(chart) {
    const elong = (((chart.moon.lon - chart.sun.lon) % 360) + 360) % 360;
    return { fraction: elong / 360, name: PHASES[Math.floor(((elong / 360) + 0.0625) % 1 * 8)] };
  }
  // Sun sign for a birth date (no year math needed at sign precision).
  function sunSignFor(month, day) {
    const ranges = [[1,19,'Capricorn','Aquarius'],[2,18,'Aquarius','Pisces'],[3,20,'Pisces','Aries'],
                    [4,19,'Aries','Taurus'],[5,20,'Taurus','Gemini'],[6,20,'Gemini','Cancer'],
                    [7,22,'Cancer','Leo'],[8,22,'Leo','Virgo'],[9,22,'Virgo','Libra'],
                    [10,22,'Libra','Scorpio'],[11,21,'Scorpio','Sagittarius'],[12,21,'Sagittarius','Capricorn']];
    const r = ranges[month - 1];
    return day <= r[1] ? r[2] : r[3];
  }
  return { chartNow, moonPhase, sunSignFor, PHASES };
})();
