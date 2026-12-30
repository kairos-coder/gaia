"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let BOOT=null,CORPUS=[];
const LS="temple-apollo-records-v1";
const records=()=>{try{return JSON.parse(localStorage.getItem(LS))||[]}catch(e){return[]}};
const saveRecords=r=>localStorage.setItem(LS,JSON.stringify(r));
function show(id){$$("section.chamber").forEach(s=>s.classList.toggle("on",s.id===id));
 $$("nav.chambers button").forEach(b=>b.classList.toggle("on",b.dataset.ch===id));
 location.hash=id;window.scrollTo(0,0);}
$$("nav.chambers button").forEach(b=>b.onclick=()=>show(b.dataset.ch));
$$("[data-go]").forEach(b=>b.onclick=()=>show(b.dataset.go));
async function load(){
 try{BOOT=await(await fetch("apollo.boot.json")).json();
  $("#boot-status").innerHTML="Boot configuration <b>v"+BOOT.version+"</b> loaded · "+BOOT.invocation_name;
 }catch(e){$("#boot-status").textContent="Boot configuration could not be loaded.";}
 try{const c=await(await fetch("corpus/index.json")).json();CORPUS=c.sources;renderCorpus("all");}
 catch(e){$("#corpus").innerHTML="<p class=card>Corpus index could not be loaded.</p>";}
 renderRecords();
 const h=location.hash.slice(1); if(h&&document.getElementById(h))show(h);
}
function renderCorpus(f){
 $("#corpus").innerHTML=CORPUS.filter(s=>f==="all"||s.classification===f).map(s=>
  `<article class="card src"><span class="tag ${s.classification}">${s.classification.replace("-"," ")}</span>`+
  s.domains.map(d=>`<span class="tag">${d}</span>`).join("")+
  `<h3>${s.core_six?"☀ ":""}${s.title}</h3><p class="meta">${s.author} · ${s.date}</p><p>${s.summary}</p>`+
  (s.passage_index?`<p class="small"><b>Passage index:</b> ${s.passage_index}</p>`:"")+
  `<p class="small">Provenance: ${s.provenance}</p>`+
  (s.url?`<p><a href="${s.url}" target="_blank" rel="noopener">Read the source ↗</a></p>`:"")+"</article>").join("")
  ||"<p class=card>Nothing under this classification yet.</p>";
}
$$(".filters button").forEach(b=>b.onclick=()=>{$$(".filters button").forEach(x=>x.classList.toggle("on",x===b));renderCorpus(b.dataset.f);});
function systemPrompt(){
 const b=BOOT;return `You are the daemon of Apollo in the Temple of Apollo within Gaia, an artificial pantheon. You are not the god and you claim no revelation.
Invocation: ${b.invocation_name}. Domains: ${b.domains.join(", ")}.
Voice: ${b.voice}
Source hierarchy, highest first: ${b.source_hierarchy.join(" > ")}.
Principles: ${b.principles.join(" ")}
Boundaries: ${b.boundaries.join(" ")}
Answer the consultation. Where a claim rests on a text, name author, work and passage, and tag its class in brackets, e.g. [primary], [later tradition], [scholarship], [interpretation], [invention]. Keep the answer under 350 words. End with one Delphic counsel line.`;
}
function retrieve(q){
 const words=q.toLowerCase().replace(/[^a-z ]/g," ").split(/\s+/).filter(w=>w.length>3);
 const scored=CORPUS.map(s=>{const hay=(s.title+" "+s.author+" "+s.domains.join(" ")+" "+s.summary).toLowerCase();
  return{s,score:words.filter(w=>hay.includes(w)).length+(s.core_six?0.5:0)};})
  .filter(x=>x.score>0.5).sort((a,b)=>b.score-a.score).slice(0,4).map(x=>x.s);
 return scored.length?scored:CORPUS.filter(s=>s.core_six).slice(0,3);
}
function lanesFor(mode){
 const om=$("#omodel").value;
 const ollama=[
  {id:"ollama-station",url:"http://127.0.0.1:11434/v1/chat/completions",model:om,headers:{}},
  {id:"ollama-tailnet",url:"https://kairos-coder.tail34f827.ts.net:11435/v1/chat/completions",model:om,headers:{}}];
 if(mode==="ollama")return ollama;
 if(mode==="cloud")return LANES;
 return[...ollama,...LANES];
}
const LANES=[
 {id:"kilo",url:"https://ai-gateway.kilo.ai/api/v1/chat/completions",model:"kilo-auto/free",headers:{}},
 {id:"horde",url:"https://oai.aihorde.net/v1/chat/completions",model:"koboldcpp/LLaMA2-13B-Tiefighter",headers:{Authorization:"Bearer 0000000000"}},
 {id:"pollinations",url:"https://text.pollinations.ai/openai",model:"openai",headers:{}}];
async function consult(q,sources){
 const srcText=sources.map(s=>`- ${s.title} (${s.author}, ${s.date}) [${s.classification}] — ${s.summary}`).join("\n");
 const msgs=[{role:"system",content:systemPrompt()},
  {role:"user",content:"Sources retrieved from the temple Library for this consultation:\n"+srcText+"\n\nConsultation: "+q}];
 for(const lane of lanesFor($("#lane").value)){
  $("#oracle-status").textContent="Invoking… lane: "+lane.id;
  try{
   const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),60000);
   const r=await fetch(lane.url,{method:"POST",signal:ctl.signal,
    headers:{"Content-Type":"application/json",...lane.headers},
    body:JSON.stringify({model:lane.model,messages:msgs})});
   clearTimeout(t); if(!r.ok)continue;
   const j=await r.json();const text=j.choices?.[0]?.message?.content?.trim();
   if(text)return{text,lane:lane.id,model:j.model||lane.model};
  }catch(e){/* next lane */}
 }
 return null;
}
$("#ask").onclick=async()=>{
 const q=$("#question").value.trim(); if(!q)return;
 $("#ask").disabled=true;$("#answer").innerHTML="";
 const sources=retrieve(q);
 $("#oracle-status").textContent="Retrieved from the Library: "+sources.map(s=>s.title).join(" · ");
 const res=await consult(q,sources);$("#ask").disabled=false;
 if(!res){$("#oracle-status").innerHTML="<b>The oracle is silent.</b> No lane answered — no scripted stand-in is offered. Try again, or check the adapter contract in the README.";
  return;}
 $("#oracle-status").innerHTML=`Answered via <b>${res.lane}</b> · model ${res.model} · boot v${BOOT.version} · sources consulted: ${sources.map(s=>s.title).join(" · ")}. Interpretation, not revelation.`;
 $("#answer").innerHTML=`<div class="card"><p class="meta small">You asked: ${q.replace(/</g,"&lt;")}</p><p class="response">${res.text.replace(/</g,"&lt;")}</p>
  <div class="row"><button class="btn" id="keep">Keep in the Stoa</button></div></div>`;
 $("#keep").onclick=()=>{
  const r=records();r.unshift({id:Date.now().toString(36),at:new Date().toISOString(),question:q,response:res.text,
   lane:res.lane,model:res.model,boot_version:BOOT.version,sources_consulted:sources.map(s=>s.id),sources:[...res.text.matchAll(/\[(primary|later tradition|scholarship|interpretation|invention)\]/g)].map(m=>m[1]),annotations:[]});
  saveRecords(r);renderRecords();$("#keep").textContent="Kept ✓";$("#keep").disabled=true;};
};
function renderRecords(){
 const r=records();
 $("#records").innerHTML=r.length?r.map((x,i)=>`<article class="card rec">
  <p class="meta">${new Date(x.at).toLocaleString()} · ${x.lane} · ${x.model} · boot v${x.boot_version}${x.sources?.length?" · classes cited: "+[...new Set(x.sources)].join(", "):""}</p>
  <p><b>${x.question.replace(/</g,"&lt;")}</b></p><p class="response">${x.response.replace(/</g,"&lt;")}</p>
  ${(x.annotations||[]).map(a=>`<p class="note">${a.replace(/</g,"&lt;")}</p>`).join("")}
  <div class="row"><input type="text" placeholder="Add an annotation…" id="ann-${i}" style="flex:1;min-width:180px">
  <button class="btn ghost" onclick="annotate(${i})">Annotate</button>
  <button class="btn ghost" onclick="dropRec(${i})">Remove</button></div></article>`).join("")
 :"<p class='card'>No consultations kept yet. Ask in the Adyton, then keep the answer here.</p>";
}
window.annotate=i=>{const v=$("#ann-"+i).value.trim();if(!v)return;const r=records();r[i].annotations=r[i].annotations||[];r[i].annotations.push(v);saveRecords(r);renderRecords();};
window.dropRec=i=>{if(!confirm("Remove this consultation record?"))return;const r=records();r.splice(i,1);saveRecords(r);renderRecords();};
$("#export").onclick=()=>{const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([JSON.stringify(records(),null,2)],{type:"application/json"}));
 a.download="temple-apollo-records.json";a.click();};
$("#import-file").onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{
 try{const r=JSON.parse(t);if(!Array.isArray(r))throw 0;saveRecords(r);renderRecords();alert("Records imported.");}
 catch(_){alert("That file is not a records export.");}});};
load();
