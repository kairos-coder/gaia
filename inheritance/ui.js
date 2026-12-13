/* Inheritance UI v0.3 — THE KEEP v4 castle+portraits build.
   Fallout-Shelter-style castle cutaway over inheritance.js (engine untouched).
   Tribes map = exterior world; this = interior. Enter keep -> here.
   People are little totem figures living in rooms; tap anyone. */
(function () {
  'use strict';
  var I = window.Inheritance;
  if (!I) { if (window.__keepError) window.__keepError('engine did not load (stale cache)'); return; }
  var SAVE_KEY = 'inheritance-sim-v1';
  var state = null, selectedId = 0;
  var canvas = document.getElementById('castle');
  var ctx = canvas.getContext('2d');
  var W = canvas.width, H = canvas.height;
  var figs = {};          // id -> {x,y,tx,ty,room,phase,face}
  var lastT = 0, bannerTimer = 0;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) {
    return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }
  function house() { return I.houseById(state, state.playerHouseId); }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(t._h); t._h = setTimeout(function () { t.style.display = 'none'; }, 4200);
  }
  function banner(msg) {
    var b = document.getElementById('eventBanner');
    b.textContent = msg; b.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { b.classList.remove('show'); }, 3600);
  }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }
  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) { var s = JSON.parse(raw);
        if (s && s.houses && s.persons && s.playerHouseId &&
            I.houseById(s, s.playerHouseId) &&
            I.houseById(s, s.playerHouseId).chiefId) return s;
        localStorage.removeItem(SAVE_KEY); }
    } catch (e) {}
    return null;
  }

  /* ---------------- rooms ---------------- */
  var ROAD_COLOR = { chief: '#a63a2e', thane: '#2e6b8a', ealdorman: '#c8a45a' };
  var ROOMS = [
    { id:'solar',   name:'Solar',       col:0, row:0, wall:'#3a2f42', floor:'#5a4632' },
    { id:'chapel',  name:'Chapel',      col:1, row:0, wall:'#2c3550', floor:'#4a4258' },
    { id:'armoury', name:'Armoury',     col:2, row:0, wall:'#33302c', floor:'#54483a' },
    { id:'nursery', name:'Nursery',     col:0, row:1, wall:'#46384a', floor:'#6b5240' },
    { id:'throne',  name:'Throne Room', col:1, row:1, wall:'#3d2c3a', floor:'#7a1f24' },
    { id:'hall',    name:'Great Hall',  col:2, row:1, wall:'#3a3324', floor:'#66502f' },
    { id:'gate',    name:'Gate',        col:0, row:2, wall:'#2c2c30', floor:'#4c4c50' },
    { id:'crypt',   name:'Crypt',       col:1, row:2, wall:'#23202e', floor:'#35313f' },
    { id:'stores',  name:'Stores',      col:2, row:2, wall:'#33291f', floor:'#57452e' }
  ];
  var GX = 34, GY = 118, CW = 272, CH = 262, GAP = 8;
  function roomRect(r) {
    return { x: GX + r.col * (CW + GAP), y: GY + r.row * (CH + GAP), w: CW, h: CH };
  }
  function roomById(id) { return ROOMS.filter(function (r) { return r.id === id; })[0]; }

  function living() {
    var h = house();
    return state.persons.filter(function (p) { return p.houseId === h.id && I.alive(p); });
  }
  function dead() {
    var h = house();
    return state.persons.filter(function (p) { return p.houseId === h.id && !I.alive(p); });
  }
  function topClaimant() {
    var h = house(), cs = I.claimants(state, h);
    return cs.length ? cs[0].p : null;
  }
  /* Where does this person live right now? Role + age + season rotation. */
  function roomFor(p) {
    var h = house(), chief = I.chiefOf(state, h), age = I.ageOf(state, p);
    var k = I.ensureKeep(state, h);
    if (k.petitioner && k.petitioner.personId === p.id) return 'throne';
    var heir = I.heir(state, h), rival = topClaimant();
    if (p.exiled) return 'gate';
    if (p.id === h.chiefId || p.id === h.regentId) return 'throne';
    if (chief && p.id === chief.spouse) return state.season === 2 ? 'solar' : 'throne';
    if (age < 12) return 'nursery';
    if (heir && heir.p.id === p.id) return state.season === 1 ? 'armoury' : 'throne';
    if (p.role === 'rival' || (rival && rival.id === p.id && p.grievance >= 2))
      return (p.id + state.season) % 2 ? 'gate' : 'armoury'; // lurking
    if (age >= 55) return (p.id + state.season) % 2 ? 'chapel' : 'solar';
    if (age < 18) return (p.id + state.season) % 2 ? 'armoury' : 'hall';
    var rot = ['hall', 'chapel', 'stores', 'solar', 'armoury', 'hall'];
    return rot[(p.id + state.season) % rot.length];
  }
  function slotFor(p, roomId, occupants) {
    var r = roomRect(roomById(roomId)), h = house(), chief = I.chiefOf(state, h);
    var floorY = r.y + r.h - 26;
    if (roomId === 'throne') {
      if (p.id === h.chiefId) return { x: r.x + r.w / 2, y: floorY - 16, seated: true };
      if (chief && p.id === chief.spouse) return { x: r.x + r.w / 2 - 78, y: floorY - 10, seated: true };
      var heir = I.heir(state, h);
      if (heir && heir.p.id === p.id) return { x: r.x + r.w / 2 + 76, y: floorY };
      if (p.id === h.regentId) return { x: r.x + r.w / 2 + 76, y: floorY };
    }
    var idx = occupants.indexOf(p.id), n = Math.max(occupants.length, 1);
    var spread = Math.min(r.w - 70, 60 + n * 52);
    var x = r.x + r.w / 2 + (n === 1 ? 0 : (idx / (n - 1) - 0.5) * spread);
    x = Math.max(r.x + 56, Math.min(r.x + r.w - 56, x));
    return { x: x, y: floorY, seated: false };
  }
  function syncFigs(snap) {
    var people = living(), byRoom = {};
    people.forEach(function (p) {
      var rm = roomFor(p); (byRoom[rm] = byRoom[rm] || []).push(p.id);
    });
    people.forEach(function (p) {
      var rm = roomFor(p), slot = slotFor(p, rm, byRoom[rm]);
      var f = figs[p.id];
      if (!f) {
        f = figs[p.id] = { x: slot.x, y: slot.y, tx: slot.x, ty: slot.y,
          room: rm, phase: (p.id * 1.37) % 6.28, face: 1, seated: slot.seated,
          wanderAt: 0 };
      }
      if (f.room !== rm || snap) { f.tx = slot.x; f.ty = slot.y; f.room = rm; }
      f.seated = slot.seated;
      f.homeX = slot.x;
    });
    Object.keys(figs).forEach(function (id) {
      if (!people.some(function (p) { return p.id === +id; })) delete figs[id];
    });
  }

  /* ---------------- drawing ---------------- */
  function rr(x, y, w, h, rad) {
    ctx.beginPath();
    ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad); ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad); ctx.closePath();
  }
  function bricks(r, base) {
    ctx.fillStyle = base; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2;
    for (var y = r.y + 26; y < r.y + r.h - 30; y += 26) {
      ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke();
      for (var x = r.x + ((y / 26 | 0) % 2 ? 34 : 68); x < r.x + r.w; x += 68) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 26); ctx.stroke();
      }
    }
  }
  function torch(x, y, t) {
    ctx.strokeStyle = '#4a3421'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(x, y); ctx.stroke();
    var fl = 7 + Math.sin(t * 11 + x) * 2.2;
    var g = ctx.createRadialGradient(x, y - 6, 1, x, y - 6, 34);
    g.addColorStop(0, 'rgba(255,205,110,.85)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 6, 34, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath(); ctx.ellipse(x, y - 8, fl * .55, fl, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath(); ctx.ellipse(x, y - 5, fl * .28, fl * .55, 0, 0, 6.29); ctx.fill();
  }
  function banner(x, y, color, glyph, t) {
    t = t || 0;
    var sway = Math.sin(t * 2.1 + x * 0.05) * 4, sway2 = Math.sin(t * 2.1 + x * 0.05 + 0.7) * 6;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x - 17, y); ctx.lineTo(x + 17, y);
    ctx.quadraticCurveTo(x + 17 + sway, y + 30, x + 17 + sway2, y + 58);
    ctx.lineTo(x + sway2 * 0.6, y + 44 + Math.sin(t * 3 + x) * 2);
    ctx.lineTo(x - 17 + sway2, y + 58);
    ctx.quadraticCurveTo(x - 17 + sway, y + 30, x - 17, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c8a45a'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#f4e3b2'; ctx.font = 'bold 24px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(glyph, x + sway * 0.5, y + 32);
  }
  function decor(room, r, t) {
    var h = house(), road = ROAD_COLOR[h.titleRoot] || '#a63a2e';
    var cx = r.x + r.w / 2, floorY = r.y + r.h - 26;
    ctx.save();
    if (room.id === 'throne') {
      banner(r.x + 44, r.y + 34, road, '⚜', t); banner(r.x + r.w - 44, r.y + 34, road, '⚜', t);
      // dais + throne
      ctx.fillStyle = '#4c3a52'; ctx.fillRect(cx - 118, floorY - 26, 236, 26);
      ctx.fillStyle = '#5d4866'; ctx.fillRect(cx - 92, floorY - 44, 184, 20);
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(cx - 34, floorY - 148, 68, 112);           // throne back
      ctx.beginPath(); ctx.moveTo(cx - 34, floorY - 148); ctx.lineTo(cx, floorY - 186);
      ctx.lineTo(cx + 34, floorY - 148); ctx.closePath(); ctx.fill();
      ctx.fillStyle = road; ctx.fillRect(cx - 26, floorY - 140, 52, 96);
      ctx.fillStyle = '#c8a45a'; ctx.font = '30px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('♛', cx, floorY - 152);
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(cx - 108, floorY - 84, 44, 62); ctx.fillRect(cx + 64, floorY - 84, 44, 62);
      ctx.fillStyle = '#8a6a45';
      ctx.fillRect(cx - 108, floorY - 92, 44, 10); ctx.fillRect(cx + 64, floorY - 92, 44, 10);
      torch(r.x + 26, r.y + 108, t); torch(r.x + r.w - 26, r.y + 108, t);
    } else if (room.id === 'hall') {
      // tapestry with the tree on it
      ctx.fillStyle = '#2c2140'; rr(cx - 86, r.y + 36, 172, 104, 6); ctx.fill();
      ctx.strokeStyle = '#c8a45a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = '#71845a'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx, r.y + 128); ctx.lineTo(cx, r.y + 82);
      ctx.moveTo(cx, r.y + 96); ctx.lineTo(cx - 42, r.y + 62);
      ctx.moveTo(cx, r.y + 96); ctx.lineTo(cx + 42, r.y + 62);
      ctx.moveTo(cx, r.y + 82); ctx.lineTo(cx - 20, r.y + 52);
      ctx.moveTo(cx, r.y + 82); ctx.lineTo(cx + 20, r.y + 52); ctx.stroke();
      ctx.fillStyle = '#c8a45a';
      [[-42,58],[42,58],[-20,48],[20,48],[0,72]].forEach(function (d) {
        ctx.beginPath(); ctx.arc(cx + d[0], r.y + d[1], 7, 0, 6.29); ctx.fill(); });
      // long table
      ctx.fillStyle = '#6b4a2f'; ctx.fillRect(r.x + 34, floorY - 44, r.w - 68, 14);
      ctx.fillRect(r.x + 48, floorY - 30, 12, 30); ctx.fillRect(r.x + r.w - 60, floorY - 30, 12, 30);
      ctx.fillStyle = '#e8dcc0';
      for (var i = 0; i < 5; i++) { ctx.beginPath();
        ctx.ellipse(r.x + 62 + i * 38, floorY - 48, 11, 4, 0, 0, 6.29); ctx.fill(); }
      torch(r.x + 24, r.y + 100, t); torch(r.x + r.w - 24, r.y + 100, t);
    } else if (room.id === 'nursery') {
      ctx.fillStyle = '#7a5a8a'; rr(r.x + 30, r.y + 40, 76, 56, 8); ctx.fill();
      ctx.fillStyle = '#e8dcc0'; ctx.font = '34px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('☾', r.x + 68, r.y + 80);
      // cradle + small beds
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx - 66, floorY - 26, 34, 0.15, 2.99); ctx.stroke();
      ctx.fillStyle = '#a87fa8'; ctx.fillRect(cx - 98, floorY - 44, 64, 16);
      ctx.fillStyle = '#6b4a2f'; ctx.fillRect(cx + 28, floorY - 30, 92, 12);
      ctx.fillStyle = '#8a6aa8'; ctx.fillRect(cx + 28, floorY - 42, 92, 14);
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(cx + 34, floorY - 48, 26, 12);
      torch(r.x + r.w - 26, r.y + 96, t);
    } else if (room.id === 'chapel') {
      ctx.fillStyle = '#7ab5d9'; rr(cx - 34, r.y + 30, 68, 104, 30); ctx.fill();
      ctx.strokeStyle = '#c8a45a'; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = 'rgba(16,28,44,.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, r.y + 32); ctx.lineTo(cx, r.y + 132);
      ctx.moveTo(cx - 32, r.y + 82); ctx.lineTo(cx + 32, r.y + 82); ctx.stroke();
      ctx.fillStyle = '#5a4a72'; ctx.fillRect(cx - 62, floorY - 52, 124, 16);
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(cx - 62, floorY - 60, 124, 10);
      [-44, -22, 22, 44].forEach(function (dx, i) {
        ctx.fillStyle = '#f4ead0'; ctx.fillRect(cx + dx - 3, floorY - 78, 6, 18);
        ctx.fillStyle = '#ffb84d'; ctx.beginPath();
        ctx.ellipse(cx + dx, floorY - 84 - Math.sin(t * 9 + i) * 1.5, 3.5, 6, 0, 0, 6.29); ctx.fill();
      });
      ctx.fillStyle = '#c8a45a'; ctx.font = '30px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('✚', cx, floorY - 70);
    } else if (room.id === 'armoury') {
      ctx.fillStyle = '#4c3a28'; ctx.fillRect(r.x + 30, r.y + 44, r.w - 60, 10);
      ctx.fillRect(r.x + 30, r.y + 118, r.w - 60, 10);
      for (var j = 0; j < 4; j++) {
        var sx = r.x + 58 + j * 52;
        ctx.strokeStyle = '#c9d2dc'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(sx, r.y + 56); ctx.lineTo(sx, r.y + 112); ctx.stroke();
        ctx.strokeStyle = '#c8a45a'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(sx - 11, r.y + 64); ctx.lineTo(sx + 11, r.y + 64); ctx.stroke();
        ctx.fillStyle = j % 2 ? road : '#2e6b8a';
        ctx.beginPath(); ctx.moveTo(sx - 16, r.y + 130); ctx.lineTo(sx + 16, r.y + 130);
        ctx.lineTo(sx + 12, r.y + 168); ctx.lineTo(sx, r.y + 182); ctx.lineTo(sx - 12, r.y + 168);
        ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#c8a45a'; ctx.lineWidth = 2; ctx.stroke();
      }
      torch(r.x + r.w - 24, r.y + 92, t);
    } else if (room.id === 'solar') {
      ctx.fillStyle = '#8fb8d9'; rr(r.x + 34, r.y + 34, 66, 88, 26); ctx.fill();
      ctx.strokeStyle = '#c8a45a'; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.fillStyle = '#6b4a2f'; ctx.fillRect(cx + 6, floorY - 34, 104, 12);
      ctx.fillStyle = '#7a4a6b'; ctx.fillRect(cx + 6, floorY - 50, 104, 18);
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(cx + 12, floorY - 56, 30, 12);
      ctx.fillStyle = '#4c3a28'; ctx.fillRect(r.x + 36, floorY - 58, 74, 10);
      ctx.fillStyle = '#a63a2e'; ctx.fillRect(r.x + 44, floorY - 74, 16, 16);
      ctx.fillStyle = '#2e6b8a'; ctx.fillRect(r.x + 64, floorY - 70, 14, 12);
      torch(r.x + r.w - 26, r.y + 96, t);
    } else if (room.id === 'gate') {
      ctx.fillStyle = '#14161c';
      ctx.beginPath(); ctx.moveTo(cx - 62, floorY); ctx.lineTo(cx - 62, r.y + 92);
      ctx.arc(cx, r.y + 92, 62, Math.PI, 0); ctx.lineTo(cx + 62, floorY);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6a6f78'; ctx.lineWidth = 5;
      for (var k = -2; k <= 2; k++) {
        ctx.beginPath(); ctx.moveTo(cx + k * 24, r.y + 44); ctx.lineTo(cx + k * 24, floorY - 66); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(cx - 60, floorY - 66); ctx.lineTo(cx + 60, floorY - 66); ctx.stroke();
      banner(r.x + 40, r.y + 36, road, '⚜', t);
      torch(r.x + r.w - 26, r.y + 100, t);
    } else if (room.id === 'crypt') {
      var ds = dead().slice(-5);
      ds.forEach(function (p, i) {
        var tx = r.x + 44 + i * 48;
        ctx.fillStyle = '#55505f';
        ctx.beginPath(); ctx.moveTo(tx - 19, floorY); ctx.lineTo(tx - 19, floorY - 62);
        ctx.arc(tx, floorY - 62, 19, Math.PI, 0); ctx.lineTo(tx + 19, floorY);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#8a84a0'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#cfc8e0'; ctx.font = 'bold 15px Georgia'; ctx.textAlign = 'center';
        ctx.fillText('†', tx, floorY - 58);
        ctx.font = '12.5px Georgia';
        ctx.fillText(p.name.slice(0, 9), tx, floorY - 36);
        ctx.fillStyle = '#9a94b0'; ctx.font = '11px Georgia';
        ctx.fillText('aged ' + p.deathAge, tx, floorY - 20);
      });
      if (!ds.length) {
        ctx.fillStyle = '#8a84a0'; ctx.font = 'italic 19px Georgia'; ctx.textAlign = 'center';
        ctx.fillText('the tombs wait empty', cx, floorY - 60);
      }
      [-70, 70].forEach(function (dx) {
        ctx.fillStyle = '#f4ead0'; ctx.fillRect(cx + dx - 3, floorY - 20, 6, 20);
        ctx.fillStyle = '#ffb84d'; ctx.beginPath();
        ctx.ellipse(cx + dx, floorY - 26 - Math.sin(t * 8 + dx) * 1.5, 3.5, 6, 0, 0, 6.29); ctx.fill();
      });
    } else if (room.id === 'stores') {
      [[52,0],[104,0],[78,-40]].forEach(function (d) {
        var bx = r.x + d[0], by = floorY + d[1];
        ctx.fillStyle = '#7a5a38'; rr(bx - 24, by - 52, 48, 52, 9); ctx.fill();
        ctx.strokeStyle = '#4c3a28'; ctx.lineWidth = 3; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx - 24, by - 34); ctx.lineTo(bx + 24, by - 34);
        ctx.moveTo(bx - 24, by - 16); ctx.lineTo(bx + 24, by - 16); ctx.stroke();
      });
      ctx.fillStyle = '#a8895a';
      ctx.beginPath(); ctx.ellipse(cx + 62, floorY - 22, 30, 24, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#6b5432'; ctx.lineWidth = 3; ctx.stroke();
      torch(r.x + r.w - 26, r.y + 96, t);
    }
    ctx.restore();
  }

  var SKIN = ['#e8b98a', '#d99e6b', '#c98a5a', '#f0c9a0'];
  var TUNIC_F = ['#7a4a6b', '#2e6b8a', '#71845a', '#a65a3a', '#5a4a8a'];
  var TUNIC_M = ['#5a4632', '#3a4a5a', '#6b3a2e', '#44543a', '#54486b'];
  function drawFigure(p, f, t) {
    var h = house(), age = I.ageOf(state, p);
    var heir = I.heir(state, h), rival = topClaimant();
    var isChief = p.id === h.chiefId, isHeir = heir && heir.p.id === p.id;
    var isRival = rival && rival.id === p.id && p.grievance >= 2;
    var scale = age < 4 ? 0.42 : age < 8 ? 0.55 : age < 12 ? 0.68 : age < 16 ? 0.85 : 1;
    if (age >= 65) scale = 0.94;
    var fh = 152 * scale;                       // ~1-3 cells tall totem
    var moving = Math.abs(f.tx - f.x) > 4;
    var breathe = Math.sin(t * 1.7 + f.phase) * 0.012;
    var bob = f.seated ? Math.sin(t * 2 + f.phase) * 1.5
      : moving ? Math.abs(Math.sin(t * 9 + f.phase)) * 5
      : Math.sin(t * 2.4 + f.phase) * 2.2;
    var gesture = (!moving && !f.seated && ((t * 0.14 + f.phase) % 1) < 0.16)
      ? Math.sin(((t * 0.14 + f.phase) % 1) / 0.16 * Math.PI) : 0; // occasional raised hand
    var x = f.x, baseY = f.y - bob;
    var pseed=portraitSeed(p);
    var skin = SKIN[pseed % SKIN.length];
    var tunic = isChief ? (ROAD_COLOR[h.titleRoot] || '#a63a2e')
      : isRival ? '#2a2a33'
      : (p.sex === 'f' ? TUNIC_F : TUNIC_M)[pseed % 5];
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(x, f.y + 4, 26 * scale * (1 - bob * 0.012), 7, 0, 0, 6.29); ctx.fill();
    if (p.id === selectedId) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, f.y + 4, 34 * scale, 10, 0, 0, 6.29); ctx.stroke();
    }
    var hipY = baseY - fh * 0.42, shY = baseY - fh * 0.78, headR = 17 * scale + 4;
    var headY = shY - headR - 2;
    // legs / skirt
    if (p.sex === 'f' && age >= 12) {
      ctx.fillStyle = tunic;
      ctx.beginPath(); ctx.moveTo(x - 13 * scale, shY + 8); ctx.lineTo(x + 13 * scale, shY + 8);
      ctx.lineTo(x + 24 * scale, baseY); ctx.lineTo(x - 24 * scale, baseY);
      ctx.closePath(); ctx.fill();
    } else if (!f.seated) {
      ctx.strokeStyle = '#3a3230'; ctx.lineWidth = 10 * scale; ctx.lineCap = 'round';
      var step = moving ? Math.sin(t * 9 + f.phase) * 13 * scale : 7 * scale;
      ctx.beginPath(); ctx.moveTo(x, hipY); ctx.lineTo(x - step, baseY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, hipY); ctx.lineTo(x + step, baseY); ctx.stroke();
    }
    // torso (totem stack), breathing
    ctx.fillStyle = tunic;
    rr(x - 19 * scale * (1 + breathe), shY, 38 * scale * (1 + breathe), hipY - shY + 14 * scale, 9 * scale); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.stroke();
    // belt + glyph band
    ctx.fillStyle = '#c8a45a'; ctx.fillRect(x - 19 * scale, hipY - 4, 38 * scale, 7 * scale);
    ctx.fillStyle = 'rgba(244,227,178,.9)'; ctx.font = (15 * scale + 3) + 'px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText(isChief ? '♛' : isHeir ? '★' : p.sex === 'f' ? '☾' : '⚔', x, shY + 26 * scale);
    // arms
    ctx.strokeStyle = tunic; ctx.lineWidth = 9 * scale; ctx.lineCap = 'round';
    var swing = moving ? Math.sin(t * 9 + f.phase) * 10 * scale : Math.sin(t * 2.4 + f.phase) * 3;
    ctx.beginPath(); ctx.moveTo(x - 16 * scale, shY + 8);
    ctx.lineTo(x - 26 * scale, hipY + swing); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 16 * scale, shY + 8);
    ctx.lineTo(x + 26 * scale + gesture * 8 * scale,
      hipY - swing - gesture * 34 * scale); ctx.stroke(); // gesture: hand raised
    // spear for grown men / heir
    if (age >= 16 && (p.sex === 'm' || isHeir) && !f.seated) {
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x + 30 * scale, baseY); ctx.lineTo(x + 30 * scale, headY - 26 * scale); ctx.stroke();
      ctx.fillStyle = '#c9d2dc';
      ctx.beginPath(); ctx.moveTo(x + 24 * scale, headY - 24 * scale);
      ctx.lineTo(x + 36 * scale, headY - 24 * scale); ctx.lineTo(x + 30 * scale, headY - 44 * scale);
      ctx.closePath(); ctx.fill();
    }
    // room prop: people are doing something where they live
    if(!f.seated && age>=8){
      var prop={hall:'🍞',chapel:'🕯',stores:'🧺',solar:'📖',nursery:'🧸',gate:'🔑',armoury:'🛡'}[f.room];
      if(prop){ctx.font=(17*scale+4)+'px Georgia';ctx.textAlign='center';
        ctx.fillText(prop,x-30*scale,hipY+swing+8);}
    }
    // head
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(x, headY, headR, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 2; ctx.stroke();
    // hair / veil / grey
    var hair = age >= 55 ? '#cfcfcf' : ['#3a2a1c', '#6b4a2f', '#8a6a3a', '#1e1a24', '#7a3a24'][pseed % 5];
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.arc(x, headY - headR * 0.28, headR, Math.PI * 1.02, Math.PI * 1.98);
    ctx.closePath(); ctx.fill();
    if (p.sex === 'f' && age >= 16) {
      ctx.fillRect(x - headR, headY - headR * 0.3, 7 * scale, headR * 1.5);
      ctx.fillRect(x + headR - 7 * scale, headY - headR * 0.3, 7 * scale, headR * 1.5);
    }
    if (age >= 55 && p.sex === 'm') { // beard
      ctx.beginPath(); ctx.ellipse(x, headY + headR * 0.72, headR * 0.62, headR * 0.72, 0, 0, 6.29); ctx.fill();
    }
    // face, with blinking
    ctx.fillStyle = '#241a12';
    var look = f.face * 2.5;
    var blink = ((t * 0.45 + f.phase * 1.7) % 1) > 0.965;
    if (blink) {
      ctx.strokeStyle = '#241a12'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - headR * 0.5 + look, headY + 1);
      ctx.lineTo(x - headR * 0.22 + look, headY + 1);
      ctx.moveTo(x + headR * 0.22 + look, headY + 1);
      ctx.lineTo(x + headR * 0.5 + look, headY + 1); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x - headR * 0.36 + look, headY + 1, 2.4, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(x + headR * 0.36 + look, headY + 1, 2.4, 0, 6.29); ctx.fill();
    }
    if (!(age >= 55 && p.sex === 'm')) {
      ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (isRival) ctx.arc(x, headY + headR * 0.62, headR * 0.3, Math.PI * 1.15, Math.PI * 1.85);
      else ctx.arc(x, headY + headR * 0.28, headR * 0.32, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    if (isChief) {
      ctx.fillStyle = '#c8a45a';
      var cy = headY - headR - 4;
      ctx.beginPath(); ctx.moveTo(x - headR, cy); ctx.lineTo(x - headR, cy - 14);
      ctx.lineTo(x - headR * 0.45, cy - 5); ctx.lineTo(x, cy - 18);
      ctx.lineTo(x + headR * 0.45, cy - 5); ctx.lineTo(x + headR, cy - 14);
      ctx.lineTo(x + headR, cy); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6f34'; ctx.lineWidth = 2; ctx.stroke();
    }
    if (p.id === h.regentId) {
      ctx.fillStyle = '#62b6c0'; ctx.font = 'bold 19px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('regent', x, headY - headR - 16);
    }
    // name label
    var label = p.name + (isChief ? ' ♛' : isHeir ? ' ★' : isRival ? ' ⚔' : '') + (age<16 ? ' · '+age : '');
    ctx.font = 'bold ' + (age < 12 ? 18 : 22) + 'px Georgia';
    var tw = ctx.measureText(label).width;
    var ly = headY - headR - (isChief ? 30 : 14);
    ctx.fillStyle = 'rgba(10,16,26,.78)';
    rr(x - tw / 2 - 7, ly - 19, tw + 14, 25, 8); ctx.fill();
    ctx.fillStyle = isChief ? '#f4d98a' : isHeir ? '#a8dcf0' : isRival ? '#f0a898' : '#f0e6cc';
    ctx.textAlign = 'center'; ctx.fillText(label, x, ly);
    ctx.restore();
    f.hit = { x: x, y: (headY + baseY) / 2, r: Math.max(38, fh * 0.55) };
  }

  function draw(t) {
    var h = house(), road = ROAD_COLOR[h.titleRoot] || '#a63a2e';
    // sky by season
    var skies = [['#7fa8c9', '#c9d9c9'], ['#6fb3e0', '#f4e3a2'],
                 ['#8a7a9a', '#e0a86b'], ['#3a4a6b', '#a8b8cc']];
    var sky = skies[state.season];
    var g = ctx.createLinearGradient(0, 0, 0, GY + 30);
    g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, GY + 34);
    ctx.fillStyle = state.season === 3 ? '#e8eef4' : '#f7e08a';
    ctx.beginPath(); ctx.arc(W - 92, 52, state.season === 3 ? 24 : 30, 0, 6.29); ctx.fill();
    // sun/moon glow, drifting clouds, birds, chimney smoke — the keep breathes
    var glowR = 58 + Math.sin(t * 0.8) * 7;
    var sg = ctx.createRadialGradient(W - 92, 52, 8, W - 92, 52, glowR);
    sg.addColorStop(0, state.season === 3 ? 'rgba(220,232,245,.5)' : 'rgba(247,224,138,.55)');
    sg.addColorStop(1, 'rgba(247,224,138,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(W - 92, 52, glowR, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(244,240,230,.75)';
    for (var ci = 0; ci < 4; ci++) {
      var clx = ((ci * 263 + t * (7 + ci * 2.5)) % (W + 220)) - 110;
      var cly = 26 + ci * 17 + Math.sin(t * 0.4 + ci * 2) * 3;
      ctx.beginPath();
      ctx.ellipse(clx, cly, 44, 13, 0, 0, 6.29);
      ctx.ellipse(clx + 30, cly + 4, 32, 10, 0, 0, 6.29);
      ctx.ellipse(clx - 32, cly + 5, 28, 9, 0, 0, 6.29);
      ctx.fill();
    }
    if (state.season < 2) {
      ctx.strokeStyle = 'rgba(30,36,48,.8)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      for (var bi = 0; bi < 5; bi++) {
        var bx2 = ((bi * 197 + t * 26) % (W + 160)) - 80;
        var by2 = 34 + bi * 13 + Math.sin(t * 1.6 + bi * 1.8) * 6;
        var flap = Math.sin(t * 9 + bi * 2.2) * 5;
        ctx.beginPath();
        ctx.moveTo(bx2 - 11, by2 - flap); ctx.quadraticCurveTo(bx2, by2 + 3, bx2, by2);
        ctx.quadraticCurveTo(bx2, by2 + 3, bx2 + 11, by2 - flap);
        ctx.stroke();
      }
    }
    for (var smi = 0; smi < 7; smi++) { // hall chimney smoke
      var smp = ((t * 0.11 + smi / 7) % 1);
      ctx.fillStyle = 'rgba(232,228,220,' + (0.34 * (1 - smp)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(W - 118 + smp * 34 + Math.sin(t + smi) * 3, 66 - smp * 52, 5 + smp * 13, 0, 6.29);
      ctx.fill();
    }
    // battlements + towers
    ctx.fillStyle = '#4c4a52';
    ctx.fillRect(14, 84, W - 28, 40);
    for (var bx = 20; bx < W - 40; bx += 56) ctx.fillRect(bx, 58, 34, 34);
    [[8, road], [W - 74, road]].forEach(function (tw) {
      ctx.fillStyle = '#55525e'; ctx.fillRect(tw[0], 44, 66, 84);
      ctx.fillStyle = tw[1];
      ctx.beginPath(); ctx.moveTo(tw[0] - 6, 46); ctx.lineTo(tw[0] + 33, 4);
      ctx.lineTo(tw[0] + 72, 46); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4e3b2'; ctx.font = 'bold 26px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('⚜', tw[0] + 33, 92);
    });
    banner(W / 2, 52, road, '♛', t);
    // season weather
    ctx.save();
    if (state.season === 3) {
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (var i = 0; i < 46; i++) {
        var sx = (i * 173 + t * 34) % W, sy = (i * 97 + t * 52) % (GY + 20);
        ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, 6.29); ctx.fill();
      }
    } else if (state.season === 2) {
      ctx.fillStyle = 'rgba(224,150,70,.9)';
      for (var j = 0; j < 26; j++) {
        var lx = (j * 211 + t * 46) % W, ly2 = (j * 83 + t * 38) % (GY + 16);
        ctx.beginPath(); ctx.ellipse(lx, ly2, 5, 3, t + j, 0, 6.29); ctx.fill();
      }
    }
    ctx.restore();
    // castle body
    ctx.fillStyle = '#3d3a44'; ctx.fillRect(14, GY - 6, W - 28, H - GY - 34);
    ROOMS.forEach(function (room) {
      var r = roomRect(room);
      bricks(r, room.wall);
      ctx.fillStyle = room.floor; ctx.fillRect(r.x, r.y + r.h - 26, r.w, 26);
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h - 26); ctx.lineTo(r.x + r.w, r.y + r.h - 26); ctx.stroke();
      decor(room, r, t);
      ctx.fillStyle = 'rgba(255,226,160,.35)'; // dust motes in torchlight
      for (var dmi = 0; dmi < 6; dmi++) {
        var dmx = r.x + 30 + ((dmi * 67 + t * (4 + dmi)) % (r.w - 60));
        var dmy = r.y + 40 + ((dmi * 53 + Math.sin(t * 0.7 + dmi * 2.1) * 14 + 200) % (r.h - 90));
        ctx.beginPath(); ctx.arc(dmx, dmy, 1.7, 0, 6.29); ctx.fill();
      }
      // room name plate
      ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'left';
      var tw2 = ctx.measureText(room.name.toUpperCase()).width;
      ctx.fillStyle = 'rgba(10,14,22,.72)';
      rr(r.x + 8, r.y + 7, tw2 + 16, 25, 7); ctx.fill();
      ctx.fillStyle = room.id === 'throne' ? '#f4d98a' : '#cdbf9e';
      ctx.fillText(room.name.toUpperCase(), r.x + 16, r.y + 25);
      // occupant count + what the room is for (readable castle map)
      var occ=living().filter(function(p){return roomFor(p)===room.id;}).length;
      var acts={solar:'rest',chapel:'prayer',armoury:'arms',
        nursery:'children',throne:'seat',hall:'feast',
        gate:'watch',crypt:'dead',stores:'stores'};
      ctx.font='bold 18px Georgia'; var at=acts[room.id]+(occ?' · '+occ:'');
      var aw=ctx.measureText(at).width;
      ctx.fillStyle='rgba(10,14,22,.62)'; rr(r.x+r.w-aw-22,r.y+7,aw+14,23,7); ctx.fill();
      ctx.fillStyle=occ?'#f0e6cc':'#8a94a4'; ctx.textAlign='right';
      ctx.fillText(at,r.x+r.w-15,r.y+24); ctx.textAlign='left';
      ctx.strokeStyle = '#26242e'; ctx.lineWidth = 5; ctx.strokeRect(r.x, r.y, r.w, r.h);
    });
    // doorways cut between neighbouring rooms + stair marks: one house, not 9 boxes
    ctx.save();
    ROOMS.forEach(function(room){
      var r=roomRect(room);
      if(room.col<2){ // door to right neighbour
        var dx=r.x+r.w+1, dy=r.y+r.h-86;
        ctx.fillStyle='#171310'; ctx.fillRect(dx,dy,8,60);
        ctx.fillStyle='#6b4a2f'; ctx.fillRect(dx-2,dy-6,12,7);
        ctx.fillStyle='rgba(255,196,100,.30)'; ctx.fillRect(dx,dy,8,60);
      }
      if(room.row<2){ // stair / trap to room below
        var sx=r.x+r.w-58, sy=r.y+r.h+1;
        ctx.fillStyle='#171310'; ctx.fillRect(sx,sy,42,8);
        ctx.strokeStyle='#8a6a45'; ctx.lineWidth=3;
        for(var si=0;si<4;si++){ctx.beginPath();ctx.moveTo(sx+4+si*10,sy+8);ctx.lineTo(sx+4+si*10,sy);ctx.stroke();}
      }
    });
    ctx.restore();
    // people, back to front
    var people = living().slice().sort(function (a, b) {
      return (figs[a.id] ? figs[a.id].y : 0) - (figs[b.id] ? figs[b.id].y : 0);
    });
    people.forEach(function (p) { if (figs[p.id]) drawFigure(p, figs[p.id], t); });
    drawThoughts(t);
    if (window.__keepDiagram) drawDiagram(t);
    // build watermark (Daedalus): Tribune can confirm the build he runs
    ctx.fillStyle = 'rgba(10,16,26,.82)'; rr(W - 196, H - 78, 182, 30, 8); ctx.fill();
    ctx.fillStyle = '#f4d98a'; ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('KEEP v4 · build v7', W - 105, H - 57);
    // foundation / ground
    ctx.fillStyle = state.season === 3 ? '#dfe6ee' : '#44543a';
    ctx.fillRect(0, H - 40, W, 40);
    ctx.fillStyle = '#5a4632'; ctx.fillRect(0, H - 40, W, 8);
    ctx.fillStyle = 'rgba(240,230,204,.85)'; ctx.font = 'italic 17px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText('House ' + h.name + ' · ' + I.TITLE_ROOTS[h.titleRoot].road, W / 2, H - 13);
  }

  // Inheritance/castle diagram: succession arrow, claim, room purposes.
  function drawDiagram(t) {
    var h = house(), heir = I.heir(state, h), rival = topClaimant();
    var chief = I.chiefOf(state, h);
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,20,.55)'; ctx.fillRect(14, GY - 6, W - 28, H - GY - 34);
    ROOMS.forEach(function (room) {
      var r = roomRect(room);
      ctx.strokeStyle = 'rgba(232,201,106,.75)'; ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]); ctx.strokeRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6);
      ctx.setLineDash([]);
      var occ = living().filter(function (p) { return roomFor(p) === room.id; })
        .map(function (p) { return p.name; }).join(', ');
      ctx.font = 'bold 16px Georgia'; ctx.textAlign = 'center';
      ctx.fillStyle = '#f4d98a';
      ctx.fillText(room.name.toUpperCase(), r.x + r.w / 2, r.y + r.h - 44);
      ctx.font = '14.5px Georgia'; ctx.fillStyle = '#e8e2d2';
      var words = (occ || '— empty —').split(' '), line = '', ly = r.y + r.h - 22;
      words.forEach(function (w) {
        if (ctx.measureText(line + w).width > r.w - 30) {
          ctx.fillText(line, r.x + r.w / 2, ly); ly += 17; line = '';
        }
        line += w + ' ';
      });
      if (line.trim()) ctx.fillText(line, r.x + r.w / 2, ly);
    });
    function figOf(p) { return p && figs[p.id] ? figs[p.id] : null; }
    var cf = figOf(chief), hf = heir ? figOf(heir.p) : null, rf = figOf(rival);
    if (cf && hf) { // succession arrow chief -> heir, pulsing
      var pulse = 0.65 + Math.sin(t * 3.2) * 0.35;
      ctx.strokeStyle = 'rgba(244,217,138,' + pulse.toFixed(2) + ')';
      ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 4;
      var mx = (cf.x + hf.x) / 2, my = Math.min(cf.y, hf.y) - 235;
      ctx.beginPath(); ctx.moveTo(cf.x, cf.y - 205);
      ctx.quadraticCurveTo(mx, my - 26, hf.x, hf.y - 205); ctx.stroke();
      var ang = Math.atan2(hf.y - 205 - (my - 26), hf.x - mx);
      ctx.beginPath();
      ctx.moveTo(hf.x, hf.y - 205);
      ctx.lineTo(hf.x - Math.cos(ang - 0.42) * 20, hf.y - 205 - Math.sin(ang - 0.42) * 20);
      ctx.lineTo(hf.x - Math.cos(ang + 0.42) * 20, hf.y - 205 - Math.sin(ang + 0.42) * 20);
      ctx.closePath(); ctx.fill();
      ctx.font = 'bold 19px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('♛ → ★ succession', mx, my - 36);
    }
    if (rf && rival && rival.grievance >= 2) {
      ctx.strokeStyle = 'rgba(240,120,100,.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(rf.x, rf.y - 92, 52 + Math.sin(t * 4) * 4, 0, 6.29); ctx.stroke();
      ctx.fillStyle = '#f0a898'; ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('⚔ rival claim', rf.x, rf.y - 158);
    }
    // legend
    ctx.fillStyle = 'rgba(10,16,26,.88)'; rr(24, GY + 6, 330, 92, 12); ctx.fill();
    ctx.strokeStyle = '#c8a45a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#f4d98a'; ctx.font = 'bold 18px Georgia'; ctx.textAlign = 'left';
    ctx.fillText('🏰 CASTLE DIAGRAM', 40, GY + 34);
    ctx.fillStyle = '#e8e2d2'; ctx.font = '15.5px Georgia';
    ctx.fillText('♛ ruler · ★ heir · ⚔ rival · rooms = who lives where', 40, GY + 60);
    ctx.fillText('Tapestry below weaves the same bloodline.', 40, GY + 82);
    ctx.restore();
  }

  function drawThoughts(t) {
    var h = house(), k = I.ensureKeep(state, h);
    var speakers = [];
    if (k.petitioner && k.petitioner.personId) speakers.push(k.petitioner.personId);
    var rival = topClaimant(); if (rival) speakers.push(rival.id);
    var heir = I.heir(state, h); if (heir) speakers.push(heir.p.id);
    speakers = speakers.filter(function (id, i) { return speakers.indexOf(id) === i; }).slice(0, 3);
    // rotate emphasis so bubbles do not all shout at once
    var focus = speakers.length ? speakers[Math.floor(t / 4) % speakers.length] : 0;
    speakers.filter(function (id) { return id === focus; }).forEach(function (id) {
      var p = I.personById(state, id), f = figs[id];
      if (!p || !f || !I.alive(p)) return;
      var text = I.thoughtFor(state, h, p);
      ctx.save();
      ctx.globalAlpha = id === focus ? 1 : 0.72;
      ctx.font = 'italic bold 19px Georgia';
      var tw = ctx.measureText(text).width;
      var bx = Math.max(12, Math.min(W - tw - 36, f.x - tw / 2 - 12));
      var by = Math.max(126, f.y - 218);
      ctx.fillStyle = 'rgba(244,234,208,.96)';
      rr(bx, by, tw + 24, 34, 14); ctx.fill();
      ctx.strokeStyle = '#8a6f34'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(f.x - 7, by + 33); ctx.lineTo(f.x + 7, by + 33);
      ctx.lineTo(f.x, by + 47); ctx.closePath();
      ctx.fillStyle = 'rgba(244,234,208,.96)'; ctx.fill();
      ctx.fillStyle = '#2c2114'; ctx.textAlign = 'center';
      ctx.fillText(text, bx + tw / 2 + 12, by + 23);
      ctx.restore();
    });
  }
  function tick(ts) {
    var t = ts / 1000, dt = Math.min(0.05, lastT ? t - lastT : 0.016);
    lastT = t;
    living().forEach(function (p) {
      var f = figs[p.id]; if (!f) return;
      // wander within room (not seated)
      if (!f.seated && t > f.wanderAt) {
        f.wanderAt = t + 2.5 + ((p.id * 7919 + (t | 0)) % 40) / 10;
        var r = roomRect(roomById(f.room));
        f.tx = Math.max(r.x + 44, Math.min(r.x + r.w - 44,
          f.homeX + (((p.id * 31 + (t * 7 | 0)) % 90) - 45)));
      }
      var dx = f.tx - f.x, dy = f.ty - f.y;
      var dist = Math.hypot(dx, dy);
      var speed = Math.min(96, 26 + dist * 1.15) * dt; // ease out, settle in
      if (dist > 2) {
        var step = Math.min(dist, speed);
        f.x += dx / dist * step; f.y += dy / dist * step;
        if (Math.abs(dx) > 6) f.face = dx > 0 ? 1 : -1;
      }
    });
    try { draw(t); } catch (e) {
      // 2D fallback always draws something (Daedalus)
      ctx.fillStyle = '#16263a'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f4d98a'; ctx.font = 'bold 34px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('THE KEEP v4', W / 2, 120);
      ctx.fillStyle = '#e8dcc0'; ctx.font = '24px Georgia';
      ROOMS.forEach(function (r, i) { ctx.fillText(r.name, W / 2, 190 + i * 52); });
      ctx.fillText('Fallback view — tap Season to continue.', W / 2, H - 60);
    }
    requestAnimationFrame(tick);
  }

  canvas.addEventListener('click', function (ev) {
    var rect = canvas.getBoundingClientRect();
    var x = (ev.clientX - rect.left) / rect.width * W;
    var y = (ev.clientY - rect.top) / rect.height * H;
    var best = null, bestD = 1e9;
    living().forEach(function (p) {
      var f = figs[p.id]; if (!f || !f.hit) return;
      var d = Math.hypot(f.hit.x - x, f.hit.y - y);
      if (d < f.hit.r + 26 && d < bestD) { bestD = d; best = p; }
    });
    if (best) { selectedId = best.id; renderDetail(); openSheet(); }
  });


  /* ---------------- procedural portraits ----------------
     Deterministic per person: same face in castle, tapestry, detail
     sheet and petitioner card. No images, no network, seed = person. */
  function hashStr(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
  function portraitSeed(p){return hashStr(p.id+':'+p.name+':'+(p.father||0)+':'+(p.mother||0));}
  function portraitSVG(p, cls){
    var h=house(), seed=portraitSeed(p), age=(p.age!=null?p.age:I.ageOf(state,p));
    var aliveP=(p.alive!=null?p.alive:I.alive(p));
    var isChief=p.isChief||p.id===h.chiefId;
    var heir=I.heir(state,h), isHeir=p.isHeir||(heir&&heir.p.id===p.id);
    var claim=(p.claim!=null?p.claim:null), band=(p.claimBand!=null?p.claimBand:null);
    var rival=aliveP&&!isChief&&!isHeir&&((band!=null&&band>0)||(p.grievance>=2&&claim!=null));
    var skin=SKIN[seed%SKIN.length];
    var hairC=age>=55?'#cfcfcf':['#3a2a1c','#6b4a2f','#8a6a3a','#1e1a24','#7a3a24'][seed%5];
    var tunic=isChief?(ROAD_COLOR[h.titleRoot]||'#a63a2e'):rival?'#2a2a33':
      (p.sex==='f'?TUNIC_F:TUNIC_M)[seed%5];
    var bg=['#2c3550','#3a2f42','#2e4034','#46302a','#26384a'][seed%5];
    var ring=isChief?'#c8a45a':isHeir?'#62b6c0':rival?'#b04a3a':p.exiled?'#8a84a0':'#4a5a74';
    var ringW=isChief?5:(isHeir||rival)?4:2.5;
    var child=age<12, faceRx=child?17:15.5, faceRy=child?16:19;
    var style=seed%4; // hair variant
    var hair='';
    if(p.sex==='f'&&age>=12){
      if(style===0) hair='<circle cx="50" cy="18" r="8" fill="'+hairC+'"/><path d="M33 44 Q32 18 50 17 Q68 18 67 44 L61 44 Q62 27 50 26 Q38 27 39 44Z" fill="'+hairC+'"/>';
      else if(style===1) hair='<path d="M32 78 L34 34 Q50 14 66 34 L68 78 L59 78 L60 40 Q50 28 40 40 L41 78Z" fill="'+hairC+'"/>';
      else if(style===2) hair='<path d="M34 46 Q33 18 50 17 Q67 18 66 46 L60 46 Q61 28 50 27 Q39 28 40 46Z" fill="'+hairC+'"/><path d="M64 40 q7 18 2 34" stroke="'+hairC+'" stroke-width="6" fill="none" stroke-linecap="round"/>';
      else hair='<path d="M33 52 Q31 16 50 16 Q69 16 67 52 L60 52 Q62 28 50 27 Q38 28 40 52Z" fill="'+hairC+'"/>';
    } else {
      hair='<path d="M35 42 Q36 20 50 20 Q64 20 65 42 L59 40 Q58 29 50 29 Q42 29 41 40Z" fill="'+hairC+'"/>';
      if(style===2&&age>=16) hair+='<path d="M35 40 L35 58 L41 52 L41 38Z M65 40 L65 58 L59 52 L59 38Z" fill="'+hairC+'"/>';
    }
    var beard=(p.sex==='m'&&age>=30&&(seed%3!==0))||(p.sex==='m'&&age>=55);
    var mouth=rival||p.grievance>=4?'M43 61 Q50 57 57 61':child?'M43 58 Q50 64 57 58':'M44 59 Q50 62 56 59';
    var crown=isChief?'<path d="M34 22 L34 10 L42 17 L50 7 L58 17 L66 10 L66 22Z" fill="#c8a45a" stroke="#8a6f34" stroke-width="1.6"/><circle cx="50" cy="15" r="2.4" fill="#a63a2e"/>':
      isHeir?'<path d="M36 24 Q50 16 64 24" stroke="#62b6c0" stroke-width="3.4" fill="none"/><circle cx="50" cy="19" r="2.6" fill="#62b6c0"/>':'';
    var badge=claim!=null?'<g><circle cx="82" cy="82" r="13" fill="'+(rival?'#7a241c':'#24344a')+'" stroke="'+ring+'" stroke-width="2.4"/><text x="82" y="87" text-anchor="middle" font-size="11" font-weight="bold" fill="#f4e3b2" font-family="Georgia">'+claim+'</text></g>':'';
    var deadMark=!aliveP?'<text x="50" y="52" text-anchor="middle" font-size="30" fill="rgba(230,225,240,.75)" font-family="Georgia">†</text>':'';
    var cut=p.exiled?'<path d="M14 88 L86 12" stroke="#e08a7a" stroke-width="3" stroke-dasharray="6 5"/>':'';
    return '<svg class="portrait '+(cls||'')+'" viewBox="0 0 100 100" role="img" aria-label="Portrait of '+esc(p.name)+'">'+
      '<defs><clipPath id="pc'+p.id+'-'+(cls||'t')+'"><path d="M12 96 L12 42 Q12 10 50 8 Q88 10 88 42 L88 96Z"/></clipPath></defs>'+
      '<g clip-path="url(#pc'+p.id+'-'+(cls||'t')+')">'+
      '<rect x="8" y="4" width="84" height="96" fill="'+bg+'"/>'+
      '<path d="M12 96 L12 42 Q12 10 50 8 Q88 10 88 42 L88 96Z" fill="none"/>'+
      // tapestry rays
      '<path d="M50 96 L14 14 M50 96 L50 8 M50 96 L86 14" stroke="rgba(200,164,90,.20)" stroke-width="7"/>'+
      // shoulders / tunic
      '<path d="M18 100 Q22 74 50 72 Q78 74 82 100Z" fill="'+tunic+'"/>'+
      '<path d="M40 73 L50 88 L60 73 L55 71 L50 79 L45 71Z" fill="#c8a45a"/>'+
      '<rect x="47" y="62" width="6" height="13" fill="'+skin+'"/>'+
      '<ellipse cx="50" cy="46" rx="'+faceRx+'" ry="'+faceRy+'" fill="'+skin+'"/>'+
      hair+
      (beard?'<path d="M37 50 Q38 72 50 74 Q62 72 63 50 Q58 62 50 62 Q42 62 37 50Z" fill="'+hairC+'"/>':'')+
      '<circle cx="44" cy="46" r="1.9" fill="#241a12"/><circle cx="56" cy="46" r="1.9" fill="#241a12"/>'+
      '<path d="M40 41 Q44 39 48 41 M52 41 Q56 39 60 41" stroke="'+hairC+'" stroke-width="2" fill="none" stroke-linecap="round"/>'+
      '<path d="M50 48 L48.6 54 Q50 55.4 51.4 54" stroke="rgba(90,50,30,.65)" stroke-width="1.5" fill="none"/>'+
      (beard?'':'<path d="'+mouth+'" stroke="#8a4a3a" stroke-width="2" fill="none" stroke-linecap="round"/>')+
      (age>=55?'<path d="M39 52 Q42 54 45 52 M55 52 Q58 54 61 52" stroke="rgba(90,60,40,.5)" stroke-width="1.3" fill="none"/>':'')+
      crown+deadMark+cut+'</g>'+
      '<path d="M12 96 L12 42 Q12 10 50 8 Q88 10 88 42 L88 96Z" fill="none" stroke="'+ring+'" stroke-width="'+ringW+'"/>'+
      badge+'</svg>';
  }
  function claimBadge(p){
    if(p.claim==null) return p.isChief?'<span class="badge gold">♛ ruler</span>':
      p.isHeir?'<span class="badge blue">★ heir</span>':'';
    var cls=p.claimBand>0?' red':p.isHeir?' blue':'';
    var label=p.isHeir?'★ heir · claim ':p.claimBand>0?'⚔ claimant · claim ':'claim ';
    return '<span class="badge'+cls+'">'+label+p.claim+'</span>';
  }

  /* ---------------- panels ---------------- */
  function traitHtml(p) {
    return '<div class="traits">' + p.traits.map(function (v, i) {
      var cls = v > 0 ? 'pos' : v < 0 ? 'neg' : '';
      return '<span class="' + cls + '">' + I.TRAIT_NAMES[i] + ' ' +
             (v > 0 ? '+1' : v < 0 ? '−1' : '0') + '</span>';
    }).join('') + '</div>';
  }
  function faceGlyph(p) {
    var age = p.age;
    if (!p.alive) return '†';
    if (p.isChief) return '♛';
    if (age < 4) return '👶';
    if (age < 12) return p.sex === 'f' ? '👧' : '👦';
    if (age >= 55) return p.sex === 'f' ? '👵' : '👴';
    return p.sex === 'f' ? '👸' : '🤴';
  }
  function personCard(p) {
    var cls = p.exiled ? 'exiled' : !p.alive ? 'dead' : p.isChief ? 'chief' : p.isHeir ? 'heir'
            : (p.claimBand > 0 ? 'rival' : '');
    if (p.id === selectedId) cls += ' sel';
    return '<div class="person ' + cls + '" data-person="' + p.id + '">' +
      portraitSVG(p,'treePortrait') +
      '<div class="nm">' + esc(p.name) + (p.exiled ? ' <span class="cutThread">✂</span>' : '') + '</div>' +
      '<div class="mt">' + (p.alive ? 'age ' + p.age : '† aged ' + p.deathAge) +
      '<br>' + esc(p.role) + (p.exiled ? ' · exiled' : '') + (p.isRegent ? ' · regent' : '') + '</div>' +
      claimBadge(p) + '</div>';
  }
  function renderCouncil() {
    var h = house(), k = I.ensureKeep(state, h);
    if (!k.petitioner) I.makePetitioner(state, h);
    var pet = k.petitioner;
    var bridge = null;
    try { bridge = JSON.parse(localStorage.getItem('ealdforn-petition-bridge') || 'null'); } catch (e) {}
    var bridgeHtml = bridge ? '<p class="meta">🗺 From the Tribes map: <b>' + bridge.pop +
      ' people</b> · ' + esc(bridge.tier) + ' · ' + bridge.rate + ' petitioners/season · happiness ' +
      bridge.happiness + ' · ' + bridge.queued + ' waiting at the map keep. Granted petitions feed pop growth; refused suppress it.</p>' : '<p class="meta">🗺 Petitioners scale with population on the Tribes map: small tribe rare kin, growing pop housing/food/land, large pop factions and guilds.</p>';
    var petPerson=pet&&pet.personId?I.personById(state,pet.personId):null;
    var petTree=petPerson?I.familyTree(state,h).filter(function(q){return q.id===petPerson.id;})[0]:null;
    document.getElementById('petitioner').innerHTML = bridgeHtml + (pet ?
      '<div class="petHead">'+(petTree?portraitSVG(petTree,'petPortrait'):'<div class="petDoor">🚪</div>')+'<div>' +
      '<div class="petName">' + esc(pet.name) + '<span class="petKind">' + esc(pet.kind) + '</span></div>' +
      '<p>“' + esc(pet.name) + ' ' + esc(pet.demand) + '.”</p></div></div>' +
      '<p class="meta">Visible cost to grant: <b>' + pet.cost.food + ' food, ' + pet.cost.wood +
      ' wood</b> from keep stores (have ' + k.stores.keep.food + ' / ' + k.stores.keep.wood +
      '). Deferral is a promise with a date. Refusal banks grievance. Memory returns.</p>' +
      '<div class="actions"><button class="primary" data-pet="1">+1 Grant / Receive</button>' +
      '<button data-pet="0">0 Defer / Promise</button>' +
      '<button data-pet="-1">−1 Refuse</button></div>' +
      (k.returns.length ? '<p class="meta">⏳ ' + k.returns.length +
        ' consequence(s) travelling back toward the hall.</p>' : '')
      : '<p class="meta">No petitioner at the gate.</p>');
    Array.prototype.forEach.call(document.querySelectorAll('[data-pet]'), function (b) {
      b.addEventListener('click', function () {
        var r = I.resolvePetitioner(state, h, +b.getAttribute('data-pet'));
        toast(r.msg); banner(r.msg); save(); render();
      });
    });
    document.getElementById('stores').innerHTML = '<div class="storeGrid">' +
      ['following','keep','country'].map(function (w) {
        return '<div class="storeBox"><b>' + w + '</b>🍞 ' + k.stores[w].food +
          ' food<br>🪵 ' + k.stores[w].wood + ' wood</div>';
      }).join('') + '</div><p class="meta">Following travels · Keep feeds the hall · Country must be delivered through the door.</p>';
    var rows = [
      ['claimant','Claimant in hall', [[1,'+1 Favor'],[0,'0 Hold'],[-1,'−1 Sideline']]],
      ['cellar','Cellar', [[1,'+1 Stock'],[0,'0 Ration'],[-1,'−1 Open']]],
      ['gate','Gate', [[-1,'−1 Bar'],[0,'0 Watch'],[1,'+1 Muster']]]
    ];
    document.getElementById('roomVerbs').innerHTML = rows.map(function (row) {
      return '<div class="verbRow"><span class="verbLabel">' + row[1] + '</span>' +
        row[2].map(function (o) {
          return '<button data-room="' + row[0] + '" data-stance="' + o[0] + '"' +
            (k.postures[row[0]] === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>';
        }).join('') + '</div>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-room]'), function (b) {
      b.addEventListener('click', function () {
        var r = I.roomVerb(state, h, b.getAttribute('data-room'), +b.getAttribute('data-stance'));
        toast(r.msg); banner(r.msg); save(); render();
      });
    });
    document.getElementById('tapestryMarks').innerHTML = k.tapestry.slice(0, 5).map(function (m) {
      return '<div>🧵 <b>' + esc(m.woven) + '</b> · Y' + m.year + ' ' +
        I.SEASONS[m.season] + ' — ' + esc(m.text) + '</div>';
    }).join('') || '<div>No new thread woven yet. Births, marriages and deaths change the cloth.</div>';
  }
  function render() {
    var h = house(), chief = I.chiefOf(state, h), heir = I.heir(state, h);
    document.getElementById('dateline').textContent =
      I.SEASONS[state.season] + ' · Year ' + state.year + ' · House ' + h.name +
      ' · ' + I.LAWS[h.law].label + ' · holdings ' + h.holdings;
    document.getElementById('heirline').innerHTML =
      (I.alive(chief) ? '♛ <b>' + esc(I.titleOf(state, h, chief)) + ' ' + esc(chief.name) +
        '</b>, age ' + I.ageOf(state, chief) : 'The seat is empty') +
      (heir ? ' · ★ heir <b>' + esc(heir.p.name) + '</b> (claim ' + heir.s.total + ')'
            : ' · <b>no heir — the seat is exposed</b>');
    document.getElementById('lawSel').value = h.law;
    renderCouncil();
    syncFigs(false);

    // tapestry: generations, couples adjacent with ⚭, dead to crypt row
    var tree = I.familyTree(state, h);
    var aliveTree = tree.filter(function (p) { return p.alive; });
    var gens = {};
    aliveTree.forEach(function (p) { (gens[p.generation] = gens[p.generation] || []).push(p); });
    document.getElementById('tree').innerHTML = Object.keys(gens)
      .sort(function (a, b) { return a - b; }).map(function (g) {
        var row = gens[g].slice(), ordered = [], used = {};
        row.forEach(function (p) {
          if (used[p.id]) return;
          ordered.push(p); used[p.id] = 1;
          var sp = row.filter(function (q) { return q.id === p.spouse && !used[q.id]; })[0];
          if (sp) { ordered.push({ link: true }); ordered.push(sp); used[sp.id] = 1; }
        });
        return '<div class="gen"><div class="genlabel">Generation ' + (+g + 1) +
          '</div><div class="row">' + ordered.map(function (p) {
            return p.link ? '<span class="coupleLink">⚭</span>' : personCard(p);
          }).join('') + '</div></div>';
      }).join('') || '<p class="meta">No living kin.</p>';
    var deadTree = tree.filter(function (p) { return !p.alive; });
    document.getElementById('cryptRow').innerHTML =
      '<div class="genlabel">⚰ The Crypt</div><div class="row">' +
      (deadTree.map(personCard).join('') ||
       '<span class="meta">No one rests here yet.</span>') + '</div>';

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

    Array.prototype.forEach.call(document.querySelectorAll('[data-person]'), function (el) {
      el.addEventListener('click', function () {
        selectedId = +el.getAttribute('data-person'); renderDetail(); openSheet(); render();
      });
    });
    renderDetail();
  }

  function openSheet() { document.getElementById('sheet').classList.add('open'); }
  function closeSheet() { document.getElementById('sheet').classList.remove('open'); }
  document.getElementById('sheetClose').addEventListener('click', closeSheet);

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
    var room = I.alive(p) ? roomById(roomFor(p)).name : 'the Crypt';
    var treeP=I.familyTree(state,h).filter(function(q){return q.id===p.id;})[0]||p;
    document.getElementById('detail').innerHTML =
      '<div class="detailHead">'+portraitSVG(treeP,'detailPortrait')+'<div>' +
      '<div class="chiefname">' + (isChief ? '♛ ' : '') + esc(p.name) +
        (p.epithet ? ' <i>' + esc(p.epithet) + '</i>' : '') + '</div>' +
      '<div class="meta">📍 ' + room + ' · ' +
        (I.alive(p) ? 'age ' + I.ageOf(state, p) : '† aged ' + p.deathAge) +
        ' · ' + esc(p.role) + (p.duty ? ' · duty: ' + esc(p.duty) : '') + (p.exiled ? ' · exiled ✂' : '') +
        (father ? ' · child of ' + esc(father.name) : '') +
        (mother ? ' and ' + esc(mother.name) : '') +
        (I.alive(spouse) ? ' · married to ' + esc(spouse.name) : '') +
        (kids.length ? ' · ' + kids.length + ' living children' : '') + '</div></div></div>' +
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
        '<button data-act="designate">★ Designate heir</button>' +
        '<button data-act="challenge">⚔ Challenge seat</button>' +
        '<button data-act="exile">🚪 Exile</button>' +
        (!I.alive(spouse) ? '<button data-act="marry">💍 Marry…</button>' : '') +
        '<button data-act="assign">Assign duty</button>' +
        '<button data-act="provide">Provide</button>' +
        '<button data-act="remember">Remember</button>' +
        '</div>' : '') +
      (I.alive(p) && isChief && !I.alive(spouse) ?
        '<div class="actions"><button class="primary" data-act="marry">💍 Marry — secure the line</button></div>' : '');
    Array.prototype.forEach.call(document.querySelectorAll('#detail [data-act]'), function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act'), r = null;
        if (act === 'listen') r = I.interact(state, h, p.id, 1);
        else if (act === 'talk') r = I.interact(state, h, p.id, 0);
        else if (act === 'rebuke') r = I.interact(state, h, p.id, -1);
        else if (act === 'designate') r = I.designateHeir(state, h, p.id);
        else if (act === 'challenge') r = I.challenge(state, h, p.id);
        else if (act === 'exile') r = I.exile(state, h, p.id);
        else if (act === 'assign' || act === 'provide' || act === 'remember')
          r = I.householdVerb(state, h, act, p.id);
        else if (act === 'marry') { openMarry(p.id); return; }
        if (r) { toast(r.msg); banner(r.msg); }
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
        toast(r.msg); banner('💍 ' + r.msg);
        document.getElementById('marryDlg').close();
        save(); render();
      });
    });
    document.getElementById('marryDlg').showModal();
  }

  function advance(kind) {
    var evs = (kind === 'year' ? I.advanceYear(state) : I.advanceSeason(state))
      .filter(function (e) { return e.houseId === house().id; });
    save(); render(); syncFigs(false);
    var big = evs.filter(function (e) { return e.type === 'consequence'; })[0] ||
              evs.filter(function (e) { return e.type === 'succession'; })[0] ||
              evs.filter(function (e) { return e.type === 'death' || e.type === 'birth'; })[0] ||
              evs[evs.length - 1];
    if (big) banner((big.type === 'succession' ? '♛ ' : big.type === 'birth' ? '👶 ' :
      big.type === 'death' ? '† ' : '') + big.text);
    else banner(I.SEASONS[state.season] + ' · Year ' + state.year);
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
  Array.prototype.forEach.call(document.querySelectorAll('[data-transfer]'), function (b) {
    b.addEventListener('click', function () {
      var parts = b.getAttribute('data-transfer').split('-');
      var r = I.transferStores(state, house(), parts[0], parts[1], 6, 3);
      toast(r.msg); banner(r.msg); save(); render();
    });
  });
  document.getElementById('btnSeason').addEventListener('click', function () { advance('season'); });
  document.getElementById('btnYear').addEventListener('click', function () { advance('year'); });
  document.getElementById('btnMarry').addEventListener('click', function () {
    openMarry(house().chiefId);
  });
  document.getElementById('btnTree').addEventListener('click', function () {
    closeSheet();
    document.getElementById('treeSection').scrollIntoView({ behavior: 'smooth' });
  });
  function help() { document.getElementById('helpDlg').showModal(); }
  document.getElementById('btnHelp').addEventListener('click', help);
  document.getElementById('btnHelp2').addEventListener('click', help);
  document.getElementById('btnNew').addEventListener('click', function () {
    var seed = parseInt(document.getElementById('seedIn').value, 10);
    if (isNaN(seed)) seed = 2026;
    state = I.createState({ seed: seed,
      titleRoot: document.getElementById('rootSel').value,
      law: document.getElementById('lawSel').value });
    selectedId = house().chiefId; figs = {};
    save(); render(); syncFigs(true); closeSheet();
    banner('♛ A new house stands. Marry, secure an heir.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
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

  try {
    state = load() || I.createState({ seed: 2026, titleRoot: 'chief', law: 'primogeniture' });
    selectedId = house().chiefId;
    render(); syncFigs(true); draw(0);
    var fb = document.getElementById('castleFallback');
    if (fb) fb.style.display = 'none';
    window.__keepReady = true;
    requestAnimationFrame(tick);
  } catch (e) {
    try { localStorage.removeItem(SAVE_KEY); } catch (e2) {}
    if (window.__keepError) window.__keepError(e.message);
    throw e;
  }
})();
