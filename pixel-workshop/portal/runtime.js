/* Ealdforn Studios Portal Runtime v1 — deterministic reel scenes for any LLM.
   Usage: <script src="https://kairos-coder.github.io/gaia/pixel-workshop/portal/runtime.js"></script>
   <canvas id="stage" width="720" height="1280"></canvas>
   <script>Ealdforn.mount(document.getElementById('stage'), SCENE_JSON)</script>
   SCENE_JSON format: see spec.json / schema.json / example-scene.json in this folder.
   Render contract: window.__scene = {duration, beats, ready:Promise, setTime(t), play(), pause()}
   setTime(t) is a pure function of t once ready resolves: same t, same frame. */
(function(){
"use strict";
var BASE="https://kairos-coder.github.io/gaia/pixel-workshop/portal/";
var cache={};
function rng(seed){var s=seed>>>0||1;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function lerp(a,b,k){return a+(b-a)*k;}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function ease(k){return k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;}
function loadSprite(key,base){
  if(cache[key])return cache[key];
  cache[key]=fetch((base||BASE)+"sprites/"+key+".json").then(function(r){
    if(!r.ok)throw new Error("sprite not found: "+key);return r.json();
  }).then(function(m){
    return new Promise(function(res,rej){
      var img=new Image();img.onload=function(){m.img=img;res(m);};img.onerror=rej;img.src=m.sheet_data_uri;
    });
  });
  return cache[key];
}
function frameAt(meta,t,fps){
  var n=meta.frames||8;
  if(meta.sequence&&meta.sequence.length){
    var total=0,i;for(i=0;i<meta.sequence.length;i++)total+=meta.sequence[i].hold||0.5;
    var tt=((t%total)+total)%total;
    for(i=0;i<meta.sequence.length;i++){var h=meta.sequence[i].hold||0.5;if(tt<h)return meta.sequence[i].frame%n;tt-=h;}
    return meta.sequence[0].frame%n;
  }
  if(meta.order&&meta.order.length)return meta.order[Math.floor(t*(fps||meta.fps||8))%meta.order.length]%n;
  return Math.floor(t*(fps||meta.fps||8))%n;
}
function backdrop(ctx,W,H,name,t,camX){
  var g=ctx.createLinearGradient(0,0,0,H);
  var pal={snowfield:["#0b1026","#1b2a4a","#dfe9f5"],olympus:["#10142e","#3a2b4f","#e8dcc0"],
    vineyard:["#140f24","#2c1e3a","#cbb8d8"],farmhouse:["#0d1526","#24344f","#e3e9f2"],
    "forest-trail":["#08130f","#17301f","#d8e6d0"],start:["#0b1026","#1b2a4a","#dfe9f5"],
    finish:["#0b1026","#1b2a4a","#dfe9f5"],"moon-branch":["#070b1d","#16223f","#dfe9f5"]}[name]||["#0b1026","#1b2a4a","#dfe9f5"];
  g.addColorStop(0,pal[0]);g.addColorStop(.62,pal[1]);g.addColorStop(.63,pal[2]);g.addColorStop(1,pal[2]);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  var r=rng(42),i,x,y;
  ctx.fillStyle="rgba(255,255,255,.85)";
  for(i=0;i<90;i++){x=(r()*W-camX*.1%W+W)%W;y=r()*H*.5;ctx.globalAlpha=.3+r()*.7;ctx.fillRect(x,y,2,2);}
  ctx.globalAlpha=1;
  // moon + glow
  var mx=W*.78-camX*.15,my=H*.16;
  var mg=ctx.createRadialGradient(mx,my,10,mx,my,150);
  mg.addColorStop(0,"rgba(255,246,214,.95)");mg.addColorStop(.25,"rgba(255,246,214,.35)");mg.addColorStop(1,"rgba(255,246,214,0)");
  ctx.fillStyle=mg;ctx.fillRect(mx-150,my-150,300,300);
  ctx.fillStyle="#f7efcf";ctx.beginPath();ctx.arc(mx,my,44,0,7);ctx.fill();
  // parallax pines (greener layered, snow caps)
  for(var layer=0;layer<3;layer++){
    var baseY=H*(.60+layer*.035),hgt=150+layer*70,off=camX*(.2+layer*.25);
    ctx.fillStyle=["#14301f","#1a4229","#225433"][layer];
    for(i=-1;i<9;i++){
      x=((i*130-off)%(W+260)+(W+260))%(W+260)-130;
      var hh=hgt*(0.8+((i*37+layer*13)%10)/25);
      for(var b=0;b<4;b++){var wdt=(70-b*13)*(1+layer*.2),yy=baseY-hh+b*hh/4;
        ctx.beginPath();ctx.moveTo(x-wdt/2,yy+hh/4);ctx.lineTo(x,yy);ctx.lineTo(x+wdt/2,yy+hh/4);ctx.fill();}
      ctx.fillStyle="rgba(255,255,255,.75)";ctx.beginPath();ctx.moveTo(x-9,baseY-hh+16);ctx.lineTo(x,baseY-hh);ctx.lineTo(x+9,baseY-hh+16);ctx.fill();
      ctx.fillStyle=["#14301f","#1a4229","#225433"][layer];
      ctx.fillRect(x-4,baseY-6,8,16);
    }
  }
  if(name==="vineyard"){ctx.strokeStyle="#3a2a1c";ctx.lineWidth=5;
    for(i=0;i<4;i++){var vy=H*.68+i*70;ctx.beginPath();ctx.moveTo(0,vy);ctx.lineTo(W,vy-30);ctx.stroke();
      ctx.fillStyle="#5b2a6e";for(var j=0;j<12;j++){ctx.beginPath();ctx.arc(40+j*60,vy-8-((j*29)%18),7,0,7);ctx.fill();}}}
  if(name==="farmhouse"){ctx.fillStyle="#4a3423";ctx.fillRect(W*.58,H*.44,210,150);
    ctx.fillStyle="#2c1d12";ctx.beginPath();ctx.moveTo(W*.55,H*.44);ctx.lineTo(W*.72,H*.35);ctx.lineTo(W*.90,H*.44);ctx.fill();
    ctx.fillStyle="#ffd98a";ctx.fillRect(W*.66,H*.50,36,44);ctx.fillRect(W*.78,H*.50,36,44);}
  if(name==="olympus"){ctx.fillStyle="rgba(232,220,192,.9)";
    for(i=0;i<5;i++){var cx=70+i*150;ctx.fillRect(cx,H*.40,26,H*.23);ctx.fillRect(cx-8,H*.38,42,14);ctx.fillRect(cx-8,H*.62,42,12);}}
  if(name==="moon-branch"){ctx.strokeStyle="#241a12";ctx.lineCap="round";
    ctx.lineWidth=34;ctx.beginPath();ctx.moveTo(W*.16,H);ctx.quadraticCurveTo(W*.20,H*.62,W*.30,H*.42);ctx.stroke();
    ctx.lineWidth=15;ctx.beginPath();ctx.moveTo(W*.28,H*.46);ctx.quadraticCurveTo(W*.52,H*.40,W*.78,H*.43);ctx.stroke();
    ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(W*.55,H*.42);ctx.quadraticCurveTo(W*.66,H*.32,W*.80,H*.30);ctx.stroke();}
  if(name==="start"||name==="finish"){ctx.fillStyle="#3a2a1c";ctx.fillRect(60,H*.34,14,H*.34);ctx.fillRect(W-74,H*.34,14,H*.34);
    ctx.fillStyle="#f2e7c9";ctx.fillRect(60,H*.34,W-120,44);
    ctx.fillStyle="#1b2a4a";ctx.font="bold 30px Georgia,serif";ctx.textAlign="center";
    ctx.fillText(name.toUpperCase(),W/2,H*.34+32);}
}
function snow(ctx,W,H,t){
  var r=rng(7);
  for(var i=0;i<110;i++){
    var sx=r()*W,sy=r()*H,sp=22+r()*46,rad=1.2+r()*2.6,sw=Math.sin(t*.9+i)*14;
    var y=(sy+t*sp)%H,x=(sx+sw+W)%W;
    ctx.fillStyle="rgba(255,255,255,"+(0.35+r()*0.55)+")";
    ctx.beginPath();ctx.ellipse(x,y,rad,rad*.82,0,0,7);ctx.fill();
  }
}
function actorState(a,t){
  var ks=a.keyframes.slice().sort(function(p,q){return p.t-q.t;});
  if(t<=ks[0].t)return ks[0];
  if(t>=ks[ks.length-1].t)return ks[ks.length-1];
  for(var i=0;i<ks.length-1;i++){
    if(t>=ks[i].t&&t<=ks[i+1].t){
      var k=ease((t-ks[i].t)/Math.max(.0001,ks[i+1].t-ks[i].t));
      var o={};for(var f in ks[i])o[f]=ks[i][f];
      ["x","y","scale"].forEach(function(f){
        if(ks[i][f]!=null&&ks[i+1][f]!=null)o[f]=lerp(ks[i][f],ks[i+1][f],k);});
      if(ks[i+1].sprite&&t>=ks[i+1].t-0.001)o.sprite=ks[i+1].sprite;
      return o;
    }
  }
  return ks[ks.length-1];
}
function mount(canvas,scene,opts){
  opts=opts||{};var base=opts.base||BASE;
  var ctx=canvas.getContext("2d"),W=canvas.width,H=canvas.height;
  var keys={};scene.actors.forEach(function(a){a.keyframes.forEach(function(k){if(k.sprite)keys[k.sprite]=1;});});
  var sprites={};
  var ready=Promise.all(Object.keys(keys).map(function(k){
    return loadSprite(k,base).then(function(m){sprites[k]=m;});
  }));
  function draw(t){
    t=clamp(t,0,scene.duration);
    var sc=scene.scenes[scene.scenes.length-1];
    for(var i=0;i<scene.scenes.length;i++)if(t>=scene.scenes[i].start&&t<scene.scenes[i].end)sc=scene.scenes[i];
    var camX=(sc.camera&&sc.camera.x)||0;
    if(sc.camera&&sc.camera.x2!=null)camX=lerp(camX,sc.camera.x2,ease(clamp((t-sc.start)/(sc.end-sc.start),0,1)));
    backdrop(ctx,W,H,sc.backdrop,t,camX);
    var order=scene.actors.map(function(a){return{a:a,s:actorState(a,t)};})
      .sort(function(p,q){return (p.s.y||0)-(q.s.y||0);});
    order.forEach(function(o){
      var s=o.s,meta=sprites[s.sprite||o.a.sprite];if(!meta)return;
      var scale=s.scale||o.a.scale||3;
      var dw=meta.frame_w*scale,dh=meta.frame_h*scale;
      var anchorX=(meta.anchor?meta.anchor[0]:meta.frame_w/2)*scale;
      var anchorY=(meta.baseline!=null?meta.baseline:(meta.anchor?meta.anchor[1]:meta.frame_h))*scale;
      var fr=frameAt(meta,t-(s.since||0),s.fps||o.a.fps);
      ctx.save();
      ctx.fillStyle="rgba(10,16,32,.28)";
      ctx.beginPath();ctx.ellipse(s.x,s.y+6,dw*.32,10,0,0,7);ctx.fill();
      if(s.flip||o.a.flip){ctx.translate(s.x,0);ctx.scale(-1,1);ctx.translate(-s.x,0);}
      ctx.imageSmoothingEnabled=false;
      var cols=meta.cols||4;ctx.drawImage(meta.img,(fr%cols)*meta.frame_w,Math.floor(fr/cols)*meta.frame_h,meta.frame_w,meta.frame_h,
        s.x-anchorX,s.y-anchorY,dw,dh);
      ctx.restore();
    });
    snow(ctx,W,H,t);
    var beat=null;scene.beats.forEach(function(b){if(t>=b.start&&t<b.end)beat=b;});
    if(beat&&beat.caption){
      ctx.font="600 34px Georgia,serif";ctx.textAlign="center";
      var tw=ctx.measureText(beat.caption).width+56;
      ctx.fillStyle="rgba(8,12,26,.72)";
      ctx.beginPath();ctx.roundRect((W-tw)/2,120,tw,58,29);ctx.fill();
      ctx.fillStyle="#f7efcf";ctx.fillText(beat.caption,W/2,158);
    }
    // vignette
    var vg=ctx.createRadialGradient(W/2,H/2,H*.32,W/2,H/2,H*.75);
    vg.addColorStop(0,"rgba(0,0,0,0)");vg.addColorStop(1,"rgba(0,0,0,.38)");
    ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
  }
  var playing=false,startStamp=0,startT=0,raf=0;
  var api={duration:scene.duration,beats:scene.beats,ready:ready,
    setTime:function(t){return ready.then(function(){draw(t);});},
    play:function(){playing=true;startStamp=performance.now();
      var step=function(now){if(!playing)return;
        var t=startT+(now-startStamp)/1000;
        if(t>=scene.duration){draw(scene.duration);playing=false;return;}
        draw(t);raf=requestAnimationFrame(step);};
      ready.then(function(){raf=requestAnimationFrame(step);});},
    pause:function(){playing=false;cancelAnimationFrame(raf);}};
  window.__scene=api;
  ready.then(function(){
    var q=new URLSearchParams(location.search);
    if(q.has("still"))draw(parseFloat(q.get("still"))||0);
    else if(q.has("t"))draw(parseFloat(q.get("t"))||0);
    else api.play();
  });
  return api;
}
window.Ealdforn={mount:mount,loadSprite:loadSprite,version:"1.0.0",base:BASE};
})();
