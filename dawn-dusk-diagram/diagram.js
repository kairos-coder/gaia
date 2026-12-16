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
/* ---- 3D helpers: fixed celestial sphere, Earth rotating inside ---- */
const D2R=Math.PI/180;
function v3(lon,lat,az){ // unit vector in view space: x right, y up, z toward viewer
 let L=(lon-az)*D2R,la=lat*D2R,ti=62*D2R;
 let X=Math.cos(la)*Math.sin(L),Y=Math.sin(la),Z=Math.cos(la)*Math.cos(L);
 return[X,Y*Math.cos(ti)-Z*Math.sin(ti),Y*Math.sin(ti)+Z*Math.cos(ti)]}
function p3(lon,lat,cx,cy,Rr,az){let v=v3(lon,lat,az);return[cx+Rr*v[0],cy-Rr*v[1],v[2],v]}
function ring(cx,cy,Rr,az,latFn,lon0,lon1,front,col,wid,dash){
 x.strokeStyle=col;x.lineWidth=wid;if(dash)x.setLineDash(dash);x.beginPath();let pen=false;
 for(let k=0;k<=72;k++){let lon=lon0+(lon1-lon0)*k/72,p=p3(lon,latFn(lon),cx,cy,Rr,az);
  if((p[2]>=0)===front){pen?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]);pen=true}else pen=false}
 x.stroke();x.setLineDash([])}
/* Rough continent outlines [lon,lat] — dot-matrix land, texture-ish, rotates true */
const LAND=[
 [[-168,66],[-140,70],[-125,71],[-110,68],[-95,69],[-85,66],[-80,62],[-78,58],[-65,50],[-60,46],[-70,42],[-74,39],[-76,35],[-80,32],[-81,26],[-84,30],[-89,30],[-94,29],[-97,26],[-97,22],[-94,18],[-90,21],[-87,16],[-83,9],[-79,9],[-83,15],[-88,14],[-92,15],[-97,16],[-102,18],[-105,20],[-110,24],[-114,29],[-117,33],[-122,37],[-124,42],[-124,47],[-130,54],[-140,60],[-152,60],[-162,61]],
 [[-79,9],[-72,12],[-64,10],[-52,5],[-44,-3],[-35,-8],[-39,-15],[-40,-22],[-48,-27],[-52,-33],[-58,-39],[-65,-41],[-65,-45],[-68,-50],[-69,-54],[-71,-54],[-74,-50],[-73,-44],[-73,-37],[-71,-30],[-70,-20],[-70,-18],[-75,-15],[-79,-8],[-80,-4],[-77,4]],
 [[-17,15],[-10,31],[0,36],[10,37],[20,32],[30,31],[35,28],[38,22],[43,12],[48,11],[51,12],[48,5],[42,-2],[40,-10],[36,-20],[33,-27],[28,-33],[20,-35],[17,-32],[14,-22],[13,-12],[9,-1],[9,4],[-8,5],[-13,8]],
 [[-9,43],[-2,49],[0,51],[5,53],[8,55],[8,57],[18,56],[21,60],[25,66],[30,70],[45,68],[60,69],[75,72],[90,75],[105,77],[120,73],[140,72],[160,70],[178,66],[170,60],[158,52],[142,50],[140,40],[129,38],[122,38],[120,32],[122,28],[110,20],[108,12],[104,6],[100,6],[98,10],[94,17],[92,21],[88,22],[80,15],[77,8],[72,20],[66,25],[57,27],[52,28],[48,30],[44,29],[39,21],[35,28],[34,31],[27,37],[22,37],[19,42],[12,44],[7,44],[3,43],[-2,37],[-9,37]],
 [[113,-22],[114,-28],[115,-34],[118,-35],[124,-33],[130,-32],[136,-35],[140,-38],[145,-38],[150,-37],[153,-30],[153,-25],[150,-22],[146,-19],[142,-11],[136,-12],[132,-11],[126,-14],[122,-17],[117,-20]],
 [[-45,60],[-42,65],[-50,70],[-55,72],[-58,76],[-50,80],[-35,80],[-22,76],[-20,70],[-28,66],[-40,61]]];
function inPoly(lon,lat,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
 let[xi,yi]=poly[i],[xj,yj]=poly[j];
 if(((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi)+xi))c=!c}return c}
const LANDPTS=[];for(let la=-58;la<=84;la+=2.4)for(let lo=-180;lo<180;lo+=2.4)
 if(LAND.some(p=>inPoly(lo,la,p)))LANDPTS.push([lo,la]);
const SPHERESTARS=(()=>{let r=rng(4242),a=[];for(let i=0;i<340;i++)
 a.push([r()*360,Math.asin(r()*2-1)/D2R*.92,r()]);return a})();
function earth(cx,cy,Rr,phase,az,sunLon){
 const light=v3(sunLon,0,az); // sunlight direction in view space, fixed in space
 // atmosphere halo
 let halo=x.createRadialGradient(cx,cy,Rr*.9,cx,cy,Rr*1.28);
 halo.addColorStop(0,"rgba(110,190,255,.28)");halo.addColorStop(1,"rgba(110,190,255,0)");
 x.fillStyle=halo;x.beginPath();x.arc(cx,cy,Rr*1.28,0,7);x.fill();
 // ocean sphere, lit from sun side
 let lx=cx+light[0]*Rr*.75,ly=cy-light[1]*Rr*.75;
 let g=x.createRadialGradient(lx,ly,4,cx,cy,Rr*1.05);
 g.addColorStop(0,"#5db3e8");g.addColorStop(.45,"#1d6fb8");g.addColorStop(.8,"#0e3d7d");g.addColorStop(1,"#071f45");
 x.fillStyle=g;x.beginPath();x.arc(cx,cy,Rr,0,7);x.fill();
 x.save();x.beginPath();x.arc(cx,cy,Rr,0,7);x.clip();
 // dot-matrix continents, brightness by sun angle (real terminator)
 for(const[lo,la]of LANDPTS){
  let lon=lo+phase,v=v3(lon,la,az);if(v[2]<=0.02)continue;
  let px=cx+Rr*v[0],py=cy-Rr*v[1];
  let lit=Math.max(0,v[0]*light[0]+v[1]*light[1]+v[2]*light[2]);
  let base=la>66||la<-52?[235,242,250]:Math.abs(la)<24?[196,170,96]:[86,160,96];
  let f=.16+.84*lit;
  x.fillStyle="rgb("+base.map(c=>Math.round(c*f)).join(",")+")";
  let s=1.5+3.2*v[2];x.beginPath();x.ellipse(px,py,s,s*.82,0,0,7);x.fill()}
 // polar caps
 for(const la of[82,-80]){let p=p3(0,la,cx,cy,Rr,az);
  x.fillStyle="rgba(240,248,255,.9)";x.beginPath();
  x.ellipse(cx,p[1],Rr*.22,Rr*.07,0,0,7);x.fill()}
 // graticule, depth-faded
 x.lineWidth=1;
 for(let k=0;k<12;k++){x.strokeStyle="rgba(190,225,255,.55)";x.beginPath();let pen=false;
  for(let la=-90;la<=90;la+=6){let v=v3(k*30+phase,la,az);
   if(v[2]>0){let px=cx+Rr*v[0],py=cy-Rr*v[1];pen?x.lineTo(px,py):x.moveTo(px,py);pen=true}else pen=false}x.stroke()}
 for(let la=-60;la<=60;la+=30){x.strokeStyle="rgba(190,225,255,.45)";x.beginPath();let pen=false;
  for(let lo=0;lo<=360;lo+=6){let v=v3(lo+phase,la,az);
   if(v[2]>0){let px=cx+Rr*v[0],py=cy-Rr*v[1];pen?x.lineTo(px,py):x.moveTo(px,py);pen=true}else pen=false}x.stroke()}
 // night side terminator wash + specular glint
 let tg=x.createLinearGradient(cx-light[0]*Rr,cy+light[1]*Rr,cx+light[0]*Rr,cy-light[1]*Rr);
 tg.addColorStop(0,"rgba(2,4,24,.72)");tg.addColorStop(.48,"rgba(2,4,24,.28)");
 tg.addColorStop(.62,"rgba(2,4,24,0)");tg.addColorStop(1,"rgba(255,240,200,.10)");
 x.fillStyle=tg;x.fillRect(cx-Rr,cy-Rr,Rr*2,Rr*2);
 let sp=x.createRadialGradient(lx,ly,1,lx,ly,Rr*.55);
 sp.addColorStop(0,"rgba(255,255,255,.35)");sp.addColorStop(1,"rgba(255,255,255,0)");
 x.fillStyle=sp;x.fillRect(cx-Rr,cy-Rr,Rr*2,Rr*2);
 x.restore();
 // rim light on sun side, dark limb opposite
 x.strokeStyle="rgba(170,220,255,.95)";x.lineWidth=2.5;x.beginPath();x.arc(cx,cy,Rr,0,7);x.stroke();
 x.strokeStyle="rgba(255,226,160,.9)";x.lineWidth=4;x.beginPath();
 let la2=Math.atan2(-light[1],light[0]);x.arc(cx,cy,Rr,la2-1.1,la2+1.1);x.stroke();
 // tilted axis (fixed in space) + N label
 let ax=23.44*D2R,dx=Math.sin(ax)*(Rr+16),dy=Math.cos(ax)*(Rr+16);
 x.strokeStyle="#ffe6a0";x.lineWidth=3;x.beginPath();x.moveTo(cx-dx,cy+dy);x.lineTo(cx+dx,cy-dy);x.stroke();
 txt("N",cx+dx+8,cy-dy+4,15,"#ffe6a0","left","system-ui");
 txt("S",cx-dx-8,cy+dy+4,15,"#ffe6a0","right","system-ui");
 // prime meridian (gold) + equator ticks — rotation made obvious
 x.strokeStyle="#ffd250";x.lineWidth=3;x.beginPath();let pen2=false;
 for(let la=-90;la<=90;la+=5){let v=v3(phase,la,az);
  if(v[2]>0){let px=cx+Rr*v[0],py=cy-Rr*v[1];pen2?x.lineTo(px,py):x.moveTo(px,py);pen2=true}else pen2=false}x.stroke();
 for(let k=0;k<12;k++){let v=v3(k*30+phase,0,az);if(v[2]<=0)continue;
  x.fillStyle="#ffe6aa";x.beginPath();x.arc(cx+Rr*v[0],cy-Rr*v[1],3,0,7);x.fill()}
 // Bucksport trail: where the observer just was
 for(let d=12;d<=72;d+=12){let tv=v3(CONFIG.lon+phase-d*(mode==="dawn"?1:-1),CONFIG.lat,az);
  if(tv[2]<=0)continue;x.globalAlpha=.55-d/160;x.fillStyle="#ffd250";
  x.beginPath();x.arc(cx+Rr*tv[0],cy-Rr*tv[1],4.5-d/24,0,7);x.fill();x.globalAlpha=1}
 // Bucksport observer, carried around by rotation
 let ov=v3(CONFIG.lon+phase,CONFIG.lat,az);
 if(ov[2]>-0.05){let ox=cx+Rr*ov[0],oy=cy-Rr*ov[1];
  x.strokeStyle="rgba(255,210,80,.85)";x.lineWidth=2;x.beginPath();x.arc(ox,oy,11,0,7);x.stroke();
  x.fillStyle="#ffd250";x.beginPath();x.arc(ox,oy,5.5,0,7);x.fill();
  x.strokeStyle="#fff";x.lineWidth=1.5;x.stroke();
  txt("Bucksport",ox-18,oy+28,12,"#ffe6aa","right","system-ui")}
 // rotation arrow around equator
 x.strokeStyle="#8cdcff";x.lineWidth=5;x.setLineDash([14,9]);x.lineDashOffset=-phase*1.4;x.beginPath();x.arc(cx,cy,Rr+20,Math.PI*.72,Math.PI*1.32);x.stroke();x.setLineDash([]);
 let ah=Math.PI*1.32,axp=cx+(Rr+20)*Math.cos(ah),ayp=cy+(Rr+20)*Math.sin(ah);
 x.fillStyle="#8cdcff";x.beginPath();x.moveTo(axp+13,ayp-3);x.lineTo(axp-5,ayp-11);x.lineTo(axp-3,ayp+9);x.fill();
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
 const cx=538,cy=430,Rr=116,lon=sel[2],sign=SIGNS[Math.floor(lon/30)],az=lon-90;
 const sunLon=CONFIG.bodies[0][2];
 const phase=(mode==="dawn"?-70:70)+30*(t+(window.__segIdx||0)*14)*(mode==="dawn"?1:-1); // demo spin 30°/s, continuous
 txt("3D SPHERE · EARTH TURNS",cx,205,16,"#becdff","center","system-ui");
 txt(sign+" stars fixed · sphere does not move",cx,228,14,"#ffe6aa","center","system-ui");
 // sphere body: deep-space disc with limb shading
 let sg=x.createRadialGradient(cx-Rr*.35,cy-Rr*.4,10,cx,cy,Rr*1.05);
 sg.addColorStop(0,"rgba(38,52,110,.55)");sg.addColorStop(.75,"rgba(16,24,64,.55)");sg.addColorStop(1,"rgba(6,10,36,.75)");
 x.fillStyle=sg;x.beginPath();x.arc(cx,cy,Rr,0,7);x.fill();
 // fixed starfield on sphere, back dim / front bright
 for(const[lo,la,m]of SPHERESTARS){let p=p3(lo,la,cx,cy,Rr,az);
  x.fillStyle="rgba(255,255,255,"+(p[2]>=0?.25+.65*m:.07)+")";
  x.beginPath();x.arc(p[0],p[1],p[2]>=0?.8+1.5*m:.8,0,7);x.fill()}
 // back hemisphere structure
 ring(cx,cy,Rr,az,()=>0,0,360,false,"rgba(90,110,180,.35)",1.5,[4,6]);
 ring(cx,cy,Rr,az,l=>-23.44*Math.sin(l*D2R),0,360,false,"rgba(110,200,190,.28)",1.5,[3,6]);
 for(let la=-60;la<=60;la+=30)if(la)ring(cx,cy,Rr,az,()=>la,0,360,false,"rgba(80,100,170,.22)",1);
 SIGNS.forEach((s,i)=>ring(cx,cy,Rr,az,()=>0,i*30,(i+1)*30,false,"rgba(120,140,200,.30)",3));
 // horizon plane disc (observer plane) behind Earth
 x.fillStyle="rgba(90,140,220,.10)";x.beginPath();x.ellipse(cx,cy,Rr,Rr*.42,0,0,7);x.fill();
 x.strokeStyle="rgba(140,190,255,.45)";x.lineWidth=1.5;x.setLineDash([6,6]);
 x.beginPath();x.ellipse(cx,cy,Rr,Rr*.42,0,Math.PI,0);x.stroke();x.setLineDash([]);
 // Earth inside
 earth(cx,cy,64,phase,az,sunLon);
 // front hemisphere structure
 ring(cx,cy,Rr,az,l=>-23.44*Math.sin(l*D2R),0,360,true,"rgba(110,220,205,.55)",2);
 for(let la=-60;la<=60;la+=30)if(la)ring(cx,cy,Rr,az,()=>la,0,360,true,"rgba(110,140,220,.35)",1);
 SIGNS.forEach((s,i)=>{let hot=s===sign;
  ring(cx,cy,Rr,az,()=>0,i*30,(i+1)*30,true,hot?sel[8]:"rgba(150,170,230,.75)",hot?7:3);
  let p=p3(i*30+15,0,cx,cy,Rr+17,az);
  if(p[2]>-.15){x.fillStyle=hot?"rgba(60,44,8,.92)":"rgba(10,16,44,.85)";
   x.beginPath();x.arc(p[0],p[1],hot?14:11,0,7);x.fill();
   x.strokeStyle=hot?sel[8]:"#5a78be";x.lineWidth=hot?2.5:1;x.stroke();
   txt(GLYPH[i],p[0],p[1]+6,hot?17:14,hot?sel[8]:"#dfe6ff")}});
 // cardinal markers on horizon ring
 [["E",90],["S",180],["W",270],["N",0]].forEach(([lab,a])=>{
  let px=cx+Rr*Math.cos((a-90)*D2R),py=cy+Rr*.42*Math.sin((a-90)*D2R);
  x.fillStyle="#ffd27a";x.beginPath();x.arc(px,py,3.5,0,7);x.fill();
  txt(lab,px,py+(py>cy?20:-12),14,"#ffd27a","center","system-ui")});
 x.strokeStyle="rgba(140,190,255,.7)";x.lineWidth=2;
 x.beginPath();x.ellipse(cx,cy,Rr,Rr*.42,0,0,Math.PI);x.stroke();
  // constellation of selected sign: glow stars, lines, labels
 let pts=[];for(const[nm,ra,dec,mag]of(STARS[sign]||[])){
  let[sl,sa]=radecEcl(ra,dec),p=p3(sl,sa,cx,cy,Rr,az);pts.push([p,nm,mag])}
 if(pts.length>1){x.strokeStyle="rgba(255,220,150,.85)";x.lineWidth=2;x.beginPath();
  pts.forEach(([p],i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke()}
 for(const[p,nm,mag]of pts){
  let gl=x.createRadialGradient(p[0],p[1],0,p[0],p[1],13);
  gl.addColorStop(0,"rgba(255,240,200,.95)");gl.addColorStop(1,"rgba(255,240,200,0)");
  x.fillStyle=gl;x.beginPath();x.arc(p[0],p[1],13,0,7);x.fill();
  x.fillStyle="#fff6dc";x.beginPath();x.arc(p[0],p[1],Math.max(2,6.5-mag),0,7);x.fill();
  txt(nm,p[0],p[1]+20,11,"#e8ecff","center","system-ui")}
 // selected body 24h movement trail on ecliptic
 let mv=CONFIG.move[sel[0]]||0;
 if(Math.abs(mv)>.005){ring(cx,cy,Rr,az,()=>0,Math.min(lon-mv,lon),Math.max(lon-mv,lon),true,sel[8],5);
  let p0=p3(lon-mv,0,cx,cy,Rr,az);x.fillStyle=sel[8];
  x.beginPath();x.arc(p0[0],p0[1],4.5,0,7);x.fill();
  txt("24h trail",p0[0],p0[1]-14,11,sel[8],"center","system-ui")}
 // all bodies: depth-sorted, back faint behind sphere rim, front labeled
 const items=CONFIG.bodies.map(b=>({b,p:p3(b[2],0,cx,cy,Rr,az)})).sort((a,b2)=>a.p[2]-b2.p[2]);
 for(const{b,p}of items){let isSel=b[0]===sel[0],front=p[2]>=-.05;
  if(isSel){x.strokeStyle="rgba(255,255,255,.35)";x.setLineDash([4,6]);x.lineWidth=1.5;
   x.beginPath();x.moveTo(cx,cy);x.lineTo(p[0],p[1]);x.stroke();x.setLineDash([])}
  let r=isSel?14:front?8:5;
  if(front){let gl=x.createRadialGradient(p[0],p[1],0,p[0],p[1],r*2.4);
   gl.addColorStop(0,b[8]);gl.addColorStop(1,"rgba(0,0,0,0)");
   x.globalAlpha=.55;x.fillStyle=gl;x.beginPath();x.arc(p[0],p[1],r*2.4,0,7);x.fill();x.globalAlpha=1}
  x.globalAlpha=front?1:.35;x.fillStyle=b[8];
  x.beginPath();x.arc(p[0],p[1],r,0,7);x.fill();x.globalAlpha=1;
  x.strokeStyle="#fff";x.lineWidth=isSel?3:1.5;x.stroke();
  txt(BODY_GLYPH[b[0]]||"•",p[0],p[1]+5,isSel?16:11,"#101736");
  if(front&&!isSel&&(b[0]==="SUN"||b[0]==="EARTH + MOON"))txt(b[0].replace("EARTH + ",""),p[0],p[1]-16,10,b[8],"center","system-ui");
  if(isSel){let lx2=cx,ly2=cy-Rr-34;
   x.fillStyle="rgba(8,12,36,.92)";rr(lx2-72,ly2-20,144,30,9);x.fill();
   x.strokeStyle=sel[8];x.lineWidth=2;x.stroke();
   txt(sel[0]+" · "+sel[3],lx2,ly2+2,13,sel[8],"center","system-ui")}}
 // sunlight direction arrow into sphere
 let sv=v3(sunLon,0,az),sx2=cx+sv[0]*(Rr+26),sy2=cy-sv[1]*(Rr+26);
 if(sv[2]>-.4){x.strokeStyle="#ffbe3c";x.lineWidth=3;x.beginPath();
  x.moveTo(sx2,sy2);x.lineTo(cx+sv[0]*(Rr-6),cy-sv[1]*(Rr-6));x.stroke();
  txt("☉ light",Math.min(680,sx2),sy2+26,12,"#ffbe3c","center","system-ui")}
 // sphere rim + equator/ecliptic legend
 x.strokeStyle="#6a84cc";x.lineWidth=2;x.beginPath();x.arc(cx,cy,Rr,0,7);x.stroke();
 txt("— ecliptic (signs)   - - celestial equator",cx,618,12,"#aebadd","center","system-ui");
 txt("EARTH ROTATING (sped up) · planets + sphere fixed",cx,640,12,"#8cdcff","center","system-ui");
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
 window.__segIdx=idx;chartWheel(b);sphere3d(b,localT);horizon(b);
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
