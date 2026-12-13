// Tribes war & wilds (v1.6.0; v1.7.1 snappy thrust/arrows; v1.8.0 spaced raids; v1.9.0 group powers, less raids, market peace) — additive module, sim untouched.
// v1.9 Tribune: better powers against groups of three (Thunder/Nova/
// Snare hit the whole pack, bonus when 3+ stand together); less about
// raids (first at 10 min, then 15-20 min apart, 1-2 waves, smaller
// parties; a market oft turns a raid into a trade fair), more roads/
// farms/markets (visitor trade pays market rates).
// v1.8 Tribune: big raids glitched the graphics and lagged — raids now
// come 7-10 min apart, max 3 waves with a 32s breather between, smaller
// parties trickling in one at a time, and nothing else spawns mid-raid.
// v1.6: helper kin with jobs (follow/chop/pick/mine/hunt/build/guard),
// teammate archers who shoot arrows, richer palisade graphics.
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
  var MAX_NPC = 16, WALL_HP = 70; // v1.8: fewer bodies on screen at once
  function wallCost() { var h = house(); return h && h.starterTribe === 'law-garth' ? 2 : 3; } // Law-Garth palisade law
  var npcs = [], wallMeshes = {}, wallGroup = null, npcGroup = null;
  var hooks = null, builtKey = '', lastT = 0, logicAcc = 0, hudAcc = 0, penAcc = 0;
  var raid = null;            // {tribeName, warned, resolved}
  var nextRaidIn = 600, raidWarned = false, wildsCd = 14, fightCd = 0; // v1.9 first raid at 10 min
  var visitorIn = 100 + Math.random() * 100, savageIn = 600 + Math.random() * 300;
  var spawnQueue = [], spawnCd = 0; // v1.8: raiders trickle in, no spawn spike
  var autoFightArmed = true, popAnims = [], arrows = [], arrowPool = [], helperMsgAt = 0;
  var restoredAssign = false;

  function house() { return (typeof HOUSE !== 'undefined' && HOUSE) ? HOUSE : null; }
  function isFoe(n) { return n.kind === 'raider' || n.kind === 'bandit' || n.kind === 'savage'; }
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
      bar: new THREE.BoxGeometry(1.15, 0.16, 0.12),
      stakeTall: new THREE.CylinderGeometry(0.15, 0.19, 3.0, 6),
      cap: new THREE.ConeGeometry(0.24, 0.42, 6),
      stone: new THREE.DodecahedronGeometry(0.20, 0),
      mound: new THREE.CylinderGeometry(0.62, 0.85, 0.30, 7),
      pennant: new THREE.PlaneGeometry(0.62, 0.34),
      peg: new THREE.CylinderGeometry(0.045, 0.045, 0.30, 5),
      bow: new THREE.TorusGeometry(0.62, 0.035, 5, 12, 2.5),
      arrowShaft: new THREE.CylinderGeometry(0.022, 0.022, 0.95, 5),
      arrowTip: new THREE.ConeGeometry(0.055, 0.20, 5),
      fletch: new THREE.BoxGeometry(0.16, 0.02, 0.20),
      toolHead: new THREE.BoxGeometry(0.30, 0.16, 0.06)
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
    n.bar.visible = frac < 0.999 || (n.kind !== 'defender' && n.kind !== 'helper');
  }

  function makeFigure(colMain, colTrim, friendly, kit) {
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
    if (kit === 'bow') { // teammate archer: bow in hand, arrow nocked
      var bow = new THREE.Mesh(g.bow, mat('#6e4a2e'));
      bow.rotation.z = Math.PI / 2 + 0.32; bow.position.set(0.05, 0.05, 0.42); arm.add(bow);
      var nocked = new THREE.Mesh(g.arrowShaft, mat('#d8cdb4'));
      nocked.rotation.x = Math.PI / 2; nocked.position.set(0.05, 0.05, 0.55); arm.add(nocked);
      var ntip = new THREE.Mesh(g.arrowTip, mat('#c9cfda'));
      ntip.rotation.x = Math.PI / 2; ntip.position.set(0.05, 0.05, 1.08); arm.add(ntip);
      var quiver = new THREE.Mesh(g.spear, mat('#5d4426'));
      quiver.scale.set(1.6, 0.32, 1.6); quiver.rotation.z = 0.5;
      quiver.position.set(-0.22, 1.55, -0.34); grp.add(quiver);
    } else if (kit === 'tool') { // helper kin: axe/pick over the shoulder
      var haft = new THREE.Mesh(g.spear, mat('#8a6a3a'));
      haft.scale.y = 0.55; haft.rotation.x = Math.PI / 3; haft.position.set(0, 0.25, 0.35); arm.add(haft);
      var thead = new THREE.Mesh(g.toolHead, mat('#9aa0a8'));
      thead.position.set(0, 0.72, 0.72); thead.rotation.x = 0.5; arm.add(thead);
    } else {
      var spear = new THREE.Mesh(g.spear, mat('#8a6a3a'));
      spear.rotation.x = Math.PI / 2.4; spear.position.set(0, 0.18, 0.55); arm.add(spear);
      var tip = new THREE.Mesh(g.tip, mat('#d8dee8'));
      tip.rotation.x = Math.PI / 2.4; tip.position.set(0, 0.62, 1.42); arm.add(tip);
    }
    grp.add(arm);
    var bar = hpBar(friendly); grp.add(bar);
    grp.userData.arm = arm;
    return { grp: grp, bar: bar, arm: arm };
  }

  // ---------- walls ----------
  function wallAt(cell) { var w = war(); return w && w.walls[cell] !== undefined ? w.walls[cell] : null; }
  function makeWallMesh(cell) {
    // v1.6 palisade: varied stakes with pale sharpened points, tall
    // corner posts with caps, twin rails pegged front and back, a
    // diagonal brace, stone footings, dirt mound, tribe pennant.
    // Instanced per segment (~7 draw calls, not 32) — pretty AND cheap.
    var g = geos(), grp = new THREE.Group();
    var x = cell % TW, y = (cell / TW) | 0;
    grp.position.copy(hooks.worldPos(x, y, 0));
    var hp = homePos();
    if (hp) grp.rotation.y = Math.atan2((x + 0.5) - hp.x, (y + 0.5) - hp.y) + Math.PI / 2;
    var seed = (cell * 2654435761) >>> 0;
    function rnd(k) { return (((seed >> (k % 24)) ^ (seed * (k + 7))) >>> 0) % 100 / 100; }
    var dummy = new THREE.Object3D(), col = new THREE.Color();
    function inst(geo, items) {
      if (!items.length) return null;
      var im = new THREE.InstancedMesh(geo, mat('#ffffff'), items.length);
      items.forEach(function (it, idx) {
        dummy.position.set(it[0], it[1], it[2]);
        dummy.rotation.set(it[3] || 0, it[4] || 0, it[5] || 0);
        dummy.scale.set(it[6] || 1, it[7] || 1, it[8] || 1);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
        im.setColorAt(idx, col.set(it[9] || '#ffffff'));
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.updateMatrix(); im.matrixAutoUpdate = false;
      grp.add(im);
      return im;
    }
    var mound = new THREE.Mesh(g.mound, mat('#5d4a30'));
    mound.scale.set(1.15, 1, 0.72); mound.position.y = 0.10;
    mound.updateMatrix(); mound.matrixAutoUpdate = false; grp.add(mound);
    // stakes + tips interleaved so damage can splinter from the end
    var stakeItems = [], tipItems = [];
    for (var i = 0; i < 7; i++) {
      var ox = -0.48 + i * 0.16, corner = (i === 0 || i === 6);
      var hgt = corner ? 1.12 : 0.90 + rnd(i) * 0.18;
      var zz = (rnd(i + 9) - 0.5) * 0.07;
      stakeItems.push([ox, (corner ? 1.5 : 1.25) * hgt, zz,
        (rnd(i + 30) - 0.5) * 0.05, 0, (rnd(i + 20) - 0.5) * 0.05,
        corner ? 1.15 : 1, hgt * (corner ? 1.2 : 1), corner ? 1.15 : 1,
        i % 3 === 0 ? '#8a6a3a' : i % 3 === 1 ? '#7a5a34' : '#96754a']);
      tipItems.push([ox, (corner ? 3.0 : 2.5) * hgt + 0.20, zz, 0, 0, 0,
        corner ? 1.4 : 1, corner ? 1 : 1, corner ? 1.4 : 1,
        corner ? '#5d4426' : '#c8a96e']);
    }
    grp.userData.stakeMesh = inst(g.stake, stakeItems);
    grp.userData.tipMesh = inst(g.stakeTip, tipItems);
    var barItems = [], pegItems = [];
    [0.72, 1.62].forEach(function (yy) {
      [0.17, -0.17].forEach(function (zz2) {
        barItems.push([0, yy, zz2, 0, 0, 0, 1, 1, 1, zz2 > 0 ? '#6e5232' : '#5d4426']);
      });
      [-0.4, 0, 0.4].forEach(function (ox2) {
        pegItems.push([ox2, yy, 0, Math.PI / 2, 0, 0, 1, 1, 1, '#3a2a1c']);
      });
    });
    barItems.push([0, 1.05, -0.30, 0, 0, 0.62, 1.25, 0.8, 0.8, '#5d4426']); // brace
    inst(g.bar, barItems);
    if (cell % 3 === 0) { // pennant pole rides the peg instancing
      pegItems.push([0.48, 3.55, 0, 0, 0, 0, 1, 5.2, 1, '#f2ead8']);
      var colr = '#e8c96a';
      try { colr = tribeCol(house().tribeId); } catch (e) {}
      var pen = new THREE.Mesh(g.pennant, mat(colr));
      pen.material = pen.material.clone(); pen.material.side = THREE.DoubleSide;
      pen.position.set(0.82, 4.05, 0); pen.rotation.y = 0.4; grp.add(pen);
      grp.userData.pennant = pen;
    }
    inst(g.peg, pegItems);
    var stoneItems = [];
    for (var si = 0; si < 4; si++) {
      var sc = 0.75 + rnd(si + 50) * 0.6;
      stoneItems.push([-0.45 + si * 0.3, 0.14, 0.34 + (rnd(si + 40) - 0.5) * 0.14,
        rnd(si) * 3, rnd(si + 3) * 3, 0, sc, sc, sc, si % 2 ? '#7a7f88' : '#8d929c']);
    }
    inst(g.stone, stoneItems);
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
    grp.scale.set(1, 0.55 + 0.45 * frac, 1);
    grp.rotation.z = (1 - frac) * 0.13;         // wounded palisade leans
    // stakes splinter away as the segment is chewed down
    var keep = frac > 0.66 ? 7 : frac > 0.33 ? 5 : 3;
    if (grp.userData.stakeMesh) grp.userData.stakeMesh.count = keep;
    if (grp.userData.tipMesh) grp.userData.tipMesh.count = keep;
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

  // ---------- arrows (teammate archers) ----------
  function makeArrow() {
    var g = geos(), grp = new THREE.Group();
    var shaft = new THREE.Mesh(g.arrowShaft, mat('#e8dcc0'));
    shaft.rotation.x = Math.PI / 2; grp.add(shaft);
    var tip = new THREE.Mesh(g.arrowTip, mat('#d8dee8'));
    tip.rotation.x = Math.PI / 2; tip.position.z = 0.55; grp.add(tip);
    var fl = new THREE.Mesh(g.fletch, mat('#b03a2e'));
    fl.position.z = -0.42; grp.add(fl);
    var fl2 = new THREE.Mesh(g.fletch, mat('#e8c96a'));
    fl2.rotation.z = Math.PI / 2; fl2.position.z = -0.42; grp.add(fl2);
    grp.visible = false;
    npcGroup.add(grp);
    return grp;
  }
  function shootArrow(from, target, dmg) {
    if (!npcGroup || !target || target.dead || arrows.length >= 18) return false; // v1.8 arrow cap
    var grp = arrowPool.pop() || makeArrow();
    var d = dist2(from.x, from.y, target.x, target.y);
    var a = { grp: grp, t: 0, dur: Math.max(0.20, d / 38), // v1.7.1 faster arrows
      fx: from.x, fy: from.y, target: target, dmg: dmg, fromX: from.x, fromY: from.y };
    grp.visible = true;
    arrows.push(a);
    var w = war(); if (w) w.arrowsShot = (w.arrowsShot || 0) + 1;
    return true;
  }
  var _av = null;
  function updateArrows(dt) {
    if (!arrows.length) return;
    if (!_av) _av = new THREE.Vector3();
    for (var i = arrows.length - 1; i >= 0; i--) {
      var a = arrows[i]; a.t += dt;
      var p = Math.min(1, a.t / a.dur);
      var tx = a.target.x, ty = a.target.y;
      var x = a.fx + (tx - a.fx) * p, y = a.fy + (ty - a.fy) * p;
      var lift = 1.9 + Math.sin(p * Math.PI) * Math.min(2.6, dist2(a.fx, a.fy, tx, ty) * 0.16) - p * 0.6;
      a.grp.position.copy(hooks.worldPos(x - 0.5, y - 0.5, lift));
      var p2 = Math.min(1, p + 0.05);
      _av.copy(hooks.worldPos(a.fx + (tx - a.fx) * p2 - 0.5, a.fy + (ty - a.fy) * p2 - 0.5,
        1.9 + Math.sin(p2 * Math.PI) * 1.6 - p2 * 0.6));
      a.grp.lookAt(_av);
      if (p >= 1) {
        a.grp.visible = false; arrowPool.push(a.grp);
        arrows.splice(i, 1);
        if (!a.target.dead) hurtNpc(a.target, a.dmg, a.fromX, a.fromY);
      }
    }
  }

  // ---------- NPCs ----------
  var nextId = 1;
  function spawnNpc(kind, name, x, y, colMain, colTrim, hp, dmg, speed, kit) {
    if (npcs.filter(function (n) { return !n.dead; }).length >= MAX_NPC) return null;
    var fig = makeFigure(colMain, colTrim, kind === 'defender' || kind === 'helper',
      kit || (kind === 'defender' ? 'bow' : kind === 'helper' ? 'tool' : null));
    var n = { id: nextId++, kind: kind, name: name, x: x, y: y, vx: 0, vy: 0,
      hp: hp, max: hp, dmg: dmg, speed: speed, attackCd: Math.random() * 0.5,
      thrust: 0, dead: false, deathT: 0, flee: false, stunT: 0, phase: Math.random() * 6.28,
      grp: fig.grp, bar: fig.bar, arm: fig.arm, heading: 0, job: 'follow', workT: 0, retargetAt: 0, targetCell: -1, slot: 0 };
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
    if (made && !quiet) msg('🏹 ' + (have + made) + ' kin militia mustered — bows on the palisade. They shoot raiders on approach and fight hand-to-hand at the ring.');
    return made;
  }
  // ---------- helper kin: action NPCs the chief commands ----------
  var HELPER_NAMES = ['Wren', 'Bram', 'Sella', 'Tam', 'Yara', 'Odo'];
  function helpers() { return npcs.filter(function (n) { return n.kind === 'helper' && !n.dead; }); }
  function spawnHelpers(count) {
    if (!ready()) return 0;
    var hp = homePos(), cp = chiefPos(); if (!hp || !cp) return 0;
    var have = helpers().length, want = Math.min(4, Math.max(count || 3, have)), made = 0;
    for (var i = have; i < want; i++) {
      var spot = landNear(cp.x + (i - 1) * 2.2, cp.y + 2.5, 5) ||
        landNear(hp.x + i * 2, hp.y + 3, 6);
      if (!spot) continue;
      var n = spawnNpc('helper', HELPER_NAMES[i % HELPER_NAMES.length] + ' the kin',
        spot.x, spot.y, ['#4a6b3a', '#6b4a2e', '#3d5a73', '#7a4a6e'][i % 4], '#e8c96a',
        55, 8, 4.3, 'tool');
      if (n) { n.slot = i; made++; }
    }
    return made;
  }
  var JOB_LABEL = { follow: '🤝 follow the chief', chop: '🪓 chop wood', pick: '🫐 pick & haul berries',
    mine: '⛏️ mine stone', hunt: '🏹 hunt & shoot', build: '🧱 build the keep (walls & houses)',
    guard: '🛡️ defend the keep' };
  // ---- v1.7.1 villager duties: counted assignments (Berries/Build/Defend),
  // persisted in HOUSE.war.assign, restored on load, capped at the 4 helpers ----
  var DUTIES = ['pick', 'build', 'guard'];
  var DUTY_LABEL = { pick: '🫐 Berries', build: '🧱 Build Keep', guard: '🛡️ Defend Keep' };
  function assignState() {
    var w = war(); if (!w) return { pick: 0, build: 0, guard: 0 };
    if (!w.assign) w.assign = { pick: 0, build: 0, guard: 0 };
    DUTIES.forEach(function (d) {
      w.assign[d] = Math.max(0, Math.min(3, Math.floor(w.assign[d] || 0)));
    });
    return w.assign;
  }
  function assignTotal(a) { return a.pick + a.build + a.guard; }
  function dutyCounts() {
    var c = { pick: 0, build: 0, guard: 0 };
    helpers().forEach(function (n) { if (c[n.job] !== undefined) c[n.job]++; });
    return c;
  }
  function setJob(n, job) {
    if (n.job === job) return;
    if (n.carry && job !== 'pick') { // unassigned mid-haul: berries still land
      var h = house(), t = tribe();
      if (h) h.berries = (h.berries || 0) + n.carry.amt;
      if (t) t.stock += n.carry.amt;
      helperYield('berries', n.carry.amt); n.carry = null;
    }
    n.job = job; n.targetCell = -1; n.buildCell = -1; n.workT = 0; n.retargetAt = 0;
  }
  function applyAssignments(quiet) {
    if (!ready()) return false;
    var a = assignState(), total = assignTotal(a);
    if (total > 0) spawnHelpers(total);
    var hs = helpers(), i = 0;
    DUTIES.forEach(function (d) {
      for (var k = 0; k < a[d] && i < hs.length; k++, i++) setJob(hs[i], d);
    });
    for (; i < hs.length; i++) if (DUTIES.indexOf(hs[i].job) >= 0) setJob(hs[i], 'follow');
    hs.forEach(function (n, j) { n.slot = j; });
    var w = war();
    w.helperJob = total ? DUTIES.filter(function (d) { return a[d] > 0; })[0] : 'follow';
    save('assign');
    if (!quiet) {
      buzz(16);
      msg('🤝 Villager duties: ' + DUTIES.map(function (d) {
        return DUTY_LABEL[d] + ' ×' + a[d];
      }).join(' · ') + ' (' + total + '/4 villagers assigned). Tap ❤️ to change.');
    }
    return true;
  }
  function assignDuty(job, delta) {
    if (!ready() || DUTIES.indexOf(job) < 0) return false;
    var a = assignState(), next = a[job] + (delta > 0 ? 1 : -1);
    if (next < 0 || next > 3) { msg(DUTY_LABEL[job] + ' holds 0–3 villagers.'); return false; }
    if (assignTotal(a) + (delta > 0 ? 1 : -1) > 4) {
      msg('🤝 All 4 villagers are assigned — unassign one duty first.'); return false;
    }
    a[job] = next;
    return applyAssignments(false);
  }
  function setAssign(job, count) {
    if (DUTIES.indexOf(job) < 0) return false;
    var a = assignState();
    count = Math.max(0, Math.min(3, Math.floor(count || 0)));
    if (assignTotal(a) - a[job] + count > 4) {
      msg('🤝 All 4 villagers are assigned — unassign one duty first.'); return false;
    }
    a[job] = count;
    return applyAssignments(false);
  }
  function commandHelpers(job) {
    if (!ready()) return false;
    if (!JOB_LABEL[job]) job = 'follow';
    spawnHelpers(3);
    var hs = helpers();
    if (!hs.length) { msg('🤝 No kin could muster — the country is full of foes.'); return false; }
    if (DUTIES.indexOf(job) >= 0) { // all-in order = counted duty assignment
      var a = assignState();
      DUTIES.forEach(function (d) { a[d] = d === job ? Math.min(3, hs.length) : 0; });
      return applyAssignments(false);
    }
    var a0 = assignState();
    DUTIES.forEach(function (d) { a0[d] = 0; });
    hs.forEach(function (n, i) { setJob(n, job); n.slot = i; });
    var w = war(); w.helperJob = job;
    buzz(16);
    msg('🤝 ' + hs.length + ' helper kin take the order: ' + JOB_LABEL[job] +
      '. They work beside you and shoot foes that close in. (Tap ❤️ for orders.)');
    save('helpers');
    return true;
  }
  function helperYield(kind, amt) {
    var w = war(); if (!w) return;
    if (!w.helperYield) w.helperYield = {};
    w.helperYield[kind] = (w.helperYield[kind] || 0) + amt;
  }
  function findWorkCell(n, cp, pred, rad) {
    var best = -1, bd = 1e9;
    var cx = Math.floor(cp.x), cy = Math.floor(cp.y);
    for (var y = Math.max(1, cy - rad); y <= Math.min(TH - 2, cy + rad); y++)
      for (var x = Math.max(1, cx - rad); x <= Math.min(TW - 2, cx + rad); x++) {
        var c = y * TW + x;
        if (!pred(c)) continue;
        var d = dist2(n.x, n.y, x + 0.5, y + 0.5) + ((c * 37 + n.slot * 101) % 7);
        if (d < bd) { bd = d; best = c; }
      }
    return best;
  }
  function helperTick(n, dt, cp, hp) {
    var h = house(), w = war(), t = tribe();
    // self-defence first: shoot any foe closing on the chief or themselves
    var foe = null, fd = 15;
    npcs.forEach(function (o) {
      if (o.dead || !isFoe(o) || o.flee) return;
      var d = Math.min(dist2(n.x, n.y, o.x, o.y), dist2(cp.x, cp.y, o.x, o.y) + 2);
      if (d < fd) { fd = d; foe = o; }
    });
    if (foe && (n.job === 'hunt' || n.job === 'guard' || fd < 9)) {
      var dd = dist2(n.x, n.y, foe.x, foe.y);
      n.heading = Math.atan2(foe.x - n.x, foe.y - n.y);
      if (dd > 13) setVel(n, foe.x, foe.y, n.speed);
      else {
        n.vx = 0; n.vy = 0;
        if (n.attackCd <= 0) {
          n.attackCd = 1.7 + Math.random() * 0.5; n.thrust = 0.22;
          shootArrow(n, foe, 9 + Math.floor(Math.random() * 5));
        }
      }
      return;
    }
    var slotA = (n.slot / 4) * Math.PI * 2 + 0.8;
    if (n.job === 'follow' || n.job === 'hunt') {
      var fx = cp.x + Math.cos(slotA) * 3.2, fy = cp.y + Math.sin(slotA) * 3.2;
      if (dist2(n.x, n.y, fx, fy) > 1.4) setVel(n, fx, fy, dist2(n.x, n.y, cp.x, cp.y) > 14 ? 5.6 : n.speed);
      else { n.vx = 0; n.vy = 0; n.heading = Math.atan2(cp.x - n.x, cp.y - n.y); }
      return;
    }
    if (n.job === 'guard') {
      var gx = hp.x + Math.cos(slotA) * 9.5, gy = hp.y + Math.sin(slotA) * 9.5;
      if (dist2(n.x, n.y, gx, gy) > 1.2) setVel(n, gx, gy, n.speed);
      else { n.vx = 0; n.vy = 0; n.heading = Math.atan2(n.x - hp.x, n.y - hp.y); }
      return;
    }
    if (n.job === 'build') {
      // repair wounded first, then extend the ring when wood allows
      var bestRepair = -1, brd = 1e9;
      Object.keys(w.walls).forEach(function (c) {
        c = +c; if (w.walls[c] >= WALL_HP) return;
        var d = dist2(n.x, n.y, (c % TW) + 0.5, ((c / TW) | 0) + 0.5);
        if (d < brd) { brd = d; bestRepair = c; }
      });
      if (bestRepair >= 0 && (h.wood || 0) >= 1) {
        var rx = (bestRepair % TW) + 0.5, ry = ((bestRepair / TW) | 0) + 0.5;
        if (dist2(n.x, n.y, rx, ry) > 1.8) { setVel(n, rx, ry, n.speed); return; }
        n.vx = 0; n.vy = 0; n.heading = Math.atan2(rx - n.x, ry - n.y);
        n.workT += dt; n.thrust = Math.max(n.thrust, 0.2);
        if (n.workT >= 2.4) {
          n.workT = 0;
          if ((h.wood || 0) >= 1 && w.walls[bestRepair] !== undefined) {
            h.wood -= 1; w.walls[bestRepair] = WALL_HP;
            refreshWallMesh(bestRepair); helperYield('repairs', 1);
            msg('🧱 ' + n.name + ' repairs a palisade segment (−1 🪵).');
            save('helper-repair');
          }
        }
        return;
      }
      if ((h.wood || 0) >= wallCost() && Object.keys(w.walls).length < 44 &&
          (Object.keys(w.walls).length < 12 || (h.wood || 0) < 9)) {
        // walk the ring and raise the next segment
        var ang = slotA + ((w.wallsBuilt || 0) % 28) * (Math.PI * 2 / 28);
        var bx = Math.round(hp.x + Math.cos(ang) * 12.5 - 0.5);
        var by = Math.round(hp.y + Math.sin(ang) * 12.5 - 0.5);
        var cell = by * TW + bx;
        if (validWallCell(cell)) {
          if (dist2(n.x, n.y, bx + 0.5, by + 0.5) > 2.0) { setVel(n, bx + 0.5, by + 0.5, n.speed); return; }
          n.vx = 0; n.vy = 0; n.workT += dt; n.thrust = Math.max(n.thrust, 0.2);
          if (n.workT >= 3.0) {
            n.workT = 0;
            if (placeWall(cell, true)) {
              helperYield('walls', 1);
              msg('🧱 ' + n.name + ' raises a palisade segment on the ring (' +
                Object.keys(w.walls).length + ' standing · ' + (h.wood || 0) + ' 🪵 left).');
            }
          }
          return;
        }
      }
      // ring standing + wood to spare: raise houses near the keep
      if ((h.wood || 0) >= 9 && (!h.houseCells || h.houseCells.length < 24) &&
          window.COUNTRY6 && COUNTRY6.buildHouse) {
        var claimed = {};
        helpers().forEach(function (o) { if (o !== n && o.buildCell >= 0) claimed[o.buildCell] = 1; });
        var plot = function (c) {
          return !claimed[c] && c !== hp.cell && st.geo[c] === 1 && !st.river[c] &&
            st.work[c] === 0 && !COUNTRY6.isForest(c) &&
            !(h.roadCells && h.roadCells[c] !== undefined);
        };
        if (!n.buildCell || n.buildCell < 0 || !plot(n.buildCell))
          n.buildCell = findWorkCell(n, hp, plot, 11);
        if (n.buildCell >= 0) {
          var hx2 = (n.buildCell % TW) + 0.5, hy2 = ((n.buildCell / TW) | 0) + 0.5;
          if (dist2(n.x, n.y, hx2, hy2) > 1.8) { setVel(n, hx2, hy2, n.speed); return; }
          n.vx = 0; n.vy = 0; n.heading = Math.atan2(hx2 - n.x, hy2 - n.y);
          n.workT += dt; n.thrust = Math.max(n.thrust, 0.2);
          if (n.workT >= 3.0) {
            n.workT = 0;
            var cell3 = n.buildCell; n.buildCell = -1;
            if ((h.wood || 0) >= 6 && plot(cell3) && COUNTRY6.buildHouse(cell3)) {
              h.housesBuilt = (h.housesBuilt || 0) + 1;
              helperYield('houses', 1);
              msg('🏠 ' + n.name + ' raises a house for the keep (−6 🪵).');
              save('helper-house');
            }
          }
          return;
        }
      }
      // nothing to build: hold near home
      if (dist2(n.x, n.y, hp.x, hp.y) > 8) setVel(n, hp.x + Math.cos(slotA) * 6, hp.y + Math.sin(slotA) * 6, n.speed);
      else { n.vx = 0; n.vy = 0; }
      return;
    }
    // berry duty: haul the pick back to the keep before it counts
    if (n.job === 'pick' && n.carry) {
      if (dist2(n.x, n.y, hp.x, hp.y) > 2.2) { setVel(n, hp.x, hp.y, n.speed); return; }
      n.vx = 0; n.vy = 0;
      var amt = n.carry.amt; n.carry = null;
      h.berries = (h.berries || 0) + amt;
      if (t) t.stock += amt;
      helperYield('berries', amt);
      if (performance.now() - helperMsgAt > 12000) {
        helperMsgAt = performance.now();
        msg('🫐 ' + n.name + ' hauls berries to the keep (+' + amt +
          ' 🫐, ' + h.berries + ' held · villager haul +' +
          ((w.helperYield && w.helperYield.berries) || amt) + ' 🫐 in all).');
      }
      save('helper-berries');
      return;
    }
    // gather jobs: chop / mine near the chief; berries in the understory near home
    var pred = null, workDur = 3.2;
    if (n.job === 'chop') { pred = function (c) { return window.COUNTRY6 && COUNTRY6.isForest(c); }; workDur = 3.4; }
    else if (n.job === 'pick') { pred = function (c) { return window.CONTROLS && CONTROLS.berryReady && CONTROLS.berryReady(c); }; workDur = 2.8; }
    else if (n.job === 'mine') { pred = function (c) { return window.CONTROLS && CONTROLS.mineReady && CONTROLS.mineReady(c); }; workDur = 3.8; }
    if (!pred) { n.job = 'follow'; return; }
    var nowS = performance.now() / 1000;
    // v1.7.1: never time-retarget mid-work (real-time reset vs capped game dt
    // starved yields under lag); only re-search when the target is gone,
    // with a retry throttle when no work is in reach (lag-fix budget).
    if (n.targetCell < 0 || !pred(n.targetCell)) {
      if (!(n.targetCell < 0 && nowS < n.retargetAt)) {
        n.targetCell = findWorkCell(n, n.job === 'pick' ? hp : cp, pred,
          n.job === 'pick' ? 32 : 24);
        n.retargetAt = nowS + (n.targetCell < 0 ? 3 : 6);
        n.workT = 0;
      }
    }
    if (n.targetCell < 0) { // no work here: berry kin hold at the keep, others shadow the chief
      var anchor = n.job === 'pick' ? hp : cp;
      var sx2 = anchor.x + Math.cos(slotA) * 3.4, sy2 = anchor.y + Math.sin(slotA) * 3.4;
      if (dist2(n.x, n.y, sx2, sy2) > 1.4) setVel(n, sx2, sy2, n.speed);
      else { n.vx = 0; n.vy = 0; }
      return;
    }
    var tx = (n.targetCell % TW) + 0.5, ty = ((n.targetCell / TW) | 0) + 0.5;
    if (dist2(n.x, n.y, tx, ty) > 1.7) { setVel(n, tx, ty, n.speed); return; }
    n.vx = 0; n.vy = 0;
    n.heading = Math.atan2(tx - n.x, ty - n.y);
    n.workT += dt;
    if (n.thrust <= 0) n.thrust = 0.22;   // steady swing while working
    if (n.workT < workDur) return;
    n.workT = 0;
    var cell2 = n.targetCell;
    var scarceBonus = (h.scarce && h.scarce[cell2]) ? 2 : 1;
    if (scarceBonus > 1) delete h.scarce[cell2];
    if (n.job === 'chop') {
      h.wood = (h.wood || 0) + 2 * scarceBonus; helperYield('wood', 2 * scarceBonus);
      if (performance.now() - helperMsgAt > 18000) {
        helperMsgAt = performance.now();
        msg('🪓 Helper kin chop beside you — wood coming in (now ' + h.wood + ' 🪵).');
      }
    } else if (n.job === 'pick') {
      if (!h.berryPicked) h.berryPicked = {};
      h.berryPicked[cell2] = Math.floor(st.tick / SEASON_TICKS);
      n.carry = { amt: 2 * scarceBonus }; n.targetCell = -1; // haul home next
    } else if (n.job === 'mine') {
      if (!h.mined) h.mined = {};
      h.mined[cell2] = Math.floor(st.tick / SEASON_TICKS);
      h.stone = (h.stone || 0) + 2 * scarceBonus; helperYield('stone', 2 * scarceBonus);
      if (Math.random() < 0.4) { h.flint = (h.flint || 0) + 1; helperYield('flint', 1); }
      n.targetCell = -1;
      if (performance.now() - helperMsgAt > 18000) {
        helperMsgAt = performance.now();
        msg('⛏️ Helper kin work the deposits — stone coming in (now ' + h.stone + ' 🪨).');
      }
    }
    save('helper-work');
  }

  function spawnWave(other, wave) {
    var hp = homePos(); if (!hp || !other) return 0;
    var ox = (other.cell % TW) + 0.5, oy = ((other.cell / TW) | 0) + 0.5;
    var dx = ox - hp.x, dy = oy - hp.y, d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    var party = 1 + wave + Math.floor(Math.random() * 2) +
      (war().raidsSurvived >= 4 ? 1 : 0); // v1.9 smaller still: wave 1 = 2-3, wave 2 = 3-4
    var col = (typeof tribeCol === 'function') ? tribeCol(other.tribe.id) : '#b03a2e';
    var made = 0;
    for (var i = 0; i < party; i++) {
      var spread = (i - (party - 1) / 2) * 2.4;
      var spot = landNear(hp.x + dx * (34 + wave * 3) - dy * spread,
        hp.y + dy * (34 + wave * 3) + dx * spread, 6);
      if (!spot) continue;
      spawnQueue.push({ kind: 'raider', name: other.tribe.name + ' raider',
        x: spot.x, y: spot.y, col: col, trim: '#2c2114',
        hp: 48 + wave * 7 + Math.random() * 18, dmg: 5 + wave,
        speed: 2.55 + Math.random() * 0.35 });
      made++;
    }
    return made;
  }
  function startRaid(provoked) {
    if (!ready() || raid) return false;
    var hp = homePos(), other = nearestOtherTribe();
    if (!hp || !other) { msg('⚔️ No neighbouring tribe stands to raid you.'); return false; }
    var waves = provoked ? 2 : (war().raidsSurvived >= 3 ? 2 : 1); // v1.9 less about raids: 1 wave, 2 once seasoned
    var made = spawnWave(other, 1);
    if (!made) return false;
    raid = { tribeName: other.tribe.name, tribeId: other.tribe.id, party: made,
      provoked: !!provoked, wave: 1, waves: waves, other: other,
      breather: 0, breatherSet: false, horned: false };
    raidWarned = false;
    muster(4, true);
    buzz([60, 60, 120]);
    msg('⚔️ RAID! Wave 1 of ' + waves + ' — ' + made + ' ' + other.tribe.name +
      ' raiders march on your home tribe. Meet them at the palisade; ' +
      'more waves follow. ⚔️ Fight is on the wheel.');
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

  // ---------- normal neighbour tribes + random savages ----------
  function spawnVisitors() {
    var hp = homePos(), other = nearestOtherTribe();
    if (!hp || !other) return 0;
    var ox = (other.cell % TW) + 0.5, oy = ((other.cell / TW) | 0) + 0.5;
    var dx = ox - hp.x, dy = oy - hp.y, d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    var col = (typeof tribeCol === 'function') ? tribeCol(other.tribe.id) : '#3d5a73';
    var made = 0, n = 2 + Math.floor(Math.random() * 2);
    for (var i = 0; i < n; i++) {
      var spot = landNear(hp.x + dx * 30 + (i - 1) * 2.2, hp.y + dy * 30 + (i - 1) * 1.4, 6);
      if (!spot) continue;
      var v = spawnNpc('visitor', other.tribe.name, spot.x, spot.y, col, '#e8c96a',
        50, 5, 2.9, 'tool');
      if (v) { v.homeX = ox; v.homeY = oy; v.traded = false; v.stayT = 0; made++; }
    }
    if (made) msg('🤝 ' + made + ' ' + other.tribe.name + ' kin walk to your home tribe in peace — ' +
      'neighbours, not raiders. They bring trade.');
    return made;
  }
  function visitorTick(n, dt, cp, hp) {
    var t = tribe(), h = house();
    if (raid) { // visitors run home when the horns sound
      setVel(n, n.homeX || hp.x, n.homeY || hp.y, n.speed * 1.3);
      if (dist2(n.x, n.y, hp.x, hp.y) > 55) { n.dead = true; n.deathT = 99; }
      return;
    }
    var dHome = dist2(n.x, n.y, hp.x, hp.y);
    if (!n.traded) {
      if (dHome > 7) { setVel(n, hp.x + (n.slot || 0), hp.y + 4, n.speed); return; }
      n.vx = 0; n.vy = 0; n.heading = Math.atan2(hp.x - n.x, hp.y - n.y);
      n.stayT += dt;
      if (n.stayT > 4) {
        n.traded = true;
        // v1.9 market peace: stalls open, neighbours trade at market rates
        if ((h.marketCells || []).length && t) {
          t.stock += 6; h.berries = (h.berries || 0) + 3;
          t.knowledge = (t.knowledge || 0) + 1;
          msg('🏪 Market fair with the ' + n.name + ': +6 🍖, +3 🫐, +1 knowledge. The road brings trade, not raiders.');
        }
        // honest small trade: their grain for your timber, or gifts both ways
        else if (t && t.stock >= 6 && (h.wood || 0) < 40) {
          t.stock -= 4; h.wood = (h.wood || 0) + 5;
          msg('🤝 Trade with the ' + n.name + ': −4 🍖 grain, +5 🪵 timber. Neighbours keep each other alive.');
        } else if (t) {
          t.stock += 4; h.berries = (h.berries || 0) + 2;
          msg('🤝 The ' + n.name + ' leave gifts at your hearths: +4 🍖, +2 🫐. Peace pays.');
        }
        save('visitor-trade');
      }
      return;
    }
    setVel(n, n.homeX || hp.x, n.homeY || hp.y, n.speed);
    if (dHome > 55) { n.dead = true; n.deathT = 99; }
  }
  function spawnSavages() {
    var cp = chiefPos(), hp = homePos(); if (!cp || !hp) return 0;
    var nearChief = dist2(cp.x, cp.y, hp.x, hp.y) > 26;
    var cx = nearChief ? cp.x : hp.x, cy = nearChief ? cp.y : hp.y;
    var n = 3 + Math.floor(Math.random() * 2), made = 0; // v1.9 packs of three (sometimes four)
    var baseA = Math.random() * Math.PI * 2;
    for (var i = 0; i < n; i++) {
      var a = baseA + (i - 1) * 0.5;
      var spot = landNear(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, 10);
      if (!spot) continue;
      if (spawnNpc('savage', 'Savage', spot.x, spot.y, '#3a2418', '#b03a2e',
        62 + Math.random() * 20, 9, 3.35)) made++;
    }
    if (made) {
      buzz([80, 40, 80, 40, 120]);
      msg('🩸 SAVAGES! ' + made + ' of the wild kin fall on ' +
        (nearChief ? 'the chief in the country' : 'the home tribe') +
        ' — no tribe, no parley, no fleeing. They carry flint and iron.');
      muster(4, true);
      if (window.ACTION_WHEEL) ACTION_WHEEL.select('fight', false);
    }
    return made;
  }

  // ---------- scarce resources: find what the country hides ----------
  function scarceKind(cell) {
    var h1 = ((cell * 2654435761) >>> 0) % 1000;
    if (window.CONTROLS && CONTROLS.mineReady && CONTROLS.mineReady(cell) && h1 < 55) return 'iron seam ⚒';
    if (window.CONTROLS && CONTROLS.berryReady && CONTROLS.berryReady(cell) && h1 >= 55 && h1 < 125) return 'rich berry grove 🫐';
    if (window.COUNTRY6 && COUNTRY6.isForest(cell) && h1 >= 125 && h1 < 175) return 'old-growth stand 🪵';
    if (window.CONTROLS && CONTROLS.mineReady && CONTROLS.mineReady(cell) && h1 >= 175 && h1 < 235) return 'flint seam ◆';
    return null;
  }
  function findScarce() {
    if (!ready()) return false;
    var h = house(), cp = chiefPos(); if (!cp) return false;
    if (!h.scarce) h.scarce = {};
    var best = -1, bestKind = null, bd = 1e9;
    var cx = Math.floor(cp.x), cy = Math.floor(cp.y), R = 44;
    for (var y = Math.max(1, cy - R); y <= Math.min(TH - 2, cy + R); y++)
      for (var x = Math.max(1, cx - R); x <= Math.min(TW - 2, cx + R); x++) {
        var c = y * TW + x;
        if (h.scarce[c]) continue;
        var kind = scarceKind(c);
        if (!kind) continue;
        var d = dist2(cp.x, cp.y, x + 0.5, y + 0.5);
        if (d < bd) { bd = d; best = c; bestKind = kind; }
      }
    if (best < 0) {
      msg('🔎 No scarce thing sings near here — iron seams, rich groves and old-growth are rare. Run new country and search again.');
      return false;
    }
    h.scarce[best] = bestKind;
    var bx = (best % TW) + 0.5, by = ((best / TW) | 0) + 0.5;
    var dirs = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
    var ang = Math.atan2(by - cp.y, bx - cp.x);
    var dir = dirs[Math.round(((ang * 180 / Math.PI) + 360) / 45) % 8];
    buzz([20, 40, 20]);
    msg('🔎 SCARCE FOUND: a ' + bestKind + ' lies ' + Math.round(bd) + ' cells ' + dir +
      ' of the chief. Work it yourself or send helpers — scarce ground pays double.');
    if (window.CONTROLS) CONTROLS.walkTo(best);
    save('scarce');
    return true;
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
      if (n.dead || !isFoe(n)) return;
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
    else if (n.kind === 'raider' && raid && n.hp < n.max * 0.25 && Math.random() < 0.4) { // savages never break
      n.flee = true;
    }
  }
  function killNpc(n) {
    n.dead = true; n.deathT = 0; n.hp = 0; drawBar(n); n.bar.visible = false;
    var h = house(), w = war(), t = tribe();
    if (isFoe(n)) {
      w.kills = (w.kills || 0) + 1;
      var loot = 2 + Math.floor(Math.random() * 3);
      if (t) t.stock += loot;
      if (Math.random() < 0.45) h.wood = (h.wood || 0) + 2;
      if (n.kind === 'savage') { // savages carry scarce things
        h.flint = (h.flint || 0) + 1;
        if (Math.random() < 0.5) h.iron = (h.iron || 0) + 1;
      }
      msg('⚔️ ' + n.name + ' falls! +' + loot + ' 🍖 loot' +
        (w.kills ? ' · ' + w.kills + ' foes felled by the chief' : '') + '.');
    } else {
      msg(n.kind === 'visitor'
        ? '🤝 A ' + n.name + ' visitor falls — the neighbours will remember this.'
        : n.kind === 'helper'
        ? '🤝 ' + n.name + ' falls working beside the chief. The hearths will remember.'
        : '🛡️ A kin militia falls holding the line. The hearths will remember.');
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
    npcs.forEach(function (n) { if (isFoe(n) && !n.dead) n.flee = true; });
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
    if (now - fightCd < 400) return false; // v1.7.1 snappy spear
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

  // ---- v1.9 group powers: better against groups of three ----
  // Thunder/Nova/Snare strike every foe standing together round the
  // mark, with a bonus when 3+ are caught — packs are the target.
  var POWERS = {
    thunder: { glyph: '🌩️', name: 'Thunderclap', cd: 16, radius: 10, dmg: 22, stun: 1.6, push: 2.2 },
    nova:    { glyph: '🔥', name: 'Fire Nova',   cd: 22, radius: 6.5, dmg: 16, stun: 0.8, push: 3.4, flee: 0.55 },
    snare:   { glyph: '🌿', name: 'Root Snare',  cd: 14, radius: 9, dmg: 6, stun: 3.2, push: 0.4 }
  };
  var powerCd = { thunder: 0, nova: 0, snare: 0 }, powerHintAt = 0;
  function foesNear(x, y, r) {
    return npcs.filter(function (n) {
      return !n.dead && isFoe(n) && !n.flee && dist2(x, y, n.x, n.y) <= r;
    });
  }
  function power(id) {
    if (!ready()) return false;
    var spec = POWERS[id]; if (!spec) return false;
    if (powerCd[id] > 0) {
      msg(spec.glyph + ' ' + spec.name + ' gathers again — ready in ' + Math.ceil(powerCd[id]) + 's.');
      return false;
    }
    var cp = chiefPos(), near = nearestHostile(20); // strike the pack as it closes
    if (!cp || !near) { msg(spec.glyph + ' No foe stands together to strike — the country is quiet here.'); return false; }
    // centre on the chief when the pack is on him, else on the pack itself
    var centre = near.dist <= spec.radius ? cp : { x: near.npc.x, y: near.npc.y };
    var targets = foesNear(centre.x, centre.y, spec.radius);
    if (!targets.length) targets = [near.npc];
    var groupBonus = targets.length >= 3 ? (targets.length - 2) * 5 : 0;
    var staffBonus = 0;
    try { if (CONTROLS.gear().weapon === 'staff') staffBonus = 6; } catch (e) {}
    var fled = 0;
    targets.forEach(function (n) {
      n.stunT = Math.max(n.stunT || 0, spec.stun);
      var dx = n.x - centre.x, dy = n.y - centre.y, d = Math.hypot(dx, dy) || 1;
      n.x += (dx / d) * spec.push; n.y += (dy / d) * spec.push;
      hurtNpc(n, spec.dmg + groupBonus + staffBonus + Math.floor(Math.random() * 5), centre.x, centre.y);
      if (!n.dead && spec.flee && n.kind !== 'savage' && n.hp < n.max * 0.55 &&
          Math.random() < spec.flee) { n.flee = true; fled++; }
    });
    powerCd[id] = spec.cd;
    var w = war(); if (w) w.powersUsed = (w.powersUsed || 0) + 1;
    buzz([50, 30, 90]);
    try {
      if (window.WORLD3D && WORLD3D.magicFx)
        WORLD3D.magicFx(id === 'thunder' ? 'rain' : id === 'nova' ? 'burn' : 'lake',
          Math.floor(centre.y) * TW + Math.floor(centre.x));
      if (window.WORLD3D && WORLD3D.huntFx)
        WORLD3D.huntFx(Math.floor(centre.x), Math.floor(centre.y), true,
          spec.glyph + ' ×' + targets.length, 'spear');
    } catch (e) {}
    msg(spec.glyph + ' ' + spec.name + ' strikes ' + targets.length +
      (targets.length === 1 ? ' foe' : ' foes together') +
      (groupBonus ? ' — pack bonus +' + groupBonus + ' damage' : '') +
      (spec.stun >= 3 ? ', rooted fast' : ', stunned and thrown back') +
      (fled ? '; ' + fled + ' break and run' : '') +
      '. Ready again in ' + spec.cd + 's.');
    save('power');
    return true;
  }
  function powersState() {
    var out = {};
    Object.keys(POWERS).forEach(function (id) { out[id] = Math.ceil(powerCd[id]); });
    return out;
  }
  function endRaid(won) {
    if (!raid) return;
    var w = war(), t = tribe();
    if (won) {
      w.raidsSurvived = (w.raidsSurvived || 0) + 1;
      var loot = 6 + raid.party * 2 + raid.waves * 4;
      if (t) t.stock += loot;
      msg('🏆 RAID BROKEN! All ' + raid.waves + ' waves of the ' + raid.tribeName + ' are driven off — +' + loot +
        ' 🍖 spoils. Raids survived: ' + w.raidsSurvived + '. Repair the palisade (🧱 Wall).');
      buzz([30, 50, 30, 50, 90]);
    }
    raid = null;
    spawnQueue = spawnQueue.filter(function (q) { return q.kind !== 'raider'; });
    nextRaidIn = 900 + Math.random() * 300; // v1.9: 15-20 quiet minutes — build roads meanwhile
    savageIn = Math.max(savageIn, 300);     // nothing piles on after a raid
    raidWarned = false;
    save('raid-end');
  }

  // ---------- AI (12 Hz logic, interpolated motion) ----------
  function npcTarget(n, cp, hp) {
    if (n.flee) return null;
    if (n.kind === 'defender') {
      var best = null, bd = 24;   // hold the ring: only sally when foes close on home
      npcs.forEach(function (o) {
        if (o.dead || !isFoe(o) || o.flee) return;
        if (dist2(o.x, o.y, hp.x, hp.y) > 26) return;
        var d = dist2(n.x, n.y, o.x, o.y);
        if (d < bd) { bd = d; best = o; }
      });
      if (best) return { x: best.x, y: best.y, npc: best, range: 1.7, archer: true };
      // hold a post on the home ring
      var a = n.phase;
      return { x: hp.x + Math.cos(a) * 8, y: hp.y + Math.sin(a) * 8, range: 1.2, post: true };
    }
    // hostile: nearest defender or chief, else the home hearth
    var bt = null, btd = 1e9;
    npcs.forEach(function (o) {
      if (o.dead || (o.kind !== 'defender' && o.kind !== 'helper')) return;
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
    Object.keys(powerCd).forEach(function (id) { if (powerCd[id] > 0) powerCd[id] -= dt; });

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
        if (chiefHomeD > 75) nextRaidIn = 35; // no raid while the chief is far away
        else if ((house().marketCells || []).length && Math.random() < 0.55) {
          // v1.9 market peace: the horns were a trade fair all along
          nextRaidIn = 900 + Math.random() * 300; raidWarned = false;
          msg('🏪 Horns on the wind — but they come to the market, not the palisade. Trade, not raid: the road pays better than plunder.');
          spawnVisitors();
        } else startRaid(false);
      }
    }
    // wilds bandits
    wildsCd -= dt;
    var bandits = npcs.filter(function (n) { return n.kind === 'bandit' && !n.dead; }).length;
    if (inWilds && wildsCd <= 0 && bandits === 0) {
      if (raid) wildsCd = 60; // v1.8: no bandits mid-raid
      else { spawnBandits(); wildsCd = 120 + Math.random() * 60; } // v1.9 wilds bite less often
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

    // normal neighbours visit; savages fall at random
    visitorIn -= dt;
    if (visitorIn <= 0) {
      visitorIn = 150 + Math.random() * 120; // v1.9 neighbours visit oftener — trade over raids
      if (!raid && chiefHomeD <= 80) spawnVisitors();
    }
    savageIn -= dt;
    if (savageIn <= 0) {
      if (raid) savageIn = 120; // v1.8: savages wait out the raid
      else { savageIn = 600 + Math.random() * 360; spawnSavages(); } // v1.9 savages rarer
    }
    // v1.8 trickle: one queued raider every 1.4s, no mesh-creation spike
    if (spawnQueue.length) {
      spawnCd -= dt;
      if (spawnCd <= 0) {
        spawnCd = 1.4;
        var q = spawnQueue.shift();
        spawnNpc(q.kind, q.name, q.x, q.y, q.col, q.trim, q.hp, q.dmg, q.speed);
      }
    }
    npcs.forEach(function (n) {
      if (n.dead) return;
      n.attackCd -= dt;
      if (n.stunT > 0) { n.stunT -= dt; n.vx = 0; n.vy = 0; return; } // v1.9 thunder/snare holds them
      if (n.kind === 'helper') { helperTick(n, dt, cp, hp); return; }
      if (n.kind === 'visitor') { visitorTick(n, dt, cp, hp); return; }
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
      // teammate archers: loose arrows from the palisade, melee only close
      if (n.kind === 'defender' && tgt.archer && tgt.npc && d > 3.2) {
        if (d <= 16) {
          n.vx = 0; n.vy = 0;
          n.heading = Math.atan2(tgt.x - n.x, tgt.y - n.y);
          if (n.attackCd <= 0) {
            n.attackCd = 1.6 + Math.random() * 0.6; n.thrust = 0.22;
            shootArrow(n, tgt.npc, 8 + Math.floor(Math.random() * 6));
          }
        } else setVel(n, tgt.x, tgt.y, n.speed);
        return;
      }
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
          n.attackCd = 1.05; n.thrust = 0.22;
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
          n.attackCd = 1.1; n.thrust = 0.22;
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

    // raid resolution: break a wave, the next horn sounds
    if (raid) {
      var alive = npcs.filter(function (n) {
        return n.kind === 'raider' && !n.dead && !n.flee; }).length;
      var fled = npcs.filter(function (n) {
        return n.kind === 'raider' && !n.dead && n.flee; }).length;
      var queued = spawnQueue.filter(function (q) { return q.kind === 'raider'; }).length;
      if (alive === 0 && queued === 0 && raid.wave < raid.waves) {
        // v1.8 breather: repair, breathe, then the next horn
        if (!raid.breatherSet) {
          raid.breatherSet = true; raid.breather = 32; raid.horned = false;
          msg('🌬️ Wave ' + raid.wave + ' broken! About 30 seconds before the next — repair the palisade, eat berries, muster.');
          buzz([30, 40, 30]);
        } else {
          raid.breather -= dt;
          if (raid.breather <= 8 && !raid.horned) {
            raid.horned = true; buzz([50, 60, 50]);
            msg('📯 Horns again — wave ' + (raid.wave + 1) + ' is coming over the country.');
          }
          if (raid.breather <= 0) {
            raid.wave++; raid.breatherSet = false; raid.breather = 0;
            var madeW = spawnWave(raid.other, raid.wave);
            raid.party = madeW;
            buzz([60, 60, 120]);
            msg('📯 WAVE ' + raid.wave + ' OF ' + raid.waves + ' — ' + madeW + ' more ' +
              raid.tribeName + ' raiders march in. Hold the ring!');
            muster(4, true);
          }
        }
      }
      else if (alive === 0 && queued === 0) endRaid(true);
      else if (alive <= Math.floor(raid.party / 3) && Math.random() < dt * 0.25) {
        npcs.forEach(function (n) { if (n.kind === 'raider') n.flee = true; });
        msg('📯 The raiders break and run for their own country!');
      }
      void fled;
    }
    // v1.9 pack hint: three together is what the powers are for
    var pack = foesNear(cp.x, cp.y, 12);
    if (pack.length >= 3 && performance.now() - powerHintAt > 30000 &&
        (powerCd.thunder <= 0 || powerCd.nova <= 0 || powerCd.snare <= 0)) {
      powerHintAt = performance.now();
      msg('🌩️ ' + pack.length + ' foes stand together — hold the small button, Fight wheel: Thunder/Nova/Snare hit the whole pack.');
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
      '#warPanel{position:fixed;left:50%;transform:translateX(-50%);bottom:150px;z-index:58;max-height:72dvh;overflow-y:auto;' +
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
    var hs = helpers(), hy = w.helperYield || {};
    panelEl.innerHTML = '<h3>⚔️ WAR COUNCIL</h3>' +
      '<div class="wsub">Chief ❤️ ' + Math.ceil(w.chiefHp) + '/' + w.chiefMax +
      ' · 🧱 ' + walls + ' palisade segments · 🛡️ ' + defs + ' militia · ⚔️ ' +
      (w.kills || 0) + ' foes felled · 🏆 ' + (w.raidsSurvived || 0) + ' raids survived<br>' +
      'Hold 🪵 ' + (h.wood || 0) + ' · 🫐 ' + (h.berries || 0) +
      '<br>🤝 ' + hs.length + ' villagers · duties 🫐 Berries ×' + dutyCounts().pick +
      ' · 🧱 Build ×' + dutyCounts().build + ' · 🛡️ Defend ×' + dutyCounts().guard +
      ' (' + assignTotal(assignState()) + '/4 assigned)' +
      ' · 🏹 ' + (w.arrowsShot || 0) + ' arrows loosed' +
      ((hy.wood || hy.berries || hy.stone) ? '<br>Helper haul: ' +
        [hy.wood ? '+' + hy.wood + ' 🪵' : '', hy.berries ? '+' + hy.berries + ' 🫐' : '',
         hy.stone ? '+' + hy.stone + ' 🪨' : '', hy.walls ? hy.walls + ' 🧱 raised' : '',
         hy.repairs ? hy.repairs + ' repairs' : '', hy.houses ? hy.houses + ' 🏠 raised' : ''].filter(Boolean).join(' · ') : '') +
      '<br>🛤️ ' + (h.roads || []).length + ' roads · 🌾 ' + (h.farmCells || []).length +
      ' farms · 🏪 ' + (h.marketCells || []).length + ' markets — roads, then farms, then markets.' +
      (raid ? '<br>⚔️ RAID IN PROGRESS — the ' + raid.tribeName + ' are at the ring!' :
        '<br>📯 Next raid horns in about ' + Math.max(0, Math.round(nextRaidIn)) + 's (only near home; a market may turn it to trade).') +
      '</div><div class="wgrid">' +
      '<button id="wpWall">🧱 Build wall<small>' + wallCost() + ' 🪵 · segment near you / repair wounded</small></button>' +
      '<button id="wpRing">🧱 Ring the home<small>up to 10 segments · ' + wallCost() + ' 🪵 each</small></button>' +
      '<button id="wpMuster">🛡️ Muster militia<small>kin hold the palisade (max ' +
      (h.starterTribe === 'spear-moot' ? 7 : 5) + ')</small></button>' +
      '<button id="wpRaid">📯 Provoke a raid<small>call the neighbours on now</small></button>' +
      '</div><div class="wsub" style="margin:10px 0 4px">🌩️ <b>GROUP POWERS</b> — hit whole packs of three (bonus when 3+ stand together), also on the Fight wheel.</div>' +
      '<div class="wgrid">' +
      '<button id="wpThunder">🌩️ Thunderclap<small>' + (powerCd.thunder > 0 ? 'ready in ' + Math.ceil(powerCd.thunder) + 's' : 'pack damage + stun + throw') + '</small></button>' +
      '<button id="wpNova">🔥 Fire Nova<small>' + (powerCd.nova > 0 ? 'ready in ' + Math.ceil(powerCd.nova) + 's' : 'close ring, breaks their nerve') + '</small></button>' +
      '<button id="wpSnare">🌿 Root Snare<small>' + (powerCd.snare > 0 ? 'ready in ' + Math.ceil(powerCd.snare) + 's' : 'roots the pack fast 3s') + '</small></button>' +
      '<button id="wpMarket">🏪 Build market<small>Build wheel · needs road + farm near</small></button>' +
      '</div><div class="wsub" style="margin:10px 0 4px">🤝 <b>VILLAGER DUTIES</b> — assign 0–3 per duty, 4 villagers in all. Berry kin pick the understory and haul home; builders repair &amp; raise palisade and houses; defenders hold the keep ring with bows. Duties persist.</div>' +
      DUTIES.map(function (d) {
        var c = assignState()[d];
        return '<div style="display:flex;align-items:center;gap:8px;margin:6px 0">' +
          '<button id="wpDutyMinus-' + d + '" style="min-height:44px;width:52px;font-size:20px">−</button>' +
          '<div style="flex:1;text-align:center;font-weight:700">' + DUTY_LABEL[d] + ' ×' + c + '</div>' +
          '<button id="wpDutyPlus-' + d + '" style="min-height:44px;width:52px;font-size:20px">+</button></div>';
      }).join('') +
      '<div class="wgrid" style="margin-top:8px">' +
      '<button id="wpHelpFollow">🤝 All: follow<small>unassign duties; kin shadow the chief</small></button>' +
      '<button id="wpHelpChop">🪓 All: chop<small>+2 🪵 each cycle near you</small></button>' +
      '<button id="wpHelpMine">⛏️ All: mine<small>stone &amp; flint from deposits</small></button>' +
      '<button id="wpHelpHunt">🏹 All: hunt<small>archers at your shoulder</small></button>' +
      '<button id="wpScarce">🔎 Find scarce<small>iron seams, rich groves, old-growth — double yield</small></button>' +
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
    on('wpScarce', function () { findScarce(); });
    on('wpThunder', function () { power('thunder'); });
    on('wpNova', function () { power('nova'); });
    on('wpSnare', function () { power('snare'); });
    on('wpMarket', function () {
      panelEl.style.display = 'none';
      if (window.ACTION_WHEEL) { ACTION_WHEEL.select2('market'); ACTION_WHEEL.open2('build'); }
      msg('🏪 Build wheel open — Market stands where a road meets a farm.');
    });
    [['wpHelpFollow', 'follow'], ['wpHelpChop', 'chop'],
     ['wpHelpMine', 'mine'], ['wpHelpHunt', 'hunt']].forEach(function (pair) {
      on(pair[0], function () { commandHelpers(pair[1]); });
    });
    DUTIES.forEach(function (d) {
      on('wpDutyPlus-' + d, function () { assignDuty(d, 1); });
      on('wpDutyMinus-' + d, function () { assignDuty(d, -1); });
    });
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
    var foes = npcs.filter(function (n) { return !n.dead && isFoe(n) && !n.flee; }).length;
    document.getElementById('warFoes').textContent = foes ? '· ⚔️ ' + foes : '';
    if (raid) {
      bannerEl.style.display = 'block';
      bannerEl.textContent = raid.breather > 0
        ? '🌬️ Wave ' + raid.wave + '/' + raid.waves + ' broken — next wave in ' +
          Math.ceil(raid.breather) + 's · repair the palisade'
        : '⚔️ RAID WAVE ' + raid.wave + '/' + raid.waves + ' — the ' + raid.tribeName + ' attack · ' +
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
    if (key !== builtKey) { builtKey = key; rebuildWalls(); restoredAssign = false; }
    if (!restoredAssign) { // villager duties persist across loads
      restoredAssign = true;
      if (assignTotal(assignState()) > 0) applyAssignments(true);
      else if (war().helperJob && war().helperJob !== 'follow') {
        spawnHelpers(3);
        helpers().forEach(function (n, i) { setJob(n, war().helperJob); n.slot = i; });
      }
    }
    var dt = Math.min(0.09, Math.max(0, (now - lastT) / 1000));  // cap: no lurch, no slow-mo under lag
    lastT = now;
    if (dt <= 0) return;
    var mapOpen = !window.SELECTOR || SELECTOR.tab() === 'map';
    if (mapOpen && !document.hidden) {
      logicAcc += dt;
      var step = 1 / 12, guard = 0;
      while (logicAcc >= step && guard++ < 2) { logicTick(step); logicAcc -= step; } // v1.8 shed sooner, no lag spiral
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
        n.arm.rotation.x = -Math.sin(Math.max(0, n.thrust) / 0.22 * Math.PI) * 0.85;
      } else n.arm.rotation.x *= 0.8;
    }
    for (var j = popAnims.length - 1; j >= 0; j--) {
      var pa = popAnims[j]; pa.t += dt;
      var s = Math.min(1, pa.t / 0.38);
      pa.grp.scale.set(1, 0.05 + 0.95 * (1 - Math.pow(1 - s, 3)), 1);
      if (s >= 1) popAnims.splice(j, 1);
    }
    // v1.8: pennants flutter at 8 Hz, not every frame (was Object.keys/frame)
    penAcc += dt;
    if (penAcc > 0.12) {
      penAcc = 0;
      Object.keys(wallMeshes).forEach(function (c) {
        var pen = wallMeshes[c].userData.pennant;
        if (pen) pen.rotation.y = 0.4 + Math.sin(t * 3.1 + (+c % 17)) * 0.35;
      });
    }
    updateArrows(dt);
    hudAcc += dt;
    if (hudAcc > 0.25) { hudAcc = 0; updateHud(false); }
  }

  // ---------- wire into controls / wheel ----------
  function boot() {
    if (!window.CONTROLS || !window.WORLD3D) { setTimeout(boot, 300); return; }
    buildHud();
    CONTROLS.fight = fight;
    CONTROLS.power = power;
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
      fight: fight, power: power, powers: powersState,
      buildWall: buildWall, ringHome: ringHome, muster: muster,
      provokeRaid: function () { return startRaid(true); },
      spawnBandits: spawnBandits,
      helpers: commandHelpers,
      assign: assignDuty, setAssign: setAssign,
      assignState: assignState, dutyCounts: dutyCounts,
      spawnHelpers: spawnHelpers,
      findScarce: findScarce,
      spawnVisitors: spawnVisitors,
      spawnSavages: spawnSavages,
      state: function () {
        var w = war(), cp = chiefPos(), hp = homePos();
        return { chiefHp: w ? Math.ceil(w.chiefHp) : null,
          walls: w ? Object.keys(w.walls).length : 0,
          kills: w ? w.kills : 0, raidsSurvived: w ? w.raidsSurvived : 0,
          raid: raid ? raid.tribeName : null, wave: raid ? raid.wave : 0, waves: raid ? raid.waves : 0,
          nextRaidIn: Math.round(nextRaidIn), breather: raid ? Math.round(raid.breather || 0) : 0,
          queued: spawnQueue.length, scarce: Object.keys(house().scarce || {}).length,
          homeDist: cp && hp ? Math.round(dist2(cp.x, cp.y, hp.x, hp.y)) : null,
          arrows: arrows.length, arrowsShot: w.arrowsShot || 0,
          helperYield: w.helperYield || {},
          assign: assignState(), dutyCounts: dutyCounts(),
          powers: powersState(), powersUsed: w.powersUsed || 0,
          foesNear: (cp ? foesNear(cp.x, cp.y, 12).length : 0),
          markets: (house().marketCells || []).length,
          farms: (house().farmCells || []).length,
          roads: (house().roads || []).length,
          helpers: helpers().map(function (n) {
            return { name: n.name, job: n.job, hp: Math.ceil(n.hp),
              carry: n.carry ? n.carry.amt : 0,
              x: Math.round(n.x), y: Math.round(n.y),
              targetCell: n.targetCell, workT: Math.round(n.workT * 10) / 10 }; }),
          npcs: npcs.filter(function (n) { return !n.dead; }).map(function (n) {
            return { kind: n.kind, name: n.name, hp: Math.ceil(n.hp), job: n.job,
              x: Math.round(n.x), y: Math.round(n.y), flee: n.flee }; }) };
      }
    };
    requestAnimationFrame(frame);
    setTimeout(function () {
      if (ready()) msg('🛤️ Less about raids now: lay roads, farm beside them, raise markets where they meet. 🌩️ Thunder/Nova/Snare on the Fight wheel answer packs of three. War council: tap the ❤️ bar.');
    }, 2600);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
