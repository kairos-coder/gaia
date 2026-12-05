/* The Farm System — variation, testing, and the kill.
   Every kind stands as numbered forms: corn0 is the base unit, corn1 its
   evolved challenger. A test renders reigning vs challenger; the winner
   KILLS the other. The loser is not deleted — it goes to the fossil bed.
   Registry: localStorage gaia_farm_registry_v1 (shared across the origin). */
(function () {
  var KEY = "gaia_farm_registry_v1";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function save(r) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {} }

  function mkVariant(kind, seedWord, version, author, salt) {
    var el = window.GaiaPlants.grow(seedWord, { salt: salt || "" });
    el.generation = version;
    return { kind: kind, version: version, author: author, status: "challenger",
             element: el, born: Date.now(), died: null, kills: 0 };
  }
  function seedRegistry() {
    if (load()) return;
    var r = { kinds: {} };
    function base(kind, seedWord) {
      var v = mkVariant(kind, seedWord, 0, "the house — base unit", "");
      v.status = "reigning"; return v;
    }
    r.kinds.corn = { seed: "corn", variants: [ base("corn", "corn"),
      mkVariant("corn", "corn", 1, "steward — test variation", "ridge") ] };
    r.kinds.tree = { seed: "oak", variants: [ base("tree", "oak"),
      mkVariant("tree", "oak", 1, "steward — test variation", "hollow") ] };
    r.kinds.rose = { seed: "rose", variants: [ base("rose", "rose") ] };
    save(r);
  }
  function registry() { seedRegistry(); return load(); }
  function variants(kind) { var r = registry(); return (r.kinds[kind] || {}).variants || []; }
  function reigning(kind) {
    var vs = variants(kind);
    for (var i = 0; i < vs.length; i++) if (vs[i].status === "reigning") return vs[i];
    return null;
  }
  function register(kind, seedWord, element, author) {
    var r = registry(); if (!r.kinds[kind]) r.kinds[kind] = { seed: seedWord, variants: [] };
    var next = 0;
    r.kinds[kind].variants.forEach(function (v) { next = Math.max(next, v.version + 1); });
    var v = { kind: kind, version: next, author: author || "unknown hand", status: "challenger",
              element: element, born: Date.now(), died: null, kills: 0 };
    r.kinds[kind].variants.push(v); save(r); return v;
  }
  /* The kill: winner takes the standing; loser goes to the fossil bed. */
  function resolve(kind, winnerVersion) {
    var r = registry(); var ks = r.kinds[kind]; if (!ks) return null;
    var winner = null, loser = null;
    ks.variants.forEach(function (v) {
      if (v.version === winnerVersion && v.status !== "fossil") winner = v;
      if (v.status === "reigning" && v.version !== winnerVersion) loser = v;
    });
    if (!winner) return null;
    if (winner.status === "reigning") {
      /* the reigning held: every live challenger of this kind dies */
      ks.variants.forEach(function (v) {
        if (v.status === "challenger") { v.status = "fossil"; v.died = Date.now(); }
      });
      winner.kills += 1;
    } else {
      if (loser) { loser.status = "fossil"; loser.died = Date.now(); }
      winner.status = "reigning"; winner.kills += 1;
    }
    save(r); return winner;
  }
  window.FarmSystem = { registry: registry, variants: variants, reigning: reigning,
                        register: register, resolve: resolve, KEY: KEY };
})();
