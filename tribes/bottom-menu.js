// Tribes bottom menu (v1.4.0; v1.9.0 roads/farms/markets choices) — additive module.
// Tribune: remove the square Selector; choices in the bottom menu by
// map location; houses/production at the home tribe; contact button
// for the other tribe; inventory + magic in the bottom beside Map/Keep.
// Bottom bar: Map | Choices | Inventory | Magic | Keep.
// The old Selector page becomes the Choices bottom sheet: contextual
// choices for where the chief stands first, then modes/house/tools.
(function () {
  'use strict';

  function boot() {
    var tabbar = document.getElementById('tabbar');
    var page = document.getElementById('selectorPage');
    if (!tabbar || !page || !window.SELECTOR) { setTimeout(boot, 300); return; }

    var css = document.createElement('style');
    css.textContent =
      /* Choices = bottom sheet over the map, not a full page */
      '#selectorPage{top:auto!important;bottom:64px!important;max-height:68dvh;' +
      'border-radius:22px 22px 0 0;border-top:2px solid rgba(232,201,106,.6);' +
      'box-shadow:0 -14px 44px rgba(0,0,0,.6);z-index:57!important}' +
      '#tabbar{z-index:60}' +
      '.tabbtn .tg{font-size:20px}' +
      '.tabbtn .tbadge{position:absolute;top:5px;right:calc(50% - 24px);background:#c8553d;color:#fff;' +
      'border-radius:50%;min-width:18px;height:18px;font-size:11px;line-height:18px;text-align:center;padding:0 3px}' +
      '#gmBtn{display:none!important}#invChip{display:none!important}' +
      '#gearSheet{bottom:72px!important;z-index:58!important}' +
      '#contactBanner{bottom:72px!important;z-index:59!important}' +
      '#choiceContext .ctxgrid{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:9px 0}' +
      '#choiceContext .ctxbtn{min-height:62px;margin:0;padding:10px;border-radius:15px;font-family:inherit;' +
      'font-size:15px;font-weight:700;text-align:left;background:rgba(42,32,14,.92);color:#f2ead8;' +
      'border:1px solid rgba(232,201,106,.65)}' +
      '#choiceContext .ctxbtn small{display:block;font-size:12px;font-weight:400;color:#cbb26a;margin-top:2px}' +
      '#choiceContext .ctxbtn:disabled{opacity:.45}' +
      '#choiceContext .ctxline{color:#c9cfda;font-size:13.5px;line-height:1.55;margin:6px 2px}' +
      '#choiceContext .ctxline b{color:#e8c96a}' +
      '#choiceContext .labrow{display:flex;gap:8px;margin:8px 0}' +
      '#choiceContext .labrow button{flex:1;min-height:48px;border-radius:13px;font-family:inherit;' +
      'font-size:13.5px;font-weight:700;background:rgba(22,30,42,.85);color:#f2ead8;' +
      'border:1px solid rgba(201,207,218,.35)}' +
      '#choiceContext .labrow button.on{background:linear-gradient(180deg,#f0d488,#c8a45a);color:#14100a}';
    document.head.appendChild(css);

    // ---- bottom bar: Map | Choices | Inventory | Magic | Keep ----
    tabbar.innerHTML =
      '<button class="tabbtn on" id="tabMap"><span class="tg">🗺️</span>Map</button>' +
      '<button class="tabbtn" id="tabChoices"><span class="tg">🧭</span>Choices' +
      '<span class="tabbadge" id="tabBadge" style="display:none">!</span></button>' +
      '<button class="tabbtn" id="tabInventory"><span class="tg">🎒</span>Inventory' +
      '<span class="tbadge" id="invBadge" style="display:none"></span></button>' +
      '<button class="tabbtn" id="tabMagic"><span class="tg">🔮</span>Magic</button>' +
      '<button class="tabbtn" id="tabKeep"><span class="tg">🏰</span>Keep</button>';

    // ---- Choices sheet: contextual choices first ----
    var h2 = page.querySelector('h2');
    if (h2) h2.textContent = 'CHOICES — WHERE YOU STAND';
    var ctx = document.createElement('div');
    ctx.id = 'choiceContext';
    page.insertBefore(ctx, page.children[1] || null);

    function house() { return (typeof HOUSE !== 'undefined' && HOUSE) ? HOUSE : null; }
    function tribe() {
      try { return (typeof myTribe === 'function') ? myTribe() : null; } catch (e) { return null; }
    }
    function esc(x) {
      return String(x).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    }
    function dist(a, b) {
      return Math.hypot((a % TW) - (b % TW), ((a / TW) | 0) - ((b / TW) | 0));
    }
    function plotNear(kind) {
      // nearest buildable plot around the chief (cleared first, then open/owned)
      var h = house(); if (!h || h.avatarCell < 0 || !window.COUNTRY6) return -1;
      var cx = h.avatarCell % TW, cy = (h.avatarCell / TW) | 0, best = -1, bd = 1e9;
      for (var y = Math.max(0, cy - 12); y <= Math.min(TH - 1, cy + 12); y++)
        for (var x = Math.max(0, cx - 12); x <= Math.min(TW - 1, cx + 12); x++) {
          var c = y * TW + x, d = Math.hypot(x - cx, y - cy);
          if (d > 12 || c === h.avatarCell) continue;
          if (st.geo[c] !== 1 || st.river[c] || st.work[c] !== 0) continue;
          if (COUNTRY6.isForest(c)) continue;
          if (h.roadCells && h.roadCells[c] !== undefined) continue;
          if (h.farmCells && h.farmCells.indexOf(c) >= 0) continue;
          if (h.marketCells && h.marketCells.indexOf(c) >= 0) continue;
          var score = d - (h.cleared && h.cleared[c] !== undefined ? 6 : 0) -
            (st.owner && st.owner[c] === h.tribeId ? 3 : 0) -
            ((kind === 'farm' || kind === 'market') && COUNTRY6.roadNear && COUNTRY6.roadNear(c, 2) ? 8 : 0);
          if (score < bd) { bd = score; best = c; }
        }
      return best;
    }

    function renderContext() {
      var h = house(), t = tribe();
      if (!h || !t || typeof st === 'undefined' || !st) {
        ctx.innerHTML = '<p class="ctxline">Found the country first — choices gather where your chief stands.</p>';
        return;
      }
      var cell = h.avatarCell;
      var reg = (window.COUNTRY6 && cell >= 0) ? COUNTRY6.regionAt(cell).name : 'the country';
      var home = (window.COUNTRY6 && COUNTRY6.homeCell) ? COUNTRY6.homeCell() : -1;
      var homeDist = (home >= 0 && cell >= 0) ? Math.round(dist(cell, home)) : -1;
      var atHome = homeDist >= 0 && homeDist <= 18;
      var houses = (h.houseCells || []).length, farms = (h.farmCells || []).length,
        markets = (h.marketCells || []).length;
      var eco = (window.COUNTRY6 && COUNTRY6.economyState) ? COUNTRY6.economyState() : null;
      var farmYield = 0;
      if (window.COUNTRY6) (h.farmCells || []).forEach(function (c) { farmYield += COUNTRY6.farmYield(c); });
      var lab = t.labour || { sow: 0.4, hunt: 0.25, build: 0.35 };
      var avail = (window.CONTROLS && CONTROLS.contextActions) ? CONTROLS.contextActions() : [];
      var contact = null;
      try { if (window.COURT && COURT.nearestContact) contact = COURT.nearestContact(); } catch (e) {}
      var hiddenLine = '';
      try {
        if (window.HIDDEN) {
          var hs = HIDDEN.state();
          hiddenLine = '<p class="ctxline">✨ Hidden things found <b>' + hs.found + '/' + hs.total +
            '</b>' + (hs.nearest ? ' · rumour: something lies <b>' + hs.nearest.dist +
            ' cells ' + hs.nearest.dir + '</b>' : ' · the country is picked clean') + '</p>' +
            '<div class="ctxgrid"><button class="ctxbtn" id="ctxSeek">✨ Seek the hidden thing<small>walk the rumour — caches, relics, staff shrines</small></button></div>';
        }
      } catch (e) {}
      var html = '<p class="ctxline">📍 <b>' + esc(reg) + '</b>' +
        (homeDist >= 0 ? ' · home tribe ' + (atHome ? '<b>here</b>' : homeDist + ' cells off') : '') +
        ' · ground offers: <b>' + avail.join(' · ') + '</b></p>';
      // houses + production at the home tribe
      html += '<h2>🏠 HOME TRIBE — HOUSES &amp; PRODUCTION</h2>' +
        '<p class="ctxline">👥 <b>' + Math.round(t.pop) + '</b> people · 🍖 <b>' + Math.round(t.stock) +
        '</b> stock · 🪵 <b>' + (h.wood || 0) + '</b> · 🪨 <b>' + (h.stone || 0) + '</b> · 🫐 <b>' +
(h.berries || 0) + '</b> · ◆ <b>' + (h.flint || 0) + '</b> flint · 🌿 <b>' + (h.brush || 0) + '</b> brush<br>🛤️ <b>' + (h.roads || []).length + '</b> roads · 🌾 <b>' + farms + '</b> farms (≈' +
        Math.round(farmYield * 10) / 10 + ' food/season' +
        (eco ? ', ' + eco.roadFarms + ' beside roads' : '') + ') · 🏪 <b>' + markets +
        '</b> markets' + (eco && markets ? ' (≈+' + eco.marketTrade + ' trade/season, ' +
        eco.linkedMarkets + ' road-linked)' : '') + ' · 🏠 <b>' + houses + '</b> houses</p>' +
        '<p class="ctxline">🛤️ Roads first, 🌾 farms beside them (+1 yield), 🏪 markets where they meet (trade + knowledge; neighbours trade instead of raid).</p>' +
        '<div class="ctxgrid">' +
        '<button class="ctxbtn" id="ctxRoad"' + (avail.indexOf('road') >= 0 ? '' : ' disabled') +
        '>🛤️ Lay road<small>' + (avail.indexOf('road') >= 0 ? '1 🪨/🪵 · farms & markets want roads' : 'clear forest first') + '</small></button>' +
        '<button class="ctxbtn" id="ctxFarm">🌾 Lay farm<small>4 🪵 · beside a road +1 yield</small></button>' +
        '<button class="ctxbtn" id="ctxMarket">🏪 Build market<small>8 🪵+3 🍖 · needs road beside + farm near</small></button>' +
        '<button class="ctxbtn" id="ctxHouse">🏠 Raise house<small>6 🪵 · nearest clear plot' +
        (atHome ? ' at home' : ' — run home or clear ground') + '</small></button>' +
        '</div>' +
        '<div class="ctxgrid">' +
        '<button class="ctxbtn" id="ctxContact">' + (contact
          ? '🤝 Contact the ' + esc(contact.name) + '<small>in range — parley, trade, challenge, their keep</small>'
          : '🤝 Contact neighbour<small>march to another tribe — button wakes in range</small>') + '</button>' +
        '</div>' +
        '<div class="ctxgrid">' +
        '<button class="ctxbtn" id="ctxKnapp">◆ Knapp flint<small>houses knapp stone → flint edges, once/season</small></button>' +
        '<button class="ctxbtn" id="ctxSpear">🗡️ Make hunting spear<small>2 🪵 + 1 ◆ · houses make spears</small></button>' +
        '<button class="ctxbtn" id="ctxPick">⛏️ Make stone pick<small>2 🪵 + 2 🪨 · work deposits properly</small></button>' +
        '<button class="ctxbtn" id="ctxBrush">🌿 Collect brush<small>woodcutter gather · hafts rudimentary axes</small></button>' +
        '<button class="ctxbtn" id="ctxThunder">🌩️ Thunderclap<small>group power · whole pack of three</small></button>' +
        '</div>' +
        '<p class="ctxline">Labour of the ' + esc(t.name) + ' — bend it:</p>' +
        '<div class="labrow">' +
        '<button data-lab="sow" class="' + (lab.sow >= 0.5 ? 'on' : '') + '">🌾 Sow ' + Math.round(lab.sow * 100) + '%</button>' +
        '<button data-lab="hunt" class="' + (lab.hunt >= 0.45 ? 'on' : '') + '">🦌 Hunt ' + Math.round(lab.hunt * 100) + '%</button>' +
        '<button data-lab="build" class="' + (lab.build >= 0.45 ? 'on' : '') + '">🔨 Build ' + Math.round(lab.build * 100) + '%</button>' +
        '</div>' + hiddenLine;
      ctx.innerHTML = html;
      var bseek = document.getElementById('ctxSeek');
      if (bseek) bseek.addEventListener('click', function () {
        SELECTOR.showTab('map'); setOn('tabMap');
        if (window.HIDDEN) HIDDEN.seek();
      });
      var bh = document.getElementById('ctxHouse');
      if (bh) bh.addEventListener('click', function () {
        var c = plotNear('house');
        if (c < 0) { if (window.verbMsg) verbMsg('🏠 No clear plot near — chop a clearing at home first.'); return; }
        if (window.COUNTRY6.buildHouse(c)) h.housesBuilt = (h.housesBuilt || 0) + 1;
        renderContext();
      });
      var bf = document.getElementById('ctxFarm');
      if (bf) bf.addEventListener('click', function () {
        var c = plotNear('farm');
        if (c < 0) { if (window.verbMsg) verbMsg('🌾 No clear plot near — chop a clearing first.'); return; }
        window.COUNTRY6.buildFarm(c);
        renderContext();
      });
      var bmk = document.getElementById('ctxMarket');
      if (bmk) bmk.addEventListener('click', function () {
        var c = plotNear('market');
        if (c < 0) { if (window.verbMsg) verbMsg('🏪 No clear plot near — clear ground beside a road and a farm.'); return; }
        window.COUNTRY6.buildMarket(c);
        renderContext();
      });
      var bth = document.getElementById('ctxThunder');
      if (bth) bth.addEventListener('click', function () {
        SELECTOR.showTab('map'); setOn('tabMap');
        if (window.WAR) WAR.power('thunder');
      });
      var br = document.getElementById('ctxRoad');
      if (br) br.addEventListener('click', function () {
        if (window.CONTROLS) CONTROLS.layRoad();
        renderContext();
      });
      var bc = document.getElementById('ctxContact');
      if (bc) bc.addEventListener('click', function () {
        if (contact && window.COURT) { SELECTOR.showTab('map'); COURT.openContact(contact.id); return; }
        // march to the nearest other tribe; contact button wakes in range
        var best = null, bd = 1e9;
        st.tribes.forEach(function (o) {
          if (!o.alive || o.id === h.tribeId || typeof tribeCentroid !== 'function') return;
          var c = tribeCentroid(o); if (c < 0) return;
          var d = dist(cell, c); if (d < bd) { bd = d; best = { tribe: o, cell: c }; }
        });
        if (!best) { if (window.verbMsg) verbMsg('No neighbour stands in this country.'); return; }
        SELECTOR.showTab('map');
        if (window.CONTROLS) CONTROLS.walkTo(best.cell);
        if (window.verbMsg) verbMsg('🤝 Marching to the ' + best.tribe.name +
          ' (' + Math.round(bd) + ' cells) — the Contact button wakes inside their ring.');
      });
      [['ctxKnapp', function () { return CONTROLS.knappFlint(); }],
       ['ctxSpear', function () { return CONTROLS.craft('spear'); }],
       ['ctxPick', function () { return CONTROLS.craft('pick'); }],
       ['ctxBrush', function () { return CONTROLS.collectBrush(); }]].forEach(function (pair) {
        var el = document.getElementById(pair[0]);
        if (el) el.addEventListener('click', function () {
          if (window.CONTROLS) pair[1]();
          renderContext();
        });
      });
      Array.prototype.forEach.call(ctx.querySelectorAll('[data-lab]'), function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-lab');
          t.labour = k === 'sow' ? { sow: 0.6, hunt: 0.15, build: 0.25 }
            : k === 'hunt' ? { sow: 0.25, hunt: 0.55, build: 0.2 }
            : { sow: 0.3, hunt: 0.15, build: 0.55 };
          if (window.verbMsg) verbMsg('Labour bent to ' + k + ' — production follows the bend next season.');
          if (window.saveWorld) saveWorld('labour');
          renderContext();
        });
      });
    }

    // ---- tab behaviour ----
    function setOn(id) {
      ['tabMap', 'tabChoices', 'tabInventory', 'tabMagic', 'tabKeep'].forEach(function (x) {
        var el = document.getElementById(x);
        if (el) el.classList.toggle('on', x === id);
      });
    }
    function closePanels() {
      var gear = document.getElementById('gearSheet');
      if (gear) gear.style.display = 'none';
      if (window.GLYPH_MAGE) GLYPH_MAGE.close();
    }
    document.getElementById('tabMap').addEventListener('click', function () {
      closePanels(); SELECTOR.showTab('map'); setOn('tabMap');
    });
    document.getElementById('tabChoices').addEventListener('click', function () {
      var open = page.classList.contains('open');
      closePanels();
      if (open) { SELECTOR.showTab('map'); setOn('tabMap'); }
      else { renderContext(); SELECTOR.showTab('selector'); setOn('tabChoices'); }
    });
    document.getElementById('tabInventory').addEventListener('click', function () {
      SELECTOR.showTab('map');
      if (window.GLYPH_MAGE) GLYPH_MAGE.close();
      var open = window.CONTROLS && CONTROLS.toggleGear();
      setOn(open ? 'tabInventory' : 'tabMap');
    });
    document.getElementById('tabMagic').addEventListener('click', function () {
      SELECTOR.showTab('map');
      var gear = document.getElementById('gearSheet');
      if (gear) gear.style.display = 'none';
      var open = window.GLYPH_MAGE && GLYPH_MAGE.toggle();
      setOn(open ? 'tabMagic' : 'tabMap');
    });
    document.getElementById('tabKeep').addEventListener('click', function () {
      if (/^https?:$/.test(location.protocol)) { location.href = '../inheritance/?from=tribes&v=7'; return; }
      if (window.verbMsg) verbMsg('🏰 The Keep lives on Gaia: kairos-coder.github.io/gaia/inheritance/ — enter it in the browser build.');
    });

    // ---- contact button + inventory badge, polled (not only while walking) ----
    setInterval(function () {
      var h = house();
      var badge = document.getElementById('invBadge');
      if (badge && h) {
        var n = (h.wood || 0) + (h.stone || 0) + (h.berries || 0);
        badge.style.display = n ? 'block' : 'none';
        badge.textContent = n;
      }
      try {
        if (h && window.COURT && COURT.nearestContact && SELECTOR.tab() === 'map') {
          var nc = COURT.nearestContact();
          if (nc && !COURT.contactDone(nc.id)) window.__contactReady = { id: nc.id, name: nc.name };
          else if (window.__contactReady && (!nc || COURT.contactDone(window.__contactReady.id)))
            window.__contactReady = null;
        }
      } catch (e) {}
      if (page.classList.contains('open')) renderContext();
    }, 1600);

    renderContext();
    window.BOTTOM_MENU = {
      renderContext: renderContext,
      tabs: ['map', 'choices', 'inventory', 'magic', 'keep'],
      state: function () {
        return { tab: SELECTOR.tab(), choicesOpen: page.classList.contains('open'),
          squareSelector: !!document.getElementById('tabSelector') };
      }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
