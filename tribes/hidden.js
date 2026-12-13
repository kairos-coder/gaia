// Tribes hidden things (v1.8.0) — additive module, sim untouched.
// Tribune: "Hide things world expand maps find different staffs."
// The country hides things: caches, relics and staff shrines dealt
// deterministically from the world seed, far from home. Nothing shows
// on the map; a glint appears when the chief walks near, a rumour
// (Choices sheet) points the way, and walking onto the spot claims it.
// Staff shrines grant that staff outright — found, not cast-earned —
// including staffs no casting unlocks (Hare, Ashwood, Bone, Star).
// Cheap by law: placement is hash-scanned once per country, markers
// are a small pooled set shown only near the chief, logic at 2 Hz.
(function () {
  'use strict';
  var STAFF_SHRINES = [
    { staff: 'fire',  glyph: '🔥', name: 'Fire Staff shrine',  near: 'ridge' },
    { staff: 'water', glyph: '🌊', name: 'Water Staff shrine', near: 'water' },
    { staff: 'earth', glyph: '🗼', name: 'Earth Staff shrine', near: 'ridge' },
    { staff: 'storm', glyph: '🌧️', name: 'Storm Staff shrine', near: 'water' },
    { staff: 'hare',  glyph: '🐇', name: 'Hare Staff shrine',  near: 'forest' },
    { staff: 'ash',   glyph: '🌋', name: 'Ashwood Staff shrine', near: 'forest' },
    { staff: 'bone',  glyph: '🦴', name: 'Bone Staff shrine',  near: 'forest' },
    { staff: 'star',  glyph: '⭐', name: 'Star Staff shrine',  near: 'ridge' }
  ];
  var KINDS = [
    { kind: 'cache', glyph: '🧰', name: 'buried cache' },
    { kind: 'relic', glyph: '🏺', name: 'old relic' },
    { kind: 'hoard', glyph: '💰', name: 'traveller’s hoard' },
    { kind: 'bones', glyph: '🦴', name: 'ancient bones' },
    { kind: 'rune',  glyph: '🪨', name: 'rune stone' },
    { kind: 'spring', glyph: '💧', name: 'hidden spring' }
  ];
  var COUNT = 42;              // hidden things besides the staff shrines
  var GLINT_R = 26, CLAIM_R = 2.6, HINT_R = 34;

  function house() { return (typeof HOUSE !== 'undefined' && HOUSE) ? HOUSE : null; }
  function world() { return (typeof st !== 'undefined' && st) ? st : null; }
  function ready() {
    return house() && world() && house().avatarCell >= 0 &&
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
  function homePos() {
    var c = -1;
    try { c = window.COUNTRY6 ? COUNTRY6.homeCell() : -1; } catch (e) {}
    return c >= 0 ? { x: (c % TW) + 0.5, y: ((c / TW) | 0) + 0.5 } : chiefPos();
  }
  function msg(m) { if (window.verbMsg) verbMsg(m); }
  function hash(seed, salt, k) {
    var h = (seed ^ Math.imul(salt + 1, 2654435761) ^ Math.imul(k + 1, 40503)) >>> 0;
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
    return h >>> 0;
  }
  // Deterministic placement: same seed hides the same things in the
  // same ground, spread out and well away from the home tribe.
  function place(salt, near, minHome, taken, targetHome) {
    var s = world(), hp = homePos(), n = TW * TH, best = -1, bestScore = -1e9;
    for (var k = 0; k < 900; k++) {
      var h = hash((s.seed || 1) >>> 0, salt, k), c = h % n;
      if (s.geo[c] !== 1 || s.river[c]) continue;
      var x = c % TW, y = (c / TW) | 0;
      var dHome = hp ? Math.hypot(x - hp.x, y - hp.y) : 999;
      if (dHome < minHome) continue;
      var score = (h % 100) / 100 - Math.abs(dHome - (targetHome || 110)) / 90; // near enough to find
      if (near === 'water' && s.distW && s.distW[c] <= 4) score += 3;
      if (near === 'ridge' && s.elev && s.elev[c] >= 2) score += 3;
      if (near === 'forest' && s.layers && s.layers[1][c] >= 1) score += 3;
      for (var i = 0; i < taken.length; i++) {
        var t = taken[i];
        if (Math.hypot(x - (t % TW), y - ((t / TW) | 0)) < 26) score -= 6;
      }
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }
  function state() {
    var h = house(), s = world();
    if (!h || !s) return null;
    if (!h.hidden || h.hidden.seed !== s.seed || h.hidden.tw !== TW) {
      var taken = [], items = [];
      STAFF_SHRINES.forEach(function (sh, i) {
        var cell = place(700 + i, sh.near, 70, taken, 150 + i * 18);
        if (cell >= 0) { taken.push(cell);
          items.push({ id: 'staff-' + sh.staff, kind: 'staff', staff: sh.staff,
            glyph: sh.glyph, name: sh.name, cell: cell }); }
      });
      for (var i = 0; i < COUNT; i++) {
        var def = KINDS[i % KINDS.length];
        var cell2 = place(900 + i, i % 3 === 0 ? 'forest' : i % 3 === 1 ? 'water' : 'ridge',
          35, taken, 65 + (i % 6) * 22);
        if (cell2 >= 0) { taken.push(cell2);
          items.push({ id: 'hid-' + i, kind: def.kind, glyph: def.glyph,
            name: def.name, cell: cell2 }); }
      }
      h.hidden = { seed: s.seed, tw: TW, items: items, found: {}, foundCount: 0 };
    }
    if (!h.hidden.found) h.hidden.found = {};
    return h.hidden;
  }
  function remaining() {
    var v = state(); if (!v) return [];
    return v.items.filter(function (it) { return !v.found[it.id]; });
  }
  function nearest() {
    var cp = chiefPos(); if (!cp) return null;
    var best = null, bd = 1e9;
    remaining().forEach(function (it) {
      var d = Math.hypot((it.cell % TW) + 0.5 - cp.x, ((it.cell / TW) | 0) + 0.5 - cp.y);
      if (d < bd) { bd = d; best = it; }
    });
    return best ? { item: best, dist: bd,
      dir: dirName((best.cell % TW) + 0.5 - cp.x, ((best.cell / TW) | 0) + 0.5 - cp.y) } : null;
  }
  function dirName(dx, dy) {
    var names = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
    var a = Math.atan2(dy, dx);
    return names[Math.round(((a * 180 / Math.PI) + 360) / 45) % 8];
  }
  function tribe() {
    try { return (typeof myTribe === 'function') ? myTribe() : null; } catch (e) { return null; }
  }
  function claim(it) {
    var h = house(), v = state(), t = tribe();
    if (!h || !v || v.found[it.id]) return false;
    v.found[it.id] = 1; v.foundCount = (v.foundCount || 0) + 1;
    var roll = hash((world().seed || 1) >>> 0, 4242, it.cell) % 100;
    if (it.kind === 'staff') {
      if (!h.gear) h.gear = { weapon: 'axe', staff: 'plain', clothes: 'rags', hat: 'none', chops: 0, hunts: 0, spellCasts: {} };
      if (!h.gear.foundStaffs) h.gear.foundStaffs = {};
      h.gear.foundStaffs[it.staff] = 1;
      h.gear.weapon = 'staff'; h.gear.staff = it.staff;
      if (window.CONTROLS && CONTROLS.gear) CONTROLS.gear();
      if (window.CONTROLS && CONTROLS.updateHud) CONTROLS.updateHud();
      msg(it.glyph + '✨ HIDDEN STAFF FOUND — the ' + it.name.replace(' shrine', '') +
        ' was waiting in the country. It is in your hand now; swap staffs any time in 🎒 Inventory. (' +
        v.foundCount + ' hidden things found)');
      try { if (navigator.vibrate) navigator.vibrate([60, 60, 140]); } catch (e) {}
    } else if (it.kind === 'cache') {
      var wood = 6 + roll % 7; h.wood = (h.wood || 0) + wood;
      h.flint = (h.flint || 0) + 2;
      msg('🧰 Hidden cache dug up — +' + wood + ' 🪵, +2 ◆ flint. Someone meant to come back for this.');
    } else if (it.kind === 'relic') {
      if (t) { t.knowledge = (t.knowledge || 0) + 2; t.earned = (t.earned || 0) + 2; }
      msg('🏺 An old relic under the turf — the tribe studies it: +2 knowledge.');
    } else if (it.kind === 'hoard') {
      var iron = 1 + roll % 3; h.iron = (h.iron || 0) + iron;
      h.stone = (h.stone || 0) + 4;
      msg('💰 A traveller’s hoard — +' + iron + ' ⚒ iron, +4 🪨 stone, and no traveller.');
    } else if (it.kind === 'bones') {
      h.flint = (h.flint || 0) + 3; if (t) t.stock += 4;
      msg('🦴 Ancient bones, huge ones — +3 ◆ flint edges, +4 🍖 marrow stock.');
    } else if (it.kind === 'rune') {
      if (h.glyphMage) h.glyphMage.mana = 30;
      if (h.mage) h.mage.mana = Math.max(h.mage.mana || 0, 10);
      msg('🪨 A rune stone hums under your palm — mana refills to the brim.');
    } else {
      h.berries = (h.berries || 0) + 6; if (t) t.stock += 3;
      msg('💧 A hidden spring, berries thick round it — +6 🫐, +3 🍖.');
    }
    try { if (typeof chron === 'function') chron('hidden', 'The chieftain finds a hidden thing: ' + it.name + '.'); } catch (e) {}
    if (window.saveWorld) saveWorld('hidden-find');
    if (window.refresh) refresh();
    return true;
  }
  function seek() {
    var near = nearest();
    if (!near) { msg('✨ Nothing hidden remains unfound in this country.'); return false; }
    msg('✨ Rumour: something hidden lies ' + Math.round(near.dist) + ' cells ' + near.dir +
      ' — walking there. Watch for a glint.');
    if (window.CONTROLS && CONTROLS.walkTo) CONTROLS.walkTo(near.item.cell);
    return true;
  }

  // ---- glint markers: pooled, only near the chief ----
  var hooks = null, group = null, pool = [], hinted = {}, lastHintAt = 0;
  function buildMarkers() {
    hooks = WORLD3D.warHooks();
    group = new THREE.Group(); hooks.scene.add(group);
    var geo = new THREE.OctahedronGeometry(0.42, 0);
    var ring = new THREE.TorusGeometry(0.85, 0.07, 6, 18);
    for (var i = 0; i < 10; i++) {
      var g = new THREE.Group();
      var gem = new THREE.Mesh(geo, hooks.matC('#ffd76a'));
      gem.position.y = 1.5; g.add(gem);
      var base = new THREE.Mesh(ring, hooks.matC('#c8a45a'));
      base.rotation.x = Math.PI / 2; base.position.y = 0.25; g.add(base);
      g.visible = false; g.userData = { gem: gem };
      group.add(g); pool.push(g);
    }
  }
  function tick() {
    if (!ready()) return;
    if (!group) buildMarkers();
    var cp = chiefPos(); if (!cp) return;
    var near = remaining().map(function (it) {
      return { it: it, d: Math.hypot((it.cell % TW) + 0.5 - cp.x, ((it.cell / TW) | 0) + 0.5 - cp.y) };
    }).filter(function (x) { return x.d <= GLINT_R; })
      .sort(function (a, b) { return a.d - b.d; });
    pool.forEach(function (g, i) {
      var x = near[i];
      if (!x) { g.visible = false; return; }
      g.visible = true;
      g.position.copy(hooks.worldPos((x.it.cell % TW), ((x.it.cell / TW) | 0), 0));
      var pulse = 1 + Math.sin(performance.now() / 280 + i) * 0.18;
      g.userData.gem.scale.set(pulse, pulse * 1.5, pulse);
      g.userData.gem.rotation.y = performance.now() / 600 + i;
      g.userData.gem.material = hooks.matC(x.it.kind === 'staff' ? '#c9a0ff' : '#ffd76a');
    });
    // claim by walking onto it; hint once when close
    near.forEach(function (x) {
      if (x.d <= CLAIM_R) claim(x.it);
      else if (x.d <= HINT_R && !hinted[x.it.id] &&
          performance.now() - lastHintAt > 9000) {
        hinted[x.it.id] = 1; lastHintAt = performance.now();
        msg('✨ Something glints ' + dirName((x.it.cell % TW) + 0.5 - cp.x,
          ((x.it.cell / TW) | 0) + 0.5 - cp.y) + ' of here — walk to the light.');
      }
    });
  }
  function boot() {
    if (!window.CONTROLS || !window.WORLD3D) { setTimeout(boot, 300); return; }
    setInterval(tick, 500);
    window.HIDDEN = {
      state: function () {
        var v = state(), near = nearest();
        return { total: v ? v.items.length : 0, found: v ? (v.foundCount || 0) : 0,
          staffs: v ? v.items.filter(function (i) { return i.kind === 'staff'; }).length : 0,
          nearest: near ? { name: near.item.name, kind: near.item.kind,
            dist: Math.round(near.dist), dir: near.dir } : null };
      },
      seek: seek, nearest: nearest, claim: claim, items: remaining
    };
    setTimeout(function () {
      if (ready()) msg('✨ The country hides things now — caches, relics and staff shrines far from home. Choices carries the nearest rumour.');
    }, 3400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
