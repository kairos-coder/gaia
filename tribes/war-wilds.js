// Tribes war & wilds (v1.5.0) — additive module, sim untouched.
// Tribune: "build walls and battle oncoming tribes... more npcs to
// fight and health bar if u go out into wilds" + animations too slow.
// Walls: palisade segments (3 wood) around the home tribe; raiders
// must chew through them. Battle: oncoming tribe raids with warning,
// kin militia defenders, chief health bar everywhere — home or wilds.
// Wilds: bandit packs hunt the chief far from home.
// Animation law: logic at 12 Hz, motion interpolated, dt capped,
// shared geometry/materials, NPC cap 14, HP sprites redraw on change.
(function () {
  'use strict';
  var MAX_NPC = 14, WALL_HP = 70;
  function wallCost() { var h = house(); return h && h.starterTribe === 'law-garth' ? 2 : 3; } // Law-Garth palisade law
  var npcs = [], wallMeshes = {}, wallGroup = null, npcGroup = null;
  var hooks = null, builtKey = '', lastT = 0, logicAcc = 0, hudAcc = 0;
  var raid = null;            // {tribeName, warned, resolved}
  var nextRaidIn = 105, raidWarned = false, wildsCd = 14, fightCd = 0;
  var autoFightArmed = true, popAnims = [];

  function house() { return (typeof HOUSE !== 'undefined' && HOUSE) ? HOUSE : null; }
  function ready() {
    return house() && typeof st !== 'undefined' && st && HOUSE.avatarCell >= 0 &&
      window.WORLD3D && WORLD3D.warHooks && typeof THREE !== 'undefined';
  }
  function war() {
    var h = house(); if (!h) return null;
    if (!h.war) h.war = { walls: {}, chiefHp: 100, chiefMax: 100, kills: 0,
      raidsSurvived: 0, wallsBuilt: 0, lastHurtAt: 0 };
    if (!h.war.walls) h.war.walls = {};
    return h.war;
  }
  function tribe() { var h = house(); return h && st ? st.tribes[h.tribeId - 1] : null; }
  function chiefPos() {
    try {
      var s = window.CONTROLS && CONTROLS.state();
      if (s && s.pos) return s.pos;
    } catch (e) {}
    var h = house();
    return h && h.avatarCell >= 0
      ? { x: (h.avatarCell % TW) + 0.5, y: ((h.avatarCell / TW) | 0) + 0.5 } : null;
  }
  function homeCell() {
    try { return window.COUNTRY6 ? COUNTRY6.homeCell() : -1; } catch (e) { return -1; }
  }
  function homePos() {
    var c = homeCell();
    return c >= 0 ? { x: (c % TW) + 0.5, y: ((c / TW) | 0) + 0.5, cell: c } : null;
  }
  function dist2(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
  function msg(m) { if (window.verbMsg) verbMsg(m); }
  function save(why) { if (window.saveWorld) saveWorld(why || 'war'); }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  // ---------- shared geometry / materials (animation budget) ----------
  var GEO = null;
  function geos() {
    if (GEO) return GEO;
    GEO = {
      leg: new THREE.CylinderGeometry(0.11, 0.13, 0.85, 5),
      torso: new THREE.CylinderGeometry(0.30, 0.40, 1.05, 7),
      head: new THREE.SphereGeometry(0.30, 9, 7),
      helm: new THREE.ConeGeometry(0.36, 0.55, 7),
      shield: new THREE.CylinderGeometry(0.46, 0.46, 0.09, 10),
      spear: new THREE.CylinderGeometry(0.035, 0.035, 2.2, 5),
      tip: new THREE.ConeGeometry(0.10, 0.38, 6),
      stake: new THREE.CylinderGeometry(0.13, 0.17, 2.5, 6),
      stakeTip: new THREE.ConeGeometry(0.14, 0.5, 6),
      bar: new THREE.BoxGeometry(1.15, 0.16, 0.12)
    };
    return GEO;
  }
  function mat(col) { return hooks.matC(col); }

  function hpBar(friendly) {
    var cv = document.createElement('canvas'); cv.width = 128; cv.height = 22;
    var tex = new THREE.CanvasTexture(cv);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthTest: false }));
    sp.scale.set(2.3, 0.4, 1); sp.position.y = 3.05; sp.renderOrder = 22;
    sp.userData = { cv: cv, tex: tex, shown: -1, friendly: !!friendly };
    return sp;
  }
  function drawBar(n) {
    var u = n.bar.userData, frac = Math.max(0, n.hp / n.max);
    var pct = Math.round(frac * 100);
    if (pct === u.shown) return;               // redraw only on change
    u.shown = pct;
    var c = u.cv.getContext('2d');
    c.clearRect(0, 0, 128, 22);
    c.fillStyle = 'rgba(8,6,4,0.82)'; c.fillRect(0, 0, 128, 22);
    c.strokeStyle = 'rgba(232,201,106,0.9)'; c.lineWidth = 2; c.strokeRect(1, 1, 126, 20);
    c.fillStyle = u.friendly ? '#7dba52' : (frac > 0.45 ? '#d84a35' : '#ff7a2e');
    c.fillRect(3, 3, 122 * frac, 16);
    u.tex.needsUpdate = true;
    n.bar.visible = frac < 0.999 || n.kind !== 'defender';
  }

  function makeFigure(colMain, colTrim, friendly) {
    var g = geos(), grp = new THREE.Group();
    [-0.17, 0.17].forEach(function (ox) {
      var leg = new THREE.Mesh(g.leg, mat('#4a3826'));
      leg.position.set(ox, 0.43, 0); grp.add(leg);
    });
    var torso = new THREE.Mesh(g.torso, mat(colMain));
    torso.position.y = 1.38; grp.add(torso);
    var belt = new THREE.Mesh(g.bar, mat(colTrim));
    belt.scale.set(0.62, 0.7, 2.6); belt.position.y = 0.98; grp.add(belt);
    var head = new THREE.Mesh(g.head, mat('#c89878'));
    head.position.y = 2.22; grp.add(head);
    var helm = new THREE.Mesh(g.helm, mat(colTrim));
    helm.position.y = 2.55; grp.add(helm);
    var shield = new THREE.Mesh(g.shield, mat(colTrim));
    shield.rotation.x = Math.PI / 2; shield.position.set(-0.52, 1.42, 0.22); grp.add(shield);
    var arm = new THREE.Group(); arm.position.set(0.48, 1.72, 0);
    var spear = new THREE.Mesh(g.spear, mat('#8a6a3a'));
    spear.rotation.x = Math.PI / 2.4; spear.position.set(0, 0.18, 0.55); arm.add(spear);
    var tip = new THREE.Mesh(g.tip, mat('#d8dee8'));
    tip.rotation.x = Math.PI / 2.4; tip.position.set(0, 0.62, 1.42); arm.add(tip);
    grp.add(arm);
    var bar = hpBar(friendly); grp.add(bar);
    grp.userData.arm = arm;
    return { grp: grp, bar: bar, arm: arm };
  }

  // ---------- walls ----------
  function wallAt(cell) { var w = war(); return w && w.walls[cell] !== undefined ? w.walls[cell] : null; }
  function makeWallMesh(cell) {
    var g = geos(), grp = new THREE.Group();
    var x = cell % TW, y = (cell / TW) | 0;
    grp.position.copy(hooks.worldPos(x, y, 0));
    // face the segment toward home so the ring reads as a palisade
    var hp = homePos();
    if (hp) grp.rotation.y = Math.atan2((x + 0.5) - hp.x, (y + 0.5) - hp.y) + Math.PI / 2;
    for (var i = 0; i < 5; i++) {
      var ox = -0.44 + i * 0.22, hgt = 0.92 + ((cell * (i + 3) * 37) % 17) / 100;
      var stake = new THREE.Mesh(g.stake, mat(i % 2 ? '#7a5a34' : '#8a6a3a'));
      stake.position.set(ox, 1.25 * hgt, 0); stake.scale.y = hgt; grp.add(stake);
      var tip = new THREE.Mesh(g.stakeTip, mat('#a67c44'));
      tip.position.set(ox, 2.5 * hgt + 0.22, 0); grp.add(tip);
    }
    [0.75, 1.75].forEach(function (yy) {
      var bar = new THREE.Mesh(g.bar, mat('#5d4426'));
      bar.position.set(0, yy, -0.16); grp.add(bar);
    });
    wallGroup.add(grp);
    wallMeshes[cell] = grp;
    return grp;
  }
  function refreshWallMesh(cell) {
    var w = war(), hp = w.walls[cell], grp = wallMeshes[cell];
    if (hp === undefined) {
      if (grp) { wallGroup.remove(grp); delete wallMeshes[cell]; }
      return;
    }
    if (!grp) grp = makeWallMesh(cell);
    var frac = Math.max(0.25, hp / WALL_HP);
    grp.scale.set(1, frac, 1);
    grp.rotation.z = (1 - frac) * 0.10;         // wounded palisade leans
  }
  function rebuildWalls() {
    if (!wallGroup) return;
    Object.keys(wallMeshes).forEach(function (c) { wallGroup.remove(wallMeshes[c]); });
    wallMeshes = {};
    var w = war(); if (!w) return;
    Object.keys(w.walls).forEach(function (c) { refreshWallMesh(+c); });
  }
  function validWallCell(c) {
    var h = house();
    if (c < 0 || c >= TN || st.geo[c] !== 1 || st.river[c] || st.work[c] !== 0) return false;
    if (wallAt(c) !== null || c === h.avatarCell) return false;
    if (h.houseCells && h.houseCells.indexOf(c) >= 0) return false;
    if (h.farmCells && h.farmCells.indexOf(c) >= 0) return false;
    if (h.roadCells && h.roadCells[c] !== undefined) return false;
    if (window.COUNTRY6 && COUNTRY6.isForest(c) &&
        !(h.cleared && h.cleared[c] !== undefined)) return false;
    return true;
  }
  function placeWall(cell, quiet) {
    var h = house(), w = war();
    if ((h.wood || 0) < wallCost()) {
      if (!quiet) msg('🧱 A palisade segment needs ' + wallCost() + ' 🪵 — you hold ' + (h.wood || 0) + '. Chop first. 🪓');
      return false;
    }
    h.wood -= wallCost();
    w.walls[cell] = WALL_HP; w.wallsBuilt = (w.wallsBuilt || 0) + 1;
    var grp = makeWallMesh(cell);
    grp.scale.set(1, 0.05, 1);
    popAnims.push({ grp: grp, t: 0 });
    buzz(18);
    if (!quiet) msg('🧱 Palisade raised (' + Object.keys(w.walls).length + ' segments · ' +
      h.wood + ' 🪵 left). Raiders must chew through it.');
    save('wall');
    return true;
  }
  function buildWall() {
    if (!ready()) return false;
    var h = house(), w = war(), cp = chiefPos(), hp = homePos();
    // repair a wounded segment in reach first
    var bestRepair = -1, brd = 7;
    Object.keys(w.walls).forEach(function (c) {
      c = +c;
      if (w.walls[c] >= WALL_HP) return;
      var d = dist2(cp.x, cp.y, (c % TW) + 0.5, ((c / TW) | 0) + 0.5);
      if (d < brd) { brd = d; bestRepair = c; }
    });
    if (bestRepair >= 0) {
      if ((h.wood || 0) < 1) { msg('🧱 Repair needs 1 🪵.'); return false; }
      h.wood -= 1; w.walls[bestRepair] = WALL_HP;
      refreshWallMesh(bestRepair); buzz(14);
      msg('🧱 Palisade repaired to full strength (' + h.wood + ' 🪵 left).');
      save('wall-repair'); return true;
    }
    var cx = Math.floor(cp.x), cy = Math.floor(cp.y), best = -1, bs = 1e9;
    for (var y = Math.max(0, cy - 7); y <= Math.min(TH - 1, cy + 7); y++)
      for (var x = Math.max(0, cx - 7); x <= Math.min(TW - 1, cx + 7); x++) {
        var c = y * TW + x;
        if (!validWallCell(c)) continue;
        var dChief = dist2(cp.x, cp.y, x + 0.5, y + 0.5);
        if (dChief < 1.2 || dChief > 7) continue;
        var score = dChief;
        if (hp) {
          var dHome = dist2(hp.x, hp.y, x + 0.5, y + 0.5);
          score += Math.abs(dHome - 12.5) * 0.55;      // prefer the home ring
          // extend an existing wall line
          var adj = [c - 1, c + 1, c - TW, c + TW].some(function (n) { return wallAt(n) !== null; });
          if (adj) score -= 2.2;
        }
        if (score < bs) { bs = score; best = c; }
      }
    if (best < 0) { msg('🧱 No ground for a palisade in reach — stand on open or cleared ground near home.'); return false; }
    return placeWall(best, false);
  }
  function ringHome() {
    if (!ready()) return false;
    var hp = homePos(); if (!hp) return false;
    var placed = 0, tried = 0;
    for (var i = 0; i < 28 && placed < 10; i++) {
      var a = (i / 28) * Math.PI * 2 + (war().wallsBuilt || 0) * 0.11;
      var r = 12.5;
      var x = Math.round(hp.x + Math.cos(a) * r - 0.5), y = Math.round(hp.y + Math.sin(a) * r - 0.5);
      if (x < 1 || y < 1 || x >= TW - 1 || y >= TH - 1) continue;
      // nudge to nearest valid cell around the ring point
      var done = false;
      for (var rad = 0; rad <= 2 && !done; rad++)
        for (var dy = -rad; dy <= rad && !done; dy++)
          for (var dx = -rad; dx <= rad && !done; dx++) {
            var c = (y + dy) * TW + (x + dx);
            if (validWallCell(c)) { tried++; if (placeWall(c, true)) { placed++; done = true; } else { i = 99; done = true; } }
          }
    }
    if (placed) msg('🧱 The ring grows: +' + placed + ' palisade segments around the home tribe (' +
      Object.keys(war().walls).length + ' standing · ' + (house().wood || 0) + ' 🪵 left).');
    else msg('🧱 No ring segment could rise — need ' + wallCost() + ' 🪵 each and open ground on the ring.');
    save('wall-ring');
    return placed > 0;
  }

  // ---------- NPCs ----------
  var nextId = 1;
  function spawnNpc(kind, name, x, y, colMain, colTrim, hp, dmg, speed) {
    if (npcs.filter(function (n) { return !n.dead; }).length >= MAX_NPC) return null;
    var fig = makeFigure(colMain, colTrim, kind === 'defender');
    var n = { id: nextId++, kind: kind, name: name, x: x, y: y, vx: 0, vy: 0,
      hp: hp, max: hp, dmg: dmg, speed: speed, attackCd: Math.random() * 0.5,
      thrust: 0, dead: false, deathT: 0, flee: false, phase: Math.random() * 6.28,
      grp: fig.grp, bar: fig.bar, arm: fig.arm, heading: 0 };
    fig.grp.position.copy(hooks.worldPos(x - 0.5, y - 0.5, 0));
    npcGroup.add(fig.grp);
    drawBar(n);
    npcs.push(n);
    return n;
  }
  function landNear(x, y, rad) {
    for (var r = 0; r <= rad; r++)
      for (var i = 0; i < 12; i++) {
        var a = (i / 12) * Math.PI * 2 + r;
        var cx = Math.round(x + Math.cos(a) * r), cy = Math.round(y + Math.sin(a) * r);
        if (cx < 1 || cy < 1 || cx >= TW - 1 || cy >= TH - 1) continue;
        var c = cy * TW + cx;
        if (st.geo[c] === 1 && !st.river[c]) return { x: cx + 0.5, y: cy + 0.5, cell: c };
      }
    return null;
  }
  function nearestOtherTribe() {
    var h = house(), hp = homePos(), best = null, bd = 1e9;
    if (!hp || typeof tribeCentroid !== 'function') return null;
    st.tribes.forEach(function (t) {
      if (!t.alive || t.id === h.tribeId) return;
      var c = tribeCentroid(t); if (c < 0) return;
      var d = dist2(hp.x, hp.y, (c % TW) + 0.5, ((c / TW) | 0) + 0.5);
      if (d < bd) { bd = d; best = { tribe: t, cell: c, dist: d }; }
    });
    return best;
  }
  function muster(count, quiet) {
    if (!ready()) return 0;
    var hp = homePos(); if (!hp) return 0;
    var have = npcs.filter(function (n) { return n.kind === 'defender' && !n.dead; }).length;
    var cap = house() && house().starterTribe === 'spear-moot' ? 7 : 5; // Spear-Moot war-band
    var want = Math.min(cap, Math.max(count || 4, have));
    var made = 0;
    for (var i = have; i < want; i++) {
      var a = (i / 5) * Math.PI * 2 + 0.6;
      var spot = landNear(hp.x + Math.cos(a) * 6, hp.y + Math.sin(a) * 6, 4);
      if (!spot) continue;
      var spearMoot = house() && house().starterTribe === 'spear-moot';
      if (spawnNpc('defender', 'Kin militia', spot.x, spot.y, '#3d5a2e', '#e8c96a', spearMoot ? 70 : 60, spearMoot ? 12 : 9, 3.4)) made++;
    }
    if (made && !quiet) msg('🛡️ ' + (have + made) + ' kin militia mustered at the home tribe. They hold the palisade with you.');
    return made;
  }
  function startRaid(provoked) {
    if (!ready() || raid) return false;
    var hp = homePos(), other = nearestOtherTribe();
    if (!hp || !other) { msg('⚔️ No neighbouring tribe stands to raid you.'); return false; }
    var ox = (other.cell % TW) + 0.5, oy = ((other.cell / TW) | 0) + 0.5;
    var dx = ox - hp.x, dy = oy - hp.y, d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    var party = 4 + Math.floor(Math.random() * 3) + (war().raidsSurvived >= 2 ? 1 : 0);
    var col = (typeof tribeCol === 'function') ? tribeCol(other.tribe.id) : '#b03a2e';
    var made = 0;
    for (var i = 0; i < party; i++) {
      var spread = (i - (party - 1) / 2) * 2.4;
      var spot = landNear(hp.x + dx * 36 - dy * spread, hp.y + dy * 36 + dx * spread, 6);
      if (!spot) continue;
      if (spawnNpc('raider', other.tribe.name + ' raider', spot.x, spot.y, col, '#2c2114',
        52 + Math.random() * 18, 6, 2.55 + Math.random() * 0.35)) made++;
    }
    if (!made) return false;
    raid = { tribeName: other.tribe.name, tribeId: other.tribe.id, party: made, provoked: !!provoked };
    raidWarned = false;
    muster(4, true);
    buzz([60, 60, 120]);
    msg('⚔️ RAID! ' + made + ' ' + other.tribe.name + ' raiders march on your home tribe — ' +
      'meet them at the palisade. ⚔️ Fight is on the wheel.');
    if (window.ACTION_WHEEL) ACTION_WHEEL.select('fight', false);
    return true;
  }
  function spawnBandits() {
    var cp = chiefPos(); if (!cp) return 0;
    var n = 2 + Math.floor(Math.random() * 2), made = 0;
    var baseA = Math.random() * Math.PI * 2;
    for (var i = 0; i < n; i++) {
      var a = baseA + (i - 1) * 0.45;
      var spot = landNear(cp.x + Math.cos(a) * 21, cp.y + Math.sin(a) * 21, 10);
      if (!spot) continue;
      if (spawnNpc('bandit', 'Wild bandit', spot.x, spot.y, '#4a2e3d', '#b03a2e',
        44 + Math.random() * 16, 5, 2.9)) made++;
    }
    if (made) {
      buzz([40, 40, 80]);
      msg('🌲 THE WILDS BITE: ' + made + ' bandits close on the chief. ⚔️ Fight — watch your health bar.');
      if (window.ACTION_WHEEL) ACTION_WHEEL.select('fight', false);
    }
    return made;
  }

  // ---------- combat ----------
  function weaponStats() {
    var w = 'axe';
    try { w = CONTROLS.gear().weapon; } catch (e) {}
    var table = { axe: [3.1, 15], flintAxe: [3.1, 18], spear: [4.8, 19],
      sword: [3.4, 21], bow: [12, 14], staff: [5.5, 16], pick: [2.7, 11] };
    var s = table[w] || table.axe;
    return { id: w, reach: s[0], dmg: s[1] };
  }
  function nearestHostile(maxD) {
    var cp = chiefPos(); if (!cp) return null;
    var best = null, bd = maxD || 1e9;
    npcs.forEach(function (n) {
      if (n.dead || n.kind === 'defender') return;
      var d = dist2(cp.x, cp.y, n.x, n.y);
      if (d < bd) { bd = d; best = n; }
    });
    return best ? { npc: best, dist: bd } : null;
  }
  function hurtNpc(n, dmg, fromX, fromY) {
    if (n.dead) return;
    n.hp -= dmg; n.thrust = Math.max(n.thrust, 0.18);
    var dx = n.x - fromX, dy = n.y - fromY, d = Math.hypot(dx, dy) || 1;
    n.x += (dx / d) * 0.35; n.y += (dy / d) * 0.35;   // knockback
    drawBar(n);
    if (n.hp <= 0) killNpc(n);
    else if (n.kind === 'raider' && raid && n.hp < n.max * 0.25 && Math.random() < 0.4) {
      n.flee = true;
    }
  }
  function killNpc(n) {
    n.dead = true; n.deathT = 0; n.hp = 0; drawBar(n); n.bar.visible = false;
    var h = house(), w = war(), t = tribe();
    if (n.kind !== 'defender') {
      w.kills = (w.kills || 0) + 1;
      var loot = 2 + Math.floor(Math.random() * 3);
      if (t) t.stock += loot;
      if (Math.random() < 0.45) h.wood = (h.wood || 0) + 2;
      msg('⚔️ ' + n.name + ' falls! +' + loot + ' 🍖 loot' +
        (w.kills ? ' · ' + w.kills + ' foes felled by the chief' : '') + '.');
    } else {
      msg('🛡️ A kin militia falls holding the line. The hearths will remember.');
      if (t) t.pop = Math.max(1, t.pop - 1);
    }
    buzz(24);
    save('kill');
  }
  function hurtChief(dmg, who) {
    var w = war(); if (!w || w.chiefHp <= 0) return;
    w.chiefHp = Math.max(0, w.chiefHp - dmg);
    w.lastHurtAt = performance.now();
    buzz(30);
    updateHud(true);
    if (w.chiefHp <= 0) chiefFalls(who);
  }
  function chiefFalls(who) {
    var h = house(), w = war(), t = tribe(), hp = homePos();
    var lost = Math.min(8, Math.floor((t ? t.stock : 0) * 0.15));
    if (t) t.stock = Math.max(0, t.stock - lost);
    h.wood = Math.max(0, (h.wood || 0) - 3);
    msg('💀 The chief falls to ' + (who || 'the foe') + ' — kin drag him home. −' + lost +
      ' 🍖 looted, −3 🪵. He wakes at half strength. Walls and militia, Tribune.');
    // raiders/bandits take their loot and go
    npcs.forEach(function (n) { if (n.kind !== 'defender' && !n.dead) n.flee = true; });
    if (hp && window.CONTROLS) {
      h.avatarCell = hp.cell;
      CONTROLS.syncFromHouse();
      if (window.WORLD3D) WORLD3D.focusCell(hp.cell);
    }
    w.chiefHp = Math.round(w.chiefMax * 0.5);
    if (raid) endRaid(false);
    save('chief-falls');
    updateHud(true);
  }
  function fight() {
    if (!ready()) return false;
    var now = performance.now();
    if (now - fightCd < 480) return false;
    // auto-equip a fighting weapon if the chief holds a tool
    try {
      var g = CONTROLS.gear(), tools = CONTROLS.tools ? CONTROLS.tools() : {};
      if ((g.weapon === 'pick' || g.weapon === 'axe') && tools.spear) g.weapon = 'spear';
    } catch (e) {}
    var ws = weaponStats();
    var near = nearestHostile(18);
    if (!near) { msg('⚔️ No foe in reach — the country is quiet here.'); return false; }
    if (near.dist > ws.reach) {
      msg('⚔️ ' + near.npc.name + ' is ' + Math.round(near.dist) + ' cells off — closing in. Tap Fight again in reach (' +
        (ws.id === 'bow' ? 'bow reach 12' : ws.id + ' reach ' + ws.reach) + ').');
      if (window.CONTROLS) CONTROLS.walkTo(Math.floor(near.npc.y) * TW + Math.floor(near.npc.x));
      return false;
    }
    fightCd = now;
    var cp = chiefPos(), n = near.npc;
    var dmg = ws.dmg + Math.floor(Math.random() * 6) +
      (house().starterTribe === 'spear-moot' ? 4 : 0); // Spear-Moot fight law
    if (window.WORLD3D && WORLD3D.huntFx)
      WORLD3D.huntFx(Math.floor(n.x), Math.floor(n.y), true, '-' + dmg + ' ⚔️',
        ws.id === 'bow' ? 'bow' : 'spear');
    hurtNpc(n, dmg, cp.x, cp.y);
    return true;
  }
  function endRaid(won) {
    if (!raid) return;
    var w = war(), t = tribe();
    if (won) {
      w.raidsSurvived = (w.raidsSurvived || 0) + 1;
      var loot = 6 + raid.party * 2;
      if (t) t.stock += loot;
      msg('🏆 RAID BROKEN! The ' + raid.tribeName + ' are driven off — +' + loot +
        ' 🍖 spoils. Raids survived: ' + w.raidsSurvived + '. Repair the palisade (🧱 Wall).');
      buzz([30, 50, 30, 50, 90]);
    }
    raid = null;
    nextRaidIn = 175 + Math.random() * 95;
    raidWarned = false;
    save('raid-end');
  }

  // ---------- AI (12 Hz logic, interpolated motion) ----------
  function npcTarget(n, cp, hp) {
    if (n.flee) return null;
    if (n.kind === 'defender') {
      var best = null, bd = 24;   // hold the ring: only sally when foes close on home
      npcs.forEach(function (o) {
        if (o.dead || o.kind === 'defender' || o.flee) return;
        if (dist2(o.x, o.y, hp.x, hp.y) > 26) return;
        var d = dist2(n.x, n.y, o.x, o.y);
        if (d < bd) { bd = d; best = o; }
      });
      if (best) return { x: best.x, y: best.y, npc: best, range: 1.7 };
      // hold a post on the home ring
      var a = n.phase;
      return { x: hp.x + Math.cos(a) * 8, y: hp.y + Math.sin(a) * 8, range: 1.2, post: true };
    }
    // hostile: nearest defender or chief, else the home hearth
    var bt = null, btd = 1e9;
    npcs.forEach(function (o) {
      if (o.dead || o.kind !== 'defender') return;
      var d = dist2(n.x, n.y, o.x, o.y);
      if (d < btd) { btd = d; bt = o; }
    });
    var dChief = dist2(n.x, n.y, cp.x, cp.y);
    if (n.kind === 'bandit' || dChief < 15 || !bt || dChief < btd)
      return { x: cp.x, y: cp.y, chief: true, range: 1.7 };
    if (btd < 30) return { x: bt.x, y: bt.y, npc: bt, range: 1.7 };
    return { x: hp.x, y: hp.y, hearth: true, range: 2.2 };
  }
  function logicTick(dt) {
    var cp = chiefPos(), hp = homePos(), w = war(), t = tribe();
    if (!cp || !hp || !w) return;
    var chiefHomeD = dist2(cp.x, cp.y, hp.x, hp.y);
    var inWilds = chiefHomeD > 32;

    // raid director
    if (!raid) {
      nextRaidIn -= dt;
      if (nextRaidIn <= 16 && !raidWarned && chiefHomeD <= 75) {
        raidWarned = true;
        var other = nearestOtherTribe();
        buzz([50, 60, 50]);
        msg('📯 Horns on the wind — ' + (other ? 'the ' + other.tribe.name : 'a neighbour') +
          ' muster against your home tribe. Man the palisade!');
        muster(4, true);
      }
      if (nextRaidIn <= 0) {
        if (chiefHomeD <= 75) startRaid(false);
        else nextRaidIn = 35;               // no raid while the chief is far away
      }
    }
    // wilds bandits
    wildsCd -= dt;
    var bandits = npcs.filter(function (n) { return n.kind === 'bandit' && !n.dead; }).length;
    if (inWilds && wildsCd <= 0 && bandits === 0) {
      spawnBandits();
      wildsCd = 55 + Math.random() * 40;
    }
    if (!inWilds && bandits) npcs.forEach(function (n) {
      if (n.kind === 'bandit') n.flee = true;
    });

    // chief regen: slow in the wilds, faster at home, paused after a hit
    if (w.chiefHp > 0 && w.chiefHp < w.chiefMax &&
        performance.now() - (w.lastHurtAt || 0) > 6000) {
      var regen = (chiefHomeD <= 20 ? 2.2 : 0.8) * (house().starterTribe === 'ember-seat' ? 2 : 1); // Ember-Seat hearth
      w.chiefHp = Math.min(w.chiefMax, w.chiefHp + dt * regen);
    }

    npcs.forEach(function (n) {
      if (n.dead) return;
      n.attackCd -= dt;
      var tgt = npcTarget(n, cp, hp);
      var tx, ty;
      if (n.flee || !tgt) {
        // flee away from home/chief
        var fx = n.x - hp.x, fy = n.y - hp.y, fd = Math.hypot(fx, fy) || 1;
        tx = n.x + (fx / fd) * 30; ty = n.y + (fy / fd) * 30;
        setVel(n, tx, ty, n.speed * 1.25);
        if (dist2(n.x, n.y, hp.x, hp.y) > 62 || dist2(n.x, n.y, cp.x, cp.y) > 75)
          n.dead = true, n.deathT = 99;     // gone from the country
        return;
      }
      var d = dist2(n.x, n.y, tgt.x, tgt.y);
      // wall in the way? hostiles chew the palisade
      var wallCell = -1;
      if (n.kind !== 'defender' && d > tgt.range) {
        var stepX = n.x + ((tgt.x - n.x) / (d || 1)) * 1.15;
        var stepY = n.y + ((tgt.y - n.y) / (d || 1)) * 1.15;
        var c = Math.floor(stepY) * TW + Math.floor(stepX);
        if (wallAt(c) !== null) wallCell = c;
      }
      if (wallCell >= 0) {
        n.vx = 0; n.vy = 0;
        n.heading = Math.atan2((wallCell % TW) + 0.5 - n.x, ((wallCell / TW) | 0) + 0.5 - n.y);
        if (n.attackCd <= 0) {
          n.attackCd = 1.05; n.thrust = 0.32;
          w.walls[wallCell] -= n.dmg + 3;
          if (w.walls[wallCell] <= 0) {
            delete w.walls[wallCell];
            refreshWallMesh(wallCell);
            msg('🧱💥 A palisade segment falls! ' + n.name + ' breaks through the ring.');
            buzz([70, 50, 70]);
            save('wall-breach');
          } else refreshWallMesh(wallCell);
        }
        return;
      }
      if (d <= tgt.range) {
        n.vx = 0; n.vy = 0;
        n.heading = Math.atan2(tgt.x - n.x, tgt.y - n.y);
        if (!tgt.post && n.attackCd <= 0) {
          n.attackCd = 1.1; n.thrust = 0.32;
          if (tgt.chief) hurtChief(n.dmg + Math.floor(Math.random() * 3), n.name);
          else if (tgt.npc) hurtNpc(tgt.npc, n.dmg + Math.floor(Math.random() * 3), n.x, n.y);
          else if (tgt.hearth) {
            if (t && t.stock > 0) { t.stock = Math.max(0, t.stock - 2); }
            msg('🔥 Raiders loot the hearths! Drive them off or lose the stores.');
          }
        }
      } else {
        // separation so the party does not stack into one figure
        var sx = 0, sy = 0;
        npcs.forEach(function (o) {
          if (o === n || o.dead) return;
          var od = dist2(n.x, n.y, o.x, o.y);
          if (od > 0.01 && od < 1.5) { sx += (n.x - o.x) / od; sy += (n.y - o.y) / od; }
        });
        setVel(n, tgt.x + sx * 1.6, tgt.y + sy * 1.6, n.speed);
      }
    });

    // raid resolution
    if (raid) {
      var alive = npcs.filter(function (n) {
        return n.kind === 'raider' && !n.dead && !n.flee; }).length;
      var fled = npcs.filter(function (n) {
        return n.kind === 'raider' && !n.dead && n.flee; }).length;
      if (alive === 0) endRaid(true);
      else if (alive <= Math.floor(raid.party / 3) && Math.random() < dt * 0.25) {
        npcs.forEach(function (n) { if (n.kind === 'raider') n.flee = true; });
        msg('📯 The raiders break and run for their own country!');
      }
      void fled;
    }
    // auto-arm Fight when a foe closes (once per approach)
    var near = nearestHostile(7);
    if (near && autoFightArmed && window.ACTION_WHEEL &&
        ACTION_WHEEL.state().action !== 'fight') {
      ACTION_WHEEL.select('fight', false);
      autoFightArmed = false;
    }
    if (!near) autoFightArmed = true;
  }
  function setVel(n, tx, ty, speed) {
    var dx = tx - n.x, dy = ty - n.y, d = Math.hypot(dx, dy);
    if (d < 0.05) { n.vx = 0; n.vy = 0; return; }
    n.vx = (dx / d) * speed; n.vy = (dy / d) * speed;
    n.heading = Math.atan2(dx, dy);
  }

  // ---------- HUD ----------
  var hudEl = null, bannerEl = null, panelEl = null;
  function buildHud() {
    var css = document.createElement('style');
    css.textContent =
      '#warHud{position:fixed;left:50%;transform:translateX(-50%);top:112px;z-index:34;white-space:nowrap;' +
      'display:none;align-items:center;gap:8px;background:rgba(14,12,10,.88);' +
      'border:1.5px solid rgba(200,164,90,.75);border-radius:14px;padding:6px 10px;' +
      'color:#f2ead8;font:700 13px Georgia,serif;cursor:pointer;max-width:94vw}' +
      '#warHud .hpwrap{width:92px;height:13px;background:#2a1410;border:1px solid #c8a45a;' +
      'border-radius:7px;overflow:hidden}' +
      '#warHud .hpfill{height:100%;background:linear-gradient(90deg,#b03a2e,#e08a3d);width:100%;' +
      'transition:width .25s ease}' +
      '#warBanner{position:fixed;left:50%;transform:translateX(-50%);top:158px;z-index:34;' +
      'display:none;background:rgba(90,18,12,.92);border:1.5px solid #e08a3d;border-radius:13px;' +
      'color:#ffe9d8;font:700 13.5px Georgia,serif;padding:6px 12px;max-width:94vw;text-align:center}' +
      '#warPanel{position:fixed;left:50%;transform:translateX(-50%);bottom:150px;z-index:58;' +
      'width:min(94vw,400px);display:none;background:rgba(16,18,24,.97);border:1.5px solid #c8a45a;' +
      'border-radius:18px;color:#f2ead8;padding:14px;box-shadow:0 12px 40px rgba(0,0,0,.65)}' +
      '#warPanel h3{margin:2px 0 6px;color:#e8c96a;font-size:16px}' +
      '#warPanel .wsub{color:#aab4c4;font-size:12.5px;line-height:1.5;margin-bottom:10px}' +
      '#warPanel .wgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
      '#warPanel button{min-height:52px;border-radius:13px;border:1px solid rgba(232,201,106,.6);' +
      'background:rgba(42,32,14,.92);color:#f2ead8;font-family:inherit;font-size:14px;font-weight:700;padding:8px}' +
      '#warPanel button small{display:block;font-size:11.5px;font-weight:400;color:#cbb26a;margin-top:2px}';
    document.head.appendChild(css);
    hudEl = document.createElement('div');
    hudEl.id = 'warHud';
    hudEl.innerHTML = '<span id="warPlace">🏠</span><span>❤️</span>' +
      '<div class="hpwrap"><div class="hpfill" id="warHpFill"></div></div>' +
      '<span id="warHpNum">100</span><span id="warFoes"></span><span>⚔️</span>';
    hudEl.title = 'War council — walls, militia, raids';
    hudEl.addEventListener('click', function () {
      panelEl.style.display = panelEl.style.display === 'block' ? 'none' : 'block';
      renderPanel();
    });
    document.body.appendChild(hudEl);
    bannerEl = document.createElement('div');
    bannerEl.id = 'warBanner';
    document.body.appendChild(bannerEl);
    panelEl = document.createElement('div');
    panelEl.id = 'warPanel';
    document.body.appendChild(panelEl);
  }
  function renderPanel() {
    if (!panelEl) return;
    var h = house(), w = war(); if (!h || !w) return;
    var walls = Object.keys(w.walls).length;
    var defs = npcs.filter(function (n) { return n.kind === 'defender' && !n.dead; }).length;
    panelEl.innerHTML = '<h3>⚔️ WAR COUNCIL</h3>' +
      '<div class="wsub">Chief ❤️ ' + Math.ceil(w.chiefHp) + '/' + w.chiefMax +
      ' · 🧱 ' + walls + ' palisade segments · 🛡️ ' + defs + ' militia · ⚔️ ' +
      (w.kills || 0) + ' foes felled · 🏆 ' + (w.raidsSurvived || 0) + ' raids survived<br>' +
      'Hold 🪵 ' + (h.wood || 0) + ' · 🫐 ' + (h.berries || 0) +
      (raid ? '<br>⚔️ RAID IN PROGRESS — the ' + raid.tribeName + ' are at the ring!' :
        '<br>📯 Next raid horns in about ' + Math.max(0, Math.round(nextRaidIn)) + 's (only while you are near home).') +
      '</div><div class="wgrid">' +
      '<button id="wpWall">🧱 Build wall<small>' + wallCost() + ' 🪵 · segment near you / repair wounded</small></button>' +
      '<button id="wpRing">🧱 Ring the home<small>up to 10 segments · ' + wallCost() + ' 🪵 each</small></button>' +
      '<button id="wpMuster">🛡️ Muster militia<small>kin hold the palisade (max ' +
      (h.starterTribe === 'spear-moot' ? 7 : 5) + ')</small></button>' +
      '<button id="wpRaid">📯 Provoke a raid<small>call the neighbours on now</small></button>' +
      '<button id="wpEat">🫐 Eat berries<small>2 🫐 → +' +
      (h.starterTribe === 'ember-seat' ? 45 : 30) + ' ❤️</small></button>' +
      '<button id="wpClose">✕ Close<small>back to the country</small></button></div>';
    function on(id, fn) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', function () { fn(); renderPanel(); updateHud(true); });
    }
    on('wpWall', buildWall);
    on('wpRing', ringHome);
    on('wpMuster', function () { muster(5, false); });
    on('wpRaid', function () {
      panelEl.style.display = 'none';
      if (raid) msg('⚔️ The raid is already at the ring!');
      else startRaid(true);
    });
    on('wpEat', function () {
      if ((h.berries || 0) < 2) { msg('🫐 Need 2 berries — pick them in the forest understory.'); return; }
      if (w.chiefHp >= w.chiefMax) { msg('❤️ The chief is whole already.'); return; }
      h.berries -= 2;
      w.chiefHp = Math.min(w.chiefMax, w.chiefHp + (h.starterTribe === 'ember-seat' ? 45 : 30));
      msg('🫐 Berries eaten — ❤️ ' + Math.ceil(w.chiefHp) + '/' + w.chiefMax + '.');
      save('eat');
    });
    on('wpClose', function () { panelEl.style.display = 'none'; });
  }
  function updateHud(force) {
    if (!hudEl || !ready()) { if (hudEl) hudEl.style.display = 'none'; return; }
    var w = war(), cp = chiefPos(), hp = homePos();
    if (!w || !cp || !hp) return;
    hudEl.style.display = 'flex';
    var frac = Math.max(0, w.chiefHp / w.chiefMax);
    document.getElementById('warHpFill').style.width = (frac * 100) + '%';
    document.getElementById('warHpNum').textContent = Math.ceil(w.chiefHp);
    var dHome = dist2(cp.x, cp.y, hp.x, hp.y);
    document.getElementById('warPlace').textContent =
      dHome <= 20 ? '🏠 HOME' : dHome <= 32 ? '🌾 MARCHES' : '🌲 WILDS';
    var foes = npcs.filter(function (n) { return !n.dead && n.kind !== 'defender' && !n.flee; }).length;
    document.getElementById('warFoes').textContent = foes ? '· ⚔️ ' + foes : '';
    if (raid) {
      bannerEl.style.display = 'block';
      bannerEl.textContent = '⚔️ RAID — the ' + raid.tribeName + ' attack the home tribe · ' +
        foes + ' standing · 🧱 ' + Object.keys(w.walls).length + ' segments';
    } else if (raidWarned && nextRaidIn > 0 && nextRaidIn <= 16) {
      bannerEl.style.display = 'block';
      bannerEl.textContent = '📯 Horns on the wind — raiders in about ' + Math.ceil(nextRaidIn) + 's. Man the palisade!';
    } else bannerEl.style.display = 'none';
    void force;
  }

  // ---------- frame loop: capped dt, smoothed motion ----------
  function frame(now) {
    requestAnimationFrame(frame);
    if (!ready()) { lastT = now; return; }
    if (!hooks) {
      hooks = WORLD3D.warHooks();
      wallGroup = new THREE.Group(); npcGroup = new THREE.Group();
      hooks.scene.add(wallGroup); hooks.scene.add(npcGroup);
    }
    var key = HOUSE.tribeId + ':' + st.seed;
    if (key !== builtKey) { builtKey = key; rebuildWalls(); }
    var dt = Math.min(0.09, Math.max(0, (now - lastT) / 1000));  // cap: no lurch, no slow-mo under lag
    lastT = now;
    if (dt <= 0) return;
    var mapOpen = !window.SELECTOR || SELECTOR.tab() === 'map';
    if (mapOpen && !document.hidden) {
      logicAcc += dt;
      var step = 1 / 12, guard = 0;
      while (logicAcc >= step && guard++ < 4) { logicTick(step); logicAcc -= step; }
      if (logicAcc >= step) logicAcc = 0;   // shed backlog, never spiral
    }
    // interpolate NPC motion every frame from logic velocities
    var t = now / 1000;
    for (var i = npcs.length - 1; i >= 0; i--) {
      var n = npcs[i];
      if (n.dead) {
        n.deathT += dt;
        n.grp.rotation.x = -Math.min(Math.PI / 2, n.deathT * 3.2);
        if (n.deathT > 1.6) n.grp.position.y -= dt * 0.7;
        if (n.deathT > 2.4) { npcGroup.remove(n.grp); npcs.splice(i, 1); }
        continue;
      }
      n.x += n.vx * dt; n.y += n.vy * dt;
      var moving = Math.hypot(n.vx, n.vy) > 0.1;
      var bob = moving ? Math.abs(Math.sin(t * 7 + n.phase)) * 0.10 : Math.sin(t * 2 + n.phase) * 0.03;
      var p = hooks.worldPos(n.x - 0.5, n.y - 0.5, bob);
      // smooth toward the logic position — no jitter at low fps
      n.grp.position.lerp(p, Math.min(1, dt * 14));
      var hd = n.heading - n.grp.rotation.y;
      while (hd > Math.PI) hd -= Math.PI * 2;
      while (hd < -Math.PI) hd += Math.PI * 2;
      n.grp.rotation.y += hd * Math.min(1, dt * 10);
      if (n.thrust > 0) {
        n.thrust -= dt;
        n.arm.rotation.x = -Math.sin(Math.max(0, n.thrust) / 0.32 * Math.PI) * 0.85;
      } else n.arm.rotation.x *= 0.8;
    }
    for (var j = popAnims.length - 1; j >= 0; j--) {
      var pa = popAnims[j]; pa.t += dt;
      var s = Math.min(1, pa.t / 0.38);
      pa.grp.scale.set(1, 0.05 + 0.95 * (1 - Math.pow(1 - s, 3)), 1);
      if (s >= 1) popAnims.splice(j, 1);
    }
    hudAcc += dt;
    if (hudAcc > 0.25) { hudAcc = 0; updateHud(false); }
  }

  // ---------- wire into controls / wheel ----------
  function boot() {
    if (!window.CONTROLS || !window.WORLD3D) { setTimeout(boot, 300); return; }
    buildHud();
    CONTROLS.fight = fight;
    CONTROLS.buildWall = buildWall;
    CONTROLS.ringHome = ringHome;
    CONTROLS.muster = muster;
    CONTROLS.provokesRaid = function () { return startRaid(true); };
    var origContext = CONTROLS.contextActions;
    CONTROLS.contextActions = function () {
      var out = origContext ? origContext() : ['chop', 'hunt'];
      try {
        if (ready()) {
          if (nearestHostile(15)) out.push('fight');
          var cp = chiefPos(), hp = homePos();
          if (cp && hp && dist2(cp.x, cp.y, hp.x, hp.y) <= 26) out.push('wall');
        }
      } catch (e) {}
      return out;
    };
    window.WAR = {
      fight: fight, buildWall: buildWall, ringHome: ringHome, muster: muster,
      provokeRaid: function () { return startRaid(true); },
      spawnBandits: spawnBandits,
      state: function () {
        var w = war(), cp = chiefPos(), hp = homePos();
        return { chiefHp: w ? Math.ceil(w.chiefHp) : null,
          walls: w ? Object.keys(w.walls).length : 0,
          kills: w ? w.kills : 0, raidsSurvived: w ? w.raidsSurvived : 0,
          raid: raid ? raid.tribeName : null, nextRaidIn: Math.round(nextRaidIn),
          homeDist: cp && hp ? Math.round(dist2(cp.x, cp.y, hp.x, hp.y)) : null,
          npcs: npcs.filter(function (n) { return !n.dead; }).map(function (n) {
            return { kind: n.kind, name: n.name, hp: Math.ceil(n.hp),
              x: Math.round(n.x), y: Math.round(n.y), flee: n.flee }; }) };
      }
    };
    requestAnimationFrame(frame);
    setTimeout(function () {
      if (ready()) msg('⚔️ War council ready (tap the ❤️ bar): build palisade walls, muster militia — ' +
        'raids come to the home tribe, bandits hunt the wilds. Watch your health.');
    }, 2600);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
