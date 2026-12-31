"use strict";
/* Temple of Apollo — Build Order 004.
   Chambers, passage-level retrieval, adapter lanes, consultation archive.
   No scripted oracle: if no lane answers, the oracle is silent. */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let BOOT=null,CORPUS=[],PASSAGES=[],ASSETS=[],ANCHORS=[],INJECTIONS={};
const LS="temple-apollo-records-v1";
const records=()=>{try{return JSON.parse(localStorage.getItem(LS))||[]}catch(e){return[]}};
const saveRecords=r=>localStorage.setItem(LS,JSON.stringify(r));
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
function show(id){$$("section.chamber").forEach(s=>s.classList.toggle("on",s.id===id));
 $$("nav.chambers button").forEach(b=>b.classList.toggle("on",b.dataset.ch===id));
 if(location.hash!=="#"+id)history.replaceState(null,"","#"+id);
 window.scrollTo(0,0);}
$$("nav.chambers button").forEach(b=>b.onclick=()=>show(b.dataset.ch));
$$("[data-go]").forEach(b=>b.onclick=()=>show(b.dataset.go));
async function load(){
 try{BOOT=await(await fetch("apollo.boot.json")).json();
  $("#boot-status").innerHTML="Boot configuration <b>v"+BOOT.version+"</b> loaded · "+BOOT.invocation_name;
 }catch(e){$("#boot-status").textContent="Boot configuration could not be loaded.";}
 try{const c=await(await fetch("corpus/index.json")).json();CORPUS=c.sources;renderCorpus("all");}
 catch(e){$("#corpus").innerHTML="<p class=card>Corpus index could not be loaded.</p>";}
 try{const p=await(await fetch("corpus/passages.json")).json();PASSAGES=p.passages||[];}
 catch(e){PASSAGES=[];}
 try{ASSETS=(await(await fetch("corpus/assets.json")).json()).assets||[];}catch(e){ASSETS=[];}
 try{ANCHORS=(await(await fetch("corpus/anchors.json")).json()).anchors||[];}catch(e){ANCHORS=[];}
 try{const inj=await(await fetch("injections/python-and-delphi.json")).json();INJECTIONS[inj.id]=inj;}catch(e){}
 renderRecords();
 const h=location.hash.slice(1); if(h&&document.getElementById(h))show(h);
}
function renderCorpus(f){
 $("#corpus").innerHTML=CORPUS.filter(s=>f==="all"||s.classification===f).map(s=>{
  const ps=PASSAGES.filter(p=>p.source_id===s.id);
  return `<article class="card src${s.core_six?" core":""}"><span class="tag ${s.classification}">${s.classification.replace("-"," ")}</span>`+
  s.domains.map(d=>`<span class="tag">${d}</span>`).join("")+
  `<h3>${s.core_six?"☀ ":""}${s.title}</h3><p class="meta">${s.author} · ${s.date}</p><p>${s.summary}</p>`+
  (s.passage_index?`<p class="small"><b>Passage index:</b> ${s.passage_index}</p>`:"")+
  (ps.length?`<details class="passages"><summary>${ps.length} indexed passage${ps.length>1?"s":""} — paraphrase, inspect before consulting</summary>`+
   ps.map(p=>`<p class="passage"><span class="tag ${p.classification}">${p.classification.replace("-"," ")}</span> <b>${esc(p.locator)}</b><br>${esc(p.paraphrase)} <span class="small">(${p.id})</span></p>`).join("")+"</details>":"")+
  `<p class="small">Provenance: ${s.provenance}</p>`+
  (s.url?`<p><a href="${s.url}" target="_blank" rel="noopener">Read the source ↗</a></p>`:"")+"</article>";}).join("")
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
Answer the consultation. Ground claims in the retrieved passages where they bear on the matter, naming author, work and locator, and tag each claim's class in brackets, e.g. [primary], [later tradition], [scholarship], [interpretation], [invention]. Do not quote ancient wording; the passages supplied are paraphrase. Keep the answer under 350 words. End with one Delphic counsel line.`;
}
/* Retrieval: passage-level first, source-level fallback. Deterministic keyword
   scoring over paraphrase/themes/locator; core-six sources carry a small prior.
   Returns index entries only — never invented passages. */
const words=q=>q.toLowerCase().replace(/[^a-z ]/g," ").split(/\s+/).filter(w=>w.length>3);
function retrievePassages(q,limit){
 const ws=words(q),core=new Set(CORPUS.filter(s=>s.core_six).map(s=>s.id));
 return PASSAGES.map(p=>{
   const hay=(p.locator+" "+p.themes.join(" ")+" "+p.paraphrase).toLowerCase();
   const themeHits=ws.filter(w=>p.themes.some(t=>t.toLowerCase().includes(w))).length;
   return{p,score:ws.filter(w=>hay.includes(w)).length+themeHits*2+(core.has(p.source_id)?0.5:0)};})
  .filter(x=>x.score>0.5).sort((a,b)=>b.score-a.score).slice(0,limit||4).map(x=>x.p);
}
function retrieve(q){
 const ws=words(q);
 const scored=CORPUS.map(s=>{const hay=(s.title+" "+s.author+" "+s.domains.join(" ")+" "+s.summary).toLowerCase();
  return{s,score:ws.filter(w=>hay.includes(w)).length+(s.core_six?0.5:0)};})
  .filter(x=>x.score>0.5).sort((a,b)=>b.score-a.score).slice(0,4).map(x=>x.s);
 return scored.length?scored:CORPUS.filter(s=>s.core_six).slice(0,3);
}
const sourceOf=p=>CORPUS.find(s=>s.id===p.source_id)||{title:p.source_id,author:"",date:""};
function renderRetrieved(passages,sources){
 const el=$("#retrieved"); if(!el)return;
 el.innerHTML="<details open><summary>Evidence retrieved before invocation — inspect it</summary>"+
  (passages.length?passages.map(p=>{const s=sourceOf(p);
   return `<p class="passage"><span class="tag ${p.classification}">${p.classification.replace("-"," ")}</span> <b>${esc(s.title)}</b> · ${esc(p.locator)}<br>${esc(p.paraphrase)} <span class="small">(${p.id})</span></p>`;}).join("")
   :"<p class='passage'>No passage matched; the daemon is given the source entries below instead.</p>")+
  `<p class="small">Sources consulted: ${sources.map(s=>esc(s.title)).join(" · ")}</p></details>`;
}
/* Adapter registry: OpenAI-shaped chat completions, first answer wins and is
   credited by lane and model. No key is hardcoded; Ollama lanes are
   local/tailnet only and are never exposed publicly by this page. */
const ADAPTERS={
 ollama:()=>{const om=$("#omodel").value;return[
  {id:"ollama-station",kind:"ollama",url:"http://127.0.0.1:11434/v1/chat/completions",model:om,headers:{}},
  {id:"ollama-tailnet",kind:"ollama",url:"https://kairos-coder.tail34f827.ts.net:11435/v1/chat/completions",model:om,headers:{}}];},
 cloud:()=>[
  {id:"kilo",kind:"cloud",url:"https://ai-gateway.kilo.ai/api/v1/chat/completions",model:"kilo-auto/free",headers:{}},
  {id:"horde",kind:"cloud",url:"https://oai.aihorde.net/v1/chat/completions",model:"koboldcpp/LLaMA2-13B-Tiefighter",headers:{Authorization:"Bearer 0000000000"}},
  {id:"pollinations",kind:"cloud",url:"https://text.pollinations.ai/openai",model:"openai",headers:{}}]
};
function lanesFor(mode){
 if(mode==="ollama")return ADAPTERS.ollama();
 if(mode==="cloud")return ADAPTERS.cloud();
 return[...ADAPTERS.ollama(),...ADAPTERS.cloud()];
}

/* Evidence injection (Fragment 2): a named bundle of IDs resolved against
   the corpus at consultation time. Boot stays identity/rules; the injection
   is task evidence. Unresolved IDs are reported, never silently dropped. */
function resolveInjection(id){
 const inj=INJECTIONS[id]; if(!inj)return null;
 const inc=inj.include||{};
 const pick=(pool,ids)=>ids.map(x=>pool.find(y=>y.id===x)||{id:x,unresolved:true});
 return{inj,passages:pick(PASSAGES,inc.passages||[]),sources:pick(CORPUS,inc.sources||[]),
  assets:pick(ASSETS,inc.assets||[]),anchors:pick(ANCHORS,inc.anchors||[]),
  book_spans:inc.book_spans||[],concepts:inc.concepts||[],rules:inj.rules||[]};
}
function injectionText(bundle){
 if(!bundle)return "";
 const lines=[`Evidence injection: ${bundle.inj.title} (${bundle.inj.id}) — ${bundle.inj.purpose}`,
  "Rules: "+bundle.rules.join(" "),
  "Book spans in bundle (Book of Apollo Ch. 3, verbatim Evelyn-White there; paraphrase here): "+bundle.book_spans.join(", ")];
 for(const a of bundle.assets){
  if(a.unresolved){lines.push(`- asset ${a.id}: UNRESOLVED`);continue;}
  lines.push(`- [${a.evidence_class}] ${a.title} (${a.creator}, ${a.date}; ${a.collection}; rights ${a.rights_status}, source ${a.rights_source})`);
 }
 for(const an of bundle.anchors){
  if(an.unresolved){lines.push(`- anchor ${an.id}: UNRESOLVED`);continue;}
  lines.push(`- anchor ${an.id}: ${an.relationship_type}, confidence ${an.confidence}, ${an.evidence_class}, target ${an.target.locator} (${an.target.span_id||"no span"}). ${an.note}`);
 }
 return lines.join("\n");
}
function renderInjection(bundle){
 const el=$("#retrieved"); if(!el||!bundle)return;
 const d=document.createElement("details"); d.open=true;
 d.innerHTML="<summary>Evidence injection — "+esc(bundle.inj.title)+" (inspect before invocation)</summary>"+
  bundle.assets.map(a=>a.unresolved?`<p class="passage">asset ${esc(a.id)}: UNRESOLVED</p>`:
   `<p class="passage"><span class="tag">${esc(a.evidence_class)}</span> <b>${esc(a.title)}</b><br><span class="small">${esc(a.creator)} · ${esc(a.date)} · ${esc(a.collection)} · rights ${esc(a.rights_status)}</span></p>`).join("")+
  bundle.anchors.map(an=>an.unresolved?`<p class="passage">anchor ${esc(an.id)}: UNRESOLVED</p>`:
   `<p class="passage"><b>${esc(an.id)}</b> · ${esc(an.relationship_type)} · confidence ${esc(an.confidence)} · ${esc(an.target.locator)}<br>${esc(an.note)}</p>`).join("")+
  `<p class="small">Book spans: ${bundle.book_spans.map(esc).join(", ")} · Rules: ${bundle.rules.map(esc).join(" ")}</p>`;
 el.appendChild(d);
}

async function consult(q,sources,passages,bundle){
 const srcText=sources.map(s=>`- ${s.title} (${s.author}, ${s.date}) [${s.classification}] — ${s.summary}`).join("\n");
 const passText=passages.map(p=>{const s=sourceOf(p);
  return `- [${p.classification}] ${s.title}, ${p.locator} (${p.id}): ${p.paraphrase}`;}).join("\n");
 const msgs=[{role:"system",content:systemPrompt()},
  {role:"user",content:"Passages retrieved from the temple Library for this consultation (paraphrase, not quotation):\n"+
   (passText||"(none matched)")+"\n\nSource entries consulted:\n"+srcText+
   (bundle?"\n\n"+injectionText(bundle):"")+"\n\nConsultation: "+q}];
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
 const bundle=resolveInjection($("#injection")?.value||"");
 let passages=retrievePassages(q),sources=retrieve(q);
 if(bundle){for(const p of bundle.passages)if(!p.unresolved&&!passages.some(x=>x.id===p.id))passages.push(p);
  for(const s of bundle.sources)if(!s.unresolved&&!sources.some(x=>x.id===s.id))sources.push(s);}
 renderRetrieved(passages,sources);renderInjection(bundle);
 $("#oracle-status").textContent="Retrieved "+passages.length+" passage(s) and "+sources.length+" source(s) from the Library. Invoking…";
 const res=await consult(q,sources,passages,bundle);$("#ask").disabled=false;
 if(!res){$("#oracle-status").innerHTML="<b>The oracle is silent.</b> No lane answered — no scripted stand-in is offered. The retrieved evidence above still stands; try again, or check the adapter contract in the README.";
  return;}
 $("#oracle-status").innerHTML=`Answered via <b>${res.lane}</b> · model ${res.model} · boot v${BOOT.version} · passages consulted: ${passages.map(p=>p.id).join(", ")||"none"} · sources: ${sources.map(s=>s.title).join(" · ")}. Interpretation, not revelation.`;
 $("#answer").innerHTML=`<div class="card"><p class="meta small">You asked: ${esc(q)}</p><p class="response">${esc(res.text)}</p>
  <div class="row"><button class="btn" id="keep">Keep in the Stoa</button></div></div>`;
 $("#keep").onclick=()=>{
  const r=records();r.unshift({id:Date.now().toString(36),at:new Date().toISOString(),question:q,response:res.text,
   lane:res.lane,model:res.model,boot_version:BOOT.version,
   sources_consulted:sources.map(s=>s.id),passages_consulted:passages.map(p=>p.id),
   injection_id:bundle?bundle.inj.id:null,
   assets_consulted:bundle?bundle.assets.map(a=>a.id):[],
   anchors_consulted:bundle?bundle.anchors.map(a=>a.id):[],
   book_spans_consulted:bundle?bundle.book_spans:[],
   sources:[...res.text.matchAll(/\[(primary|later tradition|scholarship|interpretation|invention)\]/g)].map(m=>m[1]),annotations:[]});
  saveRecords(r);renderRecords();$("#keep").textContent="Kept ✓";$("#keep").disabled=true;};
};
/* Consultation archive (Stoa): search, count, annotate, remove, export/import.
   Records written before 004 (no passages_consulted) render unchanged. */
let archiveQuery="";
function renderRecords(){
 const all=records();
 const q=archiveQuery.toLowerCase();
 const r=q?all.filter(x=>(x.question+" "+x.response+" "+(x.annotations||[]).join(" ")+" "+(x.passages_consulted||[]).join(" ")).toLowerCase().includes(q)):all;
 const count=$("#records-count");
 if(count)count.textContent=all.length?("Showing "+r.length+" of "+all.length+" kept consultation"+(all.length>1?"s":"")+"."):"";
 $("#records").innerHTML=r.length?r.map(x=>{const i=all.indexOf(x);return `<article class="card rec">
  <p class="meta">${new Date(x.at).toLocaleString()} · ${x.lane} · ${x.model} · boot v${x.boot_version}${x.sources?.length?" · classes cited: "+[...new Set(x.sources)].join(", "):""}${x.passages_consulted?.length?" · passages: "+x.passages_consulted.join(", "):""}</p>
  <p><b>${esc(x.question)}</b></p><p class="response">${esc(x.response)}</p>
  ${(x.annotations||[]).map(a=>`<p class="note">${esc(a)}</p>`).join("")}
  <div class="row"><input type="text" placeholder="Add an annotation…" id="ann-${i}" style="flex:1;min-width:180px">
  <button class="btn ghost" onclick="annotate(${i})">Annotate</button>
  <button class="btn ghost" onclick="dropRec(${i})">Remove</button></div></article>`;}).join("")
 :"<p class='card'>"+(all.length?"No kept consultation matches that search.":"No consultations kept yet. Ask in the Adyton, then keep the answer here.")+"</p>";
}
window.annotate=i=>{const v=$("#ann-"+i).value.trim();if(!v)return;const r=records();r[i].annotations=r[i].annotations||[];r[i].annotations.push(v);saveRecords(r);renderRecords();};
window.dropRec=i=>{if(!confirm("Remove this consultation record?"))return;const r=records();r.splice(i,1);saveRecords(r);renderRecords();};
const searchEl=$("#records-search");
if(searchEl)searchEl.oninput=()=>{archiveQuery=searchEl.value.trim();renderRecords();};
$("#export").onclick=()=>{const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([JSON.stringify(records(),null,2)],{type:"application/json"}));
 a.download="temple-apollo-records.json";a.click();};
$("#import-file").onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{
 try{const r=JSON.parse(t);if(!Array.isArray(r))throw 0;saveRecords(r);renderRecords();alert("Records imported.");}
 catch(_){alert("That file is not a records export.");}});};
/* Test/inspection surface: pure retrieval + state, no side effects. */
window.TempleApollo={retrieve,retrievePassages,lanesFor,records,resolveInjection,injectionText,
 get corpus(){return CORPUS},get passages(){return PASSAGES},get boot(){return BOOT}};
load();
