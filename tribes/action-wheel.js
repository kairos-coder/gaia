// Tribes action wheel (v1.4.0) — additive module, sim untouched.
// Tribune: keep the hunt selector; second button IS Cast.
// v1.4: the wheel grows with the ground — Chop/Hunt always, plus
// Pick berries (forest understory), Mine (high rock) and Road
// (a cleared plot in reach) when the country offers them.
//   Tap Act (big)    -> do the selected action
//   Tap Cast (small) -> cast the readied spell, directly
//   Hold Act         -> wheel; slide to an action, release to select
//   Keys: Q cycle · 1 Chop · 2 Hunt · 4 Pick · 5 Mine · 6 Road · 7 Brush · 8 Fight · 9 Wall
//         3 or V cast · Space act
(function () {
  'use strict';
  var ACTIONS = [
    { id: 'chop', glyph: '🪓', label: 'Chop', run: function () { return window.CONTROLS && CONTROLS.quickChop(); } },
    { id: 'hunt', glyph: '🦌', label: 'Hunt', run: function () { return window.CONTROLS && CONTROLS.hunt(); } },
    { id: 'pick', glyph: '🫐', label: 'Pick', run: function () { return window.CONTROLS && CONTROLS.pickBerries(); } },
    { id: 'collect', glyph: '🌿', label: 'Brush', run: function () { return window.CONTROLS && CONTROLS.collectBrush(); } },
    { id: 'mine', glyph: '⛏️', label: 'Mine', run: function () { return window.CONTROLS && CONTROLS.mine(); } },
    { id: 'road', glyph: '🛤️', label: 'Road', run: function () { return window.CONTROLS && CONTROLS.layRoad(); } },
    { id: 'fight', glyph: '⚔️', label: 'Fight', run: function () { return window.CONTROLS && CONTROLS.fight && CONTROLS.fight(); } },
    { id: 'wall', glyph: '🧱', label: 'Wall', run: function () { return window.CONTROLS && CONTROLS.buildWall && CONTROLS.buildWall(); } }
  ];
  var CAST = { id: 'cast', glyph: '✨', label: 'Cast', run: function () { return window.CONTROLS && CONTROLS.castAction(); } };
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
      '#actionWheel{position:fixed;right:14px;bottom:146px;width:88px;height:88px;z-index:65;pointer-events:none;display:none}' +
      '#actionWheel.open{display:block}' +
      '.wheelItem{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;' +
      'font-family:inherit;font-weight:700;background:radial-gradient(circle at 50% 38%,rgba(58,44,26,.96),rgba(16,20,29,.96) 72%);' +
      'border:2.5px solid rgba(200,164,90,.8);color:#f2ead8;box-shadow:0 8px 26px rgba(0,0,0,.6);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;pointer-events:auto;' +
      'opacity:0;transform:translate(0,0) scale(.5);transition:transform .16s ease,opacity .16s ease,border-color .1s}' +
      '.wheelItem .qg{font-size:24px;line-height:1}.wheelItem .ql{font-size:11px;color:#e8c96a}' +
      '#actionWheel.open .wheelItem{opacity:1}' +
      '.wheelItem.hot{border-color:#ffe9a8;box-shadow:0 0 0 5px rgba(232,201,106,.35),0 8px 26px rgba(0,0,0,.6)}' +
      '.wheelItem.cur{border-color:#e8c96a;background:radial-gradient(circle at 50% 38%,rgba(120,92,40,.96),rgba(40,32,16,.96) 72%)}';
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
        items[a.id].innerHTML = '<span class="qg">' + glyphFor(a) + '</span><span class="ql">' + a.label + '</span>';
      });
      return avail;
    }

    function render() {
      var a = ACTIONS[idx];
      act.innerHTML = '<span class="qg">' + glyphFor(a) + '</span><span class="ql">' + a.label + '</span>';
      act.setAttribute('aria-label', a.label + ' — tap to act, hold for action wheel');
      sw.innerHTML = '<span class="qg">' + CAST.glyph + '</span><span class="ql">' + CAST.label + '</span>';
      ACTIONS.forEach(function (x) { items[x.id].classList.toggle('cur', x.id === a.id); });
    }
    function select(id, announce) {
      for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === id) idx = i;
      try { localStorage.setItem('tribes-action', ACTIONS[idx].id); } catch (e) {}
      if (typeof HOUSE !== 'undefined' && HOUSE) HOUSE.action = ACTIONS[idx].id;
      try { if (window.CONTROLS && CONTROLS.equipFor) CONTROLS.equipFor(ACTIONS[idx].id); } catch (e) {}
      render();
      if (announce && window.verbMsg)
        verbMsg(glyphFor(ACTIONS[idx]) + ' ' + ACTIONS[idx].label + ' selected — tap the big button to act.');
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

    sw.addEventListener('click', function (e) { e.stopPropagation(); if (wheelOpen) closeWheel(); CAST.run(); });
    document.addEventListener('pointerdown', function (e) {
      if (wheelOpen && !wheel.contains(e.target) && e.target !== act && !act.contains(e.target)) closeWheel();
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
      else if (k === ' ' && e.target === document.body) { e.preventDefault(); doAct(); }
      else if (k === 'escape' && wheelOpen) closeWheel();
    });

    layout(); render();
    setInterval(render, 1500); // bow glyph follows the equipped weapon
    window.ACTION_WHEEL = {
      select: select, cycle: cycle, act: doAct, cast: function () { return CAST.run(); },
      open: openWheel, close: closeWheel, available: function () {
        return available().map(function (a) { return a.id; }); },
      state: function () { return { action: ACTIONS[idx].id, wheelOpen: wheelOpen, hot: hotId,
        available: available().map(function (a) { return a.id; }) }; }
    };
    try {
      if (window.verbMsg && !localStorage.getItem('tribes-wheel-seen4')) {
        localStorage.setItem('tribes-wheel-seen4', '1');
        setTimeout(function () {
          verbMsg('🎡 Hold the big button: the wheel offers what the ground offers — Chop, Hunt, Pick 🫐 / Mine ⛏️ / Road 🛤️, and ⚔️ Fight / 🧱 Wall when foes or home are near.');
        }, 1200);
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
