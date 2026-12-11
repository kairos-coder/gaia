/* Inheritance UI — thin shell over inheritance.js (the engine).
   All rules live in the engine; this file only renders and taps.
   That separation is what makes the Tribes merge a wiring job. */
(function () {
  'use strict';
  var I = window.Inheritance;
  var SAVE_KEY = 'inheritance-sim-v1';
  var state = null, selectedId = 0;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) {
    return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }
  function house() { return I.houseById(state, state.playerHouseId); }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(t._h); t._h = setTimeout(function () { t.style.display = 'none'; }, 4200);
  }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }
  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) { var s = JSON.parse(raw); if (s && s.houses && s.persons) return s; }
    } catch (e) {}
    return null;
  }
  function newHouse() {
    var seed = parseInt(document.getElementById('seedIn').value, 10);
    if (isNaN(seed)) seed = 2026;
    state = I.createState({ seed: seed,
      titleRoot: document.getElementById('rootSel').value,
      law: document.getElementById('lawSel').value });
    selectedId = house().chiefId;
    save(); render();
    toast('A new house stands. Marry, secure an heir, grow the name.');
  }
  function traitHtml(p) {
    return '<div class="traits">' + p.traits.map(function (v, i) {
      var cls = v > 0 ? 'pos' : v < 0 ? 'neg' : '';
      return '<span class="' + cls + '">' + I.TRAIT_NAMES[i] + ' ' +
             (v > 0 ? '+1' : v < 0 ? '−1' : '0') + '</span>';
    }).join('') + '</div>';
  }

  function render() {
    var h = house(), chief = I.chiefOf(state, h);
    var heir = I.heir(state, h);
    document.getElementById('dateline').textContent =
      I.SEASONS[state.season] + ' · Year ' + state.year + ' · House ' + h.name +
      ' · ' + I.LAWS[h.law].label + ' · holdings ' + h.holdings +
      ' · seed ' + state.seed + ' · hash ' + I.stateHash(state);
    document.getElementById('lawSel').value = h.law;

    var spouse = I.personById(state, chief.spouse);
    var regent = I.personById(state, h.regentId);
    document.getElementById('throne').innerHTML =
      '<div class="seat">👑</div>' +
      '<div class="chiefname">' + esc(I.titleOf(state, h, chief)) + ' ' + esc(chief.name) +
        (chief.epithet ? ' <i>' + esc(chief.epithet) + '</i>' : '') + '</div>' +
      '<div class="meta">age ' + I.ageOf(state, chief) + ' · prestige ' + chief.prestige +
        ' · support ' + chief.support +
        (I.alive(spouse) ? ' · married to ' + esc(spouse.name) : ' · unmarried') +
        (regent ? ' · <b>regency of ' + esc(regent.name) + '</b>' : '') + '</div>' +
      '<div class="meta">' + (heir
        ? 'Heir by law: <b>' + esc(heir.p.name) + '</b> (claim ' + heir.s.total + ')'
        : 'No heir. The seat is exposed.') + '</div>';

    var court = I.claimants(state, h).slice(0, 8);
    document.getElementById('court').innerHTML = court.map(function (c) {
      var cls = heir && heir.p.id === c.p.id ? 'heir' : (c.s.band > 0 ? 'rival' : '');
      return '<span class="chip ' + cls + '" data-person="' + c.p.id + '">' +
        esc(c.p.name) + ' · ' + c.s.total + '</span>';
    }).join('') || '<span class="meta">No claimants at court.</span>';

    var showDead = document.getElementById('showDead').checked;
    var tree = I.familyTree(state, h).filter(function (p) { return showDead || p.alive; });
    var gens = {};
    tree.forEach(function (p) { (gens[p.generation] = gens[p.generation] || []).push(p); });
    document.getElementById('tree').innerHTML = Object.keys(gens)
      .sort(function (a, b) { return a - b; }).map(function (g) {
        return '<div class="gen"><div class="genlabel">Generation ' + (+g + 1) +
          '</div><div class="row">' + gens[g].map(function (p) {
            var cls = !p.alive ? 'dead' : p.isChief ? 'chief' : p.isHeir ? 'heir'
                    : (p.claimBand > 0 ? 'rival' : '');
            return '<div class="card ' + cls + '" data-person="' + p.id + '">' +
              '<div class="nm">' + (p.isChief ? '👑 ' : p.isHeir ? '⭐ ' : '') +
                (p.sex === 'f' ? '♀ ' : '♂ ') + esc(p.name) +
                (p.claim != null ? '<span class="badge' + (p.claimBand > 0 ? ' red' : '') +
                  '">claim ' + p.claim + '</span>' : '') + '</div>' +
              '<div class="mt">' + (p.alive ? 'age ' + p.age : '† aged ' + p.deathAge) +
                ' · ' + esc(p.role) + (p.exiled ? ' · exiled' : '') +
                (p.isRegent ? ' · regent' : '') + '</div></div>';
          }).join('') + '</div></div>';
      }).join('');

    document.getElementById('events').innerHTML = state.events
      .filter(function (e) { return e.houseId === h.id; }).slice(0, 60)
      .map(function (e) {
        return '<div><span class="when">Y' + e.year + ' ' + I.SEASONS[e.season] +
               '</span> ' + esc(e.text) + '</div>';
      }).join('') || '<div class="meta">The chronicle is unwritten.</div>';

    document.getElementById('neighbours').innerHTML = state.houses
      .filter(function (x) { return x.id !== h.id; })
      .map(function (x) {
        var c = I.chiefOf(state, x), standing = h.alliances[x.id] || 0;
        return '<div style="padding:.35rem 0;border-bottom:1px dotted #2c4a6b">' +
          '<b>' + esc(x.name) + '</b> <span class="meta">' +
          (I.alive(c) ? esc(I.titleOf(state, x, c)) + ' ' + esc(c.name) +
            ', age ' + I.ageOf(state, c) : 'seat empty') +
          ' · ' + I.LAWS[x.law].label + ' · standing ' +
          (standing > 0 ? '<span class="pos">allied +1</span>' : standing < 0
            ? '<span class="neg">grievance −1</span>' : 'neutral 0') + '</span></div>';
      }).join('');

    renderDetail();
    Array.prototype.forEach.call(document.querySelectorAll('[data-person]'), function (el) {
      el.addEventListener('click', function () {
        selectedId = +el.getAttribute('data-person'); renderDetail();
        document.getElementById('detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
  }

  function renderDetail() {
    var h = house(), p = I.personById(state, selectedId) || I.chiefOf(state, h);
    if (!p) return;
    selectedId = p.id;
    var spouse = I.personById(state, p.spouse);
    var father = I.personById(state, p.father), mother = I.personById(state, p.mother);
    var kids = I.childrenOf(state, p).filter(function (c) { return I.alive(c); });
    var claim = I.alive(p) && p.id !== h.chiefId && I.bloodScore(state, h, p) >= 14
      ? I.claimantScore(state, h, p) : null;
    var isChief = p.id === h.chiefId;
    document.getElementById('detail').innerHTML =
      '<div class="chiefname" style="font-size:1.25rem">' +
        (isChief ? '👑 ' : '') + esc(p.name) +
        (p.epithet ? ' <i>' + esc(p.epithet) + '</i>' : '') + '</div>' +
      '<div class="meta">' + (I.alive(p) ? 'age ' + I.ageOf(state, p) : '† aged ' + p.deathAge) +
        ' · ' + esc(p.role) + (p.exiled ? ' · exiled' : '') +
        (father ? ' · child of ' + esc(father.name) : '') +
        (mother ? ' and ' + esc(mother.name) : '') +
        (I.alive(spouse) ? ' · married to ' + esc(spouse.name) : '') +
        (kids.length ? ' · ' + kids.length + ' living children' : '') + '</div>' +
      traitHtml(p) +
      '<div class="meta">prestige ' + p.prestige + ' · support ' + p.support +
        ' · grievance ' + p.grievance +
        (claim ? ' · <b>claim ' + claim.total + '</b> (blood ' + claim.blood + ')' : '') + '</div>' +
      (p.memory.length ? '<div style="margin-top:.5rem"><b>They remember:</b><br>' +
        p.memory.map(function (m) { return '· ' + esc(m); }).join('<br>') + '</div>' : '') +
      (I.alive(p) && !isChief ?
        '<div class="actions">' +
        '<button data-act="listen">+1 Listen</button>' +
        '<button data-act="talk">0 Talk</button>' +
        '<button data-act="rebuke">−1 Rebuke</button>' +
        '<button data-act="designate">⭐ Designate heir</button>' +
        '<button data-act="challenge">⚔ Challenge seat</button>' +
        '<button data-act="exile">🚪 Exile</button>' +
        (!I.alive(spouse) ? '<button data-act="marry">💍 Marry…</button>' : '') +
        '</div>' : '');
    Array.prototype.forEach.call(document.querySelectorAll('#detail [data-act]'), function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act'), r = null;
        if (act === 'listen') r = I.interact(state, h, p.id, 1);
        else if (act === 'talk') r = I.interact(state, h, p.id, 0);
        else if (act === 'rebuke') r = I.interact(state, h, p.id, -1);
        else if (act === 'designate') r = I.designateHeir(state, h, p.id);
        else if (act === 'challenge') r = I.challenge(state, h, p.id);
        else if (act === 'exile') r = I.exile(state, h, p.id);
        else if (act === 'marry') { openMarry(p.id); return; }
        if (r) toast(r.msg);
        save(); render();
      });
    });
  }

  function openMarry(personId) {
    var h = house(), person = I.personById(state, personId);
    if (!person || I.alive(I.personById(state, person.spouse))) {
      toast(person ? person.name + ' is already married.' : 'No one to marry.'); return;
    }
    var cands = I.marriageCandidates(state, h, person);
    document.getElementById('candList').innerHTML = cands.map(function (c, i) {
      return '<button class="cand" data-cand="' + i + '"><b>' + esc(c.name) + '</b>, age ' +
        c.age + ' of the ' + esc(c.houseName) + ' · lineage ' + c.lineage +
        ' · price ' + c.price + '</button>';
    }).join('') +
    '<p class="meta">Stance applies to the match you tap next:</p>' +
    '<div class="actions"><button data-stance="1">+1 Tribute</button>' +
    '<button data-stance="0" class="primary">0 Claim</button>' +
    '<button data-stance="-1">−1 Raid-claim</button></div>';
    var stance = 0;
    Array.prototype.forEach.call(document.querySelectorAll('[data-stance]'), function (b) {
      b.addEventListener('click', function () {
        stance = +b.getAttribute('data-stance');
        Array.prototype.forEach.call(document.querySelectorAll('[data-stance]'),
          function (x) { x.classList.remove('primary'); });
        b.classList.add('primary');
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cand]'), function (b) {
      b.addEventListener('click', function () {
        var r = I.marry(state, h, personId, cands[+b.getAttribute('data-cand')], stance);
        toast(r.msg);
        document.getElementById('marryDlg').close();
        save(); render();
      });
    });
    document.getElementById('marryDlg').showModal();
  }

  var lawSel = document.getElementById('lawSel');
  lawSel.innerHTML = Object.keys(I.LAWS).map(function (k) {
    return '<option value="' + k + '">' + I.LAWS[k].label + '</option>';
  }).join('');
  lawSel.addEventListener('change', function () {
    var r = I.setLaw(state, house(), lawSel.value);
    toast(r.msg); save(); render();
  });
  document.getElementById('seedIn').value = '2026';
  document.getElementById('btnSeason').addEventListener('click', function () {
    var evs = I.advanceSeason(state).filter(function (e) { return e.houseId === house().id; });
    if (evs.length) toast(evs[evs.length - 1].text);
    save(); render();
  });
  document.getElementById('btnYear').addEventListener('click', function () {
    var evs = I.advanceYear(state).filter(function (e) { return e.houseId === house().id; });
    var big = evs.filter(function (e) { return e.type === 'succession'; })[0] || evs[evs.length - 1];
    if (big) toast(big.text);
    save(); render();
  });
  document.getElementById('btnMarry').addEventListener('click', function () {
    openMarry(house().chiefId);
  });
  document.getElementById('btnHelp').addEventListener('click', function () {
    document.getElementById('helpDlg').showModal();
  });
  document.getElementById('btnNew').addEventListener('click', newHouse);
  document.getElementById('showDead').addEventListener('change', render);
  document.getElementById('btnExport').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify({
      state: state, tribesHouse: I.exportTribesHouse(state, state.playerHouseId)
    }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'inheritance-year' + state.year + '.json';
    a.click(); URL.revokeObjectURL(a.href);
    toast('Exported — includes the Tribes HOUSE shape for the merge.');
  });

  state = load() || I.createState({ seed: 2026, titleRoot: 'chief', law: 'primogeniture' });
  selectedId = house().chiefId;
  render();
})();
