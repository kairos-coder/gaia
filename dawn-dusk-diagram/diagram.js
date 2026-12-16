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
CONFIG.move={SUN:1.02,MERCURY:1.55,VENUS:.84,"EARTH + MOON":12.43,MARS:.26,JUPITER:-.01,SATURN:.01,URANUS:-.04,NEPTUNE:0,PLUTO:.03};
CONFIG.asc=3.0;CONFIG.mc=271.45;CONFIG.chartTime="noon EST";
const BODY_GLYPH={SUN:"☉",MERCURY:"☿",VENUS:"♀","EARTH + MOON":"☽",MARS:"♂",JUPITER:"♃",SATURN:"♄",URANUS:"♅",NEPTUNE:"♆",PLUTO:"♇"};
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
 let g=x.createRadialGradient(cx-Rr*.4,cy-Rr*.4,4,cx,cy,Rr);g.addColorStop(0,"#3d8fd1");g.addColorStop(.7,"#14539e");g.addColorStop(1,"#0d2f66");
 x.fillStyle=g;x.beginPath();x.arc(cx,cy,Rr,0,7);x.fill();
 x.save();x.beginPath();x.arc(cx,cy,Rr,0,7);x.clip();
 // terminator shading right side
 let tg=x.createLinearGradient(cx-Rr,cy,cx+Rr,cy);tg.addColorStop(0,"rgba(0,0,20,0)");tg.addColorStop(.75,"rgba(0,0,20,.15)");tg.addColorStop(1,"rgba(0,0,30,.55)");
 for(const[lo,la,w,h]of[[-100,38,20,11],[-78,2,12,17],[-15,50,14,9],[18,2,16,19],[78,36,24,13],[118,-25,14,9],[48,56,16,8]]){
  let lon=((lo+phase+180)%360+360)%360-180;if(Math.abs(lon)>90)continue;
  let px=cx+Rr*Math.sin(lon*Math.PI/180)*Math.cos(la*Math.PI/180),py=cy-Rr*Math.sin(la*Math.PI/180)*.92;
  x.fillStyle="#4da866";x.beginPath();x.ellipse(px,py,w*Math.cos(lon*Math.PI/180)+5,h,0,0,7);x.fill()}
 x.fillStyle=tg;x.fillRect(cx-Rr,cy-Rr,Rr*2,Rr*2);
 x.strokeStyle="rgba(190,225,255,.4)";x.lineWidth=1;
 for(let k=0;k<12;k++){let lon=((k*30+phase+180)%360+360)%360-180;if(Math.abs(lon)>90)continue;
  let xo=Rr*Math.sin(lon*Math.PI/180),w=Math.max(2,Math.abs(Rr*Math.cos(lon*Math.PI/180)));
  x.beginPath();x.ellipse(cx+xo,cy,w,Rr,0,Math.PI/2,Math.PI*1.5);x.stroke()}
 for(let la=-60;la<=60;la+=30){let py=cy-Rr*Math.sin(la*Math.PI/180),w=Rr*Math.cos(la*Math.PI/180);
  x.beginPath();x.ellipse(cx,py,w,Math.max(2,w*.18),0,0,7);x.stroke()}
 x.restore();x.strokeStyle="#9fd4ff";x.lineWidth=2;x.beginPath();x.arc(cx,cy,Rr,0,7);x.stroke();
 // atmosphere glow
 x.strokeStyle="rgba(120,200,255,.35)";x.lineWidth=6;x.beginPath();x.arc(cx,cy,Rr+4,0,7);x.stroke();
 let ax=23.44*Math.PI/180,dx=Math.sin(ax)*(Rr+14),dy=Math.cos(ax)*(Rr+14);
 x.strokeStyle="#ffe6a0";x.lineWidth=3;x.beginPath();x.moveTo(cx-dx,cy+dy);x.lineTo(cx+dx,cy-dy);x.stroke();
 txt("N",cx+dx+7,cy-dy,14,"#ffe6a0","left","system-ui");
 let olon=((CONFIG.lon+phase+180)%360+360)%360-180;
 if(Math.abs(olon)<92){let ox=cx+Rr*Math.sin(olon*Math.PI/180)*Math.cos(CONFIG.lat*Math.PI/180),
  oy=cy-Rr*Math.sin(CONFIG.lat*Math.PI/180);
  x.fillStyle="#ffd250";x.beginPath();x.arc(ox,oy,6,0,7);x.fill();x.strokeStyle="#fff";x.stroke();
  txt("Bucksport",ox+9,oy+4,12,"#ffe6aa","left","system-ui")}
 x.strokeStyle="#8cdcff";x.lineWidth=4;x.beginPath();x.arc(cx,cy,Rr+18,Math.PI*.75,Math.PI*1.35);x.stroke();
 let ah=Math.PI*1.35,axp=cx+(Rr+18)*Math.cos(ah),ayp=cy+(Rr+18)*Math.sin(ah);
 x.fillStyle="#8cdcff";x.beginPath();x.moveTo(axp+12,ayp-2);x.lineTo(axp-4,ayp-10);x.lineTo(axp-2,ayp+8);x.fill();
}
/* LEFT: daily astrological chart wheel. ASC left (east), MC top, whole-sign houses, aspects. */
function chartWheel(sel){
 const cx=182,cy=430,Rr=150,asc=CONFIG.asc;
 txt("DAILY CHART · "+CONFIG.chartTime,cx,205,16,"#becdff","center","system-ui");
 txt("ASC 3° ♈ · MC 1° ♑",cx,228,14,"#ffd27a","center","system-ui");
 const A=lon=>Math.PI-(lon-asc)*Math.PI/180; // ASC at left, zodiac CCW
 const P=(lon,r)=>[cx+r*Math.cos(A(lon)),cy-r*Math.sin(A(lon))];
 // sign ring
 SIGNS.forEach((s,i)=>{
  x.strokeStyle="#788cc8";x.lineWidth=1.5;x.beginPath();
  for(let k=0;k<=15;k++){let p=P(i*30+k*2,Rr);k?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])}x.stroke();
  x.beginPath();for(let k=0;k<=15;k++){let p=P(i*30+k*2,Rr-34);k?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])}x.stroke();
  let p0=P(i*30,Rr),p1=P(i*30,Rr-52);x.beginPath();x.moveTo(p0[0],p0[1]);x.lineTo(p1[0],p1[1]);x.stroke();
  let g=P(i*30+15,Rr-17);txt(GLYPH[i],g[0],g[1]+6,17,"#dfe6ff");
  // degree ticks every 5
  for(let d=0;d<30;d+=5){let a=P(i*30+d,Rr),b=P(i*30+d,Rr-(d%10?6:10));
   x.strokeStyle="rgba(160,180,230,.6)";x.beginPath();x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.stroke()}
  // whole-sign house number (ASC sign = 1st)
  let house=((i-Math.floor(asc/30)+12)%12)+1,hp=P(i*30+15,Rr-44);
  txt(String(house),hp[0],hp[1]+4,11,"#8fa3d8","center","system-ui");
 });
 // ASC / MC axes
 for(const[lon,lab]of[[asc,"ASC"],[asc+180,"DSC"],[CONFIG.mc,"MC"],[CONFIG.mc+180,"IC"]]){
  let a=P(lon,Rr+4),b=P(lon,38);x.strokeStyle=lab==="ASC"||lab==="MC"?"#ffd27a":"rgba(255,210,122,.45)";
  x.lineWidth=lab==="ASC"||lab==="MC"?3:1.5;x.beginPath();x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.stroke();
  let t=P(lon,Rr+18);txt(lab,t[0],t[1]+4,12,"#ffd27a","center","system-ui");}
 // aspect lines (major, orb 6; luminaries 8)
 const ASP=[[0,"#ffd27a"],[60,"#7ae0a3"],[90,"#ff7a6e"],[120,"#6ec3ff"],[180,"#ff9ad5"]];
 CONFIG.bodies.forEach((b1,i)=>CONFIG.bodies.forEach((b2,j)=>{if(j<=i)return;
  let d=Math.abs(b1[2]-b2[2])%360;if(d>180)d=360-d;
  for(const[ang,col]of ASP){if(Math.abs(d-ang)<=(ang===0?8:6)&&ang!==0){
   let p=P(b1[2],Rr-62),qq=P(b2[2],Rr-62);
   x.strokeStyle=col;x.globalAlpha=.5;x.lineWidth=1.5;
   x.beginPath();x.moveTo(p[0],p[1]);x.lineTo(qq[0],qq[1]);x.stroke();x.globalAlpha=1;}}}));
 // bodies on ring, selected enlarged; de-overlap by radius stagger
 const sorted=[...CONFIG.bodies].sort((a,b)=>a[2]-b[2]);let lastLon=-99,level=0;
 const levels={};sorted.forEach(b=>{let gap=b[2]-lastLon;level=gap<9?(level+1)%3:0;levels[b[0]]=level;lastLon=b[2]});
 CONFIG.bodies.forEach(b=>{let mv=CONFIG.move[b[0]]||0,from=b[2]-mv;
  x.strokeStyle=b[8];x.lineWidth=b[0]===sel[0]?5:3;x.globalAlpha=.85;x.beginPath();
  for(let k=0;k<=12;k++){let pp=P(from+mv*k/12,Rr-62-levels[b[0]]*20);k?x.lineTo(pp[0],pp[1]):x.moveTo(pp[0],pp[1])}x.stroke();x.globalAlpha=1;
  let fp=P(from,Rr-62-levels[b[0]]*20);x.fillStyle=b[8];x.beginPath();x.arc(fp[0],fp[1],3,0,7);x.fill()});
 CONFIG.bodies.forEach(b=>{
  let r=Rr-62-levels[b[0]]*20,p=P(b[2],r),isSel=b[0]===sel[0];
  let tick=P(b[2],Rr-34);x.strokeStyle=b[8];x.lineWidth=isSel?3:1.5;
  x.beginPath();x.moveTo(tick[0],tick[1]);x.lineTo(p[0],p[1]);x.stroke();
  x.fillStyle=b[8];x.beginPath();x.arc(p[0],p[1],isSel?15:11,0,7);x.fill();
  x.strokeStyle="#fff";x.lineWidth=isSel?3:1.5;x.stroke();
  txt(BODY_GLYPH[b[0]]||"•",p[0],p[1]+5,isSel?17:14,"#101736");
  if(isSel){let d=P(b[2],Rr+2);txt(Math.floor(b[2]%30)+"°",p[0],p[1]-22,13,b[8],"center","system-ui")}});
 txt("whole-sign houses · aspects",cx,618,13,"#aebadd","center","system-ui");
 txt("☌ ☍ □ △ ⚹ major only",cx,640,12,"#8fa3d8","center","system-ui");
}
/* RIGHT: 3D fixed celestial sphere, Earth globe rotating inside */
function sphere3d(sel,t){
 const cx=538,cy=430,Rr=132,lon=sel[2],sign=SIGNS[Math.floor(lon/30)],az=lon-90;
 const ease=Math.min(1,t/7),phase=(mode==="dawn"?-70:70)+95*ease*(mode==="dawn"?1:-1);
 txt("3D SPHERE · EARTH TURNS",cx,205,16,"#becdff","center","system-ui");
 txt(sign+" stars fixed",cx,228,14,"#ffe6aa","center","system-ui");
 x.strokeStyle="#5064aa";x.lineWidth=2;x.beginPath();x.arc(cx,cy,Rr,0,7);x.stroke();
 x.beginPath();x.ellipse(cx,cy,Rr,38,0,0,7);x.stroke();
 x.strokeStyle="rgba(80,100,170,.5)";
 for(let la=-60;la<=60;la+=30){x.beginPath();
  for(let k=0;k<=36;k++){let p=proj(k*10,la,cx,cy,Rr,az);k?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])}x.stroke()}
 SIGNS.forEach((s,i)=>{x.strokeStyle=s===sign?sel[8]:"rgba(120,140,200,.55)";x.lineWidth=s===sign?6:2;x.beginPath();
  for(let k=0;k<=12;k++){let p=proj(i*30+k*2.5,0,cx,cy,Rr,az);k?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])}x.stroke();
  let p=proj(i*30+15,0,cx,cy,Rr+18,az);if(p[2]>-.25)txt(GLYPH[i],p[0],p[1]+6,15,s===sign?sel[8]:"#bec8eb")});
 let pts=[];for(const[nm,ra,dec,mag]of(STARS[sign]||[])){let[sl,sa]=radecEcl(ra,dec),p=proj(sl,sa,cx,cy,Rr,az);
  pts.push(p);x.fillStyle="#fff0c8";x.beginPath();x.arc(p[0],p[1],Math.max(2,7-mag),0,7);x.fill();
  txt(nm,p[0],p[1]+18,11,"#dce1ff","center","system-ui")}
 if(pts.length>1){x.strokeStyle="rgba(255,220,150,.8)";x.lineWidth=2;x.beginPath();
  pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke()}
 // all bodies faint on sphere, selected bright
 CONFIG.bodies.forEach(b=>{let p=proj(b[2],0,cx,cy,Rr,az);if(p[2]<-.1)return;
  x.fillStyle=b[8];x.globalAlpha=b[0]===sel[0]?1:.6;
  x.beginPath();x.arc(p[0],p[1],b[0]===sel[0]?13:6,0,7);x.fill();x.globalAlpha=1;
  if(b[0]===sel[0]){x.strokeStyle="#fff";x.lineWidth=3;x.stroke();
   txt(BODY_GLYPH[b[0]],p[0],p[1]+5,15,"#101736")}});
 earth(cx,cy,62,phase);
 txt("globe rotating · sphere fixed",cx,618,13,"#c8dcff","center","system-ui");
 txt("observer dot = Bucksport",cx,640,12,"#8fa3d8","center","system-ui");
}
/* BELOW: horizon cardinal panorama */
function horizon(b){
 const[name,greek,lon,label,dAz,dAlt,kAz,kAlt,col,note]=b;
 const az=mode==="dawn"?dAz:kAz,alt=mode==="dawn"?dAlt:kAlt,sign=SIGNS[Math.floor(lon/30)];
 txt("HORIZON · CARDINALS · COLORED TRACKS = EACH BODY RISE→SET RANGE",360,688,15,"#becdff","center","system-ui");
 let g=x.createLinearGradient(0,700,0,1010);
 g.addColorStop(0,mode==="dawn"?"#101a4d":"#0a1038");g.addColorStop(.55,mode==="dawn"?"#4a3a7d":"#3d2a66");
 g.addColorStop(.85,mode==="dawn"?"#c96a4a":"#a84a5e");g.addColorStop(1,mode==="dawn"?"#ffb45e":"#ff9a52");
 x.fillStyle=g;rr(24,700,672,310,18);x.fill();x.save();rr(24,700,672,310,18);x.clip();
 const X=a=>24+(a/360)*672,horizonY=930;
 let sunAz=mode==="dawn"?CONFIG.sunAzDawn:CONFIG.sunAzDusk;
 let sg=x.createRadialGradient(X(sunAz),horizonY,4,X(sunAz),horizonY,220);
 sg.addColorStop(0,"rgba(255,220,140,.95)");sg.addColorStop(1,"rgba(255,160,80,0)");
 x.fillStyle=sg;x.fillRect(24,700,672,310);
 x.fillStyle="#fff3c8";x.beginPath();x.arc(X(sunAz),horizonY-6,18,0,7);x.fill();
 BG.slice(0,120).forEach(([sx,sy,r,al])=>{let yy=700+(sy%210);
  x.fillStyle="rgba(255,255,255,"+(al*.8)+")";x.beginPath();x.arc(24+sx*.933,yy,r,0,7);x.fill()});
 x.strokeStyle="rgba(190,210,255,.35)";x.setLineDash([5,7]);x.lineWidth=1;
 [15,30,45].forEach(al=>{let y=horizonY-al*4.6;x.beginPath();x.moveTo(24,y);x.lineTo(696,y);x.stroke();
  txt(al+"°",36,y-5,12,"#c8dcff","left","system-ui")});x.setLineDash([]);
 let pr=rng(7);x.fillStyle="#0a1a24";x.beginPath();x.moveTo(24,horizonY+24);
 for(let px=24;px<=696;px+=8){let h=26+pr()*44;x.lineTo(px+4,horizonY+20-h);x.lineTo(px+8,horizonY+20)}
 x.lineTo(696,1010);x.lineTo(24,1010);x.closePath();x.fill();
 let ng=x.createLinearGradient(0,horizonY+24,0,1010);ng.addColorStop(0,"#dfe8ff");ng.addColorStop(1,"#8fa3cc");
 x.fillStyle=ng;x.fillRect(24,horizonY+48,672,32);
 // colored movement tracks: full sunrise-view arc range per body (rise->peak->set), dot = now
 CONFIG.bodies.forEach(o=>{let oa=mode==="dawn"?o[4]:o[6],oalt=mode==="dawn"?o[5]:o[7],sel=o[0]===name;
  let peak=Math.max(18,Math.min(58,Math.abs(oalt)+26)),span=105;
  x.strokeStyle=o[8];x.lineWidth=sel?5:2;x.globalAlpha=sel?.95:.45;x.setLineDash(sel?[]:[4,5]);x.beginPath();
  for(let k=0;k<=40;k++){let f=k/40,aa=oa-span/2+span*f,al=-8+(peak+8)*Math.sin(Math.PI*f);
   let px2=X(((aa%360)+360)%360),py2=horizonY-Math.max(-24,al)*4.6;
   if(k&&Math.abs(px2-(X(((oa-span/2+span*(k-1)/40)%360+360)%360)))>300)x.moveTo(px2,py2);else k?x.lineTo(px2,py2):x.moveTo(px2,py2)}
  x.stroke();x.setLineDash([]);x.globalAlpha=1;
  // range endpoints
  for(const f of[0,1]){let aa=((oa-span/2+span*f)%360+360)%360,px2=X(aa),py2=horizonY+37;
   x.fillStyle=o[8];x.globalAlpha=sel?1:.5;x.beginPath();x.arc(px2,py2,sel?5:3,0,7);x.fill();x.globalAlpha=1}
  let px=X(oa),py=horizonY-Math.max(-24,oalt)*4.6;
  x.fillStyle=o[8];x.globalAlpha=sel?1:.9;x.beginPath();x.arc(px,py,sel?12:7,0,7);x.fill();x.globalAlpha=1;
  x.strokeStyle="#fff";x.lineWidth=sel?3:1.5;x.stroke();
  txt(BODY_GLYPH[o[0]]||"•",px,py+4,sel?14:10,"#101736");
  if(!sel)txt(o[0].replace("EARTH + ",""),px,py-13,10,o[8],"center","system-ui");
  if(sel){x.strokeStyle=col;x.setLineDash([6,6]);x.beginPath();x.moveTo(px,py);x.lineTo(px,horizonY+46);x.stroke();x.setLineDash([]);
   txt(name+" az "+az+"° alt "+alt+"° · track = rise→set range",Math.min(600,Math.max(120,px)),py-26,16,col);}});
 x.restore();
 [[0,"N"],[45,"NE"],[90,"E"],[135,"SE"],[180,"S"],[225,"SW"],[270,"W"],[315,"NW"],[360,"N"]]
 .forEach(([a,s])=>{let px=24+(a/360)*672;x.strokeStyle="#ffd27a";x.beginPath();
  x.moveTo(px,1010);x.lineTo(px,1026);x.stroke();txt(s,px,1050,s.length===1?22:17,"#ffd27a","center","system-ui");
  txt(a+"°",px,1072,12,"#aebadd","center","system-ui")});
 for(let a=0;a<=360;a+=15){let px=24+(a/360)*672;x.strokeStyle="#5a78be";x.beginPath();
  x.moveTo(px,1010);x.lineTo(px,1018);x.stroke()}
}
function draw(){
 x.fillStyle="#050818";x.fillRect(0,0,720,1280);
 BG.forEach(([sx,sy,r,al])=>{x.fillStyle="rgba(255,255,255,"+(al*.55)+")";x.beginPath();x.arc(sx,sy,r,0,7);x.fill()});
 let b=order()[idx];
 txt(b[0],360,52,42,b[8]);txt(b[1]+" · "+b[3],360,90,24);
 txt("CHART LEFT · 3D SPHERE RIGHT · HORIZON BELOW",360,122,16,"#aadcff","center","system-ui");
 txt(CONFIG.date+" · "+CONFIG.place+" · "+(mode==="dawn"?"sunrise "+CONFIG.sunrise:"sunset "+CONFIG.sunset),360,150,17,"#ffd27a");
 x.strokeStyle="#5a78be";x.lineWidth=2;rr(14,168,336,500,18);x.stroke();rr(370,168,336,500,18);x.stroke();
 chartWheel(b);sphere3d(b,localT);horizon(b);
 x.fillStyle="rgba(10,18,42,.92)";rr(50,1092,620,96,20);x.fill();x.strokeStyle="#788cc8";x.stroke();
 txt(b[9],360,1132,22);txt("Stars do not wheel around us — Earth turns beneath them",360,1164,16,"#c8dcff","center","system-ui");
 txt("Digital Divination · "+CONFIG.card,360,1212,16,"#aebadd","center","system-ui");
 order().forEach((o,i)=>{x.fillStyle=i===idx?"#ffd27a":"#46579b";x.beginPath();x.arc(180+i*40,1246,i===idx?7:4,0,7);x.fill()});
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
