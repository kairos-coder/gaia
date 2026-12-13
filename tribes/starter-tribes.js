// Tribes starter tribes (v1.5.1) — additive module, sim untouched.
// Matthew pasted STARTER_TRIBES: Spear-Moot · Law-Garth · Ember-Seat.
// The three founding peoples of every new country, each with a road
// and a tangible house bonus wired into war/wilds (v1.5.0):
//   ⚔️ Spear-Moot — the moot of spears: starts with a hunting spear,
//      chief +20 health, militia cap 7 and harder-hitting, +4 fight.
//   ⚖️ Law-Garth — the law enclosure: palisade segments cost 2 wood,
//      +3 knowledge and +6 wood at founding.
//   🔥 Ember-Seat — the hearth seat: +10 stock, +4 berries, health
//      regen doubled, berries heal +45.
// Existing saves keep their tribe's name; identity follows title root.
(function () {
  'use strict';
  var STARTER_TRIBES = [
    { id: 'spear-moot', name: 'Spear-Moot', glyph: '⚔️', road: 'the Chief road',
      blurb: 'the moot of spears — war-band people',
      bonus: 'hunting spear in hand · chief +20 ❤️ · militia cap 7 · +4 fight damage' },
    { id: 'law-garth', name: 'Law-Garth', glyph: '⚖️', road: 'the Ealdorman road',
      blurb: 'the law enclosure — moot, wall and writ',
      bonus: 'palisade segments cost 2 🪵 · +3 knowledge · +6 🪵 at founding' },
    { id: 'ember-seat', name: 'Ember-Seat', glyph: '🔥', road: 'the Thane road',
      blurb: 'the hearth seat — fire kept through winter',
      bonus: '+10 🍖 stock · +4 🫐 · health regen doubled · berries heal +45 ❤️' }
  ];
  window.STARTER_TRIBES = STARTER_TRIBES;

  function house() { return (typeof HOUSE !== 'undefined' && HOUSE) ? HOUSE : null; }
  function starterByName(name) {
    for (var i = 0; i < STARTER_TRIBES.length; i++)
      if (STARTER_TRIBES[i].name === name) return STARTER_TRIBES[i];
    return null;
  }
  function starterForTitle(root) {
    return root === 'chief' ? STARTER_TRIBES[0]
      : root === 'ealdorman' ? STARTER_TRIBES[1] : STARTER_TRIBES[2];
  }

  // Rename the three founding peoples at tribe-choice (new countries).
  function dressChoice() {
    var box = document.getElementById('tribechoice');
    if (!box || typeof st === 'undefined' || !st) return;
    var btns = box.querySelectorAll('[data-tribe]');
    if (!btns.length || box.dataset.starterDressed === String(st.seed)) return;
    box.dataset.starterDressed = String(st.seed);
    var alive = st.tribes.filter(function (t) { return t.alive; });
    alive.slice(0, 3).forEach(function (t, i) {
      var s = STARTER_TRIBES[i];
      if (st.usedNames) { delete st.usedNames[t.name]; st.usedNames[s.name] = 1; }
      t.name = s.name;
      t.starterId = s.id;
    });
    Array.prototype.forEach.call(btns, function (b) {
      var t = st.tribes[parseInt(b.getAttribute('data-tribe'), 10) - 1];
      if (!t) return;
      var s = starterByName(t.name);
      if (s) {
        b.innerHTML = s.glyph + ' <b>' + s.name + '</b> · ' + Math.round(t.pop) +
          ' people · ' + t.cells.length + ' grounds' +
          '<span style="display:block;font-size:12.5px;font-weight:400;opacity:.85;margin-top:3px">' +
          s.blurb + ' — ' + s.road + '<br>' + s.bonus + '</span>';
      } else {
        b.textContent = t.name + ' · ' + Math.round(t.pop) + ' people · ' + t.cells.length + ' grounds';
      }
    });
    var sub = box.querySelector('.sub');
    if (sub && sub.textContent.indexOf('starter peoples') < 0)
      sub.textContent += ' Three starter peoples stand before you: Spear-Moot, Law-Garth, Ember-Seat.';
  }

  // One-time founding bonuses, keyed to the chosen people.
  function applyStarter() {
    var h = house();
    if (!h || typeof st === 'undefined' || !st || h.starterApplied) return;
    var t = st.tribes[h.tribeId - 1];
    if (!t) return;
    var s = starterByName(t.name) || starterForTitle(h.titleRoot);
    h.starterTribe = s.id;
    h.starterApplied = true;
    if (!h.war) h.war = { walls: {}, chiefHp: 100, chiefMax: 100, kills: 0,
      raidsSurvived: 0, wallsBuilt: 0, lastHurtAt: 0 };
    if (s.id === 'spear-moot') {
      if (!h.tools) h.tools = { rudAxe: true };
      h.tools.spear = true;
      h.war.chiefMax += 20;
      h.war.chiefHp = h.war.chiefMax;
    } else if (s.id === 'law-garth') {
      t.knowledge = (t.knowledge || 0) + 3;
      h.wood = (h.wood || 0) + 6;
    } else if (s.id === 'ember-seat') {
      t.stock += 10;
      h.berries = (h.berries || 0) + 4;
    }
    if (window.verbMsg) verbMsg(s.glyph + ' ' + s.name + ' — ' + s.blurb + '. ' + s.bonus + '.');
    if (window.saveWorld) saveWorld('starter-tribe');
  }

  function boot() {
    var box = document.getElementById('tribechoice');
    if (box && window.MutationObserver) {
      new MutationObserver(function () { dressChoice(); })
        .observe(box, { childList: true, subtree: false });
    }
    dressChoice();
    setInterval(function () { dressChoice(); applyStarter(); }, 900);
    window.STARTER = {
      tribes: STARTER_TRIBES,
      state: function () {
        var h = house();
        return { chosen: h ? h.starterTribe || null : null,
          names: (typeof st !== 'undefined' && st)
            ? st.tribes.filter(function (t) { return t.alive; }).slice(0, 3)
                .map(function (t) { return t.name; }) : [] };
      }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
