/* Gaia Plant Elements — the Seed Engine (Demeter's grower)
   A seed word grows into a JSON element whose attributes carry its own
   presentation (collapsed CSS). The same element renders anywhere this
   file is loaded. Bank: localStorage, shared across the whole
   kairos-coder.github.io origin — grow in one realm, plant in another. */
(function () {
  var BANK_KEY = "gaia_plant_bank_v1";

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  var SPECIES = {
    corn:  { form: "stalk", hue: 84,  bloom: "#e8c84a", mature: 150, leaves: 6 },
    wheat: { form: "stalk", hue: 46,  bloom: "#d9b45c", mature: 120, leaves: 5 },
    rose:  { form: "bush",  hue: 130, bloom: "#c2456e", mature: 80,  leaves: 7 },
    poppy: { form: "stem",  hue: 120, bloom: "#d84f35", mature: 70,  leaves: 4 },
    vine:  { form: "vine",  hue: 105, bloom: "#8a5fb0", mature: 110, leaves: 8 },
    oak:   { form: "tree",  hue: 110, bloom: null,      mature: 170, leaves: 9 },
    herb:  { form: "tuft",  hue: 140, bloom: "#e8e4da", mature: 55,  leaves: 6 },
    shrub: { form: "bush",  hue: 125, bloom: null,      mature: 75,  leaves: 8 }
  };

  function grow(seed, opts) {
    opts = opts || {};
    var word = String(seed || "shrub").trim().toLowerCase();
    var base = SPECIES[word] || null;
    var h = hash(word + ":" + (opts.salt || ""));
    if (!base) {
      var forms = ["bush", "tuft", "stem", "stalk"];
      base = { form: forms[h % forms.length], hue: 95 + (h % 60),
               bloom: h % 3 === 0 ? null : "hsl(" + (h % 360) + ",55%,62%)",
               mature: 55 + (h % 80), leaves: 4 + (h % 6) };
    }
    return {
      kind: "plant",
      element: word,
      species: word,
      form: base.form,
      grown_by: opts.grown_by || "demeter",
      generation: opts.generation || 1,
      parents: opts.parents || null,
      hue: base.hue + ((h >> 3) % 14) - 7,
      bloom: base.bloom,
      mature_height: base.mature,
      leaves: base.leaves,
      sway_s: (2.6 + ((h >> 5) % 20) / 10).toFixed(1),
      lean: ((h >> 7) % 9) - 4,
      planted_at: opts.planted_at || Date.now(),
      id: "pl_" + h.toString(36) + "_" + ((h >> 11) % 997)
    };
  }

  function stageOf(el) {
    var age = Date.now() - (el.planted_at || Date.now());
    if (age < 3 * 60 * 1000) return { name: "sprout", scale: 0.35 };
    if (age < 15 * 60 * 1000) return { name: "growing", scale: 0.7 };
    return { name: "full-grown", scale: 1 };
  }

  var styleDone = false;
  function injectStyle() {
    if (styleDone) return; styleDone = true;
    var s = document.createElement("style");
    s.textContent =
      "@keyframes gaiaSway{0%,100%{transform:rotate(var(--lean,0deg))}50%{transform:rotate(calc(var(--lean,0deg) + 2.4deg))}}" +
      ".gaia-plant{position:relative;display:inline-block;transform-origin:bottom center;animation:gaiaSway var(--sway,3.4s) ease-in-out infinite}" +
      ".gaia-plant .stem{position:absolute;bottom:0;left:50%;transform:translateX(-50%);border-radius:6px 6px 0 0}" +
      ".gaia-plant .leaf{position:absolute;border-radius:100% 4px 100% 4px;transform-origin:left center}" +
      ".gaia-plant .bloom{position:absolute;border-radius:50%;transform:translate(-50%,-50%)}" +
      ".gaia-plant .canopy{position:absolute;border-radius:50%;transform:translate(-50%,0)}";
    document.head.appendChild(s);
  }

  function render(el) {
    injectStyle();
    var st = stageOf(el);
    var H = Math.round(el.mature_height * st.scale);
    var root = document.createElement("div");
    root.className = "gaia-plant";
    root.title = el.element + " · gen " + el.generation + " · " + st.name + " · grown by " + el.grown_by;
    root.style.setProperty("--sway", el.sway_s + "s");
    root.style.setProperty("--lean", el.lean + "deg");
    root.style.width = "54px";
    root.style.height = H + "px";
    var green = "hsl(" + el.hue + ",42%,34%)";
    var green2 = "hsl(" + el.hue + ",48%,44%)";

    if (el.form === "bush" || el.form === "tree") {
      var cw = el.form === "tree" ? 64 : 52;
      var trunk = document.createElement("div");
      trunk.className = "stem";
      trunk.style.cssText = "width:5px;height:" + Math.round(H * 0.45) + "px;background:#5a4632";
      root.appendChild(trunk);
      for (var i = 0; i < 3; i++) {
        var c = document.createElement("div");
        c.className = "canopy";
        var sz = Math.round(cw * (0.62 - i * 0.1) * st.scale) + 14;
        c.style.cssText = "width:" + sz + "px;height:" + Math.round(sz * 0.78) + "px;left:" +
          (50 + (i - 1) * 16) + "%;bottom:" + Math.round(H * (0.38 + i * 0.14)) + "px;background:" +
          (i % 2 ? green : green2) + ";opacity:.92";
        root.appendChild(c);
      }
    } else {
      var stem = document.createElement("div");
      stem.className = "stem";
      stem.style.cssText = "width:4px;height:" + H + "px;background:linear-gradient(" + green2 + "," + green + ")";
      root.appendChild(stem);
      var n = Math.max(2, Math.round(el.leaves * st.scale));
      for (var j = 0; j < n; j++) {
        var lf = document.createElement("div");
        lf.className = "leaf";
        var side = j % 2 ? 1 : -1;
        var lw = 16 + (j % 3) * 5;
        lf.style.cssText = "width:" + lw + "px;height:" + Math.round(lw * 0.42) + "px;background:" + green2 +
          ";bottom:" + Math.round((j + 1) * (H / (n + 1))) + "px;left:50%;" +
          "transform:rotate(" + (side * (28 + (j % 4) * 7)) + "deg) translateX(" + (side > 0 ? "0" : "-100%") + ");" +
          (side < 0 ? "border-radius:4px 100% 4px 100%;" : "");
        root.appendChild(lf);
      }
      if (el.form === "vine") root.style.transform = "rotate(" + el.lean * 2 + "deg)";
    }
    if (el.bloom && st.name === "full-grown") {
      var b = document.createElement("div");
      b.className = "bloom";
      b.style.cssText = "width:15px;height:15px;left:50%;top:2px;background:" + el.bloom +
        ";box-shadow:0 0 0 4px " + el.bloom + "33, -9px 5px 0 -3px " + el.bloom + ", 9px 5px 0 -3px " + el.bloom;
      root.appendChild(b);
    }
    return root;
  }

  function readBank() {
    try { return JSON.parse(localStorage.getItem(BANK_KEY) || "[]"); }
    catch (e) { return []; }
  }
  function bank(el) {
    var arr = readBank();
    arr.push(el);
    try { localStorage.setItem(BANK_KEY, JSON.stringify(arr.slice(-120))); } catch (e) {}
    return el;
  }
  function plant(seed, opts) { return bank(grow(seed, opts)); }

  function cross(a, b) {
    var child = grow(a.element === b.element ? a.element : a.element + "-" + b.element, {
      grown_by: "demeter",
      generation: Math.max(a.generation, b.generation) + 1,
      parents: [a.id, b.id],
      salt: a.id + b.id
    });
    child.form = (hash(a.id) % 2) ? a.form : b.form;
    child.bloom = a.bloom || b.bloom;
    child.hue = Math.round((a.hue + b.hue) / 2);
    return bank(child);
  }

  function tend(el) {
    var arr = readBank();
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].id === el.id) {
        arr[i].watered = (arr[i].watered || 0) + 1;
        arr[i].planted_at = Math.min(arr[i].planted_at, Date.now() - 16 * 60 * 1000);
        try { localStorage.setItem(BANK_KEY, JSON.stringify(arr)); } catch (e) {}
        return arr[i];
      }
    }
    return el;
  }

  function changesSince(ts) {
    return readBank().map(function (el) {
      var before = { planted_at: ts }; // stage as it stood at ts cannot be known; use age test below
      var wasYoung = (ts - el.planted_at) < 15 * 60 * 1000;
      var nowFull = (Date.now() - el.planted_at) >= 15 * 60 * 1000;
      return { el: el, grew: wasYoung && nowFull, isNew: el.planted_at > ts };
    }).filter(function (r) { return r.grew || r.isNew; });
  }

  window.GaiaPlants = { grow: grow, render: render, plant: plant, cross: cross,
                       readBank: readBank, stageOf: stageOf, tend: tend,
                       changesSince: changesSince, BANK_KEY: BANK_KEY };
})();
