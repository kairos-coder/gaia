// Tribes animals (v1.7.1) — additive module, sim untouched.
// Tribune: "need more animals." The old bestiary herds (deer/boar/wolf/
// horse) are seeded across the whole 576x432 country, so most stand far
// from the glass. This module keeps a small living ring AROUND the
// chief: a hard cap of 32 animals, recycled to fresh habitat as he
// travels, so the country near him always has life in it.
//
// Species: deer, boar, hare, fox, wolf pack, bear (rare), goat,
// beaver + otter at the water, duck, goose, eagle + owl overhead.
// Habitat-scored placement (forest / open / high ground / shore /
// water from st.geo, st.elev, st.distW, COUNTRY6.isForest).
// Behaviour: graze, wander, flee the chief; wolves stalk at a ring,
// the bear ambles and stands its ground, birds soar or paddle.
//
// PERFORMANCE LAW (v1.6 lag fix must not regress): every body part of
// every animal is an instance in one of FOUR InstancedMesh buckets
// (sphere / cone / cylinder / box) with shared geometry + one shared
// material — the whole menagerie is ~4 draw calls, not ~300 meshes.
// Logic at 12 Hz, matrices composed per frame for <=32 animals,
// hidden entirely at atlas zoom, recycled beyond 62 cells.
(function () {
  'use strict';
  var CAP = 32;
  var REACH = { axe: 9, spear: 13, sword: 10, staff: 10, bow: 19, flintAxe: 9, pick: 7 };

  // n = roster count (sums to CAP), y = base stock yield,
  // flee = chief distance that spooks it, spd = wander cells/sec,
  // hab = habitat scorer key, bow = bow-only quarry, danger = bite risk
  var SPECIES = {
    deer:   { n: 6, glyph: '🦌', name: 'deer',   y: 3, flee: 8,  spd: 1.15, hab: 'edge',   graze: true },
    boar:   { n: 3, glyph: '🐗', name: 'boar',   y: 4, flee: 6,  spd: 0.95, hab: 'forest', graze: true },
    hare:   { n: 4, glyph: '🐇', name: 'hare',   y: 1, flee: 9,  spd: 1.5,  hab: 'open',   graze: true, small: true },
    fox:    { n: 2, glyph: '🦊', name: 'fox',    y: 1, flee: 10, spd: 1.45, hab: 'edge',   small: true, pelt: true },
    wolf:   { n: 3, glyph: '🐺', name: 'wolf',   y: 2, flee: 7,  spd: 1.35, hab: 'high',   danger: 0.5 },
    bear:   { n: 1, glyph: '🐻', name: 'bear',   y: 6, flee: 4.5, spd: 0.7, hab: 'forest', danger: 0.45 },
    goat:   { n: 3, glyph: '🐐', name: 'goat',   y: 3, flee: 7,  spd: 1.0,  hab: 'high',   graze: true },
    beaver: { n: 2, glyph: '🦫', name: 'beaver', y: 2, flee: 7,  spd: 0.8,  hab: 'shore',  small: true, pelt: true },
    otter:  { n: 1, glyph: '🦦', name: 'otter',  y: 2, flee: 8,  spd: 1.2,  hab: 'water',  small: true, pelt: true, swim: true },
    duck:   { n: 3, glyph: '🦆', name: 'duck',   y: 2, flee: 8,  spd: 0.9,  hab: 'water',  small: true, swim: true, bird: true },
    goose:  { n: 2, glyph: '🪿', name: 'goose',  y: 2, flee: 9,  spd: 0.95, hab: 'shore',  small: true, bird: true },
    eagle:  { n: 1, glyph: '🦅', name: 'eagle',  y: 2, flee: 0,  spd: 0,    hab: 'sky',    bow: true, fly: true, small: true },
    owl:    { n: 1, glyph: '🦉', name: 'owl',    y: 1, flee: 0,  spd: 0,    hab: 'sky',    bow: true, fly: true, small: true }
  };

  var animals = [], hooks = null, group = null, buckets = null;
  var lastT = 0, logicAcc = 0, lastHuntAt = 0, helperCd = 8, started = false;

  function house() { return (typeof HOUSE !== 'undefined' && HOUSE) ? HOUSE : null; }
  function ready() {
    return house() && typeof st !== 'undefined' && st && HOUSE.avatarCell >= 0 &&
      window.WORLD3D && WORLD3D.warHooks && typeof THREE !== 'undefined';
  }
  function chiefPos() {
    try {
      var s = window.CONTROLS && CONTROLS.state();
      if (s && s.pos) return s.pos;
    } catch (e) {}
    var h = house();
    return h && h.avatarCell >= 0
      ? { x: (h.avatarCell % TW) + 0.5, y: ((h.avatarCell / TW) | 0) + 0.5 } : null;
  }
  function msg(m) { if (window.verbMsg) verbMsg(m); }
  function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
  function cellAt(x, y) {
    var cx = Math.max(0, Math.min(TW - 1, Math.floor(x)));
    var cy = Math.max(0, Math.min(TH - 1, Math.floor(y)));
    return cy * TW + cx;
  }
  function isWaterCell(c) { return st.geo[c] === 0 || !!st.river[c]; }
  function isForestCell(c) {
    try { return !!(window.COUNTRY6 && COUNTRY6.isForest(c)); } catch (e) { return false; }
  }

  // ---------- habitat ----------
  function habitatScore(hab, x, y) {
    if (x < 2 || y < 2 || x > TW - 3 || y > TH - 3) return -999;
    var c = cellAt(x, y), water = isWaterCell(c), forest = isForestCell(c);
    var elev = st.elev[c] || 0, dw = (st.distW && st.distW[c] !== undefined) ? st.distW[c] : 9;
    var s = 0;
    if (hab === 'sky') s = 2;
    else if (hab === 'water') {
      if (water) s += 7; else if (dw <= 1) s += 4; else if (dw <= 2) s += 1; else s -= dw;
      if (forest) s += 1;
    } else if (hab === 'shore') {
      if (!water && dw >= 1 && dw <= 2) s += 7;
      else if (water) s += 3;
      else if (dw <= 4) s += 2; else s -= (dw - 4);
      if (forest) s += 1;
    } else {
      if (water) return -50;
      if (hab === 'open') { s += forest ? -3 : 3; if (elev >= 2) s -= 3; if (dw >= 2 && dw <= 9) s += 1; }
      else if (hab === 'edge') { s += forest ? 2 : 3; if (elev >= 2) s -= 2; if (dw >= 2 && dw <= 9) s += 1; }
      else if (hab === 'forest') { s += forest ? 6 : -2; if (elev >= 2) s -= 1; if (dw <= 6) s += 1; }
      else if (hab === 'high') { s += elev >= 2 ? 7 : elev === 1 ? 4 : -3; if (forest) s += 1; }
    }
    if (st.work && st.work[c] !== 0) s -= 5;               // not in somebody's hall
    try { if (window.COUNTRY6 && COUNTRY6.fogTier(c) === 0) s -= 2; } catch (e) {}
    return s;
  }
  function findSpot(sp, cp, rMin, rMax) {
    var best = null, bs = -1e9, i, a, r, x, y, s;
    for (i = 0; i < 90; i++) {
      a = Math.random() * Math.PI * 2;
      r = rMin + Math.random() * (rMax - rMin);
      x = cp.x + Math.cos(a) * r; y = cp.y + Math.sin(a) * r;
      s = habitatScore(sp.hab, x, y) - r * 0.02;
      if (s > bs) { bs = s; best = { x: x, y: y, score: s }; }
    }
    // water / high-ground species search wider before settling
    if (best && best.score < 3 && (sp.hab === 'water' || sp.hab === 'shore' || sp.hab === 'high')) {
      for (i = 0; i < 110; i++) {
        a = Math.random() * Math.PI * 2;
        r = rMax + Math.random() * 38;
        x = cp.x + Math.cos(a) * r; y = cp.y + Math.sin(a) * r;
        s = habitatScore(sp.hab, x, y) - r * 0.02;
        if (s > bs) { bs = s; best = { x: x, y: y, score: s }; }
      }
    }
    return best;
  }

  // ---------- body parts (instanced; forward = local +z) ----------
  function P(b, x, y, z, sx, sy, sz, c, rx, ry, rz, anim, pivot) {
    return { b: b, p: [x, y, z], s: [sx, sy, sz], c: c,
      r: [rx || 0, ry || 0, rz || 0], anim: anim || null, pivot: pivot || null };
  }
  function quadruped(o) {
    // o: col, dark, pale, L(body length), H, W, leg, headR, headY, snout
    var parts = [], bodyY = o.leg + o.H * 0.40;
    parts.push(P('sphere', 0, bodyY, 0, o.W, o.H, o.L, o.col));                    // body
    if (o.belly) parts.push(P('sphere', 0, bodyY - o.H * 0.22, o.L * 0.04,
      o.W * 0.82, o.H * 0.72, o.L * 0.86, o.belly));
    var lx = o.W * 0.30, lz = o.L * 0.34;
    [[-lx, lz, 'legF'], [lx, lz, 'legF'], [-lx, -lz, 'legB'], [lx, -lz, 'legB']].forEach(function (lp, i) {
      parts.push(P('cyl', lp[0], o.leg / 2, lp[1], o.legW || 0.15, o.leg, o.legW || 0.15,
        o.dark || o.col, 0, 0, 0, (i % 2 ? lp[2] + '2' : lp[2]), [lp[0], o.leg + o.H * 0.18, lp[1]]));
    });
    var hy = o.headY, hz = o.L * 0.52, neck = [0, bodyY + o.H * 0.28, o.L * 0.36];
    parts.push(P('sphere', 0, hy, hz, o.headR * 1.7, o.headR * 1.8, o.headR * 2.0,
      o.headCol || o.col, 0, 0, 0, 'head', neck));                                 // head
    if (o.snout !== false) parts.push(P('cyl', 0, hy - o.headR * 0.28, hz + o.headR * 1.05,
      o.headR * 0.95, o.headR * 1.5, o.headR * 0.95, o.snoutCol || o.dark || o.col,
      Math.PI / 2 - 0.18, 0, 0, 'head', neck));                                    // muzzle
    parts.push(P('sphere', 0, hy - o.headR * 0.18, hz + o.headR * 1.62,
      0.11, 0.10, 0.11, '#241a12', 0, 0, 0, 'head', neck));                        // nose
    [-1, 1].forEach(function (sd) {
      parts.push(P('sphere', sd * o.headR * 0.62, hy + o.headR * 0.28, hz + o.headR * 0.72,
        0.09, 0.09, 0.09, '#1c140e', 0, 0, 0, 'head', neck));                      // eyes
    });
    return { parts: parts, bodyY: bodyY, hy: hy, hz: hz, neck: neck };
  }
  function ears(parts, q, o, col, tall) {
    [-1, 1].forEach(function (sd) {
      parts.push(P('cone', sd * o.headR * 0.72, q.hy + o.headR * (tall ? 1.25 : 0.95), q.hz - o.headR * 0.25,
        o.headR * 0.62, o.headR * (tall ? 2.6 : 1.35), o.headR * 0.62, col,
        -0.12, 0, sd * -0.16, 'head', q.neck));
    });
  }
  function tail(parts, o, col, len, thick, lift, tipCol) {
    var ty = o.leg + o.H * 0.62, tz = -o.L * 0.52;
    parts.push(P('cone', 0, ty + lift * len * 0.3, tz - len * 0.34, thick, len, thick, col,
      -Math.PI / 2 + lift, 0, 0, 'tail', [0, ty, tz]));
    if (tipCol) parts.push(P('sphere', 0, ty + lift * len * 0.62, tz - len * 0.72,
      thick * 0.72, thick * 0.72, thick * 0.9, tipCol, 0, 0, 0, 'tail', [0, ty, tz]));
  }
  function buildParts(species) {
    var o, q, parts;
    switch (species) {
      case 'deer':
        o = { col: '#a8763e', dark: '#7d5527', belly: '#d9c39a', L: 1.55, H: 0.92, W: 0.78, leg: 0.92, headR: 0.27, headY: 1.78, legW: 0.14 };
        q = quadruped(o); parts = q.parts; ears(parts, q, o, '#8a5f30');
        [-1, 1].forEach(function (sd) {  // antlers: main beam + tine
          parts.push(P('cyl', sd * 0.20, q.hy + 0.48, q.hz - 0.10, 0.055, 0.78, 0.055, '#e3d5b8',
            -0.55, 0, sd * -0.38, 'head', q.neck));
          parts.push(P('cyl', sd * 0.34, q.hy + 0.62, q.hz + 0.02, 0.04, 0.42, 0.04, '#e3d5b8',
            0.35, 0, sd * -0.5, 'head', q.neck));
        });
        tail(parts, o, '#e8ddc4', 0.42, 0.20, 0.9); return parts;
      case 'boar':
        o = { col: '#4c3b2e', dark: '#38291d', L: 1.5, H: 1.0, W: 0.92, leg: 0.52, headR: 0.34, headY: 0.92, legW: 0.19, snoutCol: '#6e5540' };
        q = quadruped(o); parts = q.parts; ears(parts, q, o, '#38291d');
        parts.push(P('box', 0, o.leg + o.H * 0.86, -0.05, 0.16, 0.34, 1.15, '#2e2118')); // bristle ridge
        [-1, 1].forEach(function (sd) {  // tusks
          parts.push(P('cone', sd * 0.20, q.hy - 0.10, q.hz + 0.42, 0.09, 0.34, 0.09, '#f2ead8',
            0.5, 0, sd * 0.35, 'head', q.neck));
        });
        tail(parts, o, '#38291d', 0.5, 0.09, -0.4); return parts;
      case 'hare':
        o = { col: '#9a8468', dark: '#7a6750', belly: '#e6dcc8', L: 0.78, H: 0.62, W: 0.56, leg: 0.30, headR: 0.21, headY: 0.72, legW: 0.11 };
        q = quadruped(o); parts = q.parts; ears(parts, q, o, '#8a7458', true);
        parts.push(P('sphere', 0, 0.48, -0.46, 0.30, 0.30, 0.30, '#f4efe2'));      // cotton tail
        return parts;
      case 'fox':
        o = { col: '#c4632a', dark: '#8a3f1a', belly: '#f0e2cc', L: 1.05, H: 0.66, W: 0.58, leg: 0.52, headR: 0.24, headY: 1.02, legW: 0.12, snoutCol: '#e8d9c2' };
        q = quadruped(o); parts = q.parts; ears(parts, q, o, '#5d3418');
        tail(parts, o, '#c4632a', 0.95, 0.42, 0.25, '#f4efe2'); return parts;      // brush, white tip
      case 'wolf':
        o = { col: '#6a7078', dark: '#4c5158', belly: '#b9bcc0', L: 1.45, H: 0.88, W: 0.74, leg: 0.78, headR: 0.29, headY: 1.42, legW: 0.16 };
        q = quadruped(o); parts = q.parts; ears(parts, q, o, '#4c5158');
        tail(parts, o, '#565c64', 0.85, 0.26, -0.35); return parts;
      case 'bear':
        o = { col: '#5a4030', dark: '#42301f', L: 2.05, H: 1.45, W: 1.25, leg: 0.72, headR: 0.42, headY: 1.62, legW: 0.34, snoutCol: '#8a6a4c' };
        q = quadruped(o); parts = q.parts;
        parts.push(P('sphere', 0, o.leg + o.H * 0.78, o.L * 0.22, 1.05, 0.85, 1.0, '#654832')); // hump
        [-1, 1].forEach(function (sd) {  // round ears
          parts.push(P('sphere', sd * 0.30, q.hy + 0.38, q.hz - 0.08, 0.30, 0.30, 0.18, '#42301f',
            0, 0, 0, 'head', q.neck));
        });
        tail(parts, o, '#42301f', 0.3, 0.24, 0.2); return parts;
      case 'goat':
        o = { col: '#cfc6b4', dark: '#8a8074', L: 1.25, H: 0.88, W: 0.72, leg: 0.78, headR: 0.26, headY: 1.58, legW: 0.14 };
        q = quadruped(o); parts = q.parts; ears(parts, q, o, '#a89c88');
        [-1, 1].forEach(function (sd) {  // swept horns
          parts.push(P('cyl', sd * 0.17, q.hy + 0.34, q.hz - 0.24, 0.07, 0.62, 0.07, '#6e6252',
            -1.05, 0, sd * -0.22, 'head', q.neck));
        });
        parts.push(P('cone', 0, q.hy - 0.42, q.hz + 0.18, 0.16, 0.44, 0.16, '#e8e0cc',
          Math.PI, 0, 0, 'head', q.neck));                                          // beard
        tail(parts, o, '#cfc6b4', 0.4, 0.16, 1.15); return parts;
      case 'beaver':
        o = { col: '#6b4a30', dark: '#4e3520', L: 1.05, H: 0.72, W: 0.78, leg: 0.26, headR: 0.27, headY: 0.66, legW: 0.16 };
        q = quadruped(o); parts = q.parts; ears(parts, q, o, '#4e3520');
        parts.push(P('box', 0, 0.16, -0.92, 0.58, 0.09, 0.78, '#3d2c1e', 0.12, 0, 0, 'tail', [0, 0.3, -0.55])); // paddle tail
        return parts;
      case 'otter':
        o = { col: '#5d4630', dark: '#42301f', belly: '#c9b294', L: 1.35, H: 0.56, W: 0.56, leg: 0.24, headR: 0.23, headY: 0.58, legW: 0.12 };
        q = quadruped(o); parts = q.parts; ears(parts, q, o, '#42301f');
        tail(parts, o, '#4e3a26', 1.0, 0.22, -0.15); return parts;
      case 'duck': case 'goose': {
        var goose = species === 'goose';
        var col = goose ? '#d8d2c4' : '#7a6a52', wing = goose ? '#a89c88' : '#5d5142';
        parts = [];
        parts.push(P('sphere', 0, 0.52, 0, goose ? 0.72 : 0.62, 0.62, goose ? 1.25 : 1.0, col));
        parts.push(P('cone', 0, 0.62, goose ? -0.72 : -0.58, 0.34, 0.5, 0.2, wing, -Math.PI / 2 + 0.5, 0, 0, 'tail', [0, 0.55, -0.45]));
        var neckY = goose ? 1.18 : 0.92, neckZ = goose ? 0.62 : 0.48;
        if (goose) parts.push(P('cyl', 0, 0.88, 0.52, 0.20, 0.85, 0.20, col, 0.35, 0, 0, 'head', [0, 0.6, 0.4]));
        parts.push(P('sphere', 0, neckY, neckZ, 0.40, 0.42, 0.46,
          goose ? '#e8e2d2' : '#2e6b46', 0, 0, 0, 'head', [0, 0.6, 0.4]));           // mallard-green / pale head
        if (!goose) parts.push(P('sphere', 0, 0.72, 0.42, 0.44, 0.30, 0.30, '#7a4a2e', 0, 0, 0, 'head', [0, 0.6, 0.4])); // chestnut breast
        parts.push(P('box', 0, neckY - 0.05, neckZ + 0.34, 0.26, 0.09, 0.36, '#e08a2e', 0, 0, 0, 'head', [0, 0.6, 0.4])); // bill
        [-1, 1].forEach(function (sd) {
          parts.push(P('sphere', sd * 0.15, neckY + 0.09, neckZ + 0.15, 0.08, 0.08, 0.08, '#1c140e', 0, 0, 0, 'head', [0, 0.6, 0.4]));
          parts.push(P('box', sd * (goose ? 0.62 : 0.52), 0.62, -0.05, goose ? 1.05 : 0.85, 0.07, 0.55, wing,
            0, 0, sd * 0.10, sd < 0 ? 'wingL' : 'wingR', [sd * 0.18, 0.62, -0.05]));
          parts.push(P('box', sd * 0.16, 0.10, 0.08, 0.20, 0.06, 0.34, '#e08a2e'));  // webbed feet
          parts.push(P('cyl', sd * 0.16, 0.22, 0.02, 0.07, 0.28, 0.07, '#c9742a'));
        });
        return parts;
      }
      case 'eagle': case 'owl': {
        var eagle = species === 'eagle';
        var bcol = eagle ? '#5a4030' : '#8a7458', wcol = eagle ? '#42301f' : '#6e5a44';
        parts = [];
        parts.push(P('sphere', 0, 0, 0, eagle ? 0.62 : 0.66, eagle ? 0.58 : 0.78, eagle ? 1.15 : 0.85, bcol));
        parts.push(P('box', 0, 0.02, eagle ? -0.78 : -0.52, eagle ? 0.62 : 0.5, 0.07, 0.55,
          eagle ? '#f0ead8' : wcol, 0.08, 0, 0, 'tail', [0, 0, -0.45]));             // fan tail
        parts.push(P('sphere', 0, eagle ? 0.18 : 0.34, eagle ? 0.62 : 0.34,
          eagle ? 0.44 : 0.58, eagle ? 0.44 : 0.56, 0.46,
          eagle ? '#f4efe2' : '#c9b294', 0, 0, 0, 'head', [0, 0.1, 0.4]));           // white / facial disc
        parts.push(P('cone', 0, eagle ? 0.10 : 0.26, eagle ? 0.94 : 0.62, 0.16, 0.34, 0.16,
          eagle ? '#e8b02e' : '#4c3b2e', Math.PI / 2 + 0.35, 0, 0, 'head', [0, 0.1, 0.4])); // hooked beak
        [-1, 1].forEach(function (sd) {
          parts.push(P('sphere', sd * (eagle ? 0.15 : 0.17), eagle ? 0.28 : 0.44, eagle ? 0.80 : 0.55,
            eagle ? 0.09 : 0.13, eagle ? 0.09 : 0.13, 0.09, eagle ? '#2e2118' : '#e8b02e',
            0, 0, 0, 'head', [0, 0.1, 0.4]));
          if (!eagle) parts.push(P('cone', sd * 0.24, 0.72, 0.28, 0.16, 0.36, 0.16, wcol,
            -0.15, 0, sd * -0.2, 'head', [0, 0.1, 0.4]));                            // ear tufts
          parts.push(P('box', sd * (eagle ? 1.05 : 0.72), 0.10, -0.05,
            eagle ? 1.95 : 1.3, 0.07, eagle ? 0.78 : 0.62, wcol,
            0, sd * -0.08, sd * 0.06, sd < 0 ? 'wingL' : 'wingR', [sd * 0.2, 0.1, -0.05]));
        });
        return parts;
      }
    }
    return [];
  }

  // ---------- instanced buckets ----------
  function buildBuckets() {
    var geos = {
      sphere: new THREE.SphereGeometry(0.5, 9, 7),
      cone: new THREE.ConeGeometry(0.5, 1, 7),
      cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7),
      box: new THREE.BoxGeometry(1, 1, 1)
    };
    var mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    buckets = {};
    Object.keys(geos).forEach(function (k) {
      var im = new THREE.InstancedMesh(geos[k], mat, 220);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      // r128 setColorAt sizes the colour buffer from count: allocate at
      // full capacity BEFORE render() starts trimming count, or every
      // animal renders black.
      im.setColorAt(0, new THREE.Color('#ffffff'));
      buckets[k] = im;
      group.add(im);
    });
  }

  // ---------- roster ----------
  function spawnAnimal(a, cp, rMin, rMax) {
    var spot = findSpot(a.sp, cp, rMin, rMax);
    if (!spot) { a.dead = 5; return; }
    a.x = spot.x; a.y = spot.y;
    a.ax = spot.x; a.ay = spot.y;                       // soaring anchor (birds)
    a.heading = Math.random() * Math.PI * 2;
    a.tx = spot.x; a.ty = spot.y;
    a.state = 'graze'; a.stateT = 1 + Math.random() * 3;
    a.dead = 0; a.fleeT = 0;
  }
  function buildRoster(cp) {
    animals = [];
    Object.keys(SPECIES).forEach(function (key) {
      var sp = SPECIES[key];
      for (var i = 0; i < sp.n; i++) {
        var a = {
          species: key, sp: sp, parts: buildParts(key),
          x: cp.x, y: cp.y, ax: cp.x, ay: cp.y, heading: 0,
          tx: cp.x, ty: cp.y, state: 'graze', stateT: 0, fleeT: 0,
          dead: 0, phase: Math.random() * 6.28,
          scale: 0.88 + Math.random() * 0.24,
          orbitR: key === 'eagle' ? 15 : 10, orbitH: key === 'eagle' ? 13 : 8.5,
          orbitA: Math.random() * 6.28
        };
        // first of each kind lands close so the life is seen at once
        spawnAnimal(a, cp, i === 0 ? 8 : 11, i === 0 ? 17 : 32);
        animals.push(a);
      }
    });
  }

  // ---------- behaviour (12 Hz) ----------
  function pickTarget(a, cp) {
    for (var i = 0; i < 14; i++) {
      var ang = Math.random() * Math.PI * 2, r = 3.5 + Math.random() * 7;
      var x = a.x + Math.cos(ang) * r, y = a.y + Math.sin(ang) * r;
      if (habitatScore(a.sp.hab, x, y) > -4 && dist(x, y, cp.x, cp.y) > a.sp.flee * 0.8) {
        a.tx = x; a.ty = y; return;
      }
    }
    a.tx = a.x; a.ty = a.y;
  }
  function turnToward(a, want, rate, dt) {
    var d = want - a.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    a.heading += Math.max(-rate * dt, Math.min(rate * dt, d));
  }
  function logicTick(dt, t) {
    var cp = chiefPos(); if (!cp) return;
    animals.forEach(function (a) {
      if (a.dead > 0) {
        a.dead -= dt;
        if (a.dead <= 0) spawnAnimal(a, cp, 18, 46);   // the country refills
        return;
      }
      var dChief = dist(a.x, a.y, cp.x, cp.y);
      if (dChief > 64) { spawnAnimal(a, cp, 16, 44); return; }  // recycle behind the glass
      if (a.sp.fly) {                                    // eagle / owl soar
        if (dist(a.ax, a.ay, cp.x, cp.y) > 55) { a.ax = cp.x; a.ay = cp.y; }
        a.orbitA += dt * (a.species === 'eagle' ? 0.16 : 0.22);
        a.x = a.ax + Math.cos(a.orbitA) * a.orbitR;
        a.y = a.ay + Math.sin(a.orbitA) * a.orbitR;
        a.heading = Math.atan2(-Math.sin(a.orbitA), Math.cos(a.orbitA));
        return;
      }
      var speed = 0;
      if (a.species === 'wolf' && dChief < 21 && dChief >= a.sp.flee) {
        // the pack shadows at a ring — teeth at a distance, not savages
        var tang = Math.atan2(a.x - cp.x, a.y - cp.y) + Math.PI / 2;
        turnToward(a, tang, 1.6, dt); speed = a.sp.spd * 0.9; a.state = 'stalk';
      } else if (dChief < a.sp.flee || a.fleeT > 0) {
        if (dChief < a.sp.flee) a.fleeT = 1.6; else a.fleeT -= dt;
        var away = Math.atan2(a.x - cp.x, a.y - cp.y);
        if (a.species === 'hare' || a.species === 'fox') away += Math.sin(t * 5.2 + a.phase) * 0.55; // zigzag
        turnToward(a, away, 3.4, dt);
        speed = a.sp.spd * (a.species === 'bear' ? 1.5 : 2.5);
        a.state = 'flee';
      } else {
        a.stateT -= dt;
        if (a.stateT <= 0) {
          if (a.state === 'graze') { a.state = 'wander'; pickTarget(a, cp); a.stateT = 4 + Math.random() * 5; }
          else { a.state = 'graze'; a.stateT = 2.5 + Math.random() * 4.5; }
        }
        if (a.state === 'wander') {
          var dT = dist(a.x, a.y, a.tx, a.ty);
          if (dT < 0.7) { a.state = 'graze'; a.stateT = 2 + Math.random() * 4; }
          else { turnToward(a, Math.atan2(a.tx - a.x, a.ty - a.y), 1.8, dt); speed = a.sp.spd; }
        }
      }
      if (speed > 0) {
        var nx = a.x + Math.sin(a.heading) * speed * dt;
        var ny = a.y + Math.cos(a.heading) * speed * dt;
        var nc = cellAt(nx, ny);
        var blocked = a.sp.swim || a.sp.hab === 'shore' ? false : isWaterCell(nc);
        if (blocked || nx < 2 || ny < 2 || nx > TW - 3 || ny > TH - 3) {
          a.heading += 2.2; a.state = 'wander'; pickTarget(a, cp);
        } else { a.x = nx; a.y = ny; }
      }
      a.speedNow = speed;
    });
    helperHunt(dt, cp);
  }

  // helper kin on hunt orders take small game beside the chief
  function helperHunt(dt, cp) {
    helperCd -= dt;
    if (helperCd > 0 || !window.WAR) return;
    helperCd = 3;
    var hs;
    try { hs = WAR.state().helpers.filter(function (h) { return h.job === 'hunt'; }); }
    catch (e) { return; }
    if (!hs.length) return;
    var best = null, bd = 19;
    animals.forEach(function (a) {
      if (a.dead > 0 || a.sp.fly || a.sp.danger) return;
      hs.forEach(function (h) {
        var d = dist(a.x, a.y, h.x, h.y);
        if (d < bd) { bd = d; best = a; }
      });
    });
    if (!best) return;
    helperCd = 16 + Math.random() * 10;
    var tribe = (typeof myTribe === 'function') ? myTribe() : null;
    var gain = Math.max(1, Math.round(best.sp.y / 2));
    if (tribe) tribe.stock += gain;
    msg('🏹 Helper kin bring down a ' + best.sp.name + ' — +' + gain +
      ' food stock' + (tribe ? ' (now ' + Math.round(tribe.stock) + ')' : '') + '.');
    if (best.sp.small) best.dead = 25 + Math.random() * 20;
    else { best.fleeT = 2.5; scatter(best, cp); }
    if (window.saveWorld) saveWorld('helper-hunt');
  }
  function scatter(a, cp) {
    animals.forEach(function (o) {
      if (o !== a && o.species === a.species && o.dead <= 0 &&
          dist(o.x, o.y, a.x, a.y) < 13) o.fleeT = 2.2;
    });
  }

  // ---------- rendering: compose instance matrices ----------
  var dummy = null, colTmp = null;
  function render(t) {
    var counts = { sphere: 0, cone: 0, cyl: 0, box: 0 };
    var cp = chiefPos();
    animals.forEach(function (a) {
      if (a.dead > 0) return;
      if (cp && dist(a.x, a.y, cp.x, cp.y) > 66) return;   // spatial cull
      var lift = 0, bob = 0;
      if (a.sp.fly) lift = a.orbitH + Math.sin(t * 0.7 + a.phase) * 1.1;
      else if (a.sp.swim && isWaterCell(cellAt(a.x, a.y))) { lift = -0.34; bob = Math.sin(t * 2.1 + a.phase) * 0.05; }
      else if (a.state === 'flee' && a.sp.bird) lift = 1.15 + Math.sin(t * 9 + a.phase) * 0.18; // burst into flight
      else if ((a.species === 'hare' || a.species === 'fox') && a.state === 'flee')
        bob = Math.abs(Math.sin(t * 8.5 + a.phase)) * 0.22;                                     // bounding
      else if (a.speedNow > 0) bob = Math.abs(Math.sin(t * 6.4 + a.phase)) * 0.06;
      var base = hooks.worldPos(a.x - 0.5, a.y - 0.5, lift + bob);
      var ch = Math.cos(a.heading), sh = Math.sin(a.heading);
      var graze = a.state === 'graze' && a.sp.graze;
      var legSwing = a.speedNow > 0 ? Math.sin(t * (4.5 + a.speedNow * 3.4) + a.phase) * 0.5 : 0;
      var flap = a.sp.fly
        ? (a.species === 'eagle' ? Math.sin(t * 1.9 + a.phase) * 0.16 : Math.sin(t * 5.4 + a.phase) * 0.55)
        : (a.state === 'flee' && a.sp.bird ? Math.sin(t * 13 + a.phase) * 0.85 : 0.06);
      a.parts.forEach(function (p) {
        var lx = p.p[0], ly = p.p[1], lz = p.p[2];
        var rx = p.r[0], ry = p.r[1], rz = p.r[2];
        if (p.anim && p.pivot) {
          var ang = 0, axis = 'x';
          if (p.anim === 'legF' || p.anim === 'legB2') ang = legSwing;
          else if (p.anim === 'legF2' || p.anim === 'legB') ang = -legSwing;
          else if (p.anim === 'head') ang = graze ? 0.62 + Math.sin(t * 1.1 + a.phase) * 0.10
            : Math.sin(t * 1.4 + a.phase) * 0.05;
          else if (p.anim === 'tail') { ang = Math.sin(t * 3.4 + a.phase) * 0.30; axis = 'y'; }
          else if (p.anim === 'wingL') { ang = flap; axis = 'z'; }
          else if (p.anim === 'wingR') { ang = -flap; axis = 'z'; }
          if (ang) {
            var px = p.pivot[0], py = p.pivot[1], pz = p.pivot[2];
            var dx = lx - px, dy = ly - py, dz = lz - pz, ca = Math.cos(ang), sa = Math.sin(ang);
            if (axis === 'x') { ly = py + dy * ca - dz * sa; lz = pz + dy * sa + dz * ca; rx += ang; }
            else if (axis === 'y') { lx = px + dx * ca + dz * sa; lz = pz - dx * sa + dz * ca; ry += ang; }
            else { lx = px + dx * ca - dy * sa; ly = py + dx * sa + dy * ca; rz += ang; }
          }
        }
        var idx = counts[p.b]++;
        if (idx >= 220) return;
        dummy.position.set(
          base.x + (lx * ch + lz * sh) * a.scale,
          base.y + ly * a.scale,
          base.z + (-lx * sh + lz * ch) * a.scale);
        dummy.rotation.set(rx, a.heading + ry, rz);
        dummy.scale.set(p.s[0] * a.scale, p.s[1] * a.scale, p.s[2] * a.scale);
        dummy.updateMatrix();
        buckets[p.b].setMatrixAt(idx, dummy.matrix);
        buckets[p.b].setColorAt(idx, colTmp.set(p.c));
      });
    });
    Object.keys(buckets).forEach(function (k) {
      buckets[k].count = Math.min(counts[k], 220);
      buckets[k].instanceMatrix.needsUpdate = true;
      if (buckets[k].instanceColor) buckets[k].instanceColor.needsUpdate = true;
    });
  }

  // ---------- hunt integration (wrap, never replace) ----------
  function weapon() {
    try { return (window.CONTROLS && CONTROLS.gear().weapon) || 'axe'; } catch (e) { return 'axe'; }
  }
  function nearestHuntable(cp, reach, bow) {
    var best = null, bd = reach;
    animals.forEach(function (a) {
      if (a.dead > 0) return;
      if (a.sp.bow && !bow) return;
      var d = dist(a.x, a.y, cp.x, cp.y);
      if (d < bd) { bd = d; best = a; }
    });
    return best ? { a: best, d: bd } : null;
  }
  function rivalDist(cp, reach) {
    // nearest mammoth / old-bestiary fauna: our quarry must be nearer
    var bd = 1e9;
    try {
      st.herds.forEach(function (h) {
        if (!h.alive) return;
        var d = dist((h.cell % TW) + 0.5, ((h.cell / TW) | 0) + 0.5, cp.x, cp.y);
        if (d < bd) bd = d;
      });
      if (window.WORLD3D && WORLD3D.faunaNear && house()) {
        var f = WORLD3D.faunaNear(HOUSE.avatarCell, reach);
        if (f && f.dist < bd) bd = f.dist;
      }
    } catch (e) {}
    return bd;
  }
  function takeAnimal(a, cp) {
    var w = weapon(), bow = w === 'bow';
    var tribe = (typeof myTribe === 'function') ? myTribe() : null;
    if (!tribe) return false;
    var bonus = 0, guard = 0;
    try { var b = CONTROLS.gearBoosts(); bonus = b.huntBonus || 0; guard = b.wolfGuard || 0; } catch (e) {}
    var hurt = false;
    if (a.sp.danger) {
      var risk = Math.max(0.05, a.sp.danger - guard - (bow ? 0.30 : 0));
      hurt = Math.random() < risk;
    }
    try { var g = CONTROLS.gear(); g.hunts++; g.chops++; } catch (e) {}
    if (window.WORLD3D && WORLD3D.huntFx)
      WORLD3D.huntFx(Math.round(a.x), Math.round(a.y), !hurt,
        hurt ? (a.species === 'bear' ? 'MAULED!' : 'BITTEN!')
             : '+' + (a.sp.y + bonus + (bow && a.sp.small ? 1 : 0)) + ' ' + a.sp.glyph,
        bow ? 'bow' : 'spear');
    if (hurt) {
      var secs = a.species === 'bear' ? 16 : 10;
      HOUSE.seasonLeft = Math.max(5, (HOUSE.seasonLeft || 180) - secs);
      tribe.stock = Math.max(0, tribe.stock - (a.species === 'bear' ? 3 : 2));
      msg(a.sp.glyph + ' The ' + a.sp.name + ' turns! ' +
        (a.species === 'bear' ? 'Mauled and driven back' : 'Bitten and driven back') +
        ' — −' + secs + 's of season, −' + (a.species === 'bear' ? 3 : 2) +
        ' stock. ' + (bow ? 'Even the bow is no surety against teeth.' : 'Hunt teeth from bow-range, or not at all.'));
      a.fleeT = 2.5; scatter(a, cp);
    } else {
      var gain = a.sp.y + bonus + (bow && a.sp.small ? 1 : 0);
      tribe.stock += gain;
      msg((bow ? '🏹' : '🗡️') + a.sp.glyph + ' Hunt succeeds: ' + a.sp.name + ' taken' +
        (a.sp.fly ? ' on the wing' : '') + '. +' + gain + ' food stock (now ' +
        Math.round(tribe.stock) + ')' +
        (a.sp.pelt ? ' — and a good pelt for the hearths.' : '. The others scatter.'));
      a.dead = 22 + Math.random() * 24;                  // respawn at fresh habitat
      scatter(a, cp);
    }
    if (window.refresh) refresh();
    if (window.saveWorld) saveWorld('hunt');
    if (window.CONTROLS && CONTROLS.updateHud) CONTROLS.updateHud();
    return true;
  }
  function wrapHunt() {
    if (!window.CONTROLS || CONTROLS.__animalsWrapped) return;
    CONTROLS.__animalsWrapped = true;
    var origHunt = CONTROLS.hunt, origChop = CONTROLS.chopAction;
    CONTROLS.hunt = function () {
      var cp = ready() ? chiefPos() : null;
      if (cp && performance.now() - lastHuntAt >= 450) { // v1.7.1 snappy spear lockout
        var w = weapon(), reach = REACH[w] || 9;
        var near = nearestHuntable(cp, reach, w === 'bow');
        if (near && near.d <= rivalDist(cp, reach)) {
          lastHuntAt = performance.now();
          return takeAnimal(near.a, cp);
        }
      }
      var ok = origHunt ? origHunt() : false;
      if (ok) lastHuntAt = performance.now();
      return ok;
    };
    if (origChop) CONTROLS.chopAction = function () {
      var cp = ready() ? chiefPos() : null;
      if (cp) {
        var w = weapon(), reach = REACH[w] || 9;
        var near = nearestHuntable(cp, reach, w === 'bow');
        if (near && near.d <= rivalDist(cp, reach)) return CONTROLS.hunt();
      }
      return origChop();
    };
  }

  // ---------- frame ----------
  function frame(now) {
    requestAnimationFrame(frame);
    if (!ready()) return;
    if (!hooks) {
      hooks = WORLD3D.warHooks();
      group = new THREE.Group();
      hooks.scene.add(group);
      buildBuckets();
      dummy = new THREE.Object3D();
      dummy.rotation.order = 'YXZ';
      colTmp = new THREE.Color();
      var cp0 = chiefPos();
      if (cp0) buildRoster(cp0);
      wrapHunt();
      started = true;
      setTimeout(function () {
        msg('🦌 The country teems: deer, boar, hare, fox, wolves, goats, beaver and otter at the water, ducks, geese, eagle and owl overhead — and a bear, if you are unlucky. Hunt what you can reach; the bow takes birds.');
      }, 4200);
    }
    var dt = Math.min(0.09, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    if (dt <= 0) return;
    var camDist = hooks.dist ? hooks.dist() : 70;
    group.visible = camDist < 250;                       // atlas zoom: no menagerie
    if (!group.visible || document.hidden) return;
    var mapOpen = !window.SELECTOR || SELECTOR.tab() === 'map';
    if (mapOpen) {
      logicAcc += dt;
      var step = 1 / 12, guard = 0, t = now / 1000;
      while (logicAcc >= step && guard++ < 4) { logicTick(step, t); logicAcc -= step; }
      if (logicAcc >= step) logicAcc = 0;
    }
    render(now / 1000);
  }

  window.ANIMALS = {
    cap: CAP,
    state: function () {
      var cp = chiefPos(), counts = {}, near = [];
      animals.forEach(function (a) {
        counts[a.species] = (counts[a.species] || 0) + (a.dead > 0 ? 0 : 1);
        if (cp && a.dead <= 0) near.push({ species: a.species,
          d: Math.round(dist(a.x, a.y, cp.x, cp.y) * 10) / 10,
          x: Math.round(a.x), y: Math.round(a.y), state: a.state });
      });
      near.sort(function (p, q) { return p.d - q.d; });
      return { started: started, cap: CAP, total: animals.length,
        alive: animals.filter(function (a) { return a.dead <= 0; }).length,
        counts: counts, nearest: near.slice(0, 10),
        drawBuckets: buckets ? Object.keys(buckets).length : 0,
        instances: buckets ? Object.keys(buckets).reduce(function (s, k) { return s + buckets[k].count; }, 0) : 0,
        bucketCounts: buckets ? Object.keys(buckets).reduce(function (o, k) { o[k] = buckets[k].count; return o; }, {}) : {} };
    },
    nearest: function (reach) {
      var cp = chiefPos(); if (!cp) return null;
      var n = nearestHuntable(cp, reach || 19, true);
      return n ? { species: n.a.species, d: Math.round(n.d * 10) / 10 } : null;
    }
  };
  requestAnimationFrame(frame);
})();
