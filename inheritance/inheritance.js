/* ============================================================
   INHERITANCE — standalone dynasty / succession simulator
   Ealdforn house module. Pure JS, no dependencies, deterministic.

   Built standalone on purpose (Tribune, 2026-12-10): develop the
   bloodline game clean, then merge into Tribes. The person/house
   shape is a superset of Tribes' HOUSE (dynasty.js), and
   exportTribesHouse()/importTribesHouse() convert both ways, so
   the merge is a wiring job, not a rewrite. See README.md.

   Runs in browser (window.Inheritance) and Node (module.exports).
   No DOM, no Date, no Math.random: same seed + same actions =
   same history, everywhere. That is the merge contract.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Inheritance = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '0.3.0';

  /* ---------- names / flavour (shared with Tribes dynasty.js) ---------- */
  var MALE_NAMES = ['Edran','Wulfric','Osric','Cynric','Aldhelm','Beorn','Hrothgar','Leofric','Godric','Eadmund','Sigurd','Brand','Hakon','Torstein','Ragnar','Alfric','Cedric','Dunstan','Egbert','Finn','Garrick','Harald','Ivar','Ketil','Leif','Magnus','Oswald','Rollo','Sten','Cuthbert','Aelfric','Baldwin','Osbern','Wystan','Leofwine'];
  var FEMALE_NAMES = ['Aelith','Brynhild','Cwen','Eadith','Freya','Gudrun','Hilda','Ingrid','Lagertha','Mildred','Osyth','Ragnhild','Sigrid','Thyra','Wynflaed','Aelfgifu','Beatrice','Cynewise','Ecgwynn','Frith','Gytha','Hereswith','Ida','Leofgifu','Modwen','Nesta','Rowena','Saehild','Tova','Eadburh','Wulfhild','Aethelflaed'];
  var EPITHETS = ['the Road-Witness','the Smoke-Reader','the Herd-Friend','the Winter-Born','the Ford-Crosser','the Stone-Raiser','the Oath-Keeper','the Mammoth-Speaker','the Ash-Walker','the River-Blessed','the Law-Rememberer','the Hearth-Keeper'];
  var TRAIT_NAMES = ['Water','Earth','Fire','Air','Omen']; // ternary -1/0/+1, as Tribes
  var SEASONS = ['Spring Thaw','High Summer','Harvest','Deep Winter'];

  var TITLE_ROOTS = {
    thane:     { label:'Thane',     road:'The Danelaw Road',  lean:1,
                 ladders:['Thane','High Thane','Jarl','Sea-King','Imperator'],
                 laddersF:['Thane','High Thane','Jarl','Sea-Queen','Imperatrix'] },
    ealdorman: { label:'Ealdorman', road:'The Ealdenmot Road', lean:4,
                 ladders:['Ealdorman','High Ealdorman','Lawspeaker','Tribune','Holy Emperor'],
                 laddersF:['Ealdorman','High Ealdorman','Lawspeaker','Tribune','Holy Empress'] },
    chief:     { label:'Chief',     road:'The Crown Road',     lean:2,
                 ladders:['Chief','High Chief','King','High King','Holy Emperor'],
                 laddersF:['Chief','High Chief','Queen','High Queen','Holy Empress'] }
  };

  /* Succession laws. The law decides who the seat *should* go to;
     claimant politics decides whether it goes quietly. */
  var LAWS = {
    primogeniture: { label:'Primogeniture', desc:'Eldest son inherits; daughters after sons. The line is clear, the younger sons are not.' },
    'eldest-child':{ label:'Eldest Child',  desc:'The firstborn inherits, son or daughter. Simple, and resented by every second-born.' },
    elective:      { label:'Elective Moot', desc:'The moot chooses among claimants by standing. Every succession is a campaign.' },
    gavelkind:     { label:'Gavelkind',     desc:'The seat to the eldest, but holdings split among all children. Fair, and it frays the realm.' }
  };

  /* ---------- deterministic RNG (same LCG family as Tribes hrnd) ---------- */
  function rnd(state) {
    state.rng = (state.rng * 1664525 + 1013904223) >>> 0;
    return state.rng / 4294967296;
  }
  function pick(state, arr) { return arr[Math.floor(rnd(state) * arr.length)]; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* ---------- state ---------- */
  function createState(opts) {
    opts = opts || {};
    var state = {
      v: 1, version: VERSION,
      seed: (opts.seed == null ? 1 : opts.seed) >>> 0,
      rng: (((opts.seed == null ? 1 : opts.seed) * 2246822519) ^ 0x9e3779b9) >>> 0,
      year: 1, season: 0,               // season 0..3, year increments after Deep Winter
      nextId: 1, nextHouseId: 1,
      houses: [], persons: [], events: [], eventSeq: 0,
      playerHouseId: 0
    };
    var house = foundHouse(state, {
      name: opts.houseName || 'Birch-Wardens',
      tribeId: opts.tribeId == null ? 1 : opts.tribeId,
      titleRoot: TITLE_ROOTS[opts.titleRoot] ? opts.titleRoot : 'chief',
      law: LAWS[opts.law] ? opts.law : 'primogeniture',
      chiefName: opts.chiefName || null,
      chiefSex: opts.chiefSex === 'f' ? 'f' : 'm',
      chiefAge: opts.chiefAge || 24,
      starterKin: opts.starterKin !== false
    });
    state.playerHouseId = house.id;
    // Neighbour houses exist so marriage/alliance has somewhere to go,
    // and so the merge can hand each Tribes neighbour a real dynasty.
    var neighbours = opts.neighbours == null ? 3 : opts.neighbours;
    var nNames = ['Heron-Keepers','Salt-Walkers','Ash-Watchers','Tide-Bearers','Crow-Wardens','Fen-Holders'];
    for (var i = 0; i < neighbours; i++) {
      foundHouse(state, {
        name: nNames[i % nNames.length], tribeId: house.tribeId + 1 + i,
        titleRoot: pick(state, Object.keys(TITLE_ROOTS)),
        law: pick(state, Object.keys(LAWS)), starterKin: true
      });
    }
    makePetitioner(state, house);
    return state;
  }

  function foundHouse(state, opts) {
    var house = {
      id: state.nextHouseId++, name: opts.name,
      tribeId: opts.tribeId, titleRoot: opts.titleRoot, titleTier: 0,
      law: opts.law, chiefId: 0, regentId: 0, designatedHeirId: 0,
      alliances: {},          // houseId -> -1/0/+1 (Tribes: tribeId -> -1/0/+1)
      holdings: 3,            // gavelkind splits this; works raise it
      keep: null,             // council v3 household layer, init below
      foundedYear: state.year, successions: 0, crises: 0
    };
    state.houses.push(house);
    house.keep = freshKeep();
    var chief = newPerson(state, {
      houseId: house.id, tribeId: house.tribeId,
      name: opts.chiefName || pick(state, (opts.chiefSex === 'f') ? FEMALE_NAMES : MALE_NAMES),
      sex: opts.chiefSex || 'm', age: opts.chiefAge || 24 + Math.floor(rnd(state) * 10),
      role: 'chief', prestige: 10, support: 10
    });
    chief.traits[TITLE_ROOTS[house.titleRoot].lean] = 1;
    house.chiefId = chief.id;
    if (opts.starterKin) seedStarterKin(state, house, chief);
    logEvent(state, 'founding', house.id,
      chief.name + ' stands as ' + titleOf(state, house, chief) + ' of the ' + house.name +
      ' under ' + LAWS[house.law].label + ' law.');
    return house;
  }

  /* No lone founder: dead grandfather, parents, rival uncle's branch,
     siblings. Succession politics from turn one (as Tribes v0.5). */
  function seedStarterKin(state, house, chief) {
    var ca = ageOf(state, chief);
    function kin(name, sex, age, father, mother, role, prestige, support) {
      return newPerson(state, { houseId: house.id, tribeId: house.tribeId, name: name,
        sex: sex, age: age, father: father || 0, mother: mother || 0,
        role: role, prestige: prestige, support: support });
    }
    var grand = kin(pick(state, MALE_NAMES), 'm', ca + 52, 0, 0, 'elder', 14, 6);
    grand.deathYear = state.year; grand.deathAge = ca + 45; grand.epithet = 'the Old';
    var father = kin(pick(state, MALE_NAMES), 'm', ca + 28, grand.id, 0, 'elder', 16, 14);
    var mother = kin(pick(state, FEMALE_NAMES), 'f', ca + 25, 0, 0, 'elder', 12, 16);
    marryPersons(state, father, mother, true);
    var uncle = kin(pick(state, MALE_NAMES), 'm', ca + 22, grand.id, 0, 'rival', 15, 4);
    uncle.grievance = 4;
    uncle.memory.push('Believes the seat should have come to the elder branch.');
    var aunt = kin(pick(state, FEMALE_NAMES), 'f', ca + 19, 0, 0, 'kin', 9, 2);
    marryPersons(state, uncle, aunt, true);
    var cousin = kin(pick(state, MALE_NAMES), 'm', ca + 2, uncle.id, aunt.id, 'rival', 12, 8);
    cousin.grievance = 3;
    cousin.memory.push('Raised on stories of the seat his branch was denied.');
    kin(pick(state, FEMALE_NAMES), 'f', Math.max(16, ca - 3), father.id, mother.id, 'kin', 7, 12);
    kin(pick(state, MALE_NAMES), 'm', Math.max(14, ca - 7), father.id, mother.id, 'kin', 4, 10);
    chief.father = father.id; chief.mother = mother.id;
  }

  function newPerson(state, o) {
    var p = {
      id: state.nextId++,
      houseId: o.houseId, tribeId: o.tribeId,
      name: o.name, sex: o.sex,
      bornYear: state.year - (o.age || 0),
      deathYear: -1, deathAge: 0,
      father: o.father || 0, mother: o.mother || 0, spouse: 0,
      traits: [0,0,0,0,0].map(function () { return Math.floor(rnd(state) * 3) - 1; }),
      prestige: o.prestige || 0, support: o.support || 0,
      grievance: 0, epithet: '', role: o.role || 'kin',
      exiled: false, memory: []
    };
    if (o.traits) p.traits = o.traits.slice();
    state.persons.push(p);
    return p;
  }

  /* ---------- lookups ---------- */
  function personById(state, id) {
    for (var i = 0; i < state.persons.length; i++)
      if (state.persons[i].id === id) return state.persons[i];
    return null;
  }
  function houseById(state, id) {
    for (var i = 0; i < state.houses.length; i++)
      if (state.houses[i].id === id) return state.houses[i];
    return null;
  }
  function chiefOf(state, house) { return personById(state, house.chiefId); }
  function ageOf(state, p) {
    return p.deathYear >= 0 ? p.deathAge : state.year - p.bornYear;
  }
  function alive(p) { return !!p && p.deathYear < 0; }
  function titleOf(state, house, person) {
    var root = TITLE_ROOTS[house.titleRoot] || TITLE_ROOTS.chief;
    var lad = person && person.sex === 'f' ? root.laddersF : root.ladders;
    return lad[Math.min(house.titleTier, lad.length - 1)];
  }
  function childrenOf(state, p) {
    return state.persons.filter(function (c) { return c.father === p.id || c.mother === p.id; })
      .sort(function (a, b) { return a.bornYear - b.bornYear || a.id - b.id; });
  }
  function siblingsOf(state, p) {
    return state.persons.filter(function (c) {
      return c.id !== p.id && ((p.father && c.father === p.father) || (p.mother && c.mother === p.mother));
    });
  }
  function remember(p, text) {
    p.memory.unshift(text);
    if (p.memory.length > 6) p.memory.length = 6;
  }
  function logEvent(state, type, houseId, text) {
    var ev = { seq: ++state.eventSeq, year: state.year, season: state.season, type: type, houseId: houseId, text: text };
    state.events.unshift(ev);
    if (state.events.length > 400) state.events.length = 400;
    var house = houseById(state, houseId);
    if (house) {
      ensureKeep(state, house);
      var woven = { birth:'woven in', marriage:'marriage band', death:'dimmed',
        succession:'rival thread / new border', exile:'thread cut',
        designate:'heir thread gilded', challenge:'thread strained' }[type];
      if (woven) {
        house.keep.tapestry.unshift({ type:type, woven:woven, text:text,
          year:state.year, season:state.season });
        if (house.keep.tapestry.length > 40) house.keep.tapestry.length = 40;
      }
    }
    return ev;
  }

  /* ---------- claimant metric (Tribes bloodScore, generalised) ---------- */
  function bloodScore(state, house, p) {
    var chief = chiefOf(state, house);
    if (!chief || p.id === chief.id) return 0;
    if (p.father === chief.id || p.mother === chief.id) return p.sex === 'm' ? 40 : 26;
    var pf = p.father ? personById(state, p.father) : null;
    var pm = p.mother ? personById(state, p.mother) : null;
    if ((pf && (pf.father === chief.id || pf.mother === chief.id)) ||
        (pm && (pm.father === chief.id || pm.mother === chief.id))) return 14; // grandchild
    if (p.spouse === chief.id) return 18;                                     // spouse / regent claim
    if ((p.father && p.father === chief.father) || (p.mother && p.mother === chief.mother)) return 20; // sibling
    var cf = chief.father ? personById(state, chief.father) : null;
    if (cf && p.father === cf.father && p.id !== cf.id) return 16;            // uncle/aunt branch
    if (pf && cf && pf.father && pf.father === cf.father && pf.id !== cf.id) return 14; // cousin
    if (p.houseId === house.id) return 6;
    return 0;
  }
  function claimantScore(state, house, p) {
    var age = ageOf(state, p);
    var ageScore = age < 12 ? -15 : age < 16 ? 2 : age <= 45 ? 20 : age <= 60 ? 10 : 0;
    var mother = p.mother ? personById(state, p.mother) : null;
    var lineage = mother ? Math.min(12, mother.prestige) : 0;
    var rootBonus = house.titleRoot === 'ealdorman' && age >= 40 ? 6
      : house.titleRoot === 'chief' ? Math.max(0, p.traits[2]) * 5
      : house.titleRoot === 'thane' ? Math.max(0, p.traits[1]) * 5 : 0;
    var designated = house.designatedHeirId === p.id ? 15 : 0;
    var total = bloodScore(state, house, p) + ageScore +
      Math.min(20, p.prestige) + clamp(p.support, -10, 20) + lineage +
      house.titleTier * 3 + rootBonus + Math.max(0, p.traits[4]) * 3 -
      Math.min(12, p.grievance || 0) + designated;
    return { total: total, band: total >= 60 ? 1 : total >= 35 ? 0 : -1,
             blood: bloodScore(state, house, p), age: ageScore, lineage: lineage };
  }
  function claimants(state, house) {
    return state.persons.filter(function (p) {
      return alive(p) && !p.exiled && p.id !== house.chiefId &&
             ageOf(state, p) >= 8 && bloodScore(state, house, p) >= 14;
    }).map(function (p) { return { p: p, s: claimantScore(state, house, p) }; })
      .sort(function (a, b) { return b.s.total - a.s.total || a.p.id - b.p.id; });
  }

  /* Who the law names, before politics. Returns person or null. */
  function lawfulHeir(state, house) {
    var chief = chiefOf(state, house);
    if (!chief) return null;
    if (house.designatedHeirId) {
      var d = personById(state, house.designatedHeirId);
      if (alive(d) && !d.exiled && d.id !== chief.id) return d;
    }
    var kids = childrenOf(state, chief).filter(function (c) { return alive(c) && !c.exiled; });
    if (house.law === 'elective') {
      var cs = claimants(state, house);
      return cs.length ? cs[0].p : null;
    }
    if (kids.length) {
      if (house.law === 'primogeniture') {
        var sons = kids.filter(function (c) { return c.sex === 'm'; });
        return (sons.length ? sons : kids)[0];
      }
      return kids[0]; // eldest-child and gavelkind both seat the firstborn
    }
    // No children: fall to claimant order (siblings, rival branch, spouse).
    var cs2 = claimants(state, house);
    return cs2.length ? cs2[0].p : null;
  }
  function heir(state, house) {
    var h = lawfulHeir(state, house);
    return h ? { p: h, s: claimantScore(state, house, h) } : null;
  }

  /* ---------- marriage ---------- */
  function marryPersons(state, a, b, silent) {
    a.spouse = b.id; b.spouse = a.id;
    if (!silent) logEvent(state, 'marriage', a.houseId,
      a.name + ' and ' + b.name + ' are married.');
  }
  /* Candidates from neighbour houses + own tribe, Tribes wife-claim shape. */
  function marriageCandidates(state, house, forPerson) {
    var wantSex = forPerson.sex === 'm' ? 'f' : 'm';
    var cands = [];
    state.houses.forEach(function (h) {
      if (h.id === house.id) return;
      var hc = chiefOf(state, h);
      if (!alive(hc)) return;
      cands.push({
        name: pick(state, wantSex === 'f' ? FEMALE_NAMES : MALE_NAMES), sex: wantSex,
        age: 17 + Math.floor(rnd(state) * 10),
        houseId: h.id, houseName: h.name, tribeId: h.tribeId,
        parentId: hc.id, parentName: hc.name,
        traits: [0,0,0,0,0].map(function () { return Math.floor(rnd(state) * 3) - 1; }),
        lineage: 4 + Math.floor(rnd(state) * 8),
        price: 6 + Math.floor(rnd(state) * 8)
      });
    });
    cands.push({
      name: pick(state, wantSex === 'f' ? FEMALE_NAMES : MALE_NAMES), sex: wantSex,
      age: 17 + Math.floor(rnd(state) * 10),
      houseId: house.id, houseName: house.name, tribeId: house.tribeId,
      parentId: 0, parentName: '', lineage: 2, price: 3,
      traits: [0,0,0,0,0].map(function () { return Math.floor(rnd(state) * 3) - 1; })
    });
    return cands;
  }
  /* stance: +1 tribute/alliance, 0 plain claim, -1 raid-claim (grievance). */
  function marry(state, house, personId, cand, stance) {
    var person = personById(state, personId);
    if (!alive(person)) return { ok: false, msg: 'No living person to marry.' };
    if (alive(personById(state, person.spouse)))
      return { ok: false, msg: person.name + ' is already married.' };
    stance = stance == null ? 0 : stance;
    var spouse = newPerson(state, {
      houseId: house.id, tribeId: cand.tribeId, name: cand.name, sex: cand.sex,
      age: cand.age, father: cand.sex === 'f' ? (cand.parentId || 0) : 0,
      mother: cand.sex === 'm' ? (cand.parentId || 0) : 0,
      role: person.id === house.chiefId ? 'spouse' : 'kin',
      prestige: cand.lineage, traits: cand.traits,
      support: stance > 0 ? 12 : stance === 0 ? 4 : -8
    });
    marryPersons(state, person, spouse, true);
    var effect = 'A match within the tribe; the hearths approve.';
    if (cand.houseId !== house.id) {
      var other = houseById(state, cand.houseId);
      var parent = personById(state, cand.parentId);
      if (stance > 0) { house.alliances[cand.houseId] = 1; if (other) other.alliances[house.id] = 1;
        effect = 'Alliance sealed with the ' + cand.houseName + ' (+1).'; }
      else if (stance === 0) { var ok = rnd(state) < 0.5 ? 1 : 0;
        house.alliances[cand.houseId] = ok; if (other) other.alliances[house.id] = ok;
        effect = ok ? 'The ' + cand.houseName + ' accept the match (0→+1).'
                    : 'The ' + cand.houseName + ' neither bless nor curse it (0).'; }
      else { house.alliances[cand.houseId] = -1; if (other) other.alliances[house.id] = -1;
        person.prestige += 5;
        effect = 'The ' + cand.houseName + ' remember the raid-claim as grievance (-1).'; }
      if (parent) {
        remember(parent, stance < 0
          ? 'My child was raid-claimed by ' + person.name + '. I remember.'
          : 'My child married ' + person.name + '. Our houses are kin now.');
        parent.grievance += stance < 0 ? 6 : 0;
      }
    }
    var text = person.name + ' marries ' + spouse.name + ' of the ' + cand.houseName + '. ' + effect;
    logEvent(state, 'marriage', house.id, text);
    return { ok: true, msg: text, spouse: spouse };
  }

  /* ---------- court actions (ternary where the house thinks ternary) ---------- */
  function designateHeir(state, house, personId) {
    var p = personById(state, personId), chief = chiefOf(state, house);
    if (!alive(p) || !chief) return { ok: false, msg: 'No one to designate.' };
    house.designatedHeirId = p.id;
    p.support = clamp(p.support + 8, -10, 25);
    p.prestige = clamp(p.prestige + 4, 0, 30);
    claimants(state, house).forEach(function (c) {
      if (c.p.id !== p.id) { c.p.support -= 3; c.p.grievance += 1;
        remember(c.p, chief.name + ' named ' + p.name + ' heir over me.'); }
    });
    remember(p, chief.name + ' named me heir before the moot.');
    var text = chief.name + ' designates ' + p.name + ' as heir before the moot. Rival claimants grumble; the line is named.';
    logEvent(state, 'designate', house.id, text);
    return { ok: true, msg: text };
  }
  function exile(state, house, personId) {
    var p = personById(state, personId), chief = chiefOf(state, house);
    if (!alive(p) || !chief || p.id === chief.id) return { ok: false, msg: 'Cannot exile them.' };
    p.exiled = true; p.support = -10; p.grievance += 8;
    chief.support = clamp(chief.support - 4, -10, 25);
    if (house.designatedHeirId === p.id) house.designatedHeirId = 0;
    remember(p, chief.name + ' exiled me. The claim is not dead; it is elsewhere.');
    var text = p.name + ' is exiled by ' + chief.name + '. The claim is silenced; the hearths mutter.';
    logEvent(state, 'exile', house.id, text);
    return { ok: true, msg: text };
  }
  /* Challenge: a claimant tests the seat. Ternary outcome by standing. */
  function challenge(state, house, personId) {
    var p = personById(state, personId), chief = chiefOf(state, house);
    if (!alive(p) || !alive(chief) || p.id === chief.id)
      return { ok: false, msg: 'No challenge there.' };
    var mine = claimantScore(state, house, p).total + Math.max(0, p.traits[2]) * 4 + rnd(state) * 20;
    var seat = 45 + chief.prestige + clamp(chief.support, -10, 20) + rnd(state) * 20;
    var text;
    if (mine > seat + 15) {           // +1 for the challenger: seat taken
      var old = chief;
      house.chiefId = p.id; p.role = 'chief'; p.houseId = house.id; old.role = 'rival';
      old.grievance += 10; old.support = clamp(old.support - 6, -10, 25);
      house.designatedHeirId = 0; house.crises++;
      remember(old, p.name + ' took my seat by challenge.');
      text = p.name + ' challenges ' + old.name + ' — and takes the seat. The moot witnesses; the old ' +
             titleOf(state, house, old) + ' lives, and remembers.';
    } else if (mine > seat - 15) {    // 0: bloodless, both diminished
      p.prestige = clamp(p.prestige + 3, 0, 30); p.grievance += 3;
      chief.support = clamp(chief.support - 3, -10, 25);
      remember(p, 'I challenged ' + chief.name + ' and the moot split. Not yet.');
      text = p.name + ' challenges ' + chief.name + '; the moot splits and no blood decides it. Both stand diminished.';
    } else {                          // -1: challenger broken
      p.support = clamp(p.support - 8, -10, 25); p.grievance += 5;
      chief.prestige = clamp(chief.prestige + 4, 0, 30);
      remember(p, 'I challenged ' + chief.name + ' and was put down before the moot.');
      text = p.name + ' challenges ' + chief.name + ' and is put down. The seat looks stronger for it.';
    }
    logEvent(state, 'challenge', house.id, text);
    return { ok: true, msg: text };
  }
  /* +1 listen / 0 small talk / -1 rebuke — the character verb. */
  function interact(state, house, personId, stance) {
    var p = personById(state, personId), chief = chiefOf(state, house);
    if (!alive(p) || !chief) return { ok: false, msg: 'No one there.' };
    var text;
    if (stance > 0) { p.support = clamp(p.support + 4, -10, 25); p.grievance = Math.max(0, p.grievance - 2);
      remember(p, chief.name + ' listened to me.'); text = chief.name + ' listens to ' + p.name + '. Support grows.'; }
    else if (stance < 0) { p.support = clamp(p.support - 4, -10, 25); p.grievance += 3;
      chief.prestige = clamp(chief.prestige + 1, 0, 30);
      remember(p, chief.name + ' rebuked me before the court.'); text = chief.name + ' rebukes ' + p.name + '. The court notes it; so do they.'; }
    else { p.support = clamp(p.support + 1, -10, 25);
      text = chief.name + ' and ' + p.name + ' talk of weather and herds.'; }
    logEvent(state, 'court', house.id, text);
    return { ok: true, msg: text };
  }
  function setLaw(state, house, law) {
    if (!LAWS[law] || house.law === law) return { ok: false, msg: 'Law unchanged.' };
    var old = house.law; house.law = law;
    claimants(state, house).forEach(function (c) { c.p.grievance += 2; });
    var text = 'The ' + house.name + ' set aside ' + LAWS[old].label + ' and take up ' +
               LAWS[law].label + '. Every claimant recalculates.';
    logEvent(state, 'law', house.id, text);
    return { ok: true, msg: text };
  }

  /* ---------- the turning year ---------- */
  function kill(state, house, p, cause) {
    p.deathAge = ageOf(state, p); p.deathYear = state.year;
    logEvent(state, 'death', house.id,
      p.name + (p.epithet ? ' ' + p.epithet : '') + ' dies ' + cause + ', aged ' + p.deathAge + '.');
  }

  function succession(state, house, deadChief) {
    house.successions++;
    var cs = claimants(state, house);
    var lawful = lawfulHeir(state, house);
    // Elective: strongest claimant. Hereditary laws: the lawful heir,
    // unless a rival is overwhelmingly stronger — then crisis.
    var win = null, rival = null;
    if (house.law === 'elective') { win = cs.length ? cs[0].p : null; rival = cs.length > 1 ? cs[1] : null; }
    else {
      win = lawful;
      rival = cs.filter(function (c) { return !win || c.p.id !== win.id; })[0] || null;
    }
    if (!win) {
      // The seat never stays empty: the moot raises one of the people.
      var up = newPerson(state, { houseId: house.id, tribeId: house.tribeId,
        name: pick(state, rnd(state) < 0.5 ? MALE_NAMES : FEMALE_NAMES),
        sex: rnd(state) < 0.5 ? 'm' : 'f', age: 22 + Math.floor(rnd(state) * 12),
        role: 'chief', prestige: 6, support: 4 });
      house.chiefId = up.id;
      if (house.titleTier > 0) house.titleTier--;
      house.regentId = 0; house.designatedHeirId = 0;
      logEvent(state, 'succession', house.id,
        deadChief.name + ' dies with no claimant of the blood. The moot raises ' + up.name +
        ' as ' + titleOf(state, house, up) + ' — the title itself is diminished by the broken line.');
      return up;
    }
    var winScore = claimantScore(state, house, win).total;
    var contested = rival && (winScore - rival.s.total < 8);
    var crisis = rival && rival.s.total > winScore + 20 && rival.p.id !== win.id && // law itself weighs +20
                 house.law !== 'elective';
    house.chiefId = win.id; win.role = 'chief'; win.houseId = house.id;
    house.designatedHeirId = 0;
    // Regency: a child on the seat is ruled for, until sixteen.
    house.regentId = 0;
    if (ageOf(state, win) < 16) {
      var regent = null;
      var spouse = personById(state, win.mother) || personById(state, win.father);
      if (alive(spouse) && spouse.id !== win.id) regent = spouse;
      else {
        var elders = state.persons.filter(function (p) {
          return alive(p) && p.houseId === house.id && p.id !== win.id && ageOf(state, p) >= 25;
        }).sort(function (a, b) { return b.support - a.support; });
        regent = elders[0] || null;
      }
      if (regent) { house.regentId = regent.id; regent.role = 'regent';
        remember(regent, 'I hold the seat for ' + win.name + ' until they are grown.'); }
    }
    var text;
    if (crisis) {
      house.crises++;
      if (house.titleTier > 0) house.titleTier--;
      rival.p.grievance += 8; rival.p.role = 'rival';
      remember(rival.p, win.name + ' took the seat that should have been mine.');
      text = 'SUCCESSION CRISIS: ' + deadChief.name + ' dies. ' + win.name + ' (' + winScore +
        ') and ' + rival.p.name + ' (' + rival.s.total + ') both claim the seat. ' + win.name +
        ' holds it as ' + titleOf(state, house, win) + ', but a faction follows the rival. The title is diminished.';
    } else if (contested) {
      rival.p.grievance += 4;
      text = deadChief.name + ' dies. ' + win.name + ' succeeds as ' + titleOf(state, house, win) +
        ' (claim ' + winScore + '), but ' + rival.p.name + ' (' + rival.s.total +
        ') contests it — gifts are paid, the seat holds.';
    } else {
      text = deadChief.name + ' dies aged ' + deadChief.deathAge + '. ' + win.name +
        ' succeeds as ' + titleOf(state, house, win) + ' of the ' + house.name +
        ' (claim ' + winScore + ', ' + LAWS[house.law].label + ').';
    }
    if (house.regentId) {
      var r = personById(state, house.regentId);
      text += ' ' + r.name + ' holds the regency until ' + win.name + ' is grown.';
    }
    if (house.law === 'gavelkind') {
      var sibs = siblingsOf(state, win).filter(function (s) { return alive(s) && !s.exiled; });
      if (sibs.length && house.holdings > 1) {
        var split = Math.min(house.holdings - 1, sibs.length);
        house.holdings -= split;
        sibs.slice(0, split).forEach(function (s) {
          s.prestige = clamp(s.prestige + 4, 0, 30); s.grievance = Math.max(0, s.grievance - 2);
          remember(s, 'Gavelkind gave me a holding of my own.');
        });
        text += ' Gavelkind splits the holdings: ' + split + ' pass to siblings, ' +
                house.holdings + ' remain with the seat.';
      }
    }
    logEvent(state, 'succession', house.id, text);
    return win;
  }

  /* One season. Births/deaths/marriages resolve here; the year turns
     after Deep Winter. Returns events created this season. */
  function advanceSeason(state) {
    var beforeSeq = state.eventSeq;
    state.houses.forEach(function (house) { advanceHouseSeason(state, house); });
    state.season++;
    if (state.season > 3) { state.season = 0; state.year++; }
    // Consequences land in the new season; a petitioner waits at the gate.
    state.houses.forEach(function (house) {
      resolveReturns(state, house);
      if (!ensureKeep(state, house).petitioner && house.id === state.playerHouseId)
        makePetitioner(state, house);
    });
    return state.events.filter(function (e) { return e.seq > beforeSeq; })
      .sort(function (a, b) { return a.seq - b.seq; });
  }
  function advanceYear(state) {
    var evs = [];
    for (var i = 0; i < 4; i++) evs = evs.concat(advanceSeason(state));
    return evs;
  }

  function advanceHouseSeason(state, house) {
    var chief = chiefOf(state, house);
    if (!alive(chief)) { // safety: seat is never empty at season start
      var ghost = chief || { name: 'The old ruler', deathAge: 0 };
      succession(state, house, ghost);
      chief = chiefOf(state, house);
    }
    // Regency ends / regent temptation
    if (house.regentId) {
      var regent = personById(state, house.regentId);
      if (!alive(regent)) house.regentId = 0;
      else if (ageOf(state, chief) >= 16) {
        house.regentId = 0; regent.role = 'elder';
        logEvent(state, 'regency', house.id,
          chief.name + ' comes of age. ' + regent.name + ' lays down the regency; the seat is theirs in full.');
      } else if (regent.grievance >= 10 && rnd(state) < 0.08) {
        house.crises++;
        var child = chief;
        house.chiefId = regent.id; regent.role = 'chief'; regent.houseId = house.id; house.regentId = 0;
        child.role = 'rival'; child.grievance += 10;
        remember(child, regent.name + ' stole my seat while I was a child.');
        logEvent(state, 'regency', house.id,
          regent.name + ' the regent does not lay it down. The child ' + child.name +
          ' is set aside and the regent takes the seat of the ' + house.name + '.');
        chief = regent;
      }
    }
    commitKeepSeason(state, house);
    // Births: chief's household + married kin of the house
    state.persons.filter(function (p) {
      return alive(p) && p.houseId === house.id && p.sex === 'f' && alive(personById(state, p.spouse)) &&
             ageOf(state, p) >= 16 && ageOf(state, p) <= 42;
    }).forEach(function (mother) {
      var father = personById(state, mother.spouse);
      var kids = childrenOf(state, mother).filter(function (c) { return alive(c); }).length;
      var living = state.persons.filter(function (q) {
        return alive(q) && q.houseId === house.id; }).length;
      var brake = living > 80 ? 0.03 : living > 45 ? 0.15 : living > 30 ? 0.45 : 1;
      var chance = (father.id === house.chiefId ? 0.13 : 0.07) * (kids >= 6 ? 0.3 : 1) * brake;
      if (rnd(state) < chance) {
        var sex = rnd(state) < 0.52 ? 'm' : 'f';
        var child = newPerson(state, { houseId: house.id, tribeId: house.tribeId,
          name: pick(state, sex === 'm' ? MALE_NAMES : FEMALE_NAMES), sex: sex, age: 0,
          father: father.id, mother: mother.id, role: 'kin', support: 5 });
        child.traits = child.traits.map(function (_, i) {
          var a = father.traits[i], b = mother.traits[i];
          return rnd(state) < 0.4 ? a : rnd(state) < 0.66 ? b : Math.floor(rnd(state) * 3) - 1;
        });
        logEvent(state, 'birth', house.id,
          'A ' + (sex === 'm' ? 'son' : 'daughter') + ', ' + child.name + ', is born to ' +
          father.name + ' and ' + mother.name + ' of the ' + house.name + '.');
      }
    });
    // Marriages of adult kin (the house keeps weaving itself)
    state.persons.filter(function (p) {
      return alive(p) && p.houseId === house.id && !p.exiled &&
             ageOf(state, p) >= 17 && ageOf(state, p) <= 38 &&
             !alive(personById(state, p.spouse)) && p.id !== house.chiefId;
    }).forEach(function (p) {
      if (rnd(state) < 0.05) {
        var cands = marriageCandidates(state, house, p);
        marry(state, house, p.id, pick(state, cands), rnd(state) < 0.6 ? 1 : 0);
      }
    });
    // Chief widowed/unmarried: the court presses (event only; player chooses)
    // Deaths
    var chiefIds = {};
    state.houses.forEach(function (h) { chiefIds[h.chiefId] = 1; });
    state.persons.slice().forEach(function (p) {
      if (!alive(p) || p.houseId !== house.id || chiefIds[p.id]) return;
      var age = ageOf(state, p);
      var risk = (age > 70 ? 0.09 : age > 60 ? 0.04 : age > 50 ? 0.015 :
                  age < 5 ? 0.008 : 0.002) * (state.season === 3 ? 1.5 : 1);
      if (rnd(state) < risk) kill(state, house, p, age > 50 ? 'of age' : 'before their time');
    });
    // Chief death -> succession (never breaks: see succession())
    chief = chiefOf(state, house);
    if (alive(chief)) {
      var cage = ageOf(state, chief);
      var crisk = (cage > 72 ? 0.10 : cage > 62 ? 0.045 : cage > 52 ? 0.018 : 0.0025) *
                  (state.season === 3 ? 1.4 : 1);
      if (rnd(state) < crisk) {
        kill(state, house, chief, cage > 50 ? 'of age' : 'before their time');
        succession(state, house, chief);
        chief = chiefOf(state, house);
      }
    }
    // Drift: prestige, grievance cooling, epithets
    if (alive(chief)) {
      if (state.season === 2) chief.prestige = clamp(chief.prestige + 1, 0, 30); // harvest reckoning
      if (!chief.epithet && chief.prestige >= 18 && rnd(state) < 0.1) {
        chief.epithet = pick(state, EPITHETS);
        logEvent(state, 'epithet', house.id,
          chief.name + ' is now called ' + chief.name + ' ' + chief.epithet + '.');
      }
    }
    if (state.season === 0) {
      state.persons.forEach(function (p) {
        if (alive(p) && p.houseId === house.id && p.grievance > 0 && rnd(state) < 0.5)
          p.grievance--;
      });
      house.holdings = Math.min(12, house.holdings + (rnd(state) < 0.3 ? 1 : 0));
    }
  }


  /* ---------- THE KEEP v3: council layer ----------
     Livia: household game, routines interrupted, three inventories,
     one season one commit. Calliope: room friction + ternary room
     verbs + thought bubbles. Daedalus: petitioner loop — a named
     someone, ternary choice, visible cost, memory that returns. */
  function freshKeep() {
    return {
      stores: { following:{food:6,wood:2}, keep:{food:18,wood:8},
                country:{food:30,wood:24} },
      petitioner: null, returns: [], promises: [],
      postures: { claimant:0, cellar:0, gate:0 },
      tapestry: [], remembered: [], petitionerSeq: 0,
      lastCommit: -1, heard: 0
    };
  }
  function ensureKeep(state, house) {
    if (!house.keep || !house.keep.stores) house.keep = freshKeep();
    var k = house.keep;
    ['following','keep','country'].forEach(function (w) {
      if (!k.stores[w]) k.stores[w] = { food:0, wood:0 };
    });
    if (!k.postures) k.postures = { claimant:0, cellar:0, gate:0 };
    if (!k.returns) k.returns = [];
    if (!k.promises) k.promises = [];
    if (!k.tapestry) k.tapestry = [];
    if (!k.remembered) k.remembered = [];
    return k;
  }
  function absSeason(state) { return state.year * 4 + state.season; }
  var PETITION_KINDS = [
    { kind:'Need', demand:'asks grain for a hungry household after the ford froze',
      cost:{food:4,wood:0}, gift:{food:7,wood:2} },
    { kind:'Need', demand:'asks timber to mend a roof before the rains',
      cost:{food:0,wood:4}, gift:{food:3,wood:6} },
    { kind:'Claim', demand:'asks recognition of a marriage claim the hall has ignored',
      cost:{food:2,wood:0}, gift:{food:2,wood:0} },
    { kind:'Relationship', demand:'asks the seat to witness a betrothal and bless it',
      cost:{food:3,wood:1}, gift:{food:5,wood:1} },
    { kind:'Opportunity', demand:'offers salt and a new ford-path if the hall will fund the first caravan',
      cost:{food:2,wood:3}, gift:{food:9,wood:4} },
    { kind:'Claim', demand:'asks justice against a reeve who took more than the tally allowed',
      cost:{food:1,wood:0}, gift:{food:4,wood:2} }
  ];
  function makePetitioner(state, house) {
    var k = ensureKeep(state, house);
    if (k.petitioner) return k.petitioner;
    var chief = chiefOf(state, house);
    // Prefer a real named person: rival/claimant, kin, neighbour ruler.
    var pool = claimants(state, house).map(function (c) { return c.p; });
    state.persons.forEach(function (p) {
      if (alive(p) && p.houseId === house.id && p.id !== house.chiefId &&
          ageOf(state, p) >= 16 && pool.indexOf(p) < 0) pool.push(p);
    });
    state.houses.forEach(function (h) {
      if (h.id !== house.id && alive(chiefOf(state, h))) pool.push(chiefOf(state, h));
    });
    var person = pool.length ? pool[Math.floor(rnd(state) * pool.length)] : null;
    var spec = PETITION_KINDS[Math.floor(rnd(state) * PETITION_KINDS.length)];
    var name = person ? person.name
      : pick(state, rnd(state) < 0.5 ? MALE_NAMES : FEMALE_NAMES);
    k.petitioner = {
      id: ++k.petitionerSeq, personId: person ? person.id : 0,
      name: name, kind: spec.kind, demand: spec.demand,
      cost: { food: spec.cost.food, wood: spec.cost.wood },
      gift: { food: spec.gift.food, wood: spec.gift.wood },
      arrived: absSeason(state), returnsSeen: person && person.petitionMemory ? person.petitionMemory : 0,
      escalated: false
    };
    logEvent(state, 'petitioner', house.id,
      name + ' comes before ' + (chief ? chief.name : 'the seat') + ' (' +
      spec.kind + '): ' + spec.demand + '. Cost to grant: ' +
      spec.cost.food + ' food, ' + spec.cost.wood + ' wood from keep stores.');
    return k.petitioner;
  }
  /* stance +1 grant / 0 defer (promise) / -1 refuse. Court remembers. */
  function resolvePetitioner(state, house, stance) {
    var k = ensureKeep(state, house), pet = k.petitioner || makePetitioner(state, house);
    var chief = chiefOf(state, house);
    var person = pet.personId ? personById(state, pet.personId) : null;
    var text;
    if (stance > 0) {
      if (k.stores.keep.food < pet.cost.food || k.stores.keep.wood < pet.cost.wood)
        return { ok:false, msg:'Keep stores cannot pay: need ' + pet.cost.food +
          ' food, ' + pet.cost.wood + ' wood. Bring a delivery from the country first.' };
      k.stores.keep.food -= pet.cost.food; k.stores.keep.wood -= pet.cost.wood;
      if (person) { person.support = clamp(person.support + 5, -10, 25);
        person.grievance = Math.max(0, person.grievance - 3);
        person.petitionMemory = (person.petitionMemory || 0) + 1;
        remember(person, chief.name + ' granted my petition. I owe the hall.'); }
      if (chief) chief.prestige = clamp(chief.prestige + 1, 0, 30);
      // Memory returns: mostly gift, sometimes betrayal.
      var betray = rnd(state) < 0.18;
      k.returns.push({ due: absSeason(state) + 2 + Math.floor(rnd(state) * 3),
        name: pet.name, personId: pet.personId, outcome: betray ? 'betrayal' : 'gift',
        gift: pet.gift, kind: pet.kind });
      text = chief.name + ' grants ' + pet.name + ' (' + pet.kind + '): ' +
        pet.cost.food + ' food, ' + pet.cost.wood + ' wood leave keep stores. The court remembers.';
    } else if (stance < 0) {
      if (person) { person.support = clamp(person.support - 5, -10, 25);
        person.grievance += 5; person.petitionMemory = (person.petitionMemory || 0) + 1;
        remember(person, chief.name + ' refused me before the hall.'); }
      k.returns.push({ due: absSeason(state) + 2 + Math.floor(rnd(state) * 3),
        name: pet.name, personId: pet.personId, outcome: 'grievance',
        gift: pet.gift, kind: pet.kind });
      text = chief.name + ' refuses ' + pet.name + ' (' + pet.kind +
        '). No stores spent; a grievance is banked instead. The court remembers.';
    } else {
      k.promises.push({ name: pet.name, personId: pet.personId, kind: pet.kind,
        made: absSeason(state) });
      k.returns.push({ due: absSeason(state) + 1, name: pet.name,
        personId: pet.personId, outcome: 'return-petition',
        gift: pet.gift, kind: pet.kind, demand: pet.demand, cost: pet.cost });
      text = chief.name + ' defers ' + pet.name + ' (' + pet.kind +
        ') with a promise. They will return next season, and the promise is remembered.';
    }
    k.petitioner = null; k.heard++;
    logEvent(state, 'petition-resolved', house.id, text);
    return { ok:true, msg:text, stance:stance };
  }
  function resolveReturns(state, house) {
    var k = ensureKeep(state, house), chief = chiefOf(state, house), now = absSeason(state);
    var due = k.returns.filter(function (r) { return r.due <= now; });
    k.returns = k.returns.filter(function (r) { return r.due > now; });
    due.forEach(function (r) {
      var person = r.personId ? personById(state, r.personId) : null;
      if (r.outcome === 'gift') {
        k.stores.keep.food += r.gift.food; k.stores.keep.wood += r.gift.wood;
        if (person) remember(person, 'I repaid the hall that granted me.');
        logEvent(state, 'consequence', house.id,
          r.name + ' returns with a gift: ' + r.gift.food + ' food, ' + r.gift.wood +
          ' wood into keep stores. A granted petition came home.');
      } else if (r.outcome === 'betrayal') {
        k.stores.keep.food = Math.max(0, k.stores.keep.food - 3);
        if (chief) { chief.support = clamp(chief.support - 3, -10, 25);
          chief.grievance += 2; }
        if (person) { person.grievance += 4;
          remember(person, 'The hall granted me, and still I turned.'); }
        logEvent(state, 'consequence', house.id,
          r.name + ' betrays the grant: stores pilfered, the hall mutters. Memory cuts both ways.');
      } else if (r.outcome === 'grievance') {
        if (chief) chief.support = clamp(chief.support - 4, -10, 25);
        if (person) { person.grievance += 4;
          remember(person, 'I was refused, and I have not forgotten.'); }
        logEvent(state, 'consequence', house.id,
          r.name + ' returns with the grievance of a refused petition. Support in the hall cools.');
      } else if (r.outcome === 'return-petition' && k.petitioner) {
        r.due = now + 1; k.returns.push(r);
      } else if (r.outcome === 'return-petition') {
        k.petitioner = { id: ++k.petitionerSeq, personId: r.personId, name: r.name,
          kind: 'Consequence', demand: 'returns for the promised answer: ' + r.demand,
          cost: r.cost, gift: r.gift, arrived: now, escalated: true, returnsSeen: 1 };
        logEvent(state, 'petitioner', house.id,
          r.name + ' returns for the promised answer (Consequence). Deferral has a date.');
      }
    });
  }
  /* Ternary room verbs (Calliope). */
  function roomVerb(state, house, room, stance) {
    var k = ensureKeep(state, house), chief = chiefOf(state, house), text;
    stance = stance > 0 ? 1 : stance < 0 ? -1 : 0;
    if (room === 'claimant') {
      k.postures.claimant = stance;
      var cs = claimants(state, house), top = cs.length ? cs[0].p : null;
      if (top) {
        if (stance > 0) { top.support = clamp(top.support + 4, -10, 25);
          top.grievance = Math.max(0, top.grievance - 2);
          remember(top, chief.name + ' favoured me in the hall.'); }
        else if (stance < 0) { top.support = clamp(top.support - 4, -10, 25);
          top.grievance += 4; remember(top, chief.name + ' sidelined me before the court.'); }
      }
      text = 'Hall posture: ' + (stance > 0 ? 'Favor' : stance < 0 ? 'Sideline' : 'Hold') +
        (top ? ' — ' + top.name + ' feels it.' : ' — no claimant to feel it.');
    } else if (room === 'cellar') {
      k.postures.cellar = stance;
      if (stance > 0) { // Stock: country -> keep delivery
        var f = Math.min(8, k.stores.country.food), w = Math.min(5, k.stores.country.wood);
        k.stores.country.food -= f; k.stores.country.wood -= w;
        k.stores.keep.food += f; k.stores.keep.wood += w;
        text = 'Cellar: Stock — walkers deliver ' + f + ' food, ' + w +
          ' wood from country to keep stores.';
      } else if (stance < 0) { // Open: feast the hall
        var spend = Math.min(6, k.stores.keep.food);
        k.stores.keep.food -= spend;
        state.persons.forEach(function (p) {
          if (alive(p) && p.houseId === house.id)
            p.support = clamp(p.support + 2, -10, 25);
        });
        text = 'Cellar: Open — ' + spend + ' food feasts the household. Support warms.';
      } else text = 'Cellar: Ration — stores held against winter.';
    } else if (room === 'gate') {
      k.postures.gate = stance;
      if (stance > 0) { // Muster
        if (chief) chief.prestige = clamp(chief.prestige + 2, 0, 30);
        text = 'Gate: Muster — huscarls stand ready; petitioners and envoys see spears.';
      } else if (stance < 0) {
        text = 'Gate: Bar — no deliveries or petitioners cross until it opens.';
      } else text = 'Gate: Watch — couriers and walkers pass under eyes.';
    } else return { ok:false, msg:'No such room verb.' };
    logEvent(state, 'room', house.id, text);
    return { ok:true, msg:text };
  }
  /* Household verbs (Livia). */
  function householdVerb(state, house, verb, personId) {
    var k = ensureKeep(state, house), chief = chiefOf(state, house);
    var p = personId ? personById(state, personId) : chief;
    if (verb === 'receive') return resolvePetitioner(state, house, 1);
    if (verb === 'refuse') return resolvePetitioner(state, house, -1);
    if (verb === 'promise') return resolvePetitioner(state, house, 0);
    if (!alive(p)) return { ok:false, msg:'No living person for that verb.' };
    var text;
    if (verb === 'speak') return interact(state, house, p.id, 1);
    if (verb === 'recognise') return designateHeir(state, house, p.id);
    if (verb === 'assign') {
      var duties = ['steward','guard','keeper of stores','teacher of children','watcher at the gate'];
      p.duty = duties[(p.id + state.season) % duties.length];
      p.support = clamp(p.support + 2, -10, 25);
      remember(p, chief.name + ' made me ' + p.duty + '.');
      text = chief.name + ' assigns ' + p.name + ' as ' + p.duty + '. Routines change; the hall notices.';
    } else if (verb === 'provide') {
      if (k.stores.keep.food < 2) return { ok:false, msg:'Keep stores too low to provide.' };
      k.stores.keep.food -= 2;
      p.support = clamp(p.support + 4, -10, 25);
      p.grievance = Math.max(0, p.grievance - 2);
      remember(p, 'The hall provided for me when it mattered.');
      text = 'Provide: 2 food from keep stores to ' + p.name + '. Belonging is a resource too.';
    } else if (verb === 'remember') {
      k.remembered.unshift({ name:p.name, year:state.year, season:state.season });
      remember(p, 'The hall marked me for remembrance.');
      text = 'Remember: ' + p.name + ' is marked in the tapestry margin. The house will not forget.';
    } else return { ok:false, msg:'Unknown household verb.' };
    logEvent(state, 'household', house.id, text);
    return { ok:true, msg:text };
  }
  /* Thought bubble (Calliope RCT-style, capped, anchored to speaker). */
  function thoughtFor(state, house, p) {
    var k = ensureKeep(state, house), chief = chiefOf(state, house);
    var age = ageOf(state, p);
    if (k.petitioner && k.petitioner.personId === p.id) return 'Will the seat answer me?';
    if (p.exiled) return 'The claim is elsewhere now.';
    if (p.grievance >= 6) return 'I remember what was done.';
    if (p.role === 'rival' || (claimants(state, house)[0] &&
        claimants(state, house)[0].p.id === p.id && p.grievance >= 2))
      return p.sex === 'f' ? 'I count the hall spears.' : 'Uncle counts spears.';
    if (k.stores.keep.food < 8) return 'Granary low since thaw.';
    if (age < 12) return 'When do I get a spear?';
    if (age >= 60) return 'The crypt is patient.';
    if (p.duty) return 'Duty: ' + p.duty + '.';
    if (chief && p.id === chief.spouse) return 'The line must hold.';
    if (state.season === 3) return 'Winter tests every store.';
    if (state.season === 2) return 'Harvest reckoning soon.';
    return 'The hall lives.';
  }
  function transferStores(state, house, from, to, food, wood) {
    var k = ensureKeep(state, house);
    if (!k.stores[from] || !k.stores[to]) return { ok:false, msg:'No such stores.' };
    food = Math.max(0, Math.min(food || 0, k.stores[from].food));
    wood = Math.max(0, Math.min(wood || 0, k.stores[from].wood));
    k.stores[from].food -= food; k.stores[from].wood -= wood;
    k.stores[to].food += food; k.stores[to].wood += wood;
    var text = 'Transfer: ' + food + ' food, ' + wood + ' wood ' + from + ' → ' + to +
      '. No magical treasury; goods actually move.';
    logEvent(state, 'stores', house.id, text);
    return { ok:true, msg:text, food:food, wood:wood };
  }
  /* One season, one commit: household layer resolves inside the same
     advanceSeason as births/deaths — never a second clock. */
  function commitKeepSeason(state, house) {
    var k = ensureKeep(state, house);
    if (k.lastCommit === absSeason(state)) return; // commit once guard
    k.lastCommit = absSeason(state);
    resolveReturns(state, house);
    // Household eats from keep stores; ration posture halves the bite.
    var mouths = state.persons.filter(function (p) {
      return alive(p) && p.houseId === house.id; }).length;
    var eat = Math.max(1, Math.round(mouths / (k.postures.cellar === 0 ? 4 : 3)));
    var ate = Math.min(eat, k.stores.keep.food);
    k.stores.keep.food -= ate;
    if (ate < eat) {
      state.persons.forEach(function (p) {
        if (alive(p) && p.houseId === house.id) p.grievance += 1;
      });
      logEvent(state, 'need', house.id,
        'Need: keep stores run short — ' + ate + ' of ' + eat +
        ' food. The kitchen reports it; grievance rises.');
    }
    // Country replenishes; delivery crosses the door unless barred.
    k.stores.country.food += state.season === 2 ? 16 : 6;
    k.stores.country.wood += 4;
    if (k.postures.gate >= 0 && k.stores.keep.food < 10) {
      var f = Math.min(6, k.stores.country.food);
      k.stores.country.food -= f; k.stores.keep.food += f;
      if (f) logEvent(state, 'stores', house.id,
        'Walkers deliver ' + f + ' food country → keep. The door is a real transition.');
    }
  }

  /* ---------- tree export (UI + merge) ---------- */
  function familyTree(state, house) {
    var members = state.persons.filter(function (p) { return p.houseId === house.id; });
    function genOf(p, seen) {
      if (seen[p.id]) return 0; seen[p.id] = 1;
      var f = p.father ? personById(state, p.father) : null;
      var m = p.mother ? personById(state, p.mother) : null;
      var gf = f && f.houseId === house.id ? genOf(f, seen) : -1;
      var gm = m && m.houseId === house.id ? genOf(m, seen) : -1;
      return Math.max(gf, gm) + 1;
    }
    return members.map(function (p) {
      var cs = alive(p) && p.id !== house.chiefId && bloodScore(state, house, p) >= 14 && ageOf(state, p) >= 8
        ? claimantScore(state, house, p) : null;
      return {
        id: p.id, name: p.name, sex: p.sex, age: ageOf(state, p),
        alive: alive(p), deathAge: p.deathAge, epithet: p.epithet, role: p.role,
        father: p.father, mother: p.mother, spouse: p.spouse,
        generation: genOf(p, {}), traits: p.traits.slice(),
        prestige: p.prestige, support: p.support, grievance: p.grievance,
        exiled: p.exiled, memory: p.memory.slice(),
        claim: cs ? cs.total : null, claimBand: cs ? cs.band : null,
        isChief: p.id === house.chiefId,
        isHeir: !!(lawfulHeir(state, house) && lawfulHeir(state, house).id === p.id),
        isRegent: p.id === house.regentId
      };
    }).sort(function (a, b) { return a.generation - b.generation || a.id - b.id; });
  }

  function stateHash(state) {
    var s = JSON.stringify([state.year, state.season, state.rng,
      state.houses.map(function (h) { return [h.id, h.chiefId, h.law, h.titleTier, h.holdings]; }),
      state.persons.map(function (p) { return [p.id, p.deathYear, p.spouse, p.prestige, p.grievance]; })]);
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  /* ---------- Tribes merge bridge ----------
     Tribes HOUSE (dynasty.js): { v, tribeId, titleRoot, titleTier,
       persons:[{id,name,sex,tribeId,bornGen,startAge,deathGen,deathAge,
       father,mother,spouse,traits,prestige,support,epithet,role,
       memory,grievance,exiled}], nextId, chiefId, alliances:{tribeId:-1/0/1},
       alerts, regentId, rng, kinSeeded, ... }
     Tribes age: startAge + (yearOf(st) - bornGen) * 2  (1 gen = 2 years).
     Here: age = year - bornYear. The bridge converts at the seam. */
  function exportTribesHouse(state, houseId, gen) {
    var house = houseById(state, houseId || state.playerHouseId);
    gen = gen == null ? Math.floor((state.year - 1) / 2) : gen;
    var persons = state.persons.filter(function (p) { return p.houseId === house.id; })
      .map(function (p) {
        var age = ageOf(state, p);
        return {
          id: p.id, name: p.name, sex: p.sex, tribeId: p.tribeId,
          bornGen: gen - Math.floor(age / 2), startAge: age % 2 === 0 ? age : age - 1,
          deathGen: p.deathYear >= 0 ? gen - Math.floor((state.year - p.deathYear) / 2) : -1,
          deathAge: p.deathAge, father: p.father, mother: p.mother, spouse: p.spouse,
          traits: p.traits.slice(), prestige: p.prestige, support: p.support,
          epithet: p.epithet, role: p.role === 'spouse' ? 'wife' : p.role,
          memory: p.memory.slice(), grievance: p.grievance, exiled: p.exiled
        };
      });
    var alliances = {};
    Object.keys(house.alliances).forEach(function (hid) {
      var other = houseById(state, +hid);
      if (other) alliances[other.tribeId] = house.alliances[hid];
    });
    return {
      v: 1, tribeId: house.tribeId, titleRoot: house.titleRoot,
      titleTier: house.titleTier, persons: persons,
      nextId: state.nextId, chiefId: house.chiefId, alliances: alliances,
      alerts: [], objectivesDone: {}, orderGen: -1, orderSeason: -1,
      lastGen: gen, rng: state.rng, settings: { verbosity: 'normal' },
      wifeCandidates: null, regentId: house.regentId, kinSeeded: true,
      // carried for the merge; Tribes ignores unknown keys today
      inheritance: { law: house.law, designatedHeirId: house.designatedHeirId,
                     holdings: house.holdings, houseName: house.name }
    };
  }
  function importTribesHouse(house, opts) {
    opts = opts || {};
    var state = {
      v: 1, version: VERSION, seed: opts.seed || 1,
      rng: (house.rng || 0x9e3779b9) >>> 0,
      year: opts.year || 1, season: 0,
      nextId: house.nextId || 1, nextHouseId: 1,
      houses: [], persons: [], events: [], eventSeq: 0, playerHouseId: 1
    };
    var gen = house.lastGen || 0;
    var h = {
      id: state.nextHouseId++, name: (house.inheritance && house.inheritance.houseName) || opts.houseName || 'The House',
      tribeId: house.tribeId, titleRoot: house.titleRoot, titleTier: house.titleTier || 0,
      law: (house.inheritance && house.inheritance.law) || opts.law || 'primogeniture',
      chiefId: house.chiefId, regentId: house.regentId || 0,
      designatedHeirId: (house.inheritance && house.inheritance.designatedHeirId) || 0,
      alliances: {}, holdings: (house.inheritance && house.inheritance.holdings) || 3,
      foundedYear: state.year, successions: 0, crises: 0
    };
    state.houses.push(h); state.playerHouseId = h.id;
    (house.persons || []).forEach(function (p) {
      var age = (p.startAge || 0) + (gen - (p.bornGen || gen)) * 2;
      state.persons.push({
        id: p.id, houseId: h.id, tribeId: p.tribeId, name: p.name, sex: p.sex,
        bornYear: state.year - age,
        deathYear: p.deathGen >= 0 ? state.year - (gen - p.deathGen) * 2 : -1,
        deathAge: p.deathAge || 0, father: p.father || 0, mother: p.mother || 0,
        spouse: p.spouse || 0, traits: (p.traits || [0,0,0,0,0]).slice(),
        prestige: p.prestige || 0, support: p.support || 0,
        grievance: p.grievance || 0, epithet: p.epithet || '',
        role: p.role === 'wife' ? 'spouse' : (p.role || 'kin'),
        exiled: !!p.exiled, memory: (p.memory || []).slice()
      });
      if (p.id >= state.nextId) state.nextId = p.id + 1;
    });
    return state;
  }

  return {
    VERSION: VERSION, SEASONS: SEASONS, TRAIT_NAMES: TRAIT_NAMES,
    TITLE_ROOTS: TITLE_ROOTS, LAWS: LAWS,
    createState: createState, foundHouse: foundHouse,
    advanceSeason: advanceSeason, advanceYear: advanceYear,
    personById: personById, houseById: houseById, chiefOf: chiefOf,
    ageOf: ageOf, alive: alive, titleOf: titleOf,
    childrenOf: childrenOf, siblingsOf: siblingsOf,
    bloodScore: bloodScore, claimantScore: claimantScore,
    claimants: claimants, lawfulHeir: lawfulHeir, heir: heir,
    marriageCandidates: marriageCandidates, marry: marry,
    designateHeir: designateHeir, exile: exile, challenge: challenge,
    interact: interact, setLaw: setLaw,
    familyTree: familyTree, stateHash: stateHash,
    ensureKeep: ensureKeep, makePetitioner: makePetitioner,
    resolvePetitioner: resolvePetitioner, roomVerb: roomVerb,
    householdVerb: householdVerb, thoughtFor: thoughtFor,
    transferStores: transferStores,
    exportTribesHouse: exportTribesHouse, importTribesHouse: importTribesHouse
  };
});
