/* GaiaDecks — Aphrodite anchor matching over Gaia's shared JSON decks.
 *
 * Doctrine (Matthew): every Gaia page carries a SEMANTIC ANCHOR; images
 * and reels live in JSON decks (data/image-deck.json, data/reel-deck.json);
 * a page DRAWS from its high-compatibility pool. The draw is seeded by
 * page path (house hash-of-coordinates idiom) so a page's face is stable
 * across visits/rebuilds; pass {seed} to re-roll, {random:true} to shuffle.
 *
 * Use from any page (paths resolve against the site root of this script):
 *   <meta name="gaia-anchor" content="sea storm poseidon">
 *   <script src="../js/decks.js"></script>   (adjust ../ to reach /gaia/)
 *   <script>
 *     GaiaDecks.draw().then(card => { ... card.path / card.links ... });
 *     GaiaDecks.draw('moon hunt forest', {kind:'image'});
 *     GaiaDecks.draw(['galactic','sunrise'], {kind:'reel', count:4});
 *     GaiaDecks.applyBackground(document.body);        // image bg from anchor
 *     GaiaDecks.renderReel(document.querySelector('#reel')); // linked thumb
 *   </script>
 * Anchor may be: "sea storm" | ['sea','storm'] | {tokens:[...]} |
 * {anchor_id:'anchor:poseidon'} | omitted (reads the gaia-anchor meta).
 */
(function (global) {
  'use strict';
  var scriptEl = document.currentScript;
  var ROOT = scriptEl ? new URL('..', scriptEl.src).href
                      : new URL('/gaia/', location.origin).href;

  var SYN = { // mirrors aphrodite.py synonym expansion (subset, both sides)
    ouranos:['sky','stars','cosmos'], sky:['stars','cosmos'], cosmos:['stars','sky'],
    stars:['cosmos','night','sky'], night:['darkness','stars','moon'], moon:['night','silver'],
    fire:['flame','ember'], flame:['fire'], sea:['ocean','water'], ocean:['sea','water'],
    water:['river','sea'], river:['water','styx'], styx:['river','underworld'],
    underworld:['death','shadow','darkness'], death:['underworld','skull'],
    forest:['trees','woods','wild'], trees:['forest','roots'], tree:['forest','roots','earth'],
    earth:['soil','ground','world'], mountain:['stone','peak'], wolf:['wild','moon'],
    serpent:['snake'], snake:['serpent'], torch:['fire','light','flame'],
    light:['gold','dawn','sun'], sun:['light','gold'], gold:['light','golden'],
    temple:['sacred','shrine','gods'], gods:['olympus','divine'], goddess:['gods','divine'],
    king:['kingship','throne'], queen:['kingship','throne'], war:['battle','sword'],
    harvest:['grain','fields','demeter'], grain:['harvest','fields'], fields:['harvest','earth'],
    weaving:['craft','spider'], forge:['fire','craft','hephaestus'],
    ferry:['river','charon'], charon:['ferry','river','underworld'],
    witchcraft:['magic','moon','hecate'], magic:['witchcraft','ritual'],
    hecate:['moon','witchcraft','torch','night'], zeus:['sky','storm','lightning','olympus'],
    hephaestus:['fire','forge','craft'], athena:['wisdom','war','craft'],
    demeter:['harvest','earth','grain','mother'], gaia:['earth','world','mother'],
    nyx:['night','darkness','stars'], hunt:['wild','forest','artemis'], wild:['forest','hunt'],
    love:['aphrodite','beauty'], beauty:['love','aphrodite'],
    descent:['underworld','fall'], gate:['threshold','door'], threshold:['gate','door'],
    door:['threshold','gate'], dream:['night','cosmos'], lantern:['light','journey'],
    journey:['quest','roads'], quest:['journey','hero'], hearth:['fire','home'],
    spring:['persephone','flowers'], fate:['oracle','weaving'], oracle:['prophecy','fate'],
    memory:['archive','titan'], archive:['memory','records'], titan:['ancient','memory'],
    galactic:['stars','cosmos','sunrise'], sunrise:['dawn','sun','light'],
    hare:['rabbit','wild'], rabbit:['hare'], tower:['lightning','falling'],
    cards:['tarot'], tarot:['cards','oracle']
  };

  function tokensOf(anchor) {
    var raw = [];
    if (!anchor) {
      var m = document.querySelector('meta[name="gaia-anchor"]');
      raw = m ? m.content.split(/[\s,]+/) : location.pathname.split(/[^a-z0-9]+/i);
    } else if (typeof anchor === 'string') raw = anchor.split(/[\s,]+/);
    else if (Array.isArray(anchor)) raw = anchor;
    else if (anchor.tokens) raw = anchor.tokens;
    else if (anchor.anchor_id) raw = [anchor.anchor_id.replace(/^anchor:/, '')];
    var out = {}, list = [];
    raw.forEach(function (t) {
      t = String(t).toLowerCase().trim(); if (!t) return;
      [t].concat(SYN[t] || []).forEach(function (x) {
        if (!out[x]) { out[x] = 1; list.push(x); }
      });
    });
    return list;
  }

  function hash(str) { // FNV-1a, stable across visits
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return h;
  }
  function rng(seed) { // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var cache = {};
  function load(kind) {
    kind = kind || 'image';
    if (!cache[kind]) {
      cache[kind] = fetch(new URL('data/' + kind + '-deck.json', ROOT))
        .then(function (r) { if (!r.ok) throw new Error(kind + ' deck ' + r.status); return r.json(); })
        .then(function (deck) {
          deck.cards.forEach(function (c) { // absolutize site-relative paths
            ['path', 'thumb', 'page'].forEach(function (k) {
              if (c[k] && !/^https?:/.test(c[k])) c[k] = new URL(c[k], ROOT).href;
            });
          });
          return deck;
        });
    }
    return cache[kind];
  }

  function score(card, want) {
    var have = {}, s = 0;
    (card.semantic_anchor.tokens || []).forEach(function (t) { have[t] = 1; });
    want.forEach(function (t) { if (have[t]) s += 1; });
    var aid = (card.semantic_anchor.anchor_id || '').replace(/^anchor:/, '');
    if (aid && want.indexOf(aid) >= 0) s += 5; // anchor_id match, house weight
    return s;
  }

  /* pool(anchor,{kind}) -> Promise<[{card,score}...]> high-compatibility
   * pool: every card scoring >= 60% of the best score (min 1), best first. */
  function pool(anchor, opts) {
    opts = opts || {};
    var want = tokensOf(anchor);
    return load(opts.kind).then(function (deck) {
      var scored = deck.cards.map(function (c) { return { card: c, score: score(c, want) }; })
        .filter(function (x) { return x.score > 0; })
        .sort(function (a, b) { return b.score - a.score; });
      if (!scored.length) return [];
      var floor = Math.max(1, Math.ceil(scored[0].score * 0.6));
      var hi = scored.filter(function (x) { return x.score >= floor; });
      return hi.length >= 8 ? hi : scored.slice(0, 8); // a draw needs a pool
    });
  }

  /* draw(anchor,{kind,count,seed,random}) -> Promise<card|null|card[]> */
  function draw(anchor, opts) {
    opts = opts || {};
    return pool(anchor, opts).then(function (p) {
      if (!p.length) return opts.count ? [] : null;
      var seed = opts.random ? (Math.random() * 1e9) >>> 0
               : hash(String(opts.seed != null ? opts.seed : location.pathname) + '|' + (opts.kind || 'image'));
      var rand = rng(seed), bag = p.slice(), out = [];
      var n = Math.min(opts.count || 1, bag.length);
      for (var i = 0; i < n; i++) { // weighted by score^2, without replacement
        var total = bag.reduce(function (a, x) { return a + x.score * x.score; }, 0);
        var roll = rand() * total, j = 0;
        while (j < bag.length - 1 && (roll -= bag[j].score * bag[j].score) > 0) j++;
        out.push(bag.splice(j, 1)[0].card);
      }
      return opts.count ? out : out[0];
    });
  }

  function applyBackground(el, anchor, opts) {
    opts = opts || {}; opts.kind = 'image';
    return draw(anchor, opts).then(function (card) {
      if (card && el) {
        el.style.backgroundImage = 'url("' + card.path + '")';
        el.style.backgroundSize = 'cover';
        el.style.backgroundPosition = 'center';
        el.dataset.gaiaDeckCard = card.id;
      }
      return card;
    });
  }

  function renderReel(el, anchor, opts) {
    opts = opts || {}; opts.kind = 'reel';
    return draw(anchor, opts).then(function (card) {
      if (card && el) {
        var href = (card.links && (card.links.YouTube || card.links.youtube)) || card.door_url || '#';
        el.innerHTML = '<a href="' + href + '" target="_blank" rel="noopener">' +
          (card.thumb ? '<img src="' + card.thumb + '" alt="" style="max-width:100%;border-radius:12px">' : '') +
          '<div>' + card.title + '</div></a>';
        el.dataset.gaiaDeckCard = card.id;
      }
      return card;
    });
  }

  global.GaiaDecks = { ROOT: ROOT, load: load, pool: pool, draw: draw,
                       applyBackground: applyBackground, renderReel: renderReel,
                       tokensOf: tokensOf };
})(window);
