// Tribes action wheel (v1.1.0) — additive module, sim untouched.
// Tribune: keep the hunt selector. One circle switches the action,
// the other circle acts. Hold the Act button and the action wheel
// opens: slide to Chop / Hunt / Cast, release to select.
//   Tap Act        -> do the selected action
//   Tap Switch     -> cycle Chop -> Hunt -> Cast
//   Hold Act       -> wheel; slide + release selects (or tap an item)
//   Keys: Q cycle · 1/2/3 select · Space act
(function () {
  'use strict';
  var ACTIONS = [
    { id: 'chop', glyph: '🪓', label: 'Chop', run: function () { return window.CONTROLS && CONTROLS.quickChop(); } },
    { id: 'hunt', glyph: '🦌', label: 'Hunt', run: function () { return window.CONTROLS && CONTROLS.hunt(); } },
    { id: 'cast', glyph: '✨', label: 'Cast', run: function () { return window.CONTROLS && CONTROLS.castAction(); } }
  ];
  var idx = 0;
  try {
    var saved = localStorage.getItem('tribes-action');
    for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === saved) idx = i;
  } catch (e) {}

  function boot() {
    var act = document.getElementById('quickChop');
    var cast = document.getElementById('quickCast');
    var wrap = document.getElementById('quickActions');
    if (!act || !wrap) { setTimeout(boot, 300); return; }
    if (cast) cast.style.display = 'none'; // Cast lives on the wheel now
    // fresh node drops the old click-to-chop listener; the wheel owns Act.
    // (No actGlyph/actLabel ids in our render, so updateHud leaves it be.)
    var fresh = act.cloneNode(false);
    act.parentNode.replaceChild(fresh, act);
    act = fresh;

    var css = document.createElement('style');
    css.textContent =
      '#quickActions{gap:10px}' +
      '#quickChop{width:88px;height:88px;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
      '#quickChop .qg{font-size:32px}' +
      '#quickChop.holding{transform:scale(.93);border-color:#ffe9a8;box-shadow:0 0 0 6px rgba(232,201,106,.25),0 8px 26px rgba(0,0,0,.55)}' +
      '#actSwitch{width:58px;height:58px;border-radius:50%;font-family:inherit;font-weight:700;margin:0;' +
      'background:radial-gradient(circle at 50% 38%,rgba(58,44,26,.92),rgba(16,20,29,.92) 72%);' +
      'border:2px solid rgba(200,164,90,.75);color:#f2ead8;box-shadow:0 6px 20px rgba(0,0,0,.5);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;touch-action:manipulation}' +
      '#actSwitch .qg{font-size:20px;line-height:1}#actSwitch .ql{font-size:9px;color:#e8c96a}' +
      '#actSwitch:active{transform:scale(.93)}' +
      '#actionWheel{position:fixed;right:14px;bottom:146px;width:88px;height:88px;z-index:65;pointer-events:none;display:none}' +
      '#actionWheel.open{display:block}' +
      '.wheelItem{position:absolute;left:50%;top:50%;width:66px;height:66px;margin:-33px 0 0 -33px;border-radius:50%;' +
      'font-family:inherit;font-weight:700;background:radial-gradient(circle at 50% 38%,rgba(58,44,26,.96),rgba(16,20,29,.96) 72%);' +
      'border:2.5px solid rgba(200,164,90,.8);color:#f2ead8;box-shadow:0 8px 26px rgba(0,0,0,.6);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;pointer-events:auto;' +
      'opacity:0;transform:translate(0,0) scale(.5);transition:transform .16s ease,opacity .16s ease,border-color .1s}' +
      '.wheelItem .qg{font-size:25px;line-height:1}.wheelItem .ql{font-size:11px;color:#e8c96a}' +
      '#actionWheel.open .wheelItem{opacity:1}' +
      '.wheelItem.hot{border-color:#ffe9a8;box-shadow:0 0 0 5px rgba(232,201,106,.35),0 8px 26px rgba(0,0,0,.6)}' +
      '.wheelItem.cur{border-color:#e8c96a;background:radial-gradient(circle at 50% 38%,rgba(120,92,40,.96),rgba(40,32,16,.96) 72%)}';
    document.head.appendChild(css);

    // switch circle sits above the Act circle
    var sw = document.createElement('button');
    sw.id = 'actSwitch';
    sw.setAttribute('aria-label', 'Switch action');
    wrap.insertBefore(sw, act);

    // wheel, anchored on the Act button's box
    var wheel = document.createElement('div');
    wheel.id = 'actionWheel';
    document.body.appendChild(wheel);
    // arc up-left from the bottom-right corner: Hunt up, Chop up-left, Cast left
    var ANGLES = { hunt: -90, chop: -140, cast: 180 };
    var RADIUS = 118;
    var items = {};
    ACTIONS.forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'wheelItem';
      b.dataset.action = a.id;
      b.setAttribute('aria-label', a.label);
      b.innerHTML = '<span class="qg">' + a.glyph + '</span><span class="ql">' + a.label + '</span>';
      var rad = ANGLES[a.id] * Math.PI / 180;
      b.dataset.dx = Math.round(Math.cos(rad) * RADIUS);
      b.dataset.dy = Math.round(Math.sin(rad) * RADIUS);
      wheel.appendChild(b);
      items[a.id] = b;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        select(a.id, true);
        closeWheel();
      });
    });

    function render() {
      var a = ACTIONS[idx], next = ACTIONS[(idx + 1) % ACTIONS.length];
      act.innerHTML = '<span class="qg">' + a.glyph + '</span><span class="ql">' + a.label + '</span>';
      act.setAttribute('aria-label', a.label + ' — tap to act, hold for action wheel');
      sw.innerHTML = '<span class="qg">' + next.glyph + '</span><span class="ql">Switch</span>';
      ACTIONS.forEach(function (x) { items[x.id].classList.toggle('cur', x.id === a.id); });
    }
    function select(id, announce) {
      for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === id) idx = i;
      try { localStorage.setItem('tribes-action', ACTIONS[idx].id); } catch (e) {}
      if (typeof HOUSE !== 'undefined' && HOUSE) HOUSE.action = ACTIONS[idx].id;
      render();
      if (announce && window.verbMsg)
        verbMsg(ACTIONS[idx].glyph + ' ' + ACTIONS[idx].label + ' selected — tap the big button to act.');
    }
    function cycle() { select(ACTIONS[(idx + 1) % ACTIONS.length].id, true); }
    function doAct() { ACTIONS[idx].run(); }

    var wheelOpen = false, hotId = null;
    function openWheel() {
      wheelOpen = true; hotId = null;
      wheel.classList.add('open');
      ACTIONS.forEach(function (a) {
        var b = items[a.id];
        b.style.transform = 'translate(' + b.dataset.dx + 'px,' + b.dataset.dy + 'px) scale(1)';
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
      ACTIONS.forEach(function (a) {
        var d = Math.abs(((ang - ANGLES[a.id] + 540) % 360) - 180);
        if (d < bd) { bd = d; best = a.id; }
      });
      return bd <= 55 ? best : null;
    }
    function setHot(id) {
      hotId = id;
      ACTIONS.forEach(function (a) { items[a.id].classList.toggle('hot', a.id === id); });
    }

    // hold-to-open on the Act button; quick tap acts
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
        // released on the button: wheel stays open, tap an item or elsewhere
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

    sw.addEventListener('click', function (e) { e.stopPropagation(); cycle(); });
    document.addEventListener('pointerdown', function (e) {
      if (wheelOpen && !wheel.contains(e.target) && e.target !== act && !act.contains(e.target)) closeWheel();
    }, true);

    window.addEventListener('keydown', function (e) {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      var k = e.key.toLowerCase();
      if (k === 'q') cycle();
      else if (k === '1') select('chop', true);
      else if (k === '2') select('hunt', true);
      else if (k === '3') select('cast', true);
      else if (k === ' ' && e.target === document.body) { e.preventDefault(); doAct(); }
      else if (k === 'escape' && wheelOpen) closeWheel();
    });

    render();
    window.ACTION_WHEEL = {
      select: select, cycle: cycle, act: doAct,
      open: openWheel, close: closeWheel,
      state: function () { return { action: ACTIONS[idx].id, wheelOpen: wheelOpen, hot: hotId }; }
    };
    if (window.verbMsg && !localStorage.getItem('tribes-wheel-seen')) {
      try { localStorage.setItem('tribes-wheel-seen', '1'); } catch (e) {}
      setTimeout(function () {
        verbMsg('🎡 Tap the big button to act. Hold it for the action wheel — Chop, Hunt, Cast. Small circle switches.');
      }, 1200);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
