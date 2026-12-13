// TRIBES OF EALDFORN — v1.0.0 WORLD (additive)
// New maps (curated seed countries), named characters standing in the
// country, discoverable landmarks, and longer turns (6:00 seasons).
// State rides HOUSE.v1 so it saves with the country. The sim is
// untouched: gifts are small legible nudges to stock/wood/knowledge/
// mana/fog, exactly like the glyph mage.
(function () {
  'use strict';
  var SEASON_SECONDS_V1 = 360; // longer turns: 6:00 a season (was 3:00)

  // ---- new maps: each seed deals a genuinely different country ----
  var MAPS = [
    { id: 'bay',    name: 'Ealdforn Bay',   seed: 1201, blurb: 'the home water — bays, camps and the first hare' },
    { id: 'ash',    name: 'Ashwood Vale',   seed: 3407, blurb: 'deep forest country, wood for the taking' },
    { id: 'steppe', name: 'Mammoth Steppe', seed: 777,  blurb: 'open grass, great herds, wolves at the edge' },
    { id: 'river',  name: 'River Kingdoms', seed: 2026, blurb: 'rivers carve the land; every ford is a throne' },
    { id: 'ember',  name: 'Ember Coast',    seed: 4513, blurb: 'ridges and fire-ground above a hard sea' },
    { id: 'fen',    name: 'Glass Fen',      seed: 90210, blurb: 'still waters and hidden springs — v1.8 bigger country' },
    { id: 'iron',   name: 'Iron Highlands', seed: 31415, blurb: 'high rock, deep deposits, staff shrines on the ridges' },
    { id: 'sunken', name: 'Sunken Coast',   seed: 27182, blurb: 'drowned roads and old hoards under the turf' }
  ];

  // ---- characters: named folk standing in the country ----
  // gift: applied once per season when you walk up and talk.
  var CHARS = [
    { id: 'mategwas', glyph: '🐰', name: 'Mategwas, First Hare', role: 'mage-teacher', near: 'camp',
      line: 'The hare watches your hands. “Chop. Cast. The country does the rest.”',
      giftText: 'Mategwas teaches a glyph-turn: mana refills.', gift: 'mana' },
    { id: 'wren', glyph: '🪶', name: 'Wren the Scout', role: 'scout', near: 'ridge',
      line: 'Wren has walked every ridge. “I will show you what the fog is hiding.”',
      giftText: 'Wren charts the country round you: fog lifts wide.', gift: 'reveal' },
    { id: 'bram', glyph: '⚒️', name: 'Old Bram the Smith', role: 'smith', near: 'forest',
      line: 'Bram hefts your weapon and grunts approval. “Good edge. Take timber, make it better.”',
      giftText: 'Bram gives seasoned timber: +6 wood.', gift: 'wood' },
    { id: 'sella', glyph: '🔮', name: 'Sella the Seer', role: 'seer', near: 'water',
      line: 'Sella reads the water, not your palm. “The season turns kindly for those who ask.”',
      giftText: 'Sella speaks an omen: +2 knowledge.', gift: 'knowledge' },
    { id: 'tam', glyph: '🎣', name: 'Tam the Fisher', role: 'fisher', near: 'water',
      line: 'Tam never goes hungry and neither do his guests.',
      giftText: 'Tam shares the catch: +6 stock.', gift: 'stock' },
    { id: 'yara', glyph: '🐺', name: 'Yara Wolf-Friend', role: 'wolf-friend', near: 'herd',
      line: 'Yara walks with the pack at heel. “They respect a chief who feeds people.”',
      giftText: 'Yara brings down game with the pack: +5 stock, wolves keep their distance this season.', gift: 'wolf' }
  ];

  // ---- landmarks: places to find, delve and remember ----
  var LANDMARKS = [
    { id: 'stones', glyph: '🪨', name: 'The Standing Stones', near: 'ridge',
      line: 'Old stones, older than any tribe. The omen is strong here.', loot: 'knowledge' },
    { id: 'ford', glyph: '🌊', name: 'The Old Ford', near: 'water',
      line: 'A crossing worn smooth by ten thousand feet.', loot: 'stock' },
    { id: 'graveyard', glyph: '🦣', name: 'Mammoth Graveyard', near: 'herd',
      line: 'Bones like fallen towers. Ivory for the taking.', loot: 'wood' },
    { id: 'barrow', glyph: '⚰️', name: 'The Sunken Barrow', near: 'forest',
      line: 'A door in the earth. Delve it — but the dark takes time.', loot: 'delve' },
    { id: 'spring', glyph: '♨️', name: 'Ember Spring', near: 'ridge',
      line: 'Water that steams in winter. The mage drinks deep here.', loot: 'mana' },
    { id: 'den', glyph: '🐾', name: 'The Wolf Den', near: 'forest',
      line: 'Eyes in the treeline. Tread as a guest.', loot: 'stock' }
  ];

  function G() { return (typeof HOUSE !== 'undefined' && HOUSE) ? HOUSE : null; }
  function S() { return (typeof st !== 'undefined' && st) ? st : null; }
  function tribe() { try { return (typeof myTribe === 'function') ? myTribe() : null; } catch (e) { return null; } }
  function seasonIdx() { var s = S(); return s ? Math.floor(s.tick / 48) : 0; }
  function dist(a, b) {
    if (a < 0 || b < 0) return 1e9;
    return Math.hypot((a % TW) - (b % TW), ((a / TW) | 0) - ((b / TW) | 0));
  }
  // Deterministic placement: same seed deals the same folk and places.
  function placeNear(kind, salt, taken) {
    var s = S(); if (!s) return -1;
    var seed = (s.seed || 1) >>> 0, n = TW * TH, best = -1, bestScore = -1e9;
    for (var k = 0; k < 400; k++) {
      var h = (seed ^ Math.imul(salt + 1, 2654435761) ^ Math.imul(k + 1, 40503)) >>> 0;
      h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
      var c = h % n;
      if (s.geo[c] !== 1) continue;
      var score = (h % 100) / 100;
      if (kind === 'water' && s.distW && s.distW[c] <= 3) score += 3;
      if (kind === 'ridge' && s.elev[c] >= 2) score += 3;
      if (kind === 'forest' && s.layers && s.layers[1][c] >= 1) score += 2;
      if (kind === 'camp' && s.tribes && s.tribes[0] && s.tribes[0].cells && s.tribes[0].cells.length)
        score += Math.max(0, 3 - dist(c, s.tribes[0].cells[0]) / 30);
      if (kind === 'herd' && s.herds) {
        var hd = 1e9;
        s.herds.forEach(function (x) { if (x.alive) hd = Math.min(hd, dist(c, x.cell)); });
        score += Math.max(0, 3 - hd / 30);
      }
      taken.forEach(function (t) { if (dist(c, t) < 18) score -= 4; });
      var hse = G();
      if (hse && hse.avatarCell >= 0 && dist(c, hse.avatarCell) < 6) score -= 4; // not on your doorstep
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }
  function state() {
    var h = G(), s = S(); if (!h || !s) return null;
    if (!h.v1 || h.v1.seed !== s.seed) {
      var taken = [], chars = {}, marks = {};
      CHARS.forEach(function (c, i) {
        var cell = placeNear(c.near, 100 + i, taken); taken.push(cell);
        chars[c.id] = { cell: cell, rel: 0, lastSeason: -1 };
      });
      LANDMARKS.forEach(function (l, i) {
        var cell = placeNear(l.near, 300 + i, taken); taken.push(cell);
        marks[l.id] = { cell: cell, found: false, lastSeason: -1 };
      });
      h.v1 = { seed: s.seed, chars: chars, marks: marks, clockSeason: -1, met: 0 };
    }
    return h.v1;
  }
  // Longer turns: top the season clock up to 6:00 once per season.
  function longerTurn() {
    var h = G(), v = state(); if (!h || !v) return;
    var si = seasonIdx();
    if (v.clockSeason !== si) {
      v.clockSeason = si;
      if (h.seasonLeft === undefined || h.seasonLeft < SEASON_SECONDS_V1) h.seasonLeft = SEASON_SECONDS_V1;
      if (window.CONTROLS && CONTROLS.updateHud) CONTROLS.updateHud();
    }
  }
  function say(x) {
    var el = document.getElementById('v1Msg'); if (el) el.textContent = x;
    if (typeof verbMsg === 'function') verbMsg(x);
  }
  function applyGift(kind) {
    var h = G(), t = tribe();
    if (kind === 'mana' && h.glyphMage) h.glyphMage.mana = 30;
    if (kind === 'wood') h.wood = (h.wood || 0) + 6;
    if (kind === 'stock' && t) t.stock += 6;
    if (kind === 'wolf' && t) t.stock += 5;
    if (kind === 'knowledge' && t) { t.knowledge = (t.knowledge || 0) + 2; t.earned = (t.earned || 0) + 2; }
    if (kind === 'reveal') {
      var cell = h.avatarCell;
      if (window.COURT && COURT.revealAround) COURT.revealAround(cell, 30);
      else if (cell >= 0) {
        h.explored = h.explored || {};
        var cx = cell % TW, cy = (cell / TW) | 0;
        for (var y = Math.max(0, cy - 30); y <= Math.min(TH - 1, cy + 30); y++)
          for (var x = Math.max(0, cx - 30); x <= Math.min(TW - 1, cx + 30); x++)
            if (Math.hypot(x - cx, y - cy) <= 30) h.explored[y * TW + x] = 1;
      }
    }
  }
  function talk(id) {
    var h = G(), v = state(); if (!h || !v) return;
    var def = CHARS.filter(function (c) { return c.id === id; })[0], rec = v.chars[id];
    if (!def || !rec) return;
    var d = dist(h.avatarCell, rec.cell);
    if (d > 4) { lookAt(rec.cell); say(def.glyph + ' ' + def.name + ' is ' + Math.round(d) + ' cells away — walk to the mark.'); render(); return; }
    if (rec.lastSeason === seasonIdx()) { say(def.glyph + ' ' + def.line + ' (Already helped this season.)'); return; }
    rec.lastSeason = seasonIdx(); rec.rel++; v.met++;
    applyGift(def.gift);
    var text = def.glyph + ' ' + def.line + ' ' + def.giftText + ' (friendship ' + rec.rel + ')';
    try { if (typeof chron === 'function') chron('character', def.name + ' aids the chieftain. ' + def.giftText); } catch (e) {}
    finish(text);
  }
  function visit(id) {
    var h = G(), v = state(); if (!h || !v) return;
    var def = LANDMARKS.filter(function (l) { return l.id === id; })[0], rec = v.marks[id];
    if (!def || !rec) return;
    var d = dist(h.avatarCell, rec.cell);
    if (d > 4) { lookAt(rec.cell); say(def.glyph + ' ' + def.name + (rec.found ? ' is ' : ' is rumoured ') + Math.round(d) + ' cells away — walk to the mark.'); render(); return; }
    if (!rec.found) {
      rec.found = true;
      if (def.loot !== 'delve') applyGift(def.loot);
      try { if (typeof chron === 'function') chron('landmark', 'The chieftain finds ' + def.name + '.'); } catch (e) {}
      finish(def.glyph + ' Found: ' + def.name + '. ' + def.line);
      return;
    }
    if (rec.lastSeason === seasonIdx()) { say(def.glyph + ' ' + def.name + ' has given what it can this season.'); return; }
    rec.lastSeason = seasonIdx();
    if (def.loot === 'delve') {
      h.wood = (h.wood || 0) + 8;
      var t = tribe(); if (t) { t.stock += 6; t.knowledge = (t.knowledge || 0) + 1; }
      h.seasonLeft = Math.max(10, (h.seasonLeft || SEASON_SECONDS_V1) - 30);
      finish('⚰️ You delve the Sunken Barrow: +8 wood, +6 stock, +1 knowledge. The dark takes 30s of the season.');
    } else {
      applyGift(def.loot);
      finish(def.glyph + ' ' + def.name + ' yields again this season.');
    }
  }
  function finish(text) {
    try { if (typeof refresh === 'function') refresh(); } catch (e) {}
    try { if (typeof saveWorld === 'function') saveWorld(); } catch (e) {}
    say(text); render();
  }
  function lookAt(cell) {
    if (cell < 0) return;
    if (typeof camG !== 'undefined') { camG.cx = cell % TW; camG.cy = (cell / TW) | 0; }
    if (typeof selectCell === 'function') selectCell(cell);
  }
  // Characters drift a little each season so the country feels lived in.
  var lastDriftSeason = -1;
  function drift() {
    var v = state(), s = S(); if (!v || !s) return;
    var si = seasonIdx(); if (si === lastDriftSeason) return;
    if (lastDriftSeason >= 0) {
      CHARS.forEach(function (c, i) {
        var rec = v.chars[c.id]; if (!rec || rec.cell < 0) return;
        var cx = rec.cell % TW, cy = (rec.cell / TW) | 0;
        var h = ((s.seed || 1) ^ Math.imul(si + 1, 97) ^ Math.imul(i + 1, 40503)) >>> 0;
        var nx = Math.max(0, Math.min(TW - 1, cx + (h % 9) - 4));
        var ny = Math.max(0, Math.min(TH - 1, cy + ((h >> 4) % 9) - 4));
        if (s.geo[ny * TW + nx] === 1) rec.cell = ny * TW + nx;
      });
    }
    lastDriftSeason = si;
  }
  // Proximity hail: walking up to someone names them.
  var hailed = {};
  function hail() {
    var h = G(), v = state(); if (!h || !v || h.avatarCell < 0) return;
    CHARS.forEach(function (c) {
      var rec = v.chars[c.id];
      if (rec && dist(h.avatarCell, rec.cell) <= 4 && hailed[c.id] !== seasonIdx()) {
        hailed[c.id] = seasonIdx();
        say(c.glyph + ' ' + c.name + ' is here — open 🗺 World to talk.');
      }
    });
    LANDMARKS.forEach(function (l) {
      var rec = v.marks[l.id];
      if (rec && !rec.found && dist(h.avatarCell, rec.cell) <= 4) visit(l.id);
    });
  }
  function foundMap(m) {
    if (!confirm('Found ' + m.name + ' (seed ' + m.seed + ')? This ends the current country and its chronicle.')) return;
    try { localStorage.removeItem('tribes-ealdforn-save-v1'); } catch (e) {}
    if (window.TRIBES_STORE) TRIBES_STORE.del('tribes-ealdforn-save-v1');
    if (window.CONTROLS && CONTROLS.stopAll) CONTROLS.stopAll();
    if (window.DYN && DYN.restore) DYN.restore(null);
    try { st = null; } catch (e) {}
    try { HOUSE = null; } catch (e) {}
    var fn = document.getElementById('fname'), fs = document.getElementById('fseed');
    if (fn) fn.value = m.name; if (fs) fs.value = m.seed;
    var f = document.getElementById('founding'); if (f) f.style.display = 'flex';
    panel.classList.remove('open');
    say('🗺 ' + m.name + ' chosen — name your chieftain and found the country.');
  }

  // ---------- UI ----------
  var css = document.createElement('style');
  css.textContent =
    '#v1Btn{position:fixed;left:10px;bottom:86px;z-index:46;padding:12px 14px;border-radius:14px;' +
    'background:rgba(14,32,24,.94);border:1px solid #7ac98a;color:#f2ead8;font-size:16px}' +
    '#v1Panel{position:fixed;inset:auto 0 0 0;z-index:47;max-height:84vh;overflow:auto;display:none;' +
    'background:rgba(10,18,12,.97);border-top:2px solid #7ac98a;color:#f2ead8;padding:12px}' +
    '#v1Panel.open{display:block} #v1Panel h3{margin:10px 0 6px;font-size:15px}' +
    '.v1Row{display:flex;gap:8px;align-items:center;padding:8px;border:1px solid #2f4a34;border-radius:12px;margin:6px 0}' +
    '.v1Row .grow{flex:1} .v1Row small{display:block;color:#a8c8ae;font-size:12px}' +
    '.v1Row button{padding:10px 12px;border-radius:10px;background:#1d3324;color:#f2ead8;border:1px solid #7ac98a;font-size:14px}' +
    '#v1Map{width:100%;border:1px solid #2f4a34;border-radius:10px;image-rendering:pixelated}' +
    '#v1Msg{font-size:14px;line-height:1.45;margin:8px 0;color:#d8f0c8}' +
    '.v1Maps{display:grid;grid-template-columns:1fr 1fr;gap:6px}' +
    '.v1Maps button{padding:10px;border-radius:12px;background:#16281a;color:#f2ead8;border:1px solid #2f4a34;text-align:left;font-size:14px}' +
    '.v1Maps small{display:block;color:#a8c8ae;font-size:11px;margin-top:2px}';
  document.head.appendChild(css);
  var btn = document.createElement('button'); btn.id = 'v1Btn'; btn.textContent = '🗺 World';
  var panel = document.createElement('section'); panel.id = 'v1Panel';
  document.body.appendChild(btn); document.body.appendChild(panel);

  function esc(x) { return String(x).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function drawMap() {
    var cv = document.getElementById('v1Map'), s = S(), h = G(), v = state();
    if (!cv || !s) return;
    var ctx = cv.getContext('2d'), sx = cv.width / TW, sy = cv.height / TH;
    for (var y = 0; y < TH; y++) for (var x = 0; x < TW; x++) {
      var c = y * TW + x, known = h && h.explored && h.explored[c];
      ctx.fillStyle = !known ? '#0c120c' : s.geo[c] === 0 ? '#1d3a5f' :
        s.elev[c] >= 2 ? '#8a7a5a' : (s.owner && s.owner[c]) ? '#5a6e2f' : '#3f5a34';
      ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
    }
    function dot(cell, col, r) { if (cell < 0) return; ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc((cell % TW) * sx, ((cell / TW) | 0) * sy, r, 0, 7); ctx.fill(); }
    if (v) {
      LANDMARKS.forEach(function (l) { var r = v.marks[l.id]; if (r && r.found) dot(r.cell, '#c9a0ff', 3); });
      CHARS.forEach(function (c) { var r = v.chars[c.id]; if (r) dot(r.cell, '#7ac98a', 3); });
    }
    if (h) dot(h.avatarCell, '#e8c96a', 4);
  }
  function render() {
    var h = G(), s = S(), v = state();
    var foundCount = v ? LANDMARKS.filter(function (l) { return v.marks[l.id].found; }).length : 0;
    var html = '<h3>🗺 TRIBES — the living country</h3>' +
      '<div style="font-size:13px;color:#a8c8ae">Longer turns: 6:00 a season · Chop and Cast · ' +
      'characters met ' + (v ? v.met : 0) + ' · landmarks found ' + foundCount + '/' + LANDMARKS.length +
      (s ? ' · seed ' + s.seed : '') + '</div><div id="v1Msg"></div>' +
      '<canvas id="v1Map" width="288" height="216"></canvas>' +
      '<div style="font-size:12px;color:#a8c8ae">Gold = you · green = characters · purple = found landmarks. ' +
      'Walk within reach, then talk or delve. Help renews each season.</div>';
    html += '<h3>🧑 Characters in the country</h3>';
    CHARS.forEach(function (c) {
      var rec = v && v.chars[c.id], d = rec && h ? Math.round(dist(h.avatarCell, rec.cell)) : '?';
      var ready = rec && rec.lastSeason !== seasonIdx();
      html += '<div class="v1Row"><div class="grow">' + c.glyph + ' <b>' + esc(c.name) + '</b>' +
        '<small>' + esc(c.role) + ' · ' + d + ' cells away' +
        (rec && rec.rel ? ' · friendship ' + rec.rel : '') +
        (ready ? ' · ready to help' : ' · helped this season') + '</small></div>' +
        '<button data-talk="' + c.id + '">' + (d <= 4 ? 'Talk' : 'Look') + '</button></div>';
    });
    html += '<h3>🏺 Landmarks</h3>';
    LANDMARKS.forEach(function (l) {
      var rec = v && v.marks[l.id], d = rec && h ? Math.round(dist(h.avatarCell, rec.cell)) : '?';
      html += '<div class="v1Row"><div class="grow">' + l.glyph + ' <b>' +
        (rec && rec.found ? esc(l.name) : 'Rumoured place') + '</b>' +
        '<small>' + (rec && rec.found ? esc(l.line) : 'somewhere in the country') + ' · ' + d + ' cells</small></div>' +
        '<button data-visit="' + l.id + '">' + (d <= 4 ? (l.loot === 'delve' ? 'Delve' : 'Visit') : 'Look') + '</button></div>';
    });
    html += '<h3>🗺 New maps — found a fresh country</h3><div class="v1Maps">';
    MAPS.forEach(function (m) {
      html += '<button data-map="' + m.id + '"><b>' + esc(m.name) + '</b><small>seed ' + m.seed +
        ' · ' + esc(m.blurb) + '</small></button>';
    });
    html += '</div><div class="v1Row"><div class="grow"><small>Founding a new map ends the current country. ' +
      'Your test verdict gates the APK.</small></div><button id="v1Close">Close</button></div>';
    panel.innerHTML = html;
    Array.prototype.forEach.call(panel.querySelectorAll('[data-talk]'), function (b) {
      b.addEventListener('click', function () { talk(b.getAttribute('data-talk')); });
    });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-visit]'), function (b) {
      b.addEventListener('click', function () { visit(b.getAttribute('data-visit')); });
    });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-map]'), function (b) {
      b.addEventListener('click', function () {
        foundMap(MAPS.filter(function (m) { return m.id === b.getAttribute('data-map'); })[0]);
      });
    });
    document.getElementById('v1Close').addEventListener('click', function () { panel.classList.remove('open'); });
    drawMap();
  }
  btn.addEventListener('click', function () { panel.classList.toggle('open'); if (panel.classList.contains('open')) render(); });

  // Founding-screen map picker, so a new country starts on a chosen map.
  function foundingPicker() {
    var box = document.querySelector('.foundbox');
    if (!box || document.getElementById('v1FoundMaps')) return;
    var wrap = document.createElement('div'); wrap.id = 'v1FoundMaps';
    wrap.innerHTML = '<label>CHOOSE YOUR MAP (v1)</label><div class="v1Maps">' +
      MAPS.map(function (m) {
        return '<button type="button" data-fmap="' + m.id + '"><b>' + esc(m.name) + '</b><small>seed ' +
          m.seed + ' · ' + esc(m.blurb) + '</small></button>';
      }).join('') + '</div>';
    var seedLabel = document.getElementById('fseed');
    if (seedLabel && seedLabel.parentNode) seedLabel.parentNode.insertBefore(wrap, seedLabel);
    else box.appendChild(wrap);
    Array.prototype.forEach.call(wrap.querySelectorAll('[data-fmap]'), function (b) {
      b.addEventListener('click', function () {
        var m = MAPS.filter(function (x) { return x.id === b.getAttribute('data-fmap'); })[0];
        document.getElementById('fname').value = m.name;
        document.getElementById('fseed').value = m.seed;
        Array.prototype.forEach.call(wrap.querySelectorAll('button'), function (x) { x.style.borderColor = '#2f4a34'; });
        b.style.borderColor = '#e8c96a';
      });
    });
  }
  foundingPicker();
  setInterval(function () { foundingPicker(); longerTurn(); drift(); hail();
    if (panel.classList.contains('open')) render(); }, 3000);
  window.TRIBES_V1 = { maps: MAPS, chars: CHARS, landmarks: LANDMARKS, state: state,
    talk: talk, visit: visit, render: render, seasonSeconds: SEASON_SECONDS_V1 };
})();
