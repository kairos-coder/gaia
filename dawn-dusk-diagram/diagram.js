"use strict";
/* REUSABLE CONFIG — swap per day: date, place, sunrise/sunset, body lon/az/alt */
const CONFIG={date:"Wed Dec 16, 2026",place:"Bucksport, Maine",lat:44.57,lon:-68.77,
 sunrise:"7:05 AM EST",sunset:"3:55 PM EST",sunAzDawn:123,sunAzDusk:237,card:"XVII The Star · Persephone",
 bodies:[["SUN","Helios / Apollo",264.5,"24° Sagittarius",123,0,237,0,"#ffbe3c","Rises SE · sets SW · near Galactic Center"],
 ["MERCURY","Hermes",255.5,"15° Sagittarius",118,-4,232,-8,"#e8e8d8","Low in dawn glow, before the Sun"],
 ["VENUS","Aphrodite",219.1,"9° Scorpio",112,8,225,-14,"#fff0c8","Morning star in the southeast"],
 ["EARTH + MOON","Gaia + Selene",346,"Moon 16° Pisces · 43%",95,-18,265,18,"#b4d2ff","Moon waxing · rises late morning"],
 ["MARS","Ares",156.9,"7° Virgo",225,28,135,-20,"#ff6e46","Southwest at dawn, setting west"],
 ["JUPITER","Zeus",147,"27° Leo · retrograde",245,22,115,-24,"#ffdc96","Western sky at dawn"],
 ["SATURN","Kronos",8,"8° Aries",285,-12,75,30,"#e6d2a0","Evening body · below dawn horizon"],
 ["URANUS","Ouranos",62.8,"3° Gemini · retrograde",305,10,55,42,"#96e6dc","Northwest, setting around dawn"],
 ["NEPTUNE","Poseidon",1.6,"1° Aries",278,-16,82,26,"#78aaff","With Saturn in Aries"],
 ["PLUTO","Hades · power at the gate",303.9,"4° Aquarius",95,-24,265,20,"#c8aaff","Below eastern horizon at dawn"]]};
const SIGNS=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const GLYPH=["♈","♉","♊","♋","♌","♍","♎","♏","♐","♑","♒","♓"];
const STARS={Aries:[["Hamal",2.12,23.5,2]],Taurus:[["Aldebaran",4.6,16.5,.9],["Elnath",5.44,28.6,1.7]],Gemini:[["Castor",7.58,31.9,1.6],["Pollux",7.76,28,1.1],["Alhena",6.63,16.4,1.9]],Cancer:[["Acubens",8.97,11.9,4.3]],Leo:[["Regulus",10.14,11.9,1.4],["Denebola",11.82,14.6,2.1],["Algieba",10.33,19.8,2.1]],Virgo:[["Spica",13.42,-11.2,1],["Porrima",12.69,-1.4,2.7]],Libra:[["Zubeneschamali",15.28,-9.4,2.6],["Zubenelgenubi",14.85,-16,2.8]],Scorpio:[["Antares",16.49,-26.4,1.1],["Acrab",16.09,-19.8,2.6],["Dschubba",16.01,-22.6,2.3]],Sagittarius:[["Kaus Australis",18.4,-34.4,1.9],["Nunki",18.92,-26.3,2],["Ascella",19.04,-29.9,2.6],["Alnasl",18.1,-30.4,3]],Capricorn:[["Deneb Algedi",21.78,-16.1,2.9],["Dabih",20.35,-14.8,3.1]],Aquarius:[["Sadalsuud",21.53,-5.6,2.9],["Sadalmelik",22.1,-.3,3],["Skat",22.91,-15.8,3.3]],Pisces:[["Alrescha",2.03,2.8,3.8],["Alpherg",23.66,15.3,3.6]]};
const q=new URLSearchParams(location.search);
let mode=q.get("mode")==="dusk"?"dusk":"dawn";
const order=()=>mode==="dawn"?[...CONFIG.bodies].reverse():CONFIG.bodies;
let idx=0;const want=(q.get("body")||"").toLowerCase();
if(want){let i=order().findIndex(b=>b[0].toLowerCase().includes(want));if(i>=0)idx=i}
let localT=parseFloat(q.get("t")||"0")||0,playing=false,last=0;const SEG=14;
const cv=document.getElementById("c"),x=cv.getContext("2d");
function rng(s){return()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648}}
const R=rng(99),BG=Array.from({length:260},()=>[R()*720,R()*1280,R()<.85?1:2,.25+R()*.75]);
function txt(s,px,py,size,col="#fff",align="center",font="Georgia"){x.fillStyle=col;x.font=size+"px "+font;x.textAlign=align;x.fillText(s,px,py)}
function rr(a,b,w,h,r){x.beginPath();x.roundRect(a,b,w,h,r)}
function proj(lon,lat,cx,cy,Rr,az){let L=(lon-az)*Math.PI/180,la=lat*Math.PI/180,ti=62*Math.PI/180;
 let X=Math.cos(la)*Math.sin(L),Y=Math.sin(la),Z=Math.cos(la)*Math.cos(L);
 return[cx+Rr*X,cy-Rr*(Y*Math.cos(ti)-Z*Math.sin(ti)),Y*Math.sin(ti)+Z*Math.cos(ti)]}
function radecEcl(ra,dec){let e=23.44*Math.PI/180,r=ra*15*Math.PI/180,d=dec*Math.PI/180;
 let lon=Math.atan2(Math.sin(r)*Math.cos(e)+Math.tan(d)*Math.sin(e),Math.cos(r));
 let lat=Math.asin(Math.sin(d)*Math.cos(e)-Math.cos(d)*Math.sin(e)*Math.sin(r));
 return[(lon*180/Math.PI+360)%360,lat*180/Math.PI]}
function earth(cx,cy,Rr,phase){
 let g=x.createRadialGradient(cx-Rr*.4,cy-Rr*.4,4,cx,cy,Rr);g.addColorStop(0,"#3d8fd1");g.addColorStop(1,"#0d2f66");
 x.fillStyle=g;x.beginPath();x.arc(cx,cy,Rr,0,7);x.fill();x.strokeStyle="#9fd4ff";x.lineWidth=2;x.stroke();
 x.save();x.beginPath();x.arc(cx,cy,Rr,0,7);x.clip();
 for(const[lo,la,w,h]of[[-100,38,20,11],[-78,2,12,17],[-15,50,14,9],[18,2,16,19],[78,36,24,13],[118,-25,14,9],[48,56,16,8]]){
  let lon=((lo+phase+180)%360+360)%360-180;if(Math.abs(lon)>90)continue;
  let px=cx+Rr*Math.sin(lon*Math.PI/180)*Math.cos(la*Math.PI/180),py=cy-Rr*Math.sin(la*Math.PI/180)*.92;
  x.fillStyle="#4da866";x.beginPath();x.ellipse(px,py,w*Math.cos(lon*Math.PI/180)+5,h,0,0,7);x.fill()}
 x.strokeStyle="rgba(190,225,255,.45)";x.lineWidth=1;
 for(let k=0;k<12;k++){let lon=((k*30+phase+180)%360+360)%360-180;if(Math.abs(lon)>90)continue;
  let xo=Rr*Math.sin(lon*Math.PI/180),w=Math.max(2,Math.abs(Rr*Math.cos(lon*Math.PI/180)));
  x.beginPath();x.ellipse(cx+xo,cy,w,Rr,0,Math.PI/2,Math.PI*1.5);x.stroke()}
 x.restore();
 let ax=23.44*Math.PI/180,dx=Math.sin(ax)*(Rr+16),dy=Math.cos(ax)*(Rr+16);
 x.strokeStyle="#ffe6a0";x.lineWidth=3;x.beginPath();x.moveTo(cx-dx,cy+dy);x.lineTo(cx+dx,cy-dy);x.stroke();
 txt("N",cx+dx+8,cy-dy,15,"#ffe6a0","left","system-ui");
 let olon=((CONFIG.lon+phase+180)%360+360)%360-180;
 if(Math.abs(olon)<92){let ox=cx+Rr*Math.sin(olon*Math.PI/180)*Math.cos(CONFIG.lat*Math.PI/180),
  oy=cy-Rr*Math.sin(CONFIG.lat*Math.PI/180);
  x.fillStyle="#ffd250";x.beginPath();x.arc(ox,oy,6,0,7);x.fill();x.strokeStyle="#fff";x.stroke();
  txt("Bucksport",ox+9,oy+4,13,"#ffe6aa","left","system-ui")}
 x.strokeStyle="#8cdcff";x.lineWidth=4;x.beginPath();x.arc(cx,cy,Rr+20,Math.PI*.75,Math.PI*1.35);x.stroke();
 let ah=Math.PI*1.35,axp=cx+(Rr+20)*Math.cos(ah),ayp=cy+(Rr+20)*Math.sin(ah);
 x.fillStyle="#8cdcff";x.beginPath();x.moveTo(axp+12,ayp-2);x.lineTo(axp-4,ayp-10);x.lineTo(axp-2,ayp+8);x.fill();
}
function footer(note){
 x.fillStyle="rgba(10,18,42,.92)";rr(50,915,620,185,24);x.fill();x.strokeStyle="#788cc8";x.stroke();
 txt((mode==="dawn"?"AT DAWN":"AT DUSK")+" IN BUCKSPORT",360,950,21,"#becdff","center","system-ui");
 txt(note,360,995,27);txt(CONFIG.date+" · "+(mode==="dawn"?"sunrise "+CONFIG.sunrise:"sunset "+CONFIG.sunset),360,1040,20,"#ffd27a");
 txt("Stars do not wheel around us — Earth turns beneath them",360,1165,19,"#c8dcff","center","system-ui");
 txt("Digital Divination · "+CONFIG.card,360,1215,18,"#aebadd","center","system-ui");
}
function diagram(b,t){
 const[name,greek,lon,label,,,,,col,note]=b,sign=SIGNS[Math.floor(lon/30)],ease=Math.min(1,t/7);
 const phase=(mode==="dawn"?-70:70)+95*ease*(mode==="dawn"?1:-1);
 txt(name,360,52,44,col);txt(greek+" · "+label,360,90,25);
 txt("CELESTIAL SPHERE FIXED • EARTH ROTATES",360,122,18,"#aadcff","center","system-ui");
 for(const[cx,title]of[[185,"2D FIXED RING"],[535,"3D FIXED SPHERE"]]){
  x.strokeStyle="#5a78be";x.lineWidth=2;rr(cx-167,142,334,520,18);x.stroke();
  txt(title,cx,172,18,"#becdff","center","system-ui")}
 let cx=185,cy=425,Rr=138;
 SIGNS.forEach((s,i)=>{x.strokeStyle=s===sign?col:"#788cc8";x.lineWidth=s===sign?7:2;x.beginPath();
  for(let k=0;k<=20;k++){let a=Math.PI-(i*30+k*1.5)*Math.PI/180,px=cx+Rr*Math.cos(a),py=cy-Rr*Math.sin(a);
   k?x.lineTo(px,py):x.moveTo(px,py)}x.stroke();
  let a=Math.PI-(i*30+15)*Math.PI/180;txt(GLYPH[i],cx+(Rr-26)*Math.cos(a),cy-(Rr-26)*Math.sin(a)+6,17,s===sign?col:"#bec8eb")});
 earth(cx,cy,56,phase);
 let a=Math.PI-lon*Math.PI/180,px=cx+Rr*Math.cos(a),py=cy-Rr*Math.sin(a);
 x.strokeStyle=col;x.lineWidth=3;x.beginPath();x.moveTo(cx,cy);x.lineTo(px,py);x.stroke();
 x.fillStyle=col;x.beginPath();x.arc(px,py,12,0,7);x.fill();x.strokeStyle="#fff";x.stroke();
 txt("Earth turns inside fixed signs",cx,632,15,"#c8dcff","center","system-ui");
 let cx3=535,cy3=425,R3=126,az=lon-90;
 x.strokeStyle="#5064aa";x.lineWidth=2;x.beginPath();x.arc(cx3,cy3,R3,0,7);x.stroke();
 x.beginPath();x.ellipse(cx3,cy3,R3,36,0,0,7);x.stroke();
 SIGNS.forEach((s,i)=>{x.strokeStyle=s===sign?col:"rgba(120,140,200,.55)";x.lineWidth=s===sign?6:2;x.beginPath();
  for(let k=0;k<=12;k++){let p=proj(i*30+k*2.5,0,cx3,cy3,R3,az);k?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])}x.stroke();
  let p=proj(i*30+15,0,cx3,cy3,R3+18,az);if(p[2]>-.25)txt(GLYPH[i],p[0],p[1]+6,15,s===sign?col:"#bec8eb")});
 let pts=[];for(const[nm,ra,dec,mag]of(STARS[sign]||[])){let[sl,sa]=radecEcl(ra,dec),p=proj(sl,sa,cx3,cy3,R3,az);
  pts.push(p);x.fillStyle="#fff0c8";x.beginPath();x.arc(p[0],p[1],Math.max(2,7-mag),0,7);x.fill()}
 if(pts.length>1){x.strokeStyle="rgba(255,220,150,.8)";x.lineWidth=2;x.beginPath();
  pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke()}
 earth(cx3,cy3,60,phase);
 let p=proj(lon,0,cx3,cy3,R3,az),pulse=12+2*Math.sin(t*3);
 x.fillStyle=col;x.beginPath();x.arc(p[0],p[1],pulse,0,7);x.fill();x.strokeStyle="#fff";x.lineWidth=3;x.stroke();
 txt(sign+" stars fixed · globe turning",cx3,632,15,"#ffe6aa","center","system-ui");
 x.strokeStyle="#5a78be";rr(50,690,620,190,18);x.stroke();
 txt(sign.toUpperCase()+" STARFIELD FIXED (RA / Dec)",360,720,18,"#becdff","center","system-ui");
 let st=STARS[sign]||[],ras=st.map(s=>s[1]),decs=st.map(s=>s[2]);
 let r0=Math.min(...ras)-.3,r1=Math.max(...ras)+.3,d0=Math.min(...decs)-4,d1=Math.max(...decs)+4,sp=[];
 st.forEach(([nm,ra,dec,mag])=>{let px2=640-(ra-r0)/(r1-r0)*560,py2=855-(dec-d0)/(d1-d0)*105;sp.push([px2,py2]);
  x.fillStyle="#fff0c8";x.beginPath();x.arc(px2,py2,Math.max(2,8-mag),0,7);x.fill();
  txt(nm,px2,py2+22,13,"#dce1ff","center","system-ui")});
 if(sp.length>1){x.strokeStyle="rgba(255,220,150,.75)";x.beginPath();sp.forEach((p2,i)=>i?x.lineTo(p2[0],p2[1]):x.moveTo(p2[0],p2[1]));x.stroke()}
 footer(note);
}
function horizon(b){
 const[name,greek,lon,label,dAz,dAlt,kAz,kAlt,col,note]=b;
 const az=mode==="dawn"?dAz:kAz,alt=mode==="dawn"?dAlt:kAlt,sign=SIGNS[Math.floor(lon/30)];
 txt(name+" ON THE HORIZON",360,52,40,col);txt(greek+" · "+label,360,90,24);
 txt("CARDINAL POSITIONS · AZIMUTH 0° N → 90° E → 180° S → 270° W",360,122,16,"#aadcff","center","system-ui");
 let g=x.createLinearGradient(0,150,0,760);
 g.addColorStop(0,mode==="dawn"?"#101a4d":"#0a1038");g.addColorStop(.55,mode==="dawn"?"#4a3a7d":"#3d2a66");
 g.addColorStop(.85,mode==="dawn"?"#c96a4a":"#a84a5e");g.addColorStop(1,mode==="dawn"?"#ffb45e":"#ff9a52");
 x.fillStyle=g;rr(24,145,672,620,18);x.fill();x.save();rr(24,145,672,620,18);x.clip();
 const X=a=>24+(a/360)*672,horizonY=640;
 let sunAz=mode==="dawn"?CONFIG.sunAzDawn:CONFIG.sunAzDusk;
 let sg=x.createRadialGradient(X(sunAz),horizonY,4,X(sunAz),horizonY,240);
 sg.addColorStop(0,"rgba(255,220,140,.95)");sg.addColorStop(1,"rgba(255,160,80,0)");
 x.fillStyle=sg;x.fillRect(24,145,672,620);
 x.fillStyle="#fff3c8";x.beginPath();x.arc(X(sunAz),horizonY-6,20,0,7);x.fill();
 BG.slice(0,140).forEach(([sx,sy,r,al])=>{if(sy>145&&sy<600){x.fillStyle="rgba(255,255,255,"+(al*.8)+")";
  x.beginPath();x.arc(24+sx*.933,sy,r,0,7);x.fill()}});
 x.strokeStyle="rgba(190,210,255,.35)";x.setLineDash([5,7]);x.lineWidth=1;
 [15,30,45].forEach(al=>{let y=horizonY-al*7;x.beginPath();x.moveTo(24,y);x.lineTo(696,y);x.stroke();
  txt(al+"°",36,y-5,13,"#c8dcff","left","system-ui")});x.setLineDash([]);
 let pr=rng(7);x.fillStyle="#0a1a24";x.beginPath();x.moveTo(24,horizonY+30);
 for(let px=24;px<=696;px+=8){let h=34+pr()*58;x.lineTo(px+4,horizonY+26-h);x.lineTo(px+8,horizonY+26)}
 x.lineTo(696,765);x.lineTo(24,765);x.closePath();x.fill();
 let ng=x.createLinearGradient(0,horizonY+30,0,765);ng.addColorStop(0,"#dfe8ff");ng.addColorStop(1,"#8fa3cc");
 x.fillStyle=ng;x.fillRect(24,horizonY+62,672,63);
 CONFIG.bodies.forEach(o=>{let oa=mode==="dawn"?o[4]:o[6],oalt=mode==="dawn"?o[5]:o[7];
  let px=X(oa),py=horizonY-Math.max(-28,oalt)*7,sel=o[0]===name;
  x.fillStyle=o[8];x.globalAlpha=sel?1:.55;x.beginPath();x.arc(px,py,sel?13:6,0,7);x.fill();x.globalAlpha=1;
  if(sel){x.strokeStyle="#fff";x.lineWidth=3;x.stroke();
   x.strokeStyle=col;x.setLineDash([6,6]);x.beginPath();x.moveTo(px,py);x.lineTo(px,horizonY+58);x.stroke();x.setLineDash([]);
   txt(name,px,py-26,20,col);txt("az "+az+"° · alt "+alt+"°",px,horizonY+86,17,"#112233","center","system-ui")}});
 x.restore();
 [[0,"N"],[45,"NE"],[90,"E"],[135,"SE"],[180,"S"],[225,"SW"],[270,"W"],[315,"NW"],[360,"N"]]
 .forEach(([a,s])=>{let px=24+(a/360)*672;x.strokeStyle="#ffd27a";x.beginPath();
  x.moveTo(px,765);x.lineTo(px,782);x.stroke();txt(s,px,808,s.length===1?24:19,"#ffd27a","center","system-ui");
  txt(a+"°",px,832,13,"#aebadd","center","system-ui")});
 for(let a=0;a<=360;a+=15){let px=24+(a/360)*672;x.strokeStyle="#5a78be";x.beginPath();
  x.moveTo(px,765);x.lineTo(px,774);x.stroke()}
 txt(sign+" · "+note,360,875,22);footer(note);
}
function draw(){
 x.fillStyle="#050818";x.fillRect(0,0,720,1280);
 BG.forEach(([sx,sy,r,al])=>{x.fillStyle="rgba(255,255,255,"+(al*.55)+")";x.beginPath();x.arc(sx,sy,r,0,7);x.fill()});
 let b=order()[idx];if(localT<7)diagram(b,localT);else horizon(b);
 order().forEach((o,i)=>{x.fillStyle=i===idx?"#ffd27a":"#46579b";x.beginPath();x.arc(180+i*40,1252,i===idx?7:4,0,7);x.fill()});
 document.querySelectorAll("#chips button").forEach((el,i)=>el.classList.toggle("on",i===idx));
}
function buildChips(){let c=document.getElementById("chips");c.innerHTML="";
 order().forEach((b,i)=>{let btn=document.createElement("button");btn.textContent=b[0];
  btn.onclick=()=>{idx=i;localT=0;draw()};c.appendChild(btn)})}
function setMode(m){mode=m;idx=0;localT=0;
 document.getElementById("dawnBtn").classList.toggle("on",m==="dawn");
 document.getElementById("duskBtn").classList.toggle("on",m==="dusk");buildChips();draw()}
document.getElementById("dawnBtn").onclick=()=>setMode("dawn");
document.getElementById("duskBtn").onclick=()=>setMode("dusk");
const playBtn=document.getElementById("playBtn");
function tick(now){if(!playing)return;localT+=(now-last)/1000;last=now;
 if(localT>=SEG){localT=0;idx=(idx+1)%order().length}draw();requestAnimationFrame(tick)}
playBtn.onclick=()=>{playing=!playing;playBtn.textContent=playing?"⏸ Pause":"▶ Play procession";
 if(playing){last=performance.now();requestAnimationFrame(tick)}};
window.__scene={duration:SEG*CONFIG.bodies.length,
 setTime:t=>{let total=((t%(SEG*10))+SEG*10)%(SEG*10);idx=Math.floor(total/SEG);localT=total%SEG;draw()},
 play:()=>playBtn.click(),pause:()=>{if(playing)playBtn.click()}};
window.DAWN_DUSK_CONFIG=CONFIG;
buildChips();if(mode==="dusk")setMode("dusk");draw();
if(q.get("play")==="1")playBtn.click();
