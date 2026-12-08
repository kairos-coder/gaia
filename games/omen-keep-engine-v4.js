"use strict";
/* DIVINATION — THE OMEN KEEP v4 engine, extracted verbatim from omen-keep-v4.html by Clio, 2026-12-08. This is the exact code the live game and the replay referee run. */

"use strict";
const NAMES=["The Fool","The Magician","The High Priestess","The Empress","The Emperor","The Hierophant","The Lovers","The Chariot","Strength","The Hermit","Wheel of Fortune","Justice","The Hanged Man","Death","Temperance","The Devil","The Tower","The Star","The Moon","The Sun","Judgement","The World"];
const FX=["Goes anywhere: summon to any empty square, free.","Draw a card on summon.","Draw a card on summon.","Draw a card on summon.","Nothing but his number.","Nothing but his number.","Bond: +3 beside The Chariot.","Captures up to two on arrival.","Bond: +3 beside The Hermit.","Bond: +3 beside Strength.","Draw a card on summon.","Bond: +3 beside Death.","Nothing but his number.","Reaps the weakest unsettled foe beside him. RUINS his square on settling.","Nothing but her number.","RUINS his square on settling.","Holds a keep alone, settled on its square.","Nothing but her number.","Nothing but her number.","Nothing but his number.","Calls the highest card in the Graveyard back to your hand. Once per match.","Nothing but her number. Usually the Banner."];
const DRAWFX={1:1,2:1,3:1,10:1};
const RUIN={13:1,15:1};
const BOND={6:7,7:6,8:9,9:8,11:13,13:11};
const IMG=r=>"https://kairos-coder.github.io/divination/data/images/classic/classic_"+String(r).padStart(2,"0")+".jpg";
const SUITS=["Wands","Cups","Swords","Pentacles"];
const COURTNUM={Page:11,Knight:12,Queen:13,King:14};
const CARDS=[];
NAMES.forEach((n,i)=>CARDS.push({name:n,num:i,major:i,suit:null,kind:"major",img:IMG(i)}));
for(const s of SUITS){ const sl=s.toLowerCase();
  CARDS.push({name:"Ace of "+s,num:1,major:-1,suit:s,kind:"pip",img:"https://kairos-coder.github.io/divination/data/images/classic/classic_"+sl+"_ace.jpg"});
  for(let v=2;v<=10;v++)CARDS.push({name:v+" of "+s,num:v,major:-1,suit:s,kind:"pip",img:"https://kairos-coder.github.io/divination/data/images/classic/classic_"+sl+"_"+String(v).padStart(2,"0")+".jpg"});
  for(const ct of["Page","Knight","Queen","King"])CARDS.push({name:ct+" of "+s,num:COURTNUM[ct],major:-1,suit:s,kind:"court",img:"https://kairos-coder.github.io/divination/data/images/classic/classic_"+sl+"_"+ct.toLowerCase()+".jpg"});
}
/* Swap-in specials: each takes a minor's number-slot (start small — three). */
const SPECIALS=[
 {name:"The Hare",num:1,replaces:"Ace of Wands",img:IMG(18),fx:"Living road — and quick: pays 4 mana on summon.",pay:4},
 {name:"The Ferryman",num:5,replaces:"5 of Cups",img:IMG(13),fx:"Once: when a card beside the Ferryman would fall, it returns to its owner's hand instead.",ferry:true},
 {name:"The Lantern",num:9,replaces:"9 of Swords",img:IMG(9),fx:"Road builder: its roads are live the moment it arrives.",roadBuilder:true},
];
for(const sp of SPECIALS){ const ri=CARDS.findIndex(c=>c.name===sp.replaces); sp.replacesCid=ri; CARDS.push({name:sp.name,num:sp.num,major:-1,suit:null,kind:"special",img:sp.img,fx:sp.fx,pay:sp.pay||0,ferry:!!sp.ferry,roadBuilder:!!sp.roadBuilder}); }
const isRoadPip=c=>CARDS[c].kind==="pip"&&CARDS[c].num<=4;
const ROADBUILDER={7:1,9:1}; /* The Chariot and The Hermit build roads without settling */
const maxSorties=cid=>{ const C=CARDS[cid]; return (C.kind==="court"&&C.name.startsWith("Knight"))?(C.suit==="Swords"?3:2):1; };
const sortiesLeft=i=>{ const c=S.cells[i]; return (c&&c.proven)?Math.max(0,maxSorties(c.cid)-(S.sorties[i]||0)):0; };
const countsForRoads=c=>c.proven||isRoadPip(c.cid)||!!CARDS[c.cid].roadBuilder||(CARDS[c.cid].major>=0&&!!ROADBUILDER[CARDS[c.cid].major]);
function cardFX(cid){ const C=CARDS[cid]; if(C.kind==="major")return FX[C.major]; if(C.kind==="pip")return C.num<=4?"Living road: +2 to the power of cards beside it; pays "+C.num+" mana on summon.":"Nothing but its number."; if(C.kind==="special")return C.fx; if(C.name.startsWith("Knight"))return C.suit==="Swords"?"Charges thrice — may sortie three times in a turn.":"Rides twice — may sortie two times in a turn."; if(C.name.startsWith("Page"))return "Spy: on summon, draw a card."; if(C.name.startsWith("Queen"))return "Medic: on summon, the most recently fallen card returns to your hand."; if(C.name.startsWith("King"))return "Horn: on summon, settled friends in his row gain +3 until next dawn."; return ""; }
function cn(cid){ return CARDS[cid].name+" ("+CARDS[cid].num+")"; }
const W=5, CELLS=25, ROUNDS=12, WATCHDAWNS=4, WATCHNAMES=["DAWN","NOON","DUSK"];
const KEEPW=[0,2,6,10,10,7,5,3,2,1];
const COST={draw:3,settle:4,second:5,breach:8};
const MANACAP=10;
let S=null;
function rng(seed){ let a=seed>>>0; return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function neigh(i){ const x=i%W,y=(i/W)|0,o=[]; if(x>0)o.push(i-1); if(x<4)o.push(i+1); if(y>0)o.push(i-W); if(y<4)o.push(i+W); return o; }
function anchorIdx(a){ return ((a/4)|0)*W+(a%4); }
function keepCells(k){ const tl=anchorIdx(k.a); return [tl,tl+1,tl+W,tl+W+1]; }
function blocksOf(i){ const x=i%W,y=(i/W)|0,o=[]; for(const dy of[-1,0])for(const dx of[-1,0]){ const ax=x+dx,ay=y+dy; if(ax>=0&&ax<4&&ay>=0&&ay<4)o.push(ay*4+ax); } return o; }
function shuffle(r,arr){ for(let i=arr.length-1;i>0;i--){ const j=(r()*(i+1))|0; [arr[i],arr[j]]=[arr[j],arr[i]]; } return arr; }
function other(p){ return p==="S"?"N":"S"; }
function drawFrom(p){ const d=S.shrine?S.decks[p]:S.deck; return d&&d.length?d.pop():null; }

function cellName(i){ return "ABCDE"[i%W]+(5-((i/W)|0)); }
function log(t){ S.log.push(t); }
function pname(p){ return p==="S"?"You":({mategwas:"Mategwas",gardener:"The Gardener",ruinkeeper:"The Ruin-Keeper",engineer:"The Engineer",closer:"The Closer",asteria:"Asteria",palaemon:"Palaemon",aristaeus:"Aristaeus",tutorial:"Mategwas"})[S.opp]; }

/* ===== the shrine circuit (MVP) ===== */
const STARTER_NAMES=["2 of Wands","3 of Wands","4 of Wands","5 of Wands","Ace of Cups","2 of Cups","3 of Cups","4 of Cups","5 of Cups","Ace of Swords","2 of Swords","3 of Swords","Ace of Pentacles","2 of Pentacles","3 of Pentacles","4 of Pentacles","The Fool","The Magician","The Chariot","Strength","Page of Wands","Knight of Wands","Queen of Pentacles","The Hare"];
const SHRINES={
 tutorial:{keeps:[0,6],great:6,anchor:null,prize:null,
  deck:["Ace of Wands","2 of Wands","3 of Wands","2 of Cups","3 of Cups","4 of Cups","2 of Swords","3 of Swords","2 of Pentacles","3 of Pentacles","4 of Pentacles","The Fool","The Magician","Strength","Page of Wands","Page of Cups","Page of Swords","Page of Pentacles","Knight of Wands","The Hare"],
  intro:"🐇 THE TEACHING — Mategwas the Rabbit keeps a gentle table: two keeps, a small deck, and all the time in the world. Follow his lessons at the top of the board.",
  law:"Shrine law: your hand is your match — no drawing for mana; draws come from cards, omens, and two fresh cards at each new Watch."},
 palaemon:{keeps:[5,6,9],great:6,anchor:{name:"The Tower",cell:12,proven:false},prize:"The Tower",
  deck:["2 of Pentacles","3 of Pentacles","4 of Pentacles","5 of Pentacles","6 of Pentacles","Ace of Pentacles","2 of Cups","3 of Cups","4 of Cups","6 of Cups","2 of Wands","3 of Wands","2 of Swords","3 of Swords","The Hanged Man","Temperance","The Hermit","Page of Pentacles","Knight of Pentacles","Queen of Pentacles","King of Pentacles"],
  intro:"⚓ THE HARBOR OF PALAEMON — three keeps knotted around one basin, and his Tower already standing in the middle of it, not yet settled. Beat him, and the Tower is yours.",
  law:"Shrine law: your hand is your match — no drawing for mana; draws come from cards, omens, and two fresh cards at each new Watch. Palaemon's passive, the Harbor Tithe: he begins every Watch after the first with two extra mana. His power, once from the Noon Watch when behind: the Sea-Wall rises, and his strongest unsettled card settles where it stands."},
 aristaeus:{keeps:[1,2,13,14],great:13,anchor:null,prize:"The Sun",
  deck:["Ace of Wands","2 of Wands","3 of Wands","4 of Wands","6 of Wands","8 of Wands","Ace of Cups","2 of Cups","3 of Cups","5 of Cups","6 of Cups","Ace of Pentacles","2 of Pentacles","3 of Pentacles","4 of Pentacles","5 of Pentacles","The Empress","The Magician","Page of Cups","Knight of Wands","Queen of Wands","The Hare","The Lantern"],
  intro:"🐝 THE ORCHARD OF ARISTAEUS — two rows of keeps, top and bottom, like trees in lines, and the roads between them are his living. Beat him, and the Sun is yours.",
  law:"Shrine law: your hand is your match — no drawing for mana; draws come from cards, omens, and two fresh cards at each new Watch. Aristaeus's passive, the Hive Provides: at his dawn, if three or more of his cards stand settled, he draws. His power, once from the Noon Watch when behind: the Swarm — he draws two cards at once."},
 asteria:{keeps:[0,3,12,15],great:6,anchor:{name:"The Star",cell:12,proven:true},prize:"King of Cups",
  deck:["The Moon","The High Priestess","Temperance","The World","The Hermit","6 of Cups","7 of Cups","8 of Cups","9 of Cups","The Ferryman","5 of Swords","4 of Swords","6 of Swords","8 of Swords","Ace of Wands","8 of Wands","6 of Wands","Page of Swords","Knight of Swords","Queen of Cups","King of Cups","6 of Pentacles","5 of Pentacles","8 of Pentacles","The Lantern"],
  intro:"✦ THE SHRINE OF ASTERIA — FIRST BOSS. Five keeps stand fixed: four at the corners, the Great Keep at the center, and her Star already stands settled upon it. Beat her, and the King of Cups is yours.",
  law:"Shrine law: your hand is your match — no drawing for mana; draws come from cards, omens, and two fresh cards at each new Watch. When Asteria wins a Watch, she draws. Once, when behind, she will call a falling star. She is the boss: her deck stands deeper than a fresh challenger's — arrive with prizes won below, and the count evens."}
};
function loadCollection(){ try{ const v2=JSON.parse(localStorage.getItem("omenkeep-collection-v2")||"null"); if(v2)return v2; const v1=JSON.parse(localStorage.getItem("omenkeep-collection-v1")||"[]"); return v1.map(n=>({name:n,from:"Asteria"})); }catch(e){ return []; } }
function saveCollection(c){ try{ localStorage.setItem("omenkeep-collection-v2",JSON.stringify(c)); }catch(e){} }
function loadProgress(){ try{ return JSON.parse(localStorage.getItem("omenkeep-progress-v1")||"{}"); }catch(e){ return {}; } }
function saveProgress(pr){ try{ localStorage.setItem("omenkeep-progress-v1",JSON.stringify(pr)); }catch(e){} }
const PATH=[["tutorial","Ⅰ · The Teaching — Mategwas the Rabbit","Learn the game at the Rabbit's table. Finish his match and the road opens.","the road itself"],
["palaemon","Ⅱ · The Harbor — Palaemon, the Harbor Guardian","Three keeps knotted around one basin, his Tower standing in the middle of it. Win, and the Tower joins your deck.","The Tower"],
["aristaeus","Ⅲ · The Orchard — Aristaeus, Keeper of the Hive","Roads, patience, and a hive that feeds him cards. Win, and the Sun joins your deck.","The Sun"],
["asteria","Ⅳ · THE BOSS — Asteria the Star-Fallen","A deeper deck, a settled Star, a falling star. She is meant to be climbed, not walked through.","King of Cups"]];
function unlocked(key){ const i=PATH.findIndex(x=>x[0]===key); if(i<=0)return true; return !!loadProgress()[PATH[i-1][0]]; }
const OPPNAME={tutorial:"Mategwas the Rabbit",palaemon:"Palaemon, the Harbor Guardian",aristaeus:"Aristaeus, Keeper of the Hive",asteria:"Asteria the Star-Fallen",mategwas:"Mategwas the Rabbit",gardener:"The Gardener",ruinkeeper:"The Ruin-Keeper",engineer:"The Engineer",closer:"The Closer"};
/* Scene art: no god of the circuit has a portrait of their own in the house hoard, so each
   opponent's scene is their signature Classic face — the very card the game itself binds to them
   (Mategwas wears The Hare's face, IMG(18); Palaemon's is his standing Tower; Aristaeus's his Sun;
   Asteria's her Star. The lab stratagems take faces in character: Empress, Death, Magician, Judgement.) */
const OPP_ART={tutorial:IMG(18),mategwas:IMG(18),palaemon:IMG(16),aristaeus:IMG(19),asteria:IMG(17),gardener:IMG(3),ruinkeeper:IMG(13),engineer:IMG(1),closer:IMG(20)};
const LAB_SEATS=["mategwas","gardener","ruinkeeper","engineer","closer"];
function nextShrine(key){ const i=PATH.findIndex(x=>x[0]===key); return (i>=0&&i<PATH.length-1)?PATH[i+1]:null; }
function sandboxButtonsHTML(){ const pr=loadProgress(); let b="";
  for(const key of LAB_SEATS)b+="<button onclick='startSandbox(\""+key+"\")'>"+OPPNAME[key]+"</button>";
  for(const [key] of PATH)if(pr[key])b+="<button onclick='startSandbox(\""+key+"\")'>"+OPPNAME[key]+" · shrine</button>";
  return b; }
function renderMap(){ const pr=loadProgress(); let h="<p class='hint'>The path, bottom to top. Beat a shrine and its prize stands in your deck at every shrine after.</p><div class='route'>";
  PATH.forEach(([key,title,desc,prize],idx)=>{ const done=!!pr[key], un=unlocked(key), nxt=un&&!done&&(idx===0||!!pr[PATH[idx-1][0]]);
    h+="<div class='mapnode"+(done?" done":"")+(nxt?" next":"")+(un?"":" locked")+"'><img class='nodeart' src='"+OPP_ART[key]+"' alt='' onerror=\"this.style.display='none'\"><div class='nodebody'><h3>"+title+(done?" ✓":"")+"</h3><p>"+desc+"</p><p>Prize: <b>"+prize+"</b> · "+(done?"<span class='st st-done'>BEATEN — the shrine bows</span>":nxt?"<span class='st st-next'>NEXT — the road stands open</span>":un?"<span class='st'>OPEN</span>":"<span class='st'>🔒 LOCKED — beat the shrine below first</span>")+"</p>"+(un?"<button onclick='startPath(\""+key+"\")'>"+(done?"Play again":"Enter the shrine")+"</button>":"")+"</div></div>"; });
  h+="</div><h2 class='decktitle'>⚖ THE SANDBOX — old strategies, no stakes</h2><p class='hint'>Practice against the stratagems, and re-fight any shrine you have beaten. Sandbox wins take no prizes and gain no ground.</p><div class='sandboxgrid'>"+sandboxButtonsHTML()+"</div>";
  document.getElementById("mapPath").innerHTML=h; }
function startPath(key){ if(!unlocked(key))return; SANDBOX=false; document.getElementById("opp").value=key; document.getElementById("panel").style.display="none"; showView("battle"); newGame(); render(); }
function startSandbox(key){ SANDBOX=true; document.getElementById("opp").value=key; document.getElementById("panel").style.display="none"; showView("battle"); newGame(); render(); }
function winFlowHTML(){ const nx=nextShrine(S.opp); let h="<div class='winflow'>";
  if(nx){ h+="<h3>THE ROAD AHEAD — "+nx[1]+"</h3><img class='scene' src='"+OPP_ART[nx[0]]+"' alt='' onerror=\"this.style.display='none'\"><p>"+nx[2]+"</p><p>Prize: <b>"+nx[3]+"</b></p><button onclick='startPath(\""+nx[0]+"\")'>Face them →</button> <button onclick='showView(\"map\")'>🗺 Back to the Path</button>"; }
  else { h+="<h3>THE PATH IS CLIMBED</h3><img class='scene' src='"+IMG(21)+"' alt='' onerror=\"this.style.display='none'\"><p>Every shrine on this road has bowed to you. The World turns, and the sandbox below stays open — the gods will still practice with you.</p><button onclick='showView(\"map\")'>🗺 Back to the Path</button>"; }
  h+="<h3>⚖ THE SANDBOX — practice, no stakes</h3><p>Re-fight the strategies you have faced:</p><div class='sandboxgrid'>"+sandboxButtonsHTML()+"</div></div>";
  return h; }
function showView(v){ document.getElementById("viewMap").style.display=v==="map"?"block":"none"; document.getElementById("viewDeck").style.display=v==="deck"?"block":"none"; document.getElementById("viewBattle").style.display=v==="battle"?"block":"none"; if(v==="map")renderMap(); if(v==="deck")renderDeck(); }
function renderDeck(){ const byName=n=>CARDS.findIndex(c=>c.name===n);
  const face=(cid,from)=>{ const c=CARDS[cid]; return "<div class='dcard'><img src='"+c.img+"' alt='"+c.name+"' loading='lazy' onerror=\"this.style.display='none'\"><b>"+c.num+" · "+c.name+"</b><span>"+cardFX(cid)+"</span>"+(from?"<em>Won from "+from+"</em>":"")+"</div>"; };
  let h="";
  if(S&&S.shrine){ const col=loadCollection(); const mine=STARTER_NAMES.concat(col.map(o=>o.name).filter(n=>!STARTER_NAMES.includes(n))); const SH=SHRINES[S.opp];
    h+="<h2 class='decktitle'>🎴 Your shrine deck — "+mine.length+" cards</h2><p class='hint'>The deck that stands for you at this shrine: the starter court plus everything you have won.</p><div class='deckgrid'>";
    for(const n of mine){ const won=col.find(o=>o.name===n); h+=face(byName(n),won?won.from:null); }
    h+="</div><h2 class='decktitle'>"+OPPNAME[S.opp]+"'s deck — "+SH.deck.length+" cards</h2><p class='hint'>A god's ground is fixed and known before the first card — their deck is no secret.</p><div class='deckgrid'>";
    for(const n of SH.deck)h+=face(byName(n),null);
    h+="</div>"; }
  else { const ids=[...Array(78).keys()].filter(id=>!SPECIALS.some(sp=>sp.replacesCid===id)); SPECIALS.forEach((sp,i)=>ids.push(78+i));
    h+="<h2 class='decktitle'>🎴 The Laboratory deck — "+ids.length+" cards</h2><p class='hint'>The full deck in play: all 78, with the earned specials standing in their swapped slots. One deck between the two courts.</p><div class='deckgrid'>";
    for(const id of ids)h+=face(id,null);
    h+="</div>"; }
  document.getElementById("deckGrid").innerHTML=h; }
const TUT=[["Welcome to the Rabbit's table. A match is three Watches — Dawn, Noon, Dusk — four rounds each, and the first court to two Watches holds the Keep. First, summon: tap a card in your hand, then tap a square.",()=>S.cells.some(c=>c&&c.owner==="S")],
["Your card stands unsettled until your next dawn — then it settles: double count, and safe from capture. End your turn and watch the dawn come.",()=>S.cells.some(c=>c&&c.owner==="S"&&c.proven)],
["See the castle points on the lattice? The four squares around one are its wall. Hold all four and the keep is yours — keeps pay ambrosia at dawn. Work toward a wall.",()=>keepsHeld("S").length>0||S.round>=5],
["Ambrosia feeds one settled card and doubles its power until the next dawn. When you have some, press Feed ambrosia and choose your strongest settled card.",()=>S.cells.some(c=>c&&c.owner==="S"&&c.fed)||S.watch>1],
["When a Watch's rounds run out — or both courts pass — the higher count takes the Watch. Passing banks your hand for the next Watch; sometimes that is the play.",()=>S.watch>1||S.watches.S+S.watches.N>0],
["First court to two Watches holds the Keep. Mategwas is a gentle teacher — the gods up the path are not. Finish him.",()=>S.over]];
let tutStep=0;
let SANDBOX=false;
function updateCoach(){ const el=document.getElementById("coach"); if(!el)return; if(!S||!S.tutorial){ el.style.display="none"; return; } while(tutStep<TUT.length-1&&TUT[tutStep][1]())tutStep++; el.style.display="block"; el.innerHTML="<b>🐇 The Rabbit's lesson "+(tutStep+1)+" of "+TUT.length+":</b> "+TUT[tutStep][0]; }

/* ===== core ===== */
function newGame(){
  const R=rng((Date.now()%2147483646)+1);
  const tot=KEEPW.reduce((a,b)=>a+b,0); let roll=R()*tot,K=9; for(let k=1;k<=9;k++){ roll-=KEEPW[k]; if(roll<=0){K=k;break;} }
  const keeps=shuffle(R,[...Array(16).keys()]).slice(0,K).map(a=>({a,great:false}));
  keeps[(R()*keeps.length)|0].great=true;
  const deck=()=>{ const base=[...Array(78).keys()].filter(id=>!SPECIALS.some(sp=>sp.replacesCid===id)); SPECIALS.forEach((sp,i)=>base.push(78+i)); return shuffle(R,base); };
  S={ R, opp:document.getElementById("opp").value, round:1, turn:"S", over:false, sandbox:!!SANDBOX,
    cells:Array(CELLS).fill(null), ruined:Array(CELLS).fill(false), keeps,
    deck:null, hands:{S:[],N:[]}, grave:[], watch:1, watches:{S:0,N:0}, passed:{S:false,N:false},
    mana:{S:6,N:6}, amb:{S:0,N:0}, skipMana:{S:false,N:false},
    judUsed:{S:false,N:false}, omenName:"", veil:false, summoned:0, secondPaid:false, breachMode:false, sorties:{},
    selHand:-1, mode:null, feedLeft:0, sortieFrom:-1, log:[], events:[] };
  S.deck=S.deck||deck(); for(let i=0;i<3;i++){ S.hands.S.push(S.deck.pop()); S.hands.N.push(S.deck.pop()); }
  log("The keeps are dealt: "+K+" keep"+(K>1?"s":"")+" on the field — one of them Great.");
  const SH=SHRINES[S.opp];
  if(SH){
    S.shrine=true; S.leaderUsed=false; S.tutorial=(S.opp==="tutorial"); if(S.tutorial)tutStep=0;
    S.keeps=SH.keeps.map(a=>({a,great:a===SH.great}));
    const byName=n=>CARDS.findIndex(c=>c.name===n);
    const col=loadCollection();
    const mineNames=STARTER_NAMES.concat(col.map(o=>o.name).filter(n=>!STARTER_NAMES.includes(n)));
    S.decks={S:shuffle(R,mineNames.map(byName)),N:shuffle(R,SH.deck.map(byName))};
    S.hands={S:[],N:[]}; for(let i=0;i<10;i++){ S.hands.S.push(S.decks.S.pop()); S.hands.N.push(S.decks.N.pop()); }
    S.deck=[];
    if(SH.anchor){ const ac=byName(SH.anchor.name); S.cells[SH.anchor.cell]={cid:ac,owner:"N",proven:SH.anchor.proven,placed:0,caps:0,fed:false}; }
    log(SH.intro);
    log(SH.law);
    log("🎴 Your shrine deck: "+mineNames.length+" cards."+(col.length?(" Your collection stands in it: "+col.map(o=>o.name).join(", ")+"."):""));
  }
  startRound();
}
function basePower(i){ const c=S.cells[i]; if(!c)return 0; let p=CARDS[c.cid].num; const meCounts=countsForRoads(c);
  if(meCounts)for(const j of neigh(i)){ const d=S.cells[j]; if(d&&d.owner===c.owner&&countsForRoads(d))p+=isRoadPip(d.cid)?2:1; }
  const mj=CARDS[c.cid].major, b=mj>=0?BOND[mj]:undefined;
  if(b!==undefined){ for(const j of neigh(i)){ const d=S.cells[j]; if(d&&d.owner===c.owner&&CARDS[d.cid].major===b){ p+=3; break; } } } return p; }
function power(i){ const c=S.cells[i]; if(!c)return 0; const bp=basePower(i); return (c.fed? bp*2 : bp) + (c.horned?3:0); }
function keepOwner(k){
  const cs=keepCells(k); if(cs.some(i=>S.ruined[i]))return null;
  const owners=cs.map(i=>S.cells[i]?S.cells[i].owner:null);
  if(owners.every(o=>o==="S"))return "S"; if(owners.every(o=>o==="N"))return "N";
  const tow={S:false,N:false};
  for(const i of cs){ const c=S.cells[i]; if(c&&CARDS[c.cid].major===16&&c.proven)tow[c.owner]=true; }
  if(tow.S&&!tow.N)return "S"; if(tow.N&&!tow.S)return "N"; return null;
}
function keepsHeld(p){ return S.keeps.filter(k=>keepOwner(k)===p); }
function ruinCell(i,p,why){
  const c=S.cells[i]; S.cells[i]=null; S.ruined[i]=true; S.skipMana[p]=true;
  S.events.push("RUIN "+cellName(i)+" — "+(c?CARDS[c.cid].name:"a card")+" ("+why+"). The price is a dawn without mana.");
  log("🔥 RUIN at "+cellName(i)+": "+(c?CARDS[c.cid].name:"")+" is consumed; the square is dead forever. The price is a dawn without mana.");
}
function settleCard(i){
  const c=S.cells[i]; if(!c||c.proven)return;
  const mj=CARDS[c.cid].major;
  if(mj>=0&&RUIN[mj]){ ruinCell(i,c.owner,"settled"); return; }
  c.proven=true;
  if(mj===16) log("🏰 "+pname(c.owner)+"'s Tower settles at "+cellName(i)+" — a stronghold stands.");
}
function destroyCard(i,why){
  const c=S.cells[i]; if(!c)return;
  for(const j of neigh(i)){ const d=S.cells[j]; if(d&&d.owner===c.owner&&CARDS[d.cid].ferry&&!d.ferried){ d.ferried=true; S.hands[c.owner].push(c.cid); S.cells[i]=null; log("⛵ The Ferryman rows "+CARDS[c.cid].name+" back to "+pname(c.owner)+"'s hand — it does not fall."); return; } }
  S.grave.push(c.cid); S.cells[i]=null;
  log("✝ "+CARDS[c.cid].name+" falls at "+cellName(i)+" ("+why+") — to the Graveyard.");
}
function captureOrDestroy(i,newOwner,why){
  const c=S.cells[i]; if(!c)return;
  if(c.caps>=1){ destroyCard(i,"captured twice"); return; }
  c.owner=newOwner; c.proven=false; c.placed=S.round; c.caps+=1; c.fed=false;
  log("⚔ "+CARDS[c.cid].name+" is captured at "+cellName(i)+" ("+why+") and now serves "+pname(newOwner)+".");
}
function settleAll(p){ for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner===p&&!c.proven)settleCard(i); } }
function encirclement(){
  for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(!c||c.proven)continue; const ns=neigh(i); if(ns.length<4)continue;
    if(ns.every(j=>S.cells[j]&&S.cells[j].owner!==c.owner)){ captureOrDestroy(i,other(c.owner),"encircled"); } }
}
function legalCells(p,rank,breach){
  const out=[]; const homeRow=p==="S"?4:0;
  for(let i=0;i<CELLS;i++){ if(S.cells[i]||S.ruined[i])continue;
    if(CARDS[rank].major===0||breach){ out.push(i); continue; }
    if(((i/W)|0)===homeRow){ out.push(i); continue; }
    if(neigh(i).some(j=>S.cells[j]&&S.cells[j].owner===p))out.push(i); }
  return out;
}
function doSummon(p,cid,cell,paidSecond,paidBreach){
  const hi=S.hands[p].indexOf(cid); if(hi<0)return false;
  const legal=legalCells(p,cid,paidBreach); if(!legal.includes(cell))return false;
  S.hands[p].splice(hi,1);
  S.cells[cell]={cid,owner:p,proven:false,placed:S.round,caps:0,fed:false};
  const mj=CARDS[cid].major;
  log((p==="S"?"▶ ":"◀ ")+pname(p)+" summon "+cn(cid)+" to "+cellName(cell)+(paidBreach?" by BREACH":paidSecond?" (second summon)":"")+".");
  if(isRoadPip(cid)){ const pay=CARDS[cid].pay||CARDS[cid].num; S.mana[p]+=pay; log("  ↳ The living road pays "+pay+" mana."); }
  if(mj>=0&&DRAWFX[mj]){ const d=drawFrom(p); if(d!==null){ S.hands[p].push(d); log("  ↳ "+pname(p)+" draw "+cn(d)+"."); } }
  const CC=CARDS[cid];
  if(CC.kind==="court"){
    if(CC.name.startsWith("Page")){ const d=drawFrom(p); if(d!==null){ S.hands[p].push(d); log("  ↳ The Page spies for "+pname(p)+": draw "+cn(d)+"."); } }
    else if(CC.name.startsWith("Queen")&&S.grave.length){ const top=S.grave[S.grave.length-1]; S.grave.splice(S.grave.length-1,1); S.hands[p].push(top); log("  ↳ The Queen tends the fallen: "+cn(top)+" returns to "+pname(p)+"'s hand."); }
    else if(CC.name.startsWith("King")){ const y=(cell/W)|0; let n=0; for(let i=0;i<CELLS;i++){ const d=S.cells[i]; if(d&&d.owner===p&&d.proven&&((i/W)|0)===y){ d.horned=true; n++; } } if(n)log("  ↳ The King sounds his horn: "+n+" settled in his row gain +3 until next dawn."); }
  }
  if(mj===13){ let best=-1,bp=1e9; for(const j of neigh(cell)){ const d=S.cells[j]; if(d&&d.owner!==p&&!d.proven&&power(j)<bp){bp=power(j);best=j;} } if(best>=0)destroyCard(best,"reaped by Death"); }
  const targets=neigh(cell).filter(j=>{ const d=S.cells[j]; return d&&d.owner!==p&&!d.proven&&power(cell)>power(j); }).sort((a,b)=>CARDS[S.cells[b].cid].num-CARDS[S.cells[a].cid].num);
  const maxCap=mj===7?2:1;
  for(const t of targets.slice(0,maxCap)){ if(S.cells[cell])captureOrDestroy(t,p,"captured on arrival"); }
  if(mj===20&&!S.judUsed[p]&&S.grave.length){ let top=S.grave[0]; for(const g of S.grave)if(CARDS[g].num>CARDS[top].num)top=g; S.grave.splice(S.grave.indexOf(top),1); S.hands[p].push(top); S.judUsed[p]=true; log("  ↳ Judgement calls "+cn(top)+" back from the Graveyard to "+pname(p)+"'s hand."); }
  encirclement();
  return true;
}
function doSortie(p,from){
  const c=S.cells[from]; if(!c||c.owner!==p||!c.proven)return false;
  const targets=neigh(from).filter(j=>{ const d=S.cells[j]; return d&&d.owner!==p&&power(from)>power(j); }).sort((a,b)=>power(a)-power(b));
  if(!targets.length)return false;
  destroyCard(targets[0],"struck down by "+CARDS[c.cid].name+"'s sortie"); S.sorties[from]=(S.sorties[from]||0)+1; return true;
}
function roadPairs(p,set){ let n=0; for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(!c||c.owner!==p||(set&&!set.has(i)))continue; for(const j of neigh(i)){ if(j>i){ const d=S.cells[j]; if(d&&d.owner===p&&(!set||set.has(j)))n+=(isRoadPip(c.cid)||isRoadPip(d.cid))?2:1; } } } return n; }
function forecast(p){
  const set=new Set(); for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner===p&&(c.proven||!(CARDS[c.cid].major>=0&&RUIN[CARDS[c.cid].major])))set.add(i); }
  const settled=set.size, pairs=roadPairs(p,set), gross=settled+((pairs/2)|0);
  const net=S.skipMana[p]?0:Math.min(MANACAP,gross);
  const amb=keepsHeld(p).reduce((a,k)=>a+(k.great?2:1),0);
  return {settled,pairs,gross,net,amb};
}
function clusterSize(p){ const seen=new Set(); let best=0; for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(!c||c.owner!==p||seen.has(i))continue; let n=0; const st=[i]; seen.add(i); while(st.length){ const u=st.pop(); n++; for(const j of neigh(u)){ const d=S.cells[j]; if(d&&d.owner===p&&!seen.has(j)){ seen.add(j); st.push(j); } } } best=Math.max(best,n); } return best; }
function gravitas(p){
  let cards=0,top=-1; for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner===p){ cards+=CARDS[c.cid].num*(c.proven?2:1); if(c.proven)top=Math.max(top,CARDS[c.cid].num); } }
  let topOther=-1; for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner!==p&&c.proven)topOther=Math.max(topOther,CARDS[c.cid].num); }
  const banner=top>topOther?top:0;
  const keeps=keepsHeld(p).length*5;
  const cs=clusterSize(p), co=clusterSize(other(p)); const wall=cs>=4&&cs>co?8:0;
  const manaBonus=(S.mana[p]/3)|0;
  return {cards,banner,keeps,wall,manaBonus,total:cards+banner+keeps+wall+manaBonus};
}

/* ===== flow ===== */
const OMENS=["sun","star","moon","wheel","temperance","justice","death","hermit"];
const OMEN_TEXT={sun:"THE SUN — each court gains 3 mana.",star:"THE STAR — each court draws a card.",moon:"THE MOON — the next omen is veiled.",wheel:"THE WHEEL — each court gains 2 mana and draws a card.",temperance:"TEMPERANCE — each court gains 2 mana.",justice:"JUSTICE — the court with fewer settled cards gains 3 mana.",death:"DEATH WALKS — the strongest unsettled card on each side is destroyed.",hermit:"THE HERMIT — the oldest unsettled card on each side settles at once."};
function applyOmen(o){
  S.omenName=o;
  for(const p of["S","N"]){
    if(o==="sun")S.mana[p]=Math.min(99,S.mana[p]+3);
    if(o==="star"&&S.deck.length)S.hands[p].push(S.deck.pop());
    if(o==="wheel"){ S.mana[p]=Math.min(99,S.mana[p]+2); if(S.deck.length)S.hands[p].push(S.deck.pop()); }
    if(o==="temperance")S.mana[p]=Math.min(99,S.mana[p]+2);
    if(o==="death"){ let best=-1,bp=-1; for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner===p&&!c.proven&&power(i)>bp){bp=power(i);best=i;} } if(best>=0)destroyCard(best,"taken by the Death omen"); }
    if(o==="hermit"){ let best=-1,bold=1e9; for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner===p&&!c.proven&&c.placed<bold){bold=c.placed;best=i;} } if(best>=0)settleCard(best); }
  }
  if(o==="justice"){ const a=[...Array(CELLS).keys()].filter(i=>S.cells[i]&&S.cells[i].owner==="S"&&S.cells[i].proven).length, b=[...Array(CELLS).keys()].filter(i=>S.cells[i]&&S.cells[i].owner==="N"&&S.cells[i].proven).length; if(a<b)S.mana.S+=3; if(b<a)S.mana.N+=3; }
  S.veil=(o==="moon");
}
function dawn(p){
  for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner===p){ c.fed=false; c.horned=false; } }
  for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner===p&&!c.proven&&c.placed<S.round)settleCard(i); }
  const f=forecast(p);
  if(S.skipMana[p]){ log("🌑 "+pname(p)+" gather no mana — a ruin's price."); S.skipMana[p]=false; }
  else { S.mana[p]=Math.min(99,S.mana[p]+f.net); log("🌅 "+(p==="S"?"You gather ":pname(p)+" gathers ")+f.net+" mana ("+f.settled+" settled, "+f.pairs+" roads)."); }
  if(p==="N"&&S.opp==="aristaeus"&&S.cells.filter(c=>c&&c.owner==="N"&&c.proven).length>=3){ const d=drawFrom("N"); if(d!==null){ S.hands.N.push(d); log("🐝 The Hive Provides: Aristaeus draws "+cn(d)+"."); } }
  S.amb[p]=keepsHeld(p).reduce((a,k)=>a+(k.great?2:1),0);
  if(S.amb[p])log("🍷 "+(p==="S"?"Your":pname(p)+"'s")+" keeps yield "+S.amb[p]+" ambrosia.");
  S.summoned=0; S.secondPaid=false; S.breachMode=false; S.sorties={}; S.selHand=-1; S.mode=null; S.sortieFrom=-1;
}
function boardFull(){ return S.cells.every((c,i)=>c||S.ruined[i]); }
function startRound(){
  if(S.round>ROUNDS||boardFull())return endGame();
  const o=OMENS[(S.R()*OMENS.length)|0]; const wasVeiled=S.veil;
  applyOmen(o); S.omenShown=wasVeiled?"veiled":o;
  log("<span style='color:var(--gold)'>— Round "+S.round+" · "+(wasVeiled?"the omen is veiled":OMEN_TEXT[o])+"</span>");
  if(S.passed.S){ S.turn="N"; dawn("N"); render(); botTurn(); }
  else { S.turn="S"; dawn("S"); beginHumanOrBot(); }
}
function nextRoundOrWatch(){
  if((S.round-1)%WATCHDAWNS===0&&S.round>1)return resolveWatch();
  startRound();
}
function endTurn(){
  if(S.over)return;
  if(boardFull())return endGame();
  if(S.passed.S&&S.passed.N){ S.round=S.watch*WATCHDAWNS+1; return resolveWatch(); }
  if(S.turn==="S"){
    if(S.passed.N){ S.round++; render(); return nextRoundOrWatch(); }
    S.turn="N"; dawn("N"); render(); botTurn();
  } else { S.round++; render(); nextRoundOrWatch(); }
}
function passWatch(p){
  if(S.passed[p]||S.over)return;
  S.passed[p]=true;
  log("🏳 "+pname(p)+" pass the "+WATCHNAMES[S.watch-1]+" Watch — the hand is banked.");
  if(S.passed.S&&S.passed.N){ S.round=S.watch*WATCHDAWNS+1; resolveWatch(); return; }
  if(p==="S"){ S.mode=null; S.selHand=-1; endTurn(); }
  render();
}
function resolveWatch(){
  const gs=gravitas("S"), gn=gravitas("N");
  let msg;
  if(gs.total>gn.total){ S.watches.S++; msg="You take the "+WATCHNAMES[S.watch-1]+" Watch, "+gs.total+" to "+gn.total+"."; }
  else if(gn.total>gs.total){ S.watches.N++; msg=pname("N")+" takes the "+WATCHNAMES[S.watch-1]+" Watch, "+gn.total+" to "+gs.total+"."; }
  else msg="The "+WATCHNAMES[S.watch-1]+" Watch is tied at "+gs.total+" — neither court takes it.";
  S.events.push("WATCH "+S.watch+": "+msg);
  log("<b>◆ "+msg+" Watches — You "+S.watches.S+", "+pname("N")+" "+S.watches.N+".</b>");
  if(S.opp==="asteria"&&gn.total>gs.total){ const d=drawFrom("N"); if(d!==null){ S.hands.N.push(d); log("✦ Asteria's passive: winning the Watch, she draws "+cn(d)+"."); } }
  if(S.watches.S>=2||S.watches.N>=2||S.watch>=3)return endGame();
  let kept=0, cleared=0;
  for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(!c)continue;
    const onHeldKeep=S.keeps.some(k=>keepOwner(k)===c.owner&&keepCells(k).includes(i));
    if(c.proven&&onHeldKeep){ c.fed=false; kept++; }
    else { S.grave.push(c.cid); S.cells[i]=null; cleared++; } }
  log("🌗 The Watch turns: "+kept+" keepers stand on their keeps; "+cleared+" cards clear to the Graveyard. The ruins remain. Hands are banked; mana is made new.");
  S.watch++; S.passed={S:false,N:false}; S.mana={S:6,N:6}; S.amb={S:0,N:0};
  if(S.shrine){ for(const p of["S","N"]){ for(let d=0;d<2;d++){ const c=drawFrom(p); if(c!==null)S.hands[p].push(c); } } log("🎴 The new Watch deals two fresh cards to each court."); }
  if(S.opp==="palaemon"){ S.mana.N+=2; log("⚓ The Harbor Tithe: Palaemon begins the Watch with two extra mana."); }
  startRound();
}
function endGame(){
  S.over=true;
  if(S.tutorial&&!S.sandbox){ const pr=loadProgress(); if(!pr.tutorial){ pr.tutorial=true; saveProgress(pr); } }
  const gs=gravitas("S"), gn=gravitas("N");
  const sWinsMatch=S.watches.S>S.watches.N||(S.watches.S===S.watches.N&&gs.total>gn.total);
  const nWinsMatch=S.watches.N>S.watches.S||(S.watches.S===S.watches.N&&gn.total>gs.total);
  if(S.shrine&&!S.sandbox&&S.opp!=="tutorial"&&sWinsMatch){ const pr=loadProgress(); if(!pr[S.opp]){ pr[S.opp]=true; saveProgress(pr); } }
  const win=sWinsMatch?"YOU HOLD THE KEEP.":(nWinsMatch?"THE KEEP FALLS to "+pname("N")+".":"The Keep is SHARED — a draw.");
  const br=g=>("cards "+g.cards+" · banner "+g.banner+" · keeps "+g.keeps+" · long wall "+g.wall+" · mana "+g.manaBonus);
  let reading="THE READING OF THE KEEP — Watches: You "+S.watches.S+", "+pname("N")+" "+S.watches.N+". Final count: You "+gs.total+" ("+br(gs)+") · "+pname("N")+" "+gn.total+" ("+br(gn)+"). "+win;
  if(S.shrine&&!S.sandbox&&S.opp!=="tutorial"&&sWinsMatch){ const SH=SHRINES[S.opp], col=loadCollection();
    if(col.some(o=>o.name===SH.prize)) reading+=" ✦ THE PRIZE: the "+SH.prize+" was already in your collection — the shrine bows to a repeat victory.";
    else { col.push({name:SH.prize,from:pname("N")}); saveCollection(col); reading+=" ✦ THE PRIZE: the "+SH.prize+" leaves the shrine with you and joins your deck at every shrine from now on. Your collection: "+col.map(o=>o.name).join(", ")+"."; } }
  if(S.tutorial)reading+=" 🐇 The Teaching is complete — the Path is open. Open 🗺 The Path and climb.";
  if(S.events.length)reading+=" The ground remembers: "+S.events.join(" ");
  if(S.sandbox)reading+=" ⚖ THE SANDBOX: this was practice — no prize was taken and no ground was gained.";
  document.getElementById("panel").style.display="block";
  document.getElementById("panel").innerHTML="<h2>"+win+"</h2><p>"+reading+"</p>"+((S.shrine&&win==="YOU HOLD THE KEEP.")?winFlowHTML():"");
  log("<b>"+win+"</b> Final — You "+gs.total+", "+pname("N")+" "+gn.total+".");
  render();
}
/* ===== bot ===== */
const PROFILES={
  mategwas:{noise:13, settle:0.05, settlePad:0, ruinLove:-12, keepLove:0.2, wallLove:0, capLove:0.2, drawAt:1, sortie:0.05, noRuin:true, lowLove:0.55, feedSkip:0.6, feedWorst:true, passAt:2, passLead:8, passBehind:12},
  gardener:{noise:2.5, settle:.8, ruinLove:-8, keepLove:3, wallLove:1.2, capLove:2, drawAt:2, sortie:.4},
  ruinkeeper:{noise:2, settle:.6, ruinLove:9, keepLove:2, wallLove:.5, capLove:2, drawAt:2, sortie:.5},
  engineer:{noise:1.2, settle:1, ruinLove:-4, keepLove:3.5, wallLove:1.5, capLove:3, drawAt:2, sortie:.6},
  closer:{noise:.6, settle:1, ruinLove:-2, keepLove:4, wallLove:2, capLove:4, drawAt:2, sortie:1},
  asteria:{noise:2, settle:.85, ruinLove:-6, keepLove:3.5, wallLove:1, capLove:2.5, drawAt:0, sortie:.55},
  palaemon:{noise:3, settle:1.2, ruinLove:-8, keepLove:4, wallLove:1.5, capLove:1.5, drawAt:0, sortie:.3},
  aristaeus:{noise:2.5, settle:.8, ruinLove:-8, keepLove:3, wallLove:1.2, capLove:2, drawAt:0, sortie:.4},
  tutorial:{noise:13, settle:0.05, settlePad:0, ruinLove:-12, keepLove:0.2, wallLove:0, capLove:0.2, drawAt:0, sortie:0.05, noRuin:true, lowLove:0.55, feedSkip:0.6, feedWorst:true, passAt:2, passLead:8, passBehind:12}
};
function strandsEnemyKeep(p,cell){ let n=0; for(const k of S.keeps){ if(keepCells(k).includes(cell)&&keepOwner(k)!==p&&keepOwner(k)!==null)n++; if(keepCells(k).includes(cell)&&keepOwner(k)===null&&keepCells(k).some(i=>S.cells[i]&&S.cells[i].owner!==p))n++; } return n; }
function botScoreMove(p,prof,cid,cell){
  let sc=power0(p,cid,cell)*0.6 + S.R()*prof.noise + (isRoadPip(cid)?CARDS[cid].num:0);
  const tmp={cid,owner:p,proven:false,placed:S.round,caps:0,fed:false}; const old=S.cells[cell]; S.cells[cell]=tmp;
  sc+=keepsHeld(p).length*prof.keepLove*2;
  sc+=clusterSize(p)*prof.wallLove;
  for(const j of neigh(cell)){ const d=S.cells[j]; if(d&&d.owner!==p&&!d.proven&&power(cell)>power(j))sc+=prof.capLove*(CARDS[d.cid].num+2); }
  const mj=CARDS[cid].major;
  if(prof.lowLove)sc-=CARDS[cid].num*prof.lowLove;
  if(mj>=0&&RUIN[mj]){ if(prof.noRuin)sc=-1e9; else { sc+=prof.ruinLove + strandsEnemyKeep(p,cell)*6; if(keepCellsAll().some(k=>keepCells(k).includes(cell)&&keepOwner(k)===p))sc-=14; } }
  S.cells[cell]=old; return sc;
}
function keepCellsAll(){ return S.keeps; }
function power0(p,cid,cell){ let pw=CARDS[cid].num; const tmpCounts=isRoadPip(cid)||(CARDS[cid].major>=0&&!!ROADBUILDER[CARDS[cid].major]);
  if(tmpCounts)for(const j of neigh(cell)){ const d=S.cells[j]; if(d&&d.owner===p&&countsForRoads(d))pw+=isRoadPip(d.cid)?2:1; }
  const mj=CARDS[cid].major, b=mj>=0?BOND[mj]:undefined; if(b!==undefined)for(const j of neigh(cell)){ const d=S.cells[j]; if(d&&d.owner===p&&CARDS[d.cid].major===b)pw+=3; } return pw; }
function botFeed(p,prof){
  let left=S.amb[p]; if(!left)return;
  if(prof.feedSkip&&S.R()<prof.feedSkip){ log("🍷 "+pname(p)+" let the ambrosia spoil, unfed."); return; }
  const settled=[...Array(CELLS).keys()].filter(i=>S.cells[i]&&S.cells[i].owner===p&&S.cells[i].proven);
  settled.sort((a,b)=>prof.feedWorst?basePower(a)-basePower(b):basePower(b)-basePower(a));
  for(const i of settled){ if(left<=0)break; if(S.cells[i].fed)continue; S.cells[i].fed=true; left--; log("🍷 "+pname(p)+" feed ambrosia to "+CARDS[S.cells[i].cid].name+" at "+cellName(i)+" — its power doubles until their next dawn."); }
  S.amb[p]=0;
}
function botTurn(){
  const p="N", prof=PROFILES[S.opp];
  if(S.shrine&&!S.leaderUsed&&S.watch>=2&&gravitas("S").total>gravitas("N").total){
    if(S.opp==="asteria"){
      let best=-1,bp=-1; for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner==="S"&&!c.proven&&power(i)>bp){bp=power(i);best=i;} }
      if(best>=0){ S.leaderUsed=true; const nm=CARDS[S.cells[best].cid].name; destroyCard(best,"a falling star"); log("☄ ASTERIA CALLS A FALLING STAR — "+nm+" is struck from the sky."); }
    } else if(S.opp==="palaemon"){
      let best=-1,bp=-1; for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner==="N"&&!c.proven&&power(i)>bp){bp=power(i);best=i;} }
      if(best>=0){ S.leaderUsed=true; const nm=CARDS[S.cells[best].cid].name; settleCard(best); log("🌊 PALAEMON RAISES THE SEA-WALL — "+nm+" settles where it stands, behind his harbor."); }
    } else if(S.opp==="aristaeus"){
      S.leaderUsed=true; let d=0; for(let k=0;k<2;k++){ const c=drawFrom("N"); if(c!==null){ S.hands.N.push(c); d++; } }
      log("🐝 ARISTAEUS CALLS THE SWARM — he draws "+d+" cards.");
    }
  }
  const gMe=gravitas("N").total, gYou=gravitas("S").total, wd=((S.round-1)%WATCHDAWNS)+1;
  const passAt=prof.passAt??3, passLead=prof.passLead??15, passBehind=prof.passBehind??0;
  if(!S.passed.N&&(S.hands.N.length===0||(S.passed.S&&gMe>=gYou)||(wd>=passAt&&(gMe-gYou>=passLead||(passBehind>0&&gYou-gMe>=passBehind))))){
    S.passed.N=true; log("🏳 "+pname(p)+" passes the "+WATCHNAMES[S.watch-1]+" Watch — the hand is banked.");
    if(S.passed.S){ S.round=S.watch*WATCHDAWNS+1; resolveWatch(); return; }
    render(); endTurn(); return;
  }
  const steps=[];
  steps.push(()=>botFeed(p,prof));
  steps.push(()=>{ /* draw if thin */
    if(!S.shrine&&S.hands[p].length<=prof.drawAt&&S.mana[p]>=COST.draw&&S.deck.length){ S.mana[p]-=COST.draw; const d=S.deck.pop(); S.hands[p].push(d); log("◀ "+pname(p)+" pay 3 mana to draw "+cn(d)+"."); } });
  const doOneSummon=(paidSecond,paidBreach)=>{
    let best=null,bs=-1e9;
    for(const cid of [...new Set(S.hands[p])]){ for(const cell of legalCells(p,cid,paidBreach)){ const sc=botScoreMove(p,prof,cid,cell); if(sc>bs){bs=sc;best={cid,cell};} } }
    if(best&&bs>1){ doSummon(p,best.cid,best.cell,paidSecond,paidBreach); return true; } return false;
  };
  steps.push(()=>{ doOneSummon(false,false); });
  steps.push(()=>{ /* instant settle the best unsettled, by profile */
    if(S.mana[p]>=COST.settle&&S.R()<prof.settle+(prof.settlePad??0.15)){ const un=[...Array(CELLS).keys()].filter(i=>S.cells[i]&&S.cells[i].owner===p&&!S.cells[i].proven&&!(CARDS[S.cells[i].cid].major>=0&&RUIN[CARDS[S.cells[i].cid].major])); if(un.length){ un.sort((a,b)=>CARDS[S.cells[b].cid].num-CARDS[S.cells[a].cid].num); const nm=CARDS[S.cells[un[0]].cid].name; S.mana[p]-=COST.settle; settleCard(un[0]); log("◀ "+pname(p)+" pay 4 mana to settle "+nm+" at once."); } } });
  steps.push(()=>{ if(S.mana[p]>=COST.second&&S.hands[p].length){ S.mana[p]-=COST.second; doOneSummon(true,false); } });
  steps.push(()=>{ if(S.R()<prof.sortie){ for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(c&&c.owner===p&&c.proven){ let n=maxSorties(c.cid); while(n-->0){ if(!doSortie(p,i))break; log("◀ "+pname(p)+" sortie from "+cellName(i)+"."); } } } } });
  let k=0; const tick=()=>{ if(S.over)return; if(k<steps.length){ steps[k++](); render(); setTimeout(tick,420); } else { render(); endTurn(); } };
  setTimeout(tick,420);
}
function beginHumanOrBot(){ render(); }

/* ===== render & input ===== */
const $=id=>document.getElementById(id);
function strandsNote(p,cell){
  const parts=[];
  for(const k of S.keeps){ if(!keepCells(k).includes(cell))continue; const o=keepOwner(k); if(o===p)parts.push("strands YOUR "+(k.great?"Great Keep":"keep")); else if(o)parts.push("strands the enemy "+(k.great?"Great Keep":"keep")); else if(keepCells(k).some(i=>S.cells[i]))parts.push("wounds a contested "+(k.great?"Great Keep":"keep")); }
  return parts;
}
function render(){ updateCoach();
  if(!S)return;
  $("omen").innerHTML=S.over?"<b>THE COUNT IS CAST</b>":("<b>"+WATCHNAMES[S.watch-1]+" WATCH · ROUND "+(((S.round-1)%WATCHDAWNS)+1)+" OF "+WATCHDAWNS+"</b> · Watches: You "+S.watches.S+" — "+S.watches.N+" "+pname("N")+" · "+(S.omenShown==="veiled"?"🌙 The omen is veiled.":(OMEN_TEXT[S.omenName]||""))+" · "+(S.passed.S?"You have passed this Watch":S.passed.N?pname("N")+" has passed this Watch":(S.turn==="S"?"Your turn":"Enemy turn")));
  const fcS=forecast("S"), fcN=forecast("N"), gS=gravitas("S"), gN=gravitas("N");
  $("courtS").innerHTML="<b>YOUR COURT</b> · ⚡ mana "+S.mana.S+" · 🍷 ambrosia "+S.amb.S+" · gravitas <b>"+gS.total+"</b><br><span class='fc'>Next dawn: +"+fcS.net+" mana ("+fcS.settled+" settled + "+fcS.pairs+" roads"+(fcS.gross>MANACAP?", capped at 10":"")+") · +"+fcS.amb+" ambrosia</span>";
  $("courtN").innerHTML="<b>"+pname("N").toUpperCase()+"</b> · ⚡ mana "+S.mana.N+" · 🍷 ambrosia "+S.amb.N+" · gravitas <b>"+gN.total+"</b><br><span class='fc'>Next dawn: +"+fcN.net+" mana ("+fcN.settled+" settled + "+fcN.pairs+" roads"+(fcN.gross>MANACAP?", capped at 10":"")+") · +"+fcN.amb+" ambrosia</span>";
  const B=$("board"); B.innerHTML="";
  const legalNow=(S.turn==="S"&&!S.over&&S.selHand>=0&&S.summoned<(S.secondPaid?2:1))?legalCells("S",S.hands.S[S.selHand],S.breachMode):[];
  for(let i=0;i<CELLS;i++){
    const d=document.createElement("div"); d.className="cell";
    if(S.ruined[i]){ d.className+=" ruin"; d.textContent="RUIN"; B.appendChild(d); continue; }
    const ks=S.keeps.filter(k=>keepCells(k).includes(i));
    if(ks.length){ const o=keepOwner(ks[0]); if(o)d.className+=" k"+o; }
    const c=S.cells[i];
    if(c){ const cd=document.createElement("div"); cd.className="card"+(c.proven?"":" un")+(c.fed?" fed":"");
      cd.innerHTML="<img src='"+CARDS[c.cid].img+"' alt='' onerror=\"this.style.display='none'\"><span class='own'>"+(c.owner==="S"?"🟡":"🔴")+"</span><div class='nm'><b>"+CARDS[c.cid].num+" · "+CARDS[c.cid].name+"</b> ⚔"+power(i)+(c.proven?" · settled":" · arriving")+(c.fed?" · FED ×2":"")+(c.horned?" · HORN +3":"")+"</div>";
      d.appendChild(cd); }
    if(legalNow.includes(i))d.className+=" legal";
    if(S.mode==="sortie"&&S.sortieFrom>=0&&S.turn==="S"){ const t=S.cells[i]; if(t&&t.owner==="N"&&neigh(S.sortieFrom).includes(i)&&power(S.sortieFrom)>power(i))d.className+=" pick"; }
    if(S.mode==="settle"&&S.turn==="S"){ const t=S.cells[i]; if(t&&t.owner==="S"&&!t.proven)d.className+=" pick"; }
    if(S.mode==="feed"&&S.turn==="S"){ const t=S.cells[i]; if(t&&t.owner==="S"&&t.proven&&!t.fed)d.className+=" pick"; }
    d.onclick=()=>cellClick(i); B.appendChild(d);
  }
  let rsvg="";
  for(let i=0;i<CELLS;i++){ const c=S.cells[i]; if(!c||c==="RUIN")continue; const x=i%W, y=(i/W)|0;
    for(const j of [x<W-1?i+1:-1, y<W-1?i+W:-1]){ if(j<0)continue; const d=S.cells[j]; if(!d||d==="RUIN"||d.owner!==c.owner)continue;
      const act=countsForRoads(c)&&countsForRoads(d), strong=isRoadPip(c.cid)||isRoadPip(d.cid);
      rsvg+="<line class='rl "+c.owner+(strong?" strong":"")+(act?"":" idle")+"' x1='"+(x+.5)+"' y1='"+(y+.5)+"' x2='"+((j%W)+.5)+"' y2='"+(((j/W)|0)+.5)+"'/>"; } }
  const rEl=document.createElementNS("http://www.w3.org/2000/svg","svg"); rEl.setAttribute("class","roads"); rEl.setAttribute("viewBox","0 0 "+W+" "+W); rEl.innerHTML=rsvg; B.appendChild(rEl);
  for(const k of S.keeps){ const m=document.createElement("div"); const o=keepOwner(k);
    m.className="node"+(k.great?" great":"")+(o?" o"+o:"");
    m.innerHTML="<svg viewBox='0 0 48 48'><rect class='stone' x='5' y='18' width='9' height='24'/><rect class='stone' x='34' y='18' width='9' height='24'/><rect class='stone' x='14' y='25' width='20' height='17'/><rect class='stone2' x='4' y='13' width='11' height='5'/><rect class='stone2' x='33' y='13' width='11' height='5'/><rect class='stone2' x='13' y='20' width='22' height='5'/><rect class='dark' x='20' y='32' width='8' height='10' rx='4'/><rect class='window' x='8' y='24' width='3' height='5'/><rect class='window' x='37' y='24' width='3' height='5'/>"+(k.great?"<line class='pole' x1='24' y1='20' x2='24' y2='5'/><path class='banner' d='M24 5 L37 8.5 L24 12 Z'/>":"")+"</svg>";
    m.style.left=(((k.a%4)+1)*20)+"%"; m.style.top=(((((k.a/4)|0)+1)*20))+"%"; B.appendChild(m); }
  const H=$("hand"); H.innerHTML="";
  S.hands.S.forEach((r,idx)=>{ const d=document.createElement("div"); d.className="hcard"+(S.selHand===idx?" sel":"")+((CARDS[r].major>=0&&RUIN[CARDS[r].major])?" ruincard":"");
    d.innerHTML="<img src='"+CARDS[r].img+"' alt='' onerror=\"this.style.display='none'\"><div class='nm'><b>"+CARDS[r].num+" · "+CARDS[r].name+"</b><br><span class='fx'>"+cardFX(r)+"</span></div>";
    d.onclick=()=>{ if(S.turn!=="S"||S.over)return; S.selHand=S.selHand===idx?-1:idx; S.mode=null; render(); }; H.appendChild(d); });
  const myTurn=S.turn==="S"&&!S.over&&!S.passed.S;
  $("bFeed").disabled=!(myTurn&&S.amb.S>0); $("bFeed").className=S.mode==="feed"?"on":"";
  $("bFeed").textContent="Feed ambrosia · "+S.amb.S+" left";
  $("bDraw").disabled=!(myTurn&&!S.shrine&&S.mana.S>=COST.draw&&S.deck.length);
  $("bSettle").disabled=!(myTurn&&S.mana.S>=COST.settle&&S.cells.some(c=>c&&c.owner==="S"&&!c.proven)); $("bSettle").className=S.mode==="settle"?"on":"";
  $("bSecond").disabled=!(myTurn&&S.summoned===1&&!S.secondPaid&&S.mana.S>=COST.second); $("bSecond").className=S.secondPaid?"on":"";
  $("bBreach").disabled=!(myTurn&&S.mana.S>=COST.breach); $("bBreach").className=S.breachMode?"on":"";
  $("bSortie").disabled=!(myTurn&&S.cells.some((c,i)=>c&&c.owner==="S"&&sortiesLeft(i)>0)); $("bSortie").className=S.mode==="sortie"?"on":"";
  $("bEnd").disabled=!myTurn;
  $("bPass").disabled=!(myTurn&&!S.passed.S);
  let hint="";
  if(S.over)hint="The count is cast. Start a new game to play again.";
  else if(S.turn!=="S")hint=pname("N")+" is moving…";
  else if(S.mode==="feed")hint="Tap one of your settled cards to feed it ambrosia — its total power doubles until your next dawn.";
  else if(S.mode==="settle")hint="Tap one of your arriving cards to settle it now.";
  else if(S.mode==="sortie")hint=S.sortieFrom>=0?"Tap an adjacent enemy your card overpowers.":"Tap one of your settled cards to strike from.";
  else if(S.selHand>=0){ const r=S.hands.S[S.selHand]; hint="Tap a gold-outlined square to summon "+CARDS[r].name+"."; if(CARDS[r].major>=0&&RUIN[CARDS[r].major]){ const all=new Set(); for(const cell of legalCells("S",r,S.breachMode))strandsNote("S",cell).forEach(x=>all.add(x)); hint+=" ⚠ On settling it RUINS its square and costs your next dawn's mana."+(all.size?" On this board it "+[...all].join("; ")+".":""); } }
  else hint=S.summoned===0?"Choose a card, then a square. Your home row is the bottom (row 1).":"Summon spent — settle, sortie, draw, or end your turn.";
  $("hint").textContent=hint;
  $("log").innerHTML=S.log.slice(-40).join("<br>"); $("log").scrollTop=$("log").scrollHeight;
}
function cellClick(i){
  if(!S||S.over||S.turn!=="S")return;
  if(S.mode==="feed"){ const c=S.cells[i]; if(c&&c.owner==="S"&&c.proven&&!c.fed&&S.amb.S>0){ c.fed=true; S.amb.S--; log("🍷 You feed ambrosia to "+CARDS[c.cid].name+" at "+cellName(i)+" — power "+power(i)+" until your next dawn."); if(S.amb.S<=0)S.mode=null; render(); } return; }
  if(S.mode==="settle"){ const c=S.cells[i]; if(c&&c.owner==="S"&&!c.proven&&S.mana.S>=COST.settle){ S.mana.S-=COST.settle; log("▶ You pay 4 mana to settle "+CARDS[c.cid].name+" at once."); settleCard(i); S.mode=null; render(); } return; }
  if(S.mode==="sortie"){ if(S.sortieFrom<0){ const c=S.cells[i]; if(c&&c.owner==="S"&&c.proven&&sortiesLeft(i)>0){ S.sortieFrom=i; render(); } return; }
    const from=S.sortieFrom, t=S.cells[i];
    if(t&&t.owner==="N"&&neigh(from).includes(i)&&power(from)>power(i)){ doSortie("S",from); if(sortiesLeft(from)<=0){ S.mode=null; S.sortieFrom=-1; } }
    else { S.mode=null; S.sortieFrom=-1; }
    render(); return; }
  if(S.selHand>=0&&S.summoned<(S.secondPaid?2:1)){ const r=S.hands.S[S.selHand]; const paidBreach=S.breachMode;
    if(paidBreach&&S.mana.S<COST.breach){ S.breachMode=false; render(); return; }
    if(paidBreach)S.mana.S-=COST.breach;
    if(doSummon("S",r,i,S.summoned===1,paidBreach)){ S.summoned++; if(paidBreach)S.breachMode=false; S.selHand=-1; if(boardFull())return endGame(); }
    else if(paidBreach)S.mana.S+=COST.breach;
    render(); }
}
$("bFeed").onclick=()=>{ S.mode=S.mode==="feed"?null:"feed"; render(); };
$("bDraw").onclick=()=>{ if(!S.shrine&&S.mana.S>=COST.draw&&S.deck.length){ S.mana.S-=COST.draw; const d=S.deck.pop(); S.hands.S.push(d); log("▶ You pay 3 mana to draw "+cn(d)+"."); render(); } };
$("bSettle").onclick=()=>{ S.mode=S.mode==="settle"?null:"settle"; render(); };
$("bSecond").onclick=()=>{ if(S.summoned===1&&!S.secondPaid&&S.mana.S>=COST.second){ S.mana.S-=COST.second; S.secondPaid=true; log("▶ You pay 5 mana for a second summon."); render(); } };
$("bBreach").onclick=()=>{ S.breachMode=!S.breachMode; render(); };
$("bSortie").onclick=()=>{ S.mode=S.mode==="sortie"?null:"sortie"; S.sortieFrom=-1; render(); };
$("bEnd").onclick=()=>{ S.mode=null; S.selHand=-1; endTurn(); render(); };
$("bPass").onclick=()=>{ passWatch("S"); };
$("newgame").onclick=()=>{ document.getElementById("panel").style.display="none"; showView("battle"); newGame(); render(); };
$("mapbtn").onclick=()=>showView("map");
$("deckbtn").onclick=()=>showView("deck");
$("recbtn").onclick=()=>{
  if(!S){ return; }
  const strip=t=>t.replace(/<[^>]*>/g,"");
  const gS=gravitas("S"), gN=gravitas("N");
  const nodes=S.keeps.map(k=>{ const tl=anchorIdx(k.a); return (k.great?"Great Keep":"Keep")+" at "+cellName(tl)+"/"+cellName(tl+1)+"/"+cellName(tl+W)+"/"+cellName(tl+W+1); }).join("; ");
  let rec="THE OMEN KEEP v3 — PLAYTEST RECORD\n"+new Date().toLocaleString()+" · Opponent: "+pname("N")+" · "+WATCHNAMES[S.watch-1]+" Watch, round "+S.round+" · Watches You "+S.watches.S+" — "+S.watches.N+" "+pname("N")+(S.over?" (finished)":" (in progress)")+"\nNodes dealt ("+S.keeps.length+"): "+nodes+"\n";
  rec+="Count now — You "+gS.total+" (cards "+gS.cards+", banner "+gS.banner+", keeps "+gS.keeps+", wall "+gS.wall+", mana "+gS.manaBonus+") · "+pname("N")+" "+gN.total+" (cards "+gN.cards+", banner "+gN.banner+", keeps "+gN.keeps+", wall "+gN.wall+", mana "+gN.manaBonus+")\n";
  if(S.events.length)rec+="Ground remembers: "+S.events.join(" ")+"\n";
  rec+="— THE RUN —\n"+S.log.map(strip).join("\n")+"\n";
  const done=()=>{ $("hint").textContent="Record copied — paste it to Clio and she will file it and read the Keep."; };
  if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(rec).then(done).catch(()=>{ $("panel").style.display="block"; $("panel").innerHTML="<h2>THE RECORD</h2><p style='white-space:pre-wrap'>"+rec.replace(/</g,"&lt;")+"</p>"; }); }
  else { $("panel").style.display="block"; $("panel").innerHTML="<h2>THE RECORD</h2><p style='white-space:pre-wrap'>"+rec.replace(/</g,"&lt;")+"</p>"; }
};
$("lawbtn").onclick=()=>{ const P=$("panel"); if(P.style.display==="block"){ P.style.display="none"; return; } P.style.display="block";
  P.innerHTML="<h2>THE LAW OF THE KEEP — in one breath each</h2>"+
  "<p><b>The field.</b> A 5×5 board. Keeps are dealt fresh each game — 1 to 9 of them, most often 3 or 4; one is the Great Keep.</p>"+
  "<p><b>The blood.</b> All 78 cards, one deck between the two courts, one of each — the Hermit cannot meet himself. Majors carry the one-line powers; pips 5–10 are plain numbers; the courts await their lines. Earned cards swap in by number — a special card takes a minor's slot and number, so the count stays honest and only the gift changes. The fallen wait in the Graveyard; captured twice, a card is destroyed.</p>"+
  "<p><b>The summon.</b> One summon a turn, to your home row or beside your own. A second summon costs 5 mana, a breach to any empty square 8, settling at once 4, a draw 3.</p>"+
  "<p><b>The settling.</b> A card that survives to your next dawn settles and doubles its weight. Settled cards cannot be captured — only struck down by a stronger settled neighbour's sortie, or reaped by an omen.</p>"+
  "<p><b>The keep.</b> Each keep is a node on a point of the lattice, where four squares meet. Fortify it Go-style: hold all four squares around its point, or stand a settled Tower on one of them with the wall unruined and not wholly the enemy's. A ruined square strands every keep whose wall it breaks, forever.</p>"+
  "<p><b>Mana.</b> At dawn each settled card gives 1 mana, plus 1 per 2 roads; never more than 10. Roads count between settled cards — except living roads (pips 1–4: worth double, live on arrival, and they pay their number in mana on summon) and the road builders, the Chariot and the Hermit, whose roads are live the moment they arrive.</p>"+
  "<p><b>Ambrosia.</b> Each keep you hold gives 1 ambrosia at dawn (the Great Keep 2). Feed it to your settled cards — one each — doubling that card's total power until your next dawn. Unspent ambrosia spoils.</p>"+
  "<p><b>The sortie.</b> Once a turn, each settled card may strike an adjacent enemy it overpowers. Knights ride further — twice a turn, and the Knight of Swords three times.</p>"+
  "<p><b>Ruin.</b> Death and the Devil ruin their square on settling and are consumed. Ruining costs the ruiner their next dawn's mana. The Fool goes anywhere, free, and cures nothing.</p>"+
  "<p><b>The omen.</b> One omen falls on both courts each round. The Moon veils the next.</p>"+
  "<p><b>The courts.</b> Knights ride — two sorties a turn, the Knight of Swords three. Pages spy: on summon, draw a card. Queens tend the fallen: on summon, the most recently fallen card returns to your hand. Kings sound the horn: on summon, settled friends in his row gain +3 until next dawn.</p>"+
  "<p><b>The shrine circuit.</b> A god's ground is fixed and known before the first card. The path climbs: Mategwas teaches, Palaemon's harbor knots three keeps around his standing Tower, Aristaeus's orchard rows run top and bottom — and above them stands Asteria, the first boss: deeper deck, settled Star, falling star. Each god holds one passive and one once-per-match power. Beat a god and the named prize joins your collection for good: it stands in your shrine deck at every shrine after. Win below, arm yourself, then take the boss.</p>"+
  "<p><b>The Watches.</b> A match is three Watches — Dawn, Noon, Dusk — four rounds each. Higher gravitas takes the Watch; first to two Watches holds the Keep. You may pass a Watch at your turn: your hand is banked for the next, and banking is a skill. Between Watches the board persists — settled keepers standing on keeps you hold stay standing, and every ruin remains — but all other cards clear to the Graveyard, ambrosia spoils, and mana is made new at 6.</p>"+
  "<p><b>The count.</b> Gravitas: each card counts its number, settled double; the Banner (highest settled number) counts again; 5 per keep; the Long Wall 8; leftover mana 3-to-1. Ties give nothing. If the Watches tie, the final count decides.</p>"; };
newGame(); render(); showView("map");
