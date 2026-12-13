// TRIBES OF EALDFORN — GLYPH MATRIX & MAGE POWERS (additive, v0.10.0-glyph1)
// The 22 Phoenician glyphs as mage operators. Build a 3-glyph codon
// (stance · method · seal), cast it at the selected cell (or your
// chieftain), spend mana. Mana returns as seasons turn. Explore panel:
// fogged minimap, survey, scry and door-walk. State rides HOUSE.glyphMage
// so it saves with the country. Nothing here rewrites the sim: every
// effect is a small, legible nudge to layers/stock/wood/knowledge/fog.
(function () {
  'use strict';
  // glyph, name, pictograph, power, cost, blurb
  var GLYPHS = [
    ['\u{10900}','Aleph','ox · origin','Spark of Origin',3,'stores +3, omen rises round the mark'],
    ['\u{10901}','Beth','house','Hearth Ward',3,'earth firms, stores +2'],
    ['\u{10902}','Gimel','camel · carry','Long Carry',2,'march +16, wood +2'],
    ['\u{10903}','Dalet','door','Door-Walk',6,'step through to the selected explored land'],
    ['\u{10904}','He','window · show','Reveal',3,'fog lifts in a wide ring'],
    ['\u{10905}','Waw','hook · join','Bind',3,'knowledge +1, omen joins the mark'],
    ['\u{10906}','Zayin','weapon · cut','Fell',2,'wood +4 from the standing trees'],
    ['\u{10907}','Het','wall','Wall',3,'earth wall ring, fire beaten down'],
    ['\u{10908}','Tet','wheel · iterate','Turn the Wheel',2,'knowledge +1, mana +2 back'],
    ['\u{10909}','Yod','hand · make','Raise Hut',5,'a hut rises on empty selected land'],
    ['\u{1090A}','Kaph','palm · hold','Hold Stores',3,'stores +4'],
    ['\u{1090B}','Lamed','goad · learn','Teach',3,'knowledge +2'],
    ['\u{1090C}','Mem','water','Rain',4,'water rises, fire drowned, wide ring'],
    ['\u{1090D}','Nun','fish · dive','Fish the Deep',3,'stores +3 where water is near'],
    ['\u{1090E}','Samekh','support','Uphold',4,'your people +2 souls'],
    ['\u{1090F}','Ayin','eye · verify','Scry',4,'fog lifts far; survey names what is near'],
    ['\u{10910}','Pe','mouth · speak','Proclaim',3,'chief prestige +1, knowledge +1'],
    ['\u{10911}','Tsade','hunt','The Hunt',4,'stores +5 from the herds'],
    ['\u{10912}','Qoph','needle · precision','Pinpoint',2,'eye jumps to the nearest herd or camp'],
    ['\u{10913}','Resh','head · plan','Plan',2,'march +8, knowledge +1'],
    ['\u{10914}','Shin','fire · reframe','Kindle',4,'fire takes the ring — use with care'],
    ['\u{10915}','Taw','mark · exact','Mark & Ward',3,'omen ward ring, ground remembered']
  ];
  var PRESETS = [
    ['Standing','\u{10900}\u{1090F}\u{10915}'],['Researcher','\u{10911}\u{1090E}\u{10915}'],
    ['Builder','\u{10913}\u{10901}\u{10909}'],['Explorer','\u{1090C}\u{10914}\u{10915}'],
    ['Auditor','\u{10906}\u{1090F}\u{10915}'],['Archivist','\u{10902}\u{1090A}\u{10915}']
  ];
  var byGlyph = {}; GLYPHS.forEach(function (g) { byGlyph[g[0]] = g; });
  function G() { return (typeof HOUSE !== 'undefined' && HOUSE) ? HOUSE : null; }
  function S() { return (typeof st !== 'undefined' && st) ? st : null; }
  function tribe() { try { return (typeof myTribe === 'function') ? myTribe() : null; } catch (e) { return null; } }
  function state() {
    var h = G(); if (!h) return null;
    if (!h.glyphMage) h.glyphMage = { mana: 20, lastTick: S() ? S().tick : 0, codon: PRESETS[0][1], casts: 0, log: [] };
    var m = h.glyphMage, s = S();
    if (s && s.tick > m.lastTick) { m.mana = Math.min(30, m.mana + (s.tick - m.lastTick)); m.lastTick = s.tick; }
    return m;
  }
  function targetCell() {
    var h = G();
    if (typeof SEL !== 'undefined' && SEL && SEL.cell >= 0) return SEL.cell;
    return h && h.avatarCell >= 0 ? h.avatarCell : -1;
  }
  function ring(cell, r, fn) {
    var s = S(); if (!s || cell < 0) return;
    var cx = cell % TW, cy = (cell / TW) | 0;
    for (var y = Math.max(0, cy - r); y <= Math.min(TH - 1, cy + r); y++)
      for (var x = Math.max(0, cx - r); x <= Math.min(TW - 1, cx + r); x++)
        if (Math.hypot(x - cx, y - cy) <= r) fn(y * TW + x);
  }
  function layer(i, cell, r, v) { // layers: 0 water 1 earth 2 fire 3 air 4 omen, ternary
    var s = S(); if (!s || !s.layers[i]) return;
    ring(cell, r, function (c) { s.layers[i][c] = Math.max(-1, Math.min(1, v)); });
  }
  function reveal(cell, r) {
    if (window.COURT && COURT.revealAround) COURT.revealAround(cell, r);
    else { var h = G(); if (h) { h.explored = h.explored || {}; ring(cell, r, function (c) { h.explored[c] = 1; }); } }
  }
  function nearest(cell, list, getCell) {
    var s = S(), best = null, bd = 1e9, cx = cell % TW, cy = (cell / TW) | 0;
    (list || []).forEach(function (o) { var c = getCell(o); if (c == null || c < 0) return;
      var d = Math.hypot((c % TW) - cx, ((c / TW) | 0) - cy); if (d < bd) { bd = d; best = { o: o, cell: c, d: Math.round(d) }; } });
    return best;
  }
  function survey(cell) {
    var s = S(), h = G(); if (!s || cell < 0) return 'No ground chosen.';
    var explored = h && h.explored ? Object.keys(h.explored).length : 0;
    var pct = Math.round(100 * explored / (TW * TH));
    var herd = nearest(cell, s.herds.filter(function (x) { return x.alive; }), function (x) { return x.cell; });
    var camp = nearest(cell, s.tribes.filter(function (x) { return x.alive && (!h || x.id !== h.tribeId); }),
      function (x) { return x.cells && x.cells.length ? x.cells[0] : -1; });
    return 'Explored ' + pct + '% of the country · mark (' + (cell % TW) + ',' + ((cell / TW) | 0) + ')' +
      (s.geo[cell] === 0 ? ' · open sea' : ' · land, height ' + s.elev[cell]) +
      (herd ? ' · nearest herd ' + herd.d + ' cells' : '') +
      (camp ? ' · nearest camp ' + (camp.o.name || '') + ' ' + camp.d + ' cells' : '');
  }
  function applyGlyph(g, cell, wide) {
    var s = S(), h = G(), t = tribe(), r = wide ? 3 : 2, name = g[1];
    function stock(n) { if (t) t.stock = Math.max(0, t.stock + n); }
    function know(n) { if (t) { t.knowledge = (t.knowledge || 0) + n; t.earned = (t.earned || 0) + n; } }
    switch (name) {
      case 'Aleph': stock(3); layer(4, cell, r, 1); break;
      case 'Beth': stock(2); layer(1, cell, r, 1); break;
      case 'Gimel': h.moveLeft = (h.moveLeft || 0) + 16; h.wood = (h.wood || 0) + 2; break;
      case 'Dalet':
        if (s.geo[cell] !== 1) return 'The door opens on sea — choose land.';
        if (!h.explored || !h.explored[cell]) return 'The door needs remembered ground — scry it first.';
        h.avatarCell = cell; reveal(cell, 6);
        if (typeof camG !== 'undefined') { camG.cx = cell % TW; camG.cy = (cell / TW) | 0; }
        break;
      case 'He': reveal(cell, 18); break;
      case 'Waw': know(1); layer(4, cell, r, 1); break;
      case 'Zayin': h.wood = (h.wood || 0) + 4; layer(1, cell, 1, 0); break;
      case 'Het': layer(1, cell, r, 1); layer(2, cell, r, -1); break;
      case 'Tet': know(1); state().mana = Math.min(30, state().mana + 2); break;
      case 'Yod':
        if (s.geo[cell] !== 1 || s.work[cell] !== 0) return 'No empty land at the mark for a hut.';
        s.work[cell] = 1; if (s.workCond) s.workCond[cell] = 2; break;
      case 'Kaph': stock(4); break;
      case 'Lamed': know(2); break;
      case 'Mem': layer(0, cell, r + 1, 1); layer(2, cell, r + 1, -1); break;
      case 'Nun': stock(s.distW && s.distW[cell] <= 3 ? 3 : 1); reveal(cell, 8); break;
      case 'Samekh': if (t) t.pop += 2; break;
      case 'Ayin': reveal(cell, 28); break;
      case 'Pe': know(1); try { var c = chiefPerson(); if (c) c.prestige = Math.min(30, (c.prestige || 0) + 1); } catch (e) {} break;
      case 'Tsade': stock(5); break;
      case 'Qoph': {
        var herd = nearest(cell, s.herds.filter(function (x) { return x.alive; }), function (x) { return x.cell; });
        if (!herd) return 'No herd answers the needle.';
        if (typeof camG !== 'undefined') { camG.cx = herd.cell % TW; camG.cy = (herd.cell / TW) | 0; }
        if (typeof selectCell === 'function') selectCell(herd.cell);
        reveal(herd.cell, 5); break; }
      case 'Resh': h.moveLeft = (h.moveLeft || 0) + 8; know(1); break;
      case 'Shin': layer(2, cell, r, 1); break;
      case 'Taw': layer(4, cell, r + 1, 1); reveal(cell, 6); break;
    }
    return null;
  }
  function cast() {
    var m = state(), cell = targetCell(), msgEl = document.getElementById('gmMsg');
    function say(x) { if (msgEl) msgEl.textContent = x; if (typeof verbMsg === 'function') verbMsg(x); }
    if (!m || !S()) return say('Found the country first — then the glyphs answer.');
    if (cell < 0) return say('Tap land to choose the mark, then cast.');
    var glyphs = Array.from(m.codon).map(function (ch) { return byGlyph[ch]; }).filter(Boolean);
    if (glyphs.length !== 3) return say('A codon is three glyphs: stance · method · seal.');
    var cost = glyphs.reduce(function (a, g) { return a + g[4]; }, 0);
    var wide = glyphs[2][1] === 'Taw'; if (wide) cost = Math.max(1, cost - 1); // Taw seal: exact, cheaper, wider
    if (m.mana < cost) return say('Mana ' + m.mana + ' / ' + cost + ' — let a season turn.');
    // Dry-check the two powers that can refuse, before spending mana.
    for (var i = 0; i < glyphs.length; i++) {
      if (glyphs[i][1] === 'Dalet' && (S().geo[cell] !== 1 || !G().explored || !G().explored[cell]))
        return say('Door-Walk needs selected, remembered land.');
      if (glyphs[i][1] === 'Yod' && (S().geo[cell] !== 1 || S().work[cell] !== 0))
        return say('Raise Hut needs empty selected land.');
    }
    m.mana -= cost; m.casts++;
    var notes = [];
    glyphs.forEach(function (g) { var e = applyGlyph(g, cell, wide); if (e) notes.push(e); });
    var text = '🧙 ' + m.codon + ' cast — ' + glyphs.map(function (g) { return g[3]; }).join(' · ') +
      ' (−' + cost + ' mana). ' + survey(cell) + (notes.length ? ' ' + notes.join(' ') : '');
    m.log.unshift(text); if (m.log.length > 12) m.log.length = 12;
    try { if (typeof chron === 'function') chron('glyph', text); } catch (e) {}
    try { if (typeof refresh === 'function') refresh(); } catch (e) {}
    try { if (typeof saveWorld === 'function') saveWorld(); } catch (e) {}
    say(text); render();
  }
  // ---------- UI ----------
  var css = document.createElement('style');
  css.textContent =
    '#gmBtn{display:none!important}' + /* v1.4: Magic lives in the bottom menu */
    'background:rgba(42,32,14,.94);border:1px solid #e8c96a;color:#f2ead8;font-size:16px}' +
    '#gmPanel{position:fixed;inset:auto 0 64px 0;z-index:58;max-height:78dvh;overflow:auto;display:none;border-radius:20px 20px 0 0;' +
    'background:rgba(18,14,8,.97);border-top:2px solid #e8c96a;color:#f2ead8;padding:12px}' +
    '#gmPanel.open{display:block} #gmPanel h3{margin:2px 0 8px}' +
    '.gmCodon{font-size:34px;letter-spacing:8px;text-align:center;padding:6px;border:1px dashed #e8c96a;border-radius:12px}' +
    '.gmGrid{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:10px 0}' +
    '.gmGrid button,.gmRow button{padding:9px 4px;border-radius:10px;background:#2a200e;color:#f2ead8;border:1px solid #8a6d2f;font-size:15px}' +
    '.gmGrid button small{display:block;font-size:10px;color:#cbb26a}' +
    '.gmRow{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.gmRow button{flex:1}' +
    '#gmCast{background:#e8c96a;color:#1a1408;font-weight:700;font-size:17px}' +
    '#gmMap{width:100%;border:1px solid #8a6d2f;border-radius:10px;image-rendering:pixelated}' +
    '#gmMsg{font-size:14px;line-height:1.45;margin:8px 0;color:#ffe9a8}';
  document.head.appendChild(css);
  var btn = document.createElement('button'); btn.id = 'gmBtn'; btn.textContent = '🧙 Mage';
  var panel = document.createElement('section'); panel.id = 'gmPanel';
  panel.innerHTML = '<h3>𐤀 GLYPH MATRIX — mage powers</h3>' +
    '<div class="gmCodon" id="gmCodon"></div><div id="gmRead" style="text-align:center;font-size:13px;color:#cbb26a"></div>' +
    '<div class="gmRow" id="gmPresets"></div><div class="gmGrid" id="gmGrid"></div>' +
    '<div class="gmRow"><button id="gmCast">Cast codon</button><button id="gmClear">Clear</button>' +
    '<button id="gmClose">Close</button></div><div id="gmMsg"></div>' +
    '<h3>🗺 Explore — the country, fogged</h3><canvas id="gmMap" width="288" height="216"></canvas>' +
    '<div id="gmSurvey" style="font-size:13px;margin:6px 0"></div>' +
    '<div style="font-size:12px;color:#cbb26a">Tap the map to look there and set the mark. ' +
    'Ayin/He lift fog · Dalet door-walks to remembered land · Taw seal widens and cheapens a cast. ' +
    'Mana returns as seasons turn.</div>';
  document.body.appendChild(btn); document.body.appendChild(panel);
  var grid = panel.querySelector('#gmGrid'), presets = panel.querySelector('#gmPresets');
  GLYPHS.forEach(function (g) {
    var b = document.createElement('button');
    b.innerHTML = g[0] + '<small>' + g[1] + ' · ' + g[4] + '</small>';
    b.title = g[2] + ' — ' + g[3] + ': ' + g[5];
    b.addEventListener('click', function () {
      var m = state(); if (!m) return;
      var cur = Array.from(m.codon); if (cur.length >= 3) cur = [];
      cur.push(g[0]); m.codon = cur.join(''); render();
      document.getElementById('gmMsg').textContent = g[0] + ' ' + g[1] + ' (' + g[2] + ') — ' + g[3] + ': ' + g[5] + ' · cost ' + g[4];
    });
    grid.appendChild(b);
  });
  PRESETS.forEach(function (p) {
    var b = document.createElement('button'); b.textContent = p[1] + ' ' + p[0];
    b.addEventListener('click', function () { var m = state(); if (m) { m.codon = p[1]; render(); } });
    presets.appendChild(b);
  });
  function drawMap() {
    var cv = document.getElementById('gmMap'), s = S(), h = G(); if (!cv || !s) return;
    var ctx = cv.getContext('2d'), sx = cv.width / TW, sy = cv.height / TH;
    for (var y = 0; y < TH; y++) for (var x = 0; x < TW; x++) {
      var c = y * TW + x, known = h && h.explored && h.explored[c];
      ctx.fillStyle = !known ? '#14100a' : s.geo[c] === 0 ? '#1d3a5f' :
        s.elev[c] >= 2 ? '#8a7a5a' : (s.owner && s.owner[c]) ? '#5a6e2f' : '#3f5a34';
      ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
    }
    function dot(cell, col, r) { if (cell < 0) return; ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc((cell % TW) * sx, ((cell / TW) | 0) * sy, r, 0, 7); ctx.fill(); }
    s.tribes.forEach(function (t) { if (t.alive && t.cells && t.cells.length) dot(t.cells[0], '#d8d2c0', 2); });
    dot(targetCell(), '#ffffff', 3); if (h) dot(h.avatarCell, '#e8c96a', 4);
    document.getElementById('gmSurvey').textContent = survey(targetCell());
  }
  function render() {
    var m = state();
    document.getElementById('gmCodon').textContent = m ? (m.codon || '· · ·') : 'found the country first';
    var glyphs = m ? Array.from(m.codon).map(function (ch) { return byGlyph[ch]; }).filter(Boolean) : [];
    var cost = glyphs.reduce(function (a, g) { return a + g[4]; }, 0);
    if (glyphs.length === 3 && glyphs[2][1] === 'Taw') cost = Math.max(1, cost - 1);
    document.getElementById('gmRead').textContent = glyphs.length ?
      glyphs.map(function (g) { return g[1] + ' ' + g[3]; }).join(' · ') +
      ' — cost ' + cost + ' · mana ' + (m ? m.mana : 0) + '/30 · casts ' + (m ? m.casts : 0) : '';
    drawMap();
  }
  btn.addEventListener('click', function () { panel.classList.toggle('open'); render(); });
  document.getElementById('gmClose').addEventListener('click', function () { panel.classList.remove('open'); });
  document.getElementById('gmClear').addEventListener('click', function () { var m = state(); if (m) m.codon = ''; render(); });
  document.getElementById('gmCast').addEventListener('click', cast);
  document.getElementById('gmMap').addEventListener('click', function (e) {
    var r = e.target.getBoundingClientRect();
    var x = Math.floor((e.clientX - r.left) / r.width * TW), y = Math.floor((e.clientY - r.top) / r.height * TH);
    var cell = y * TW + x;
    if (typeof camG !== 'undefined') { camG.cx = x; camG.cy = y; }
    if (typeof selectCell === 'function') selectCell(cell);
    render();
  });
  setInterval(function () { if (panel.classList.contains('open')) render(); }, 2500);
  window.GLYPH_MAGE = { glyphs: GLYPHS, presets: PRESETS, cast: cast, state: state, survey: survey, render: render,
    toggle: function () { panel.classList.toggle('open'); render(); return panel.classList.contains('open'); },
    open: function () { panel.classList.add('open'); render(); },
    close: function () { panel.classList.remove('open'); },
    isOpen: function () { return panel.classList.contains('open'); } };
})();
