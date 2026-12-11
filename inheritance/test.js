/* Node tests: node test.js — 100-year runs, succession invariant,
   claimant sanity, determinism, Tribes bridge roundtrip. */
'use strict';
const I = require('./inheritance.js');
let failures = 0;
function check(name, cond, extra) {
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  — ' + extra : ''));
  if (!cond) failures++;
}

/* 1. 100 years × every law × several seeds: seat never empty,
      chief always alive, no NaN, claimant scores sane. */
for (const law of Object.keys(I.LAWS)) {
  for (const seed of [1, 7, 42, 2026]) {
    const s = I.createState({ seed, law });
    let broke = null, maxClaim = -Infinity, minClaim = Infinity;
    for (let y = 0; y < 100 && !broke; y++) {
      I.advanceYear(s);
      for (const h of s.houses) {
        const chief = I.chiefOf(s, h);
        if (!chief || !I.alive(chief)) { broke = `empty seat ${h.name} year ${s.year}`; break; }
        if (h.regentId && !I.alive(I.personById(s, h.regentId))) { broke = 'dead regent'; break; }
        for (const c of I.claimants(s, h)) {
          if (!isFinite(c.s.total)) { broke = 'NaN claim'; break; }
          maxClaim = Math.max(maxClaim, c.s.total);
          minClaim = Math.min(minClaim, c.s.total);
          if (![-1, 0, 1].includes(c.s.band)) { broke = 'band not ternary'; break; }
        }
        if (broke) break;
      }
    }
    const h = I.houseById(s, s.playerHouseId);
    check(`100y ${law} seed ${seed}`, !broke,
      broke || `chief ${I.chiefOf(s, h).name}, ${h.successions} successions, ${h.crises} crises, ` +
               `${s.persons.length} persons, claims ${minClaim}..${maxClaim}, hash ${I.stateHash(s)}`);
    check(`  claim range sane ${law}/${seed}`, maxClaim <= 160 && minClaim >= -40,
      `${minClaim}..${maxClaim}`);
  }
}

/* 2. Determinism: same seed + same actions = same hash. */
function runScripted() {
  const s = I.createState({ seed: 99, law: 'elective' });
  const h = I.houseById(s, s.playerHouseId);
  const cands = I.marriageCandidates(s, h, I.chiefOf(s, h));
  I.marry(s, h, h.chiefId, cands[0], 1);
  for (let i = 0; i < 30; i++) I.advanceYear(s);
  const cs = I.claimants(s, h);
  if (cs.length) I.designateHeir(s, h, cs[0].p.id);
  for (let i = 0; i < 20; i++) I.advanceYear(s);
  return I.stateHash(s);
}
check('determinism (scripted 50y twice)', runScripted() === runScripted(), runScripted());

/* 3. Actions work: marry, designate, exile, challenge, interact, setLaw. */
{
  const s = I.createState({ seed: 5 });
  const h = I.houseById(s, s.playerHouseId);
  const m = I.marry(s, h, h.chiefId, I.marriageCandidates(s, h, I.chiefOf(s, h))[0], 1);
  check('marry + alliance', m.ok && Object.values(h.alliances).includes(1), m.msg);
  const cs = I.claimants(s, h);
  check('claimants exist at founding (rival branch)', cs.length >= 2,
    cs.map(c => `${c.p.name}:${c.s.total}`).join(' '));
  check('designate heir', I.designateHeir(s, h, cs[0].p.id).ok &&
        I.lawfulHeir(s, h).id === cs[0].p.id);
  check('interact ternary', I.interact(s, h, cs[1].p.id, 1).ok &&
        I.interact(s, h, cs[1].p.id, -1).ok);
  check('challenge resolves', I.challenge(s, h, cs[1].p.id).ok &&
        I.alive(I.chiefOf(s, h)));
  check('exile removes from claimants', I.exile(s, h, cs[1].p.id).ok &&
        !I.claimants(s, h).some(c => c.p.id === cs[1].p.id));
  check('setLaw', I.setLaw(s, h, 'gavelkind').ok && h.law === 'gavelkind');
}

/* 4. Regency: kill chief leaving a child heir — regent holds, then yields. */
{
  const s = I.createState({ seed: 11, law: 'eldest-child' });
  const h = I.houseById(s, s.playerHouseId);
  I.marry(s, h, h.chiefId, I.marriageCandidates(s, h, I.chiefOf(s, h))[0], 1);
  let guard = 0;
  while (!I.childrenOf(s, I.chiefOf(s, h)).some(c => I.alive(c)) && guard++ < 30) I.advanceYear(s);
  const chief = I.chiefOf(s, h);
  chief.deathYear = s.year; chief.deathAge = I.ageOf(s, chief);
  // force succession through the public season path
  let sawRegent = false;
  for (let i = 0; i < 80; i++) {
    I.advanceSeason(s);
    if (h.regentId) sawRegent = true;
    if (I.alive(I.chiefOf(s, h)) && I.ageOf(s, I.chiefOf(s, h)) >= 16 && !h.regentId) break;
  }
  check('regency held then yielded (or heir was grown)', I.alive(I.chiefOf(s, h)),
    `sawRegent=${sawRegent} chief=${I.chiefOf(s, h).name} age ${I.ageOf(s, I.chiefOf(s, h))}`);
}

/* 5. Tribes bridge: export shape + import roundtrip. */
{
  const s = I.createState({ seed: 3, titleRoot: 'thane', law: 'gavelkind' });
  for (let i = 0; i < 25; i++) I.advanceYear(s);
  const house = I.exportTribesHouse(s, s.playerHouseId);
  const personKeys = ['id','name','sex','tribeId','bornGen','startAge','deathGen','deathAge',
    'father','mother','spouse','traits','prestige','support','epithet','role'];
  check('exportTribesHouse shape', house.v === 1 && house.tribeId === 1 &&
    house.titleRoot === 'thane' && Array.isArray(house.persons) &&
    house.persons.every(p => personKeys.every(k => k in p) && p.traits.length === 5 &&
      p.traits.every(t => [-1, 0, 1].includes(t))),
    `${house.persons.length} persons, chiefId ${house.chiefId}`);
  check('export carries law for merge', house.inheritance.law === 'gavelkind');
  const s2 = I.importTribesHouse(house, { year: s.year });
  const h2 = I.houseById(s2, s2.playerHouseId);
  check('importTribesHouse roundtrip', I.alive(I.chiefOf(s2, h2)) &&
    h2.law === 'gavelkind' && s2.persons.length === house.persons.length,
    `chief ${I.chiefOf(s2, h2).name}`);
  for (let i = 0; i < 20; i++) I.advanceYear(s2);
  check('imported house keeps simulating', I.alive(I.chiefOf(s2, h2)));
}

/* 6. Family tree export is UI-ready. */
{
  const s = I.createState({ seed: 8 });
  const tree = I.familyTree(s, I.houseById(s, s.playerHouseId));
  check('familyTree generations + heir flag',
    tree.length >= 9 && tree.some(p => p.isChief) &&
    Math.max(...tree.map(p => p.generation)) >= 2,
    `${tree.length} members, gens 0..${Math.max(...tree.map(p => p.generation))}`);
}


/* 7. Keep v3 council: petitioner loop, memory returns, inventories,
      room/household verbs, tapestry marks, one season one commit. */
{
  const s = I.createState({ seed: 2026 });
  const h = I.houseById(s, s.playerHouseId);
  const k = I.ensureKeep(s, h);
  check('v3 petitioner present at founding', !!k.petitioner && !!k.petitioner.name,
    k.petitioner && `${k.petitioner.name} (${k.petitioner.kind})`);
  check('v3 three inventories', ['following','keep','country']
    .every(w => k.stores[w] && isFinite(k.stores[w].food)));
  const beforeFood = k.stores.keep.food, cost = k.petitioner.cost.food;
  const grant = I.resolvePetitioner(s, h, 1);
  check('v3 grant pays visible cost + schedules return',
    grant.ok && k.stores.keep.food === beforeFood - cost && k.returns.length === 1, grant.msg);
  let sawConsequence = false;
  for (let i = 0; i < 8; i++) {
    const evs = I.advanceSeason(s);
    if (evs.some(e => e.type === 'consequence' && e.houseId === h.id)) sawConsequence = true;
    if (k.petitioner) I.resolvePetitioner(s, h, i % 3 - 1);
  }
  check('v3 memory returns (consequence event)', sawConsequence);
  check('v3 room verbs ternary', I.roomVerb(s, h, 'cellar', 1).ok &&
    I.roomVerb(s, h, 'gate', 1).ok && I.roomVerb(s, h, 'claimant', -1).ok &&
    k.postures.gate === 1);
  check('v3 household verbs', I.householdVerb(s, h, 'assign', h.chiefId).ok &&
    I.householdVerb(s, h, 'remember', h.chiefId).ok);
  check('v3 transfer moves goods', I.transferStores(s, h, 'country', 'keep', 2, 1).ok);
  const chief = I.chiefOf(s, h);
  check('v3 thought bubble text', typeof I.thoughtFor(s, h, chief) === 'string' &&
    I.thoughtFor(s, h, chief).length > 3, I.thoughtFor(s, h, chief));
  // tapestry changes on birth/marriage/death over time
  for (let i = 0; i < 40; i++) I.advanceSeason(s);
  check('v3 tapestry woven marks recorded', k.tapestry.length > 0,
    k.tapestry.slice(0,3).map(m => m.woven).join(', '));
  // one season one commit: lastCommit equals a single season stamp, seat alive
  check('v3 season commit once / seat alive', I.alive(I.chiefOf(s, h)) &&
    Number.isInteger(k.lastCommit));
  // deferral returns as consequence petitioner
  const s2 = I.createState({ seed: 7 });
  const h2 = I.houseById(s2, s2.playerHouseId);
  I.resolvePetitioner(s2, h2, 0);
  I.advanceSeason(s2);
  check('v3 deferral returns next season',
    I.ensureKeep(s2, h2).petitioner &&
    I.ensureKeep(s2, h2).petitioner.kind === 'Consequence',
    I.ensureKeep(s2, h2).petitioner && I.ensureKeep(s2, h2).petitioner.name);
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS');
process.exit(failures ? 1 : 0);
