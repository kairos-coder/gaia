// Tribes action wheel (v1.6.0; v1.7.1 Spear Hunt; v1.8.0 split second wheel; v1.9.0 roads/farms/markets + group powers) — additive module, sim untouched.
// v1.9 SECOND WHEEL STUFF: Build = Road/Farm/Market/House/Wall/Ring/
// Builders/Scarce (the economy chain first); Fight = Cast/Thunder/
// Nova/Snare/Fight/Muster/Guards/Helpers (powers hit packs of three).
// v1.8 SECOND WHEEL SPLIT: hold the small button, slide to 🔨 Build or
// ⚔️ Fight, that wheel opens (build: house/farm/road/wall/ring/helpers/
// scarce · fight: cast/fight/muster/guard-helpers); slide on to a deed
// and release to do it, or release on the sector and tap. Tap runs the
// readied second action (Cast until you choose another). Keys B/F cycle
// the Build/Fight deeds.
// Tribune: keep the hunt selector; second button IS Cast.
// v1.4: the wheel grows with the ground — Chop/Hunt always, plus
// Pick berries (forest understory), Mine (high rock) and Road
// (a cleared plot in reach) when the country offers them.
//   Tap Act (big)    -> do the selected action
//   Tap Cast (small) -> cast the readied spell, directly
//   Hold Act         -> wheel; slide to an action, release to select
//   Keys: Q cycle · 1 Chop · 2 Hunt · 4 Pick · 5 Mine · 6 Road · 7 Brush · 8 Fight · 9 Wall
//         3 or V cast · Space act · T thunder · N nova · R snare
(function () {
  'use strict';
  var ACTIONS = [
    { id: 'chop', glyph: '🪓', label: 'Chop', run: function () { return window.CONTROLS && CONTROLS.quickChop(); } },
    { id: 'hunt', glyph: '🗡️', label: 'Spear Hunt', run: function () { if (!window.CONTROLS) return false; try { CONTROLS.equipFor('hunt'); } catch (e) {} return CONTROLS.hunt(); } },
    { id: 'pick', glyph: '🫐', label: 'Pick', run: function () { return window.CONTROLS && CONTROLS.pickBerries(); } },
    { id: 'collect', glyph: '🌿', label: 'Brush', run: function () { return window.CONTROLS && CONTROLS.collectBrush(); } },
    { id: 'mine', glyph: '⛏️', label: 'Mine', run: function () { return window.CONTROLS && CONTROLS.mine(); } },
    { id: 'road', glyph: '🛤️', label: 'Road', run: function () { return window.CONTROLS && CONTROLS.layRoad(); } },
    { id: 'fight', glyph: '⚔️', label: 'Fight', run: function () { return window.CONTROLS && CONTROLS.fight && CONTROLS.fight(); } },
    { id: 'wall', glyph: '🧱', label: 'Wall', run: function () { return window.CONTROLS && CONTROLS.buildWall && CONTROLS.buildWall(); } }
  ];
  var CAST = { id: 'cast', glyph: '✨', label: 'Cast', run: function () { return window.CONTROLS && CONTROLS.castAction(); } };
  // ---- second button: Build + Fight wheel ----
  function farmHere() {
    try {
      if (!window.COUNTRY6 || typeof HOUSE === 'undefined' || !HOUSE) return false;
      var c0 = HOUSE.avatarCell, cx = c0 % TW, cy = (c0 / TW) | 0, best = -1, bd = 1e9;
      for (var y = Math.max(1, cy - 7); y <= Math.min(TH - 2, cy + 7); y++)
        for (var x = Math.max(1, cx - 7); x <= Math.min(TW - 2, cx + 7); x++) {
          var c = y * TW + x;
          if (st.geo[c] !== 1 || st.river[c] || st.work[c] !== 0) continue;
          if (COUNTRY6.isForest(c)) continue;
          if (HOUSE.farmCells && HOUSE.farmCells.indexOf(c) >= 0) continue;
          if (HOUSE.marketCells && HOUSE.marketCells.indexOf(c) >= 0) continue;
          if (HOUSE.roadCells && HOUSE.roadCells[c] !== undefined) continue;
          var d = Math.hypot(x - cx, y - cy) - (COUNTRY6.roadNear && COUNTRY6.roadNear(c, 2) ? 5 : 0);
          if (d < bd) { bd = d; best = c; }
        }
      if (best < 0) { if (window.verbMsg) verbMsg('🌾 No open plot in reach for a farm — chop forest clear first.'); return false; }
      COUNTRY6.buildFarm(best); return true;
    } catch (e) { return false; }
  }
  function marketHere() {
    try {
      if (!window.COUNTRY6 || typeof HOUSE === 'undefined' || !HOUSE) return false;
      var c0 = HOUSE.avatarCell, cx = c0 % TW, cy = (c0 / TW) | 0, best = -1, bd = 1e9;
      for (var y = Math.max(1, cy - 7); y <= Math.min(TH - 2, cy + 7); y++)
        for (var x = Math.max(1, cx - 7); x <= Math.min(TW - 2, cx + 7); x++) {
          var c = y * TW + x;
          if (st.geo[c] !== 1 || st.river[c] || st.work[c] !== 0) continue;
          if (COUNTRY6.isForest(c)) continue;
          if (HOUSE.farmCells && HOUSE.farmCells.indexOf(c) >= 0) continue;
          if (HOUSE.marketCells && HOUSE.marketCells.indexOf(c) >= 0) continue;
          if (HOUSE.houseCells && HOUSE.houseCells.indexOf(c) >= 0) continue;
          if (HOUSE.roadCells && HOUSE.roadCells[c] !== undefined) continue;
          // stalls face the road: strongly prefer a plot beside one
          var d = Math.hypot(x - cx, y - cy) - (COUNTRY6.roadNear && COUNTRY6.roadNear(c, 2) ? 9 : 0);
          if (d < bd) { bd = d; best = c; }
        }
      if (best < 0) { if (window.verbMsg) verbMsg('🏪 No open plot in reach for a market — clear ground beside a road and a farm.'); return false; }
      return COUNTRY6.buildMarket(best);
    } catch (e) { return false; }
  }
  var helperJobCycle = ['chop', 'pick', 'mine', 'hunt', 'build', 'guard', 'follow'];
  var SECOND_BUILD = [
    { id: 'road2', glyph: '🛤️', label: 'Road', run: function () { return window.CONTROLS && CONTROLS.layRoad(); } },
    { id: 'farm', glyph: '🌾', label: 'Farm', run: farmHere },
    { id: 'market', glyph: '🏪', label: 'Market', run: marketHere },
    { id: 'house', glyph: '🏠', label: 'House', run: function () { return window.CONTROLS && CONTROLS.quickBuild(); } },
    { id: 'wall2', glyph: '🧱', label: 'Wall', run: function () { return window.CONTROLS && CONTROLS.buildWall && CONTROLS.buildWall(); } },
    { id: 'ring', glyph: '⭕', label: 'Ring', run: function () { return window.WAR && WAR.ringHome(); } },
    { id: 'helpersBuild', glyph: '🤝', label: 'Builders', run: function () { return window.WAR && WAR.helpers('build'); } },
    { id: 'scarce', glyph: '🔎', label: 'Scarce', run: function () { return window.WAR && WAR.findScarce(); } }
  ];
  var SECOND_FIGHT = [
    CAST,
    { id: 'thunder', glyph: '🌩️', label: 'Thunder', run: function () { return window.WAR && WAR.power('thunder'); } },
    { id: 'nova', glyph: '🔥', label: 'Nova', run: function () { return window.WAR && WAR.power('nova'); } },
    { id: 'snare', glyph: '🌿', label: 'Snare', run: function () { return window.WAR && WAR.power('snare'); } },
    { id: 'fight2', glyph: '⚔️', label: 'Fight', run: function () { return window.CONTROLS && CONTROLS.fight && CONTROLS.fight(); } },
    { id: 'muster', glyph: '🏹', label: 'Muster', run: function () { return window.CONTROLS && CONTROLS.muster && CONTROLS.muster(5); } },
    { id: 'helpersFight', glyph: '🛡️', label: 'Guards', run: function () { return window.WAR && WAR.helpers('guard'); } },
    { id: 'helpers', glyph: '🤝', label: 'Helpers', run: function () {
        if (!window.WAR) return false;
        var cur = null;
        try { cur = WAR.state().helpers[0] && WAR.state().helpers[0].job; } catch (e) {}
        var next = helperJobCycle[(helperJobCycle.indexOf(cur) + 1) % helperJobCycle.length];
        return WAR.helpers(next);
      } }
  ];
  var SECOND = SECOND_FIGHT.concat(SECOND_BUILD);
  var idx2 = 0;
  try {
    var saved2 = localStorage.getItem('tribes-action2');
    for (var i2 = 0; i2 < SECOND.length; i2++) if (SECOND[i2].id === saved2) idx2 = i2;
  } catch (e) {}
  var idx = 0;
  try {
    var saved = localStorage.getItem('tribes-action');
    for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === saved) idx = i;
  } catch (e) {}

  function available() {
    var ids = ['chop', 'hunt'];
    try {
      if (window.CONTROLS && CONTROLS.contextActions) ids = CONTROLS.contextActions();
    } catch (e) {}
    return ACTIONS.filter(function (a) { return ids.indexOf(a.id) >= 0; });
  }
  function glyphFor(a) {
    if (a.id === 'hunt') {
      try {
        if (window.CONTROLS && CONTROLS.gear && CONTROLS.gear().weapon === 'bow') return '🏹';
      } catch (e) {}
    }
    return a.glyph;
  }
  function labelFor(a) { // v1.7.1: the hunt deed names its weapon on the wheel
    if (a.id === 'hunt') return glyphFor(a) === '🏹' ? 'Bow Hunt' : 'Spear Hunt';
    return a.label;
  }

  function boot() {
    var act = document.getElementById('quickChop');
    var cast = document.getElementById('quickCast');
    var wrap = document.getElementById('quickActions');
    if (!act || !wrap) { setTimeout(boot, 300); return; }
    if (cast) cast.style.display = 'none'; // second button below is Cast now
    var fresh = act.cloneNode(false);
    act.parentNode.replaceChild(fresh, act);
    act = fresh;

    var css = document.createElement('style');
    css.textContent =
      '#quickActions{gap:10px}' +
      '#quickChop{width:88px;height:88px;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
      '#quickChop .qg{font-size:32px}' +
      '#quickChop.holding{transform:scale(.93);border-color:#ffe9a8;box-shadow:0 0 0 6px rgba(232,201,106,.25),0 8px 26px rgba(0,0,0,.55)}' +
      '#actCast{width:58px;height:58px;border-radius:50%;font-family:inherit;font-weight:700;margin:0;' +
      'background:radial-gradient(circle at 50% 38%,rgba(58,44,26,.92),rgba(16,20,29,.92) 72%);' +
      'border:2px solid rgba(200,164,90,.75);color:#f2ead8;box-shadow:0 6px 20px rgba(0,0,0,.5);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;touch-action:manipulation}' +
      '#actCast .qg{font-size:20px;line-height:1}#actCast .ql{font-size:9px;color:#e8c96a}' +
      '#actCast:active{transform:scale(.93)}' +
      '#actCast.holding{transform:scale(.93);border-color:#ffe9a8;box-shadow:0 0 0 6px rgba(232,201,106,.25),0 6px 20px rgba(0,0,0,.5)}' +
      '#actCast{touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
      '#actionWheel,#actionWheel2{position:fixed;right:14px;bottom:146px;width:88px;height:88px;z-index:65;pointer-events:none;display:none}' +
      '#actionWheel2{right:94px;bottom:152px;z-index:66}' +
      '#actionWheel.open,#actionWheel2.open{display:block}' +
      '.wheelItem{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;' +
      'font-family:inherit;font-weight:700;background:radial-gradient(circle at 50% 38%,rgba(58,44,26,.96),rgba(16,20,29,.96) 72%);' +
      'border:2.5px solid rgba(200,164,90,.8);color:#f2ead8;box-shadow:0 8px 26px rgba(0,0,0,.6);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;pointer-events:auto;' +
      'opacity:0;transform:translate(0,0) scale(.5);transition:transform .16s ease,opacity .16s ease,border-color .1s}' +
      '.wheelItem .qg{font-size:24px;line-height:1}.wheelItem .ql{font-size:11px;color:#e8c96a}' +
      '#actionWheel.open .wheelItem,#actionWheel2.open .wheelItem{opacity:1}' +
      '.wheelItem.hot{border-color:#ffe9a8;box-shadow:0 0 0 5px rgba(232,201,106,.35),0 8px 26px rgba(0,0,0,.6)}' +
      '.wheelItem.cur{border-color:#e8c96a;background:radial-gradient(circle at 50% 38%,rgba(120,92,40,.96),rgba(40,32,16,.96) 72%)}' +
      '#actionWheel2 .wheelItem{width:56px;height:56px;margin:-28px 0 0 -28px}' +
      '#actionWheel2 .wheelItem .qg{font-size:20px}#actionWheel2 .wheelItem .ql{font-size:9.5px}';
    document.head.appendChild(css);

    var sw = document.createElement('button');
    sw.id = 'actCast';
    sw.setAttribute('aria-label', 'Cast readied spell');
    wrap.insertBefore(sw, act);

    var wheel = document.createElement('div');
    wheel.id = 'actionWheel';
    document.body.appendChild(wheel);
    var items = {}, angles = {};
    ACTIONS.forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'wheelItem';
      b.dataset.action = a.id;
      b.setAttribute('aria-label', a.label);
      wheel.appendChild(b);
      items[a.id] = b;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        select(a.id, true);
        closeWheel();
      });
    });
    // spread the offered actions along the up-left arc
    function layout() {
      var avail = available(), n = avail.length;
      var start = -68, end = n > 3 ? -188 : -148;
      avail.forEach(function (a, i) {
        angles[a.id] = n === 1 ? -110 : start + (end - start) * (i / (n - 1));
      });
      ACTIONS.forEach(function (a) {
        var on = avail.indexOf(a) >= 0;
        items[a.id].style.display = on ? 'flex' : 'none';
        items[a.id].innerHTML = '<span class="qg">' + glyphFor(a) + '</span><span class="ql">' + labelFor(a) + '</span>';
      });
      return avail;
    }

    function render() {
      var a = ACTIONS[idx];
      act.innerHTML = '<span class="qg">' + glyphFor(a) + '</span><span class="ql">' + labelFor(a) + '</span>';
      act.setAttribute('aria-label', labelFor(a) + ' — tap to act, hold for action wheel');
      sw.innerHTML = '<span class="qg">' + SECOND[idx2].glyph + '</span><span class="ql">' + SECOND[idx2].label + '</span>';
      sw.setAttribute('aria-label', SECOND[idx2].label + ' — tap to do, hold for the split Build / Fight wheels');
      ACTIONS.forEach(function (x) { items[x.id].classList.toggle('cur', x.id === a.id); });
    }
    function select(id, announce) {
      for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === id) idx = i;
      try { localStorage.setItem('tribes-action', ACTIONS[idx].id); } catch (e) {}
      if (typeof HOUSE !== 'undefined' && HOUSE) HOUSE.action = ACTIONS[idx].id;
      try { if (window.CONTROLS && CONTROLS.equipFor) CONTROLS.equipFor(ACTIONS[idx].id); } catch (e) {}
      render();
      if (announce && window.verbMsg)
        verbMsg(glyphFor(ACTIONS[idx]) + ' ' + labelFor(ACTIONS[idx]) + ' selected — tap the big button to act.');
    }
    function cycle() {
      var avail = available();
      var cur = avail.indexOf(ACTIONS[idx]);
      select(avail[(cur + 1) % avail.length].id, true);
    }
    function doAct() { ACTIONS[idx].run(); render(); }

    var wheelOpen = false, hotId = null;
    function openWheel() {
      var avail = layout();
      wheelOpen = true; hotId = null;
      wheel.classList.add('open');
      var RADIUS = avail.length > 3 ? 122 : 114;
      avail.forEach(function (a) {
        var b = items[a.id], rad = angles[a.id] * Math.PI / 180;
        b.style.transform = 'translate(' + Math.round(Math.cos(rad) * RADIUS) + 'px,' +
          Math.round(Math.sin(rad) * RADIUS) + 'px) scale(1)';
        b.classList.remove('hot');
      });
      if (navigator.vibrate) navigator.vibrate(15);
    }
    function closeWheel() {
      wheelOpen = false; hotId = null;
      wheel.classList.remove('open');
      ACTIONS.forEach(function (a) { items[a.id].style.transform = 'translate(0,0) scale(.5)'; });
    }
    function hotFromPoint(x, y) {
      var r = act.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var dx = x - cx, dy = y - cy;
      if (Math.hypot(dx, dy) < 42) return null;
      var ang = Math.atan2(dy, dx) * 180 / Math.PI, best = null, bd = 1e9;
      available().forEach(function (a) {
        var d = Math.abs(((ang - angles[a.id] + 540) % 360) - 180);
        if (d < bd) { bd = d; best = a.id; }
      });
      return bd <= 42 ? best : null;
    }
    function setHot(id) {
      hotId = id;
      ACTIONS.forEach(function (a) { items[a.id].classList.toggle('hot', a.id === id); });
    }

    var holdTimer = null, held = false, downAt = 0, downX = 0, downY = 0;
    act.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      held = false; downAt = performance.now(); downX = e.clientX; downY = e.clientY;
      act.classList.add('holding');
      try { act.setPointerCapture(e.pointerId); } catch (err) {}
      holdTimer = setTimeout(function () { held = true; openWheel(); }, 320);
    });
    act.addEventListener('pointermove', function (e) {
      if (!wheelOpen) return;
      setHot(hotFromPoint(e.clientX, e.clientY));
    });
    function release(e) {
      act.classList.remove('holding');
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (wheelOpen) {
        var id = hotId || hotFromPoint(e.clientX, e.clientY);
        if (id) { select(id, true); closeWheel(); }
        return;
      }
      if (!held && performance.now() - downAt < 500 &&
          Math.hypot(e.clientX - downX, e.clientY - downY) < 24) doAct();
    }
    act.addEventListener('pointerup', function (e) { e.preventDefault(); e.stopPropagation(); release(e); });
    act.addEventListener('pointercancel', function () {
      act.classList.remove('holding');
      if (holdTimer) clearTimeout(holdTimer);
      if (wheelOpen) closeWheel();
    });
    act.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); }, true);
    act.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // ---- second wheel SPLIT (v1.8): hold small button -> Build | Fight ----
    var wheel2 = document.createElement('div');
    wheel2.id = 'actionWheel2';
    document.body.appendChild(wheel2);
    var items2 = {}, angles2 = {}, wheel2Open = false, hot2 = null, wheel2Mode = null;
    var SECTORS = [
      { id: 'sectorBuild', glyph: '🔨', label: 'Build', mode: 'build', angle: -168 },
      { id: 'sectorFight', glyph: '⚔️', label: 'Fight', mode: 'fight', angle: -78 }
    ];
    SECOND.forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'wheelItem';
      b.dataset.action = a.id;
      b.setAttribute('aria-label', a.label);
      b.innerHTML = '<span class="qg">' + a.glyph + '</span><span class="ql">' + a.label + '</span>';
      wheel2.appendChild(b);
      items2[a.id] = b;
      b.addEventListener('click', function (e) {
        e.stopPropagation(); select2(a.id); closeWheel2(); SECOND[idx2].run(); render();
      });
    });
    SECTORS.forEach(function (sec) {
      var b = document.createElement('button');
      b.className = 'wheelItem sector';
      b.dataset.action = sec.id;
      b.setAttribute('aria-label', sec.label + ' wheel');
      b.innerHTML = '<span class="qg">' + sec.glyph + '</span><span class="ql">' + sec.label + '</span>';
      wheel2.appendChild(b);
      items2[sec.id] = b;
      b.addEventListener('click', function (e) { e.stopPropagation(); setWheel2Mode(sec.mode); });
    });
    function wheel2List() {
      return wheel2Mode === 'build' ? SECOND_BUILD
        : wheel2Mode === 'fight' ? SECOND_FIGHT : SECTORS;
    }
    function layout2() {
      var list = wheel2List(), n = list.length;
      var start = wheel2Mode === 'build' ? -58 : -66;
      var end = wheel2Mode === 'build' ? -202 : -194;
      list.forEach(function (a, i) {
        angles2[a.id] = a.angle !== undefined && !wheel2Mode ? a.angle
          : (n === 1 ? -130 : start + (end - start) * (i / (n - 1)));
      });
      SECOND.forEach(function (a) {
        items2[a.id].style.display = list.indexOf(a) >= 0 ? 'flex' : 'none';
        items2[a.id].classList.toggle('cur', SECOND.indexOf(a) === idx2);
      });
      SECTORS.forEach(function (sec) {
        items2[sec.id].style.display = wheel2Mode ? 'none' : 'flex';
      });
    }
    function place2() {
      wheel2List().forEach(function (a) {
        var rad = angles2[a.id] * Math.PI / 180;
        var R = wheel2Mode ? 132 : 104; // v1.9 eight deeds a wheel: wider arc, smaller discs
        items2[a.id].style.transform = 'translate(' + Math.round(Math.cos(rad) * R) + 'px,' +
          Math.round(Math.sin(rad) * R) + 'px) scale(' + (wheel2Mode ? 1 : 1.18) + ')';
        items2[a.id].classList.remove('hot');
      });
    }
    function select2(id) {
      for (var i = 0; i < SECOND.length; i++) if (SECOND[i].id === id) idx2 = i;
      try { localStorage.setItem('tribes-action2', SECOND[idx2].id); } catch (e) {}
      render();
    }
    function setWheel2Mode(mode) {
      wheel2Mode = mode; hot2 = null;
      layout2(); place2();
      if (navigator.vibrate) navigator.vibrate(12);
      if (window.verbMsg) verbMsg(mode === 'build'
        ? '🔨 Build wheel — road, farm, market, house, wall, ring, builders, scarce. Roads first, then farms, then markets.'
        : '⚔️ Fight wheel — cast, thunder, nova, snare, fight, muster, guards, helpers. Powers hit whole packs.');
    }
    function openWheel2(mode) {
      wheel2Mode = mode || null; hot2 = null; wheel2Open = true;
      layout2();
      wheel2.classList.add('open');
      place2();
      if (navigator.vibrate) navigator.vibrate(15);
    }
    function closeWheel2() {
      wheel2Open = false; hot2 = null; wheel2Mode = null;
      wheel2.classList.remove('open');
      SECOND.concat(SECTORS).forEach(function (a) {
        items2[a.id].style.transform = 'translate(0,0) scale(.5)'; });
    }
    function hot2FromPoint(x, y) {
      var r = sw.getBoundingClientRect();
      var dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) < 38) return null;
      var ang = Math.atan2(dy, dx) * 180 / Math.PI, best = null, bd = 1e9;
      wheel2List().forEach(function (a) {
        var d = Math.abs(((ang - angles2[a.id] + 540) % 360) - 180);
        if (d < bd) { bd = d; best = a.id; }
      });
      return bd <= (wheel2Mode ? 34 : 55) ? best : null;
    }
    function setHot2(id) {
      hot2 = id;
      SECOND.concat(SECTORS).forEach(function (a) {
        items2[a.id].classList.toggle('hot', a.id === id); });
    }
    var hold2Timer = null, held2 = false, down2At = 0, down2X = 0, down2Y = 0;
    sw.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      held2 = false; down2At = performance.now(); down2X = e.clientX; down2Y = e.clientY;
      sw.classList.add('holding');
      try { sw.setPointerCapture(e.pointerId); } catch (err) {}
      hold2Timer = setTimeout(function () { held2 = true; openWheel2(); }, 320);
    });
    sw.addEventListener('pointermove', function (e) {
      if (!wheel2Open) return;
      var id = hot2FromPoint(e.clientX, e.clientY);
      if (!wheel2Mode && (id === 'sectorBuild' || id === 'sectorFight')) {
        setWheel2Mode(id === 'sectorBuild' ? 'build' : 'fight'); // slide through into that wheel
        id = hot2FromPoint(e.clientX, e.clientY);
      }
      setHot2(id);
    });
    sw.addEventListener('pointerup', function (e) {
      e.preventDefault(); e.stopPropagation();
      sw.classList.remove('holding');
      if (hold2Timer) { clearTimeout(hold2Timer); hold2Timer = null; }
      if (wheel2Open) {
        var id = hot2 || hot2FromPoint(e.clientX, e.clientY);
        if (!wheel2Mode && (id === 'sectorBuild' || id === 'sectorFight')) {
          setWheel2Mode(id === 'sectorBuild' ? 'build' : 'fight');
          return; // wheel stays open — tap a deed
        }
        if (id && items2[id] && SECOND.some(function (a) { return a.id === id; })) {
          closeWheel2(); select2(id); SECOND[idx2].run(); render();
        } else if (wheel2Mode && !id) {
          return; // released on the sector: wheel stays open for a tap
        } else closeWheel2();
        return;
      }
      if (!held2 && performance.now() - down2At < 500 &&
          Math.hypot(e.clientX - down2X, e.clientY - down2Y) < 24) {
        if (wheelOpen) closeWheel();
        SECOND[idx2].run(); render();
      }
    });
    sw.addEventListener('pointercancel', function () {
      sw.classList.remove('holding');
      if (hold2Timer) clearTimeout(hold2Timer);
      if (wheel2Open) closeWheel2();
    });
    sw.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); }, true);
    sw.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('pointerdown', function (e) {
      if (wheelOpen && !wheel.contains(e.target) && e.target !== act && !act.contains(e.target)) closeWheel();
      if (typeof wheel2Open !== 'undefined' && wheel2Open && !wheel2.contains(e.target) && e.target !== sw && !sw.contains(e.target)) closeWheel2();
    }, true);

    window.addEventListener('keydown', function (e) {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      var k = e.key.toLowerCase();
      if (k === 'q') cycle();
      else if (k === '1') select('chop', true);
      else if (k === '2') select('hunt', true);
      else if (k === '4') select('pick', true);
      else if (k === '5') select('mine', true);
      else if (k === '6') select('road', true);
      else if (k === '7') select('collect', true);
      else if (k === '8') select('fight', true);
      else if (k === '9') select('wall', true);
      else if (k === '3' || k === 'v') CAST.run();
      else if (k === 't') { if (window.WAR) WAR.power('thunder'); }
      else if (k === 'n') { if (window.WAR) WAR.power('nova'); }
      else if (k === 'r') { if (window.WAR) WAR.power('snare'); }
      else if (k === 'b' || k === 'f') {
        var list = k === 'b' ? SECOND_BUILD : SECOND_FIGHT;
        var cur = list.indexOf(SECOND[idx2]);
        select2(list[(cur + 1) % list.length].id);
        if (window.verbMsg) verbMsg(SECOND[idx2].glyph + ' ' + SECOND[idx2].label +
          ' readied on the small button (' + (k === 'b' ? '🔨 Build' : '⚔️ Fight') +
          ' wheel) — Enter or tap it to do. Hold it for the split wheels.'); }
      else if (k === 'enter' && e.target === document.body) { SECOND[idx2].run(); render(); }
      else if (k === ' ' && e.target === document.body) { e.preventDefault(); doAct(); }
      else if (k === 'escape') { if (wheelOpen) closeWheel(); if (wheel2Open) closeWheel2(); }
    });

    layout(); render();
    setInterval(render, 1500); // bow glyph follows the equipped weapon
    window.ACTION_WHEEL = {
      select: select, cycle: cycle, act: doAct, cast: function () { return CAST.run(); },
      open: openWheel, close: closeWheel, available: function () {
        return available().map(function (a) { return a.id; }); },
      select2: select2, open2: openWheel2, close2: closeWheel2, setMode2: setWheel2Mode,
      second: function () { return SECOND.map(function (a) { return a.id; }); },
      secondBuild: function () { return SECOND_BUILD.map(function (a) { return a.id; }); },
      secondFight: function () { return SECOND_FIGHT.map(function (a) { return a.id; }); },
      state: function () { return { action: ACTIONS[idx].id, wheelOpen: wheelOpen, hot: hotId,
        second: SECOND[idx2].id, wheel2Open: wheel2Open, hot2: hot2, wheel2Mode: wheel2Mode,
        available: available().map(function (a) { return a.id; }) }; }
    };
    try {
      if (window.verbMsg && !localStorage.getItem('tribes-wheel-seen8')) {
        localStorage.setItem('tribes-wheel-seen8', '1');
        setTimeout(function () {
          verbMsg('🎡 Hold the SMALL button: 🔨 Build lays roads, farms beside them, markets where they meet. ⚔️ Fight carries Thunder/Nova/Snare against packs of three. Raids are rarer now — trade pays better.');
        }, 1200);
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
