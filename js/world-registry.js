/* THE WORLD REGISTRY — loader and lookups (Session 13, Commission 1).
   The registry describes what exists in Gaia; it holds no executable code.
   Usage: GaiaRegistry.load('../data/world-registry.json').then(...) from a realm page,
   or GaiaRegistry.load('data/world-registry.json') from the root. */
(function () {
  var data = null;
  function load(path) {
    return fetch(path).then(function (r) { return r.json(); }).then(function (d) { data = d; return d; });
  }
  function byId(list, id) { if (!data) return null; var a = data[list] || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  window.GaiaRegistry = {
    load: load,
    get: function () { return data; },
    realm: function (id) { return byId('realms', id); },
    station: function (id) { return byId('stations', id); },
    stations: function () { return data ? data.stations : []; },
    species: function (id) { return byId('species', id); },
    power: function (id) { return byId('powers', id); },
    trees: function () { return data ? data.trees : null; },
    laws: function () { return data ? data.laws : []; }
  };
})();
