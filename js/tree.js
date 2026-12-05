/* GAIA TREE — the ash as data structure (Session 14, Push 1).
   Reads the variations file (and, when asked, the World Registry) and
   answers the world's structural questions: what reigns, what stands in
   the Forest, where a thing belongs. The figure library stays beings.js;
   the map stays world-registry.json; the tree names positions and keeps
   lineage. Nothing here writes. Nothing here deletes. */
(function () {
  var cache = {};
  function loadJSON(path) {
    if (cache[path]) return cache[path];
    cache[path] = fetch(path).then(function (r) {
      if (!r.ok) throw new Error('tree: cannot load ' + path);
      return r.json();
    });
    return cache[path];
  }
  var FOREST_STATUS = { reigning: 1, 'reigning-emeritus': 1, judged: 1 };
  var Tree = {
    variations: function (base) {
      return loadJSON((base || '') + 'data/variations.json');
    },
    registry: function (base) {
      return loadJSON((base || '') + 'data/world-registry.json');
    },
    /* The Forest is a view, not a structure: every species' recognized
       forms — reigning, emeritus, judged — ordered by ring, then lineage. */
    forestView: function (base) {
      return Tree.variations(base).then(function (doc) {
        var bySpecies = {};
        doc.variations.forEach(function (v) {
          if (!FOREST_STATUS[v.status]) return;
          (bySpecies[v.species] = bySpecies[v.species] || []).push(v);
        });
        Object.keys(bySpecies).forEach(function (sp) {
          bySpecies[sp].sort(function (a, b) {
            return (a.ring - b.ring) || String(a.id).localeCompare(String(b.id));
          });
        });
        return bySpecies;
      });
    },
    reigning: function (base, species) {
      return Tree.variations(base).then(function (doc) {
        var found = null;
        doc.variations.forEach(function (v) {
          if (v.species === species && v.status === 'reigning') found = v;
        });
        return found;
      });
    },
    lineageOf: function (base, id) {
      return Tree.variations(base).then(function (doc) {
        var byId = {};
        doc.variations.forEach(function (v) { byId[v.id] = v; });
        var line = [], cur = byId[id], guard = 0;
        while (cur && guard++ < 100) { line.unshift(cur); cur = cur.lineage ? byId[cur.lineage] : null; }
        return line;
      });
    }
  };
  window.GaiaTree = Tree;
})();
