// Olympian shell: year/season stamp (additive)
(function(){var d=new Date(),m=d.getMonth(),s=['Winter','Winter','Spring','Spring','Spring','Summer','Summer','Summer','Autumn','Autumn','Autumn','Winter'][m];var e=document.querySelector('.olymp-nav .season');if(e)e.textContent='Year '+d.getFullYear()+' \u00b7 '+s;})();

// Version-test flipper (additive): V1-V5 pill on Olympian indexes
(function(){if(document.querySelector(".verbar"))return;var m=location.pathname.match(/\/(zeus|hera|poseidon|demeter|athena|apollo|artemis|ares|aphrodite|hephaestus|hermes|dionysus)\/(index[^\/]*)?$/);if(!m)return;
var cur=m[2]||"index.html",acc=getComputedStyle(document.body).getPropertyValue("--acc")||"#f5c542";
var d=document.createElement("div");d.className="verbar";d.style.cssText="position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9998;display:flex;gap:.3rem;background:rgba(10,10,16,.78);backdrop-filter:blur(10px);border:1px solid "+acc+";border-radius:999px;padding:.4rem .55rem;font:13px Georgia,serif;color:#f5eeda;white-space:nowrap;max-width:97vw;overflow-x:auto";
[["index.html","V1 Glass"],["index-v2.html","V2 Altar"],["index-v3.html","V3 Atlas"],["index-v4.html","V4 Ledger"],["index-v5.html","V5 Threshold"],["../olympians-versions.html","Compare"]].forEach(function(v){var a=document.createElement("a");a.href=v[0];a.textContent=v[1];a.style.cssText="text-decoration:none;color:#f5eeda;padding:.25rem .5rem;border-radius:999px;border:1px solid rgba(245,238,218,.3)"+(cur===v[0]?";background:"+acc+";color:#111;font-weight:bold":"");d.appendChild(a)});
document.body.appendChild(d);})();
