/* GAIA BEINGS — the portable element library.
   One script any realm can load; the beings scatter where they are sown.
   Seeding is the shepherd's (ChatGPT's classify + hash bands, from the
   merged farm); the figures are pure CSS. Trees are a lineage of their
   own, and at the top of the lineage stands YGGDRASIL, the super-evolved
   tree — every tree evolution is tested against it, and Zeus judges. */
(function () {
  var CSS = `
  .gb{display:inline-block;position:relative;transform-origin:bottom center;margin:0 6px}
  .gb-sway{animation:gbsway 3s ease-in-out infinite alternate}
  .gb-hop{animation:gbhop 1.6s ease-in-out infinite alternate}
  .gb-flutter{animation:gbflutter .5s ease-in-out infinite alternate}
  .gb-crawl{animation:gbcrawl 5s ease-in-out infinite alternate}
  .gb-dart{animation:gbdart 2.6s ease-in-out infinite alternate}
  .gb-glide{animation:gbglide 4s ease-in-out infinite alternate}
  @keyframes gbsway{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}
  @keyframes gbhop{from{transform:translateY(0)}to{transform:translateY(-9px)}}
  @keyframes gbflutter{from{transform:translateX(-3px) rotate(-5deg)}to{transform:translateX(3px) rotate(5deg)}}
  @keyframes gbcrawl{from{transform:translateX(-8px)}to{transform:translateX(8px)}}
  @keyframes gbdart{from{transform:translateX(-12px)}to{transform:translateX(12px)}}
  @keyframes gbglide{from{transform:translateX(-14px) translateY(-4px)}to{transform:translateX(14px) translateY(4px)}}
  .gb-fox{width:40px;height:26px}
  .gb-fox:before{content:'';position:absolute;bottom:2px;left:8px;width:24px;height:14px;background:#b36b35;border-radius:45% 45% 35% 35%}
  .gb-fox:after{content:'';position:absolute;bottom:12px;left:2px;width:13px;height:13px;background:#c97b3f;border-radius:50%;box-shadow:26px 2px 0 -2px #e8e0d0, 30px 12px 0 -3px #e8e0d0}
  .gb-hare{width:26px;height:34px}
  .gb-hare:before{content:'';position:absolute;bottom:0;left:5px;width:16px;height:20px;background:#b8a58b;border-radius:50% 50% 40% 40%}
  .gb-hare:after{content:'';position:absolute;top:0;left:8px;width:5px;height:15px;background:#b8a58b;border-radius:4px;box-shadow:8px 1px 0 #a08b6d;transform:rotate(-4deg)}
  .gb-snail{width:38px;height:22px}
  .gb-snail:before{content:'';position:absolute;bottom:0;left:12px;width:22px;height:22px;background:#8a6f47;border-radius:50%;box-shadow:inset -5px -3px 0 #6d5636,inset 3px 3px 0 #a8895c}
  .gb-snail:after{content:'';position:absolute;bottom:0;left:0;width:18px;height:8px;background:#7d9b6a;border-radius:6px 10px 3px 3px}
  .gb-bee{width:30px;height:22px}
  .gb-bee:before{content:'';position:absolute;top:8px;left:3px;width:17px;height:11px;background:#e9bc3f;border-radius:40%;box-shadow:6px 0 0 #2e2118,12px 0 0 #e9bc3f}
  .gb-bee:after{content:'';position:absolute;top:1px;left:8px;width:15px;height:9px;background:#e8e4da;border-radius:50%;opacity:.55}
  .gb-butterfly{width:34px;height:26px}
  .gb-butterfly:before{content:'';position:absolute;top:5px;left:3px;width:12px;height:16px;background:#a86b96;border-radius:60% 40%;box-shadow:16px 0 0 #a86b96;transform:rotate(-8deg)}
  .gb-butterfly:after{content:'';position:absolute;top:12px;left:14px;width:6px;height:7px;background:#4a3040;border-radius:50%}
  .gb-frog{width:30px;height:20px}
  .gb-frog:before{content:'';position:absolute;bottom:0;left:3px;width:24px;height:13px;background:#5d8a4a;border-radius:50% 50% 35% 35%}
  .gb-frog:after{content:'';position:absolute;top:0;left:6px;width:6px;height:6px;background:#5d8a4a;border-radius:50%;box-shadow:12px 0 0 #5d8a4a,1px 1px 0 1px #203018,13px 1px 0 1px #203018}
  .gb-fern{width:34px;height:56px}
  .gb-fern:before{content:'';position:absolute;bottom:0;left:14px;width:5px;height:50px;background:#4a7a3a;border-radius:4px;box-shadow:-6px 10px 0 #3e6a30,6px 14px 0 #3e6a30,-3px -10px 0 #5f8f4a}
  .gb-fern:after{content:'';position:absolute;bottom:12px;left:4px;width:24px;height:5px;background:#3e6a30;border-radius:40%;transform:rotate(-18deg);box-shadow:3px 6px 0 #5f8f4a,10px 2px 0 #2e5a22}
  .gb-mushroom{width:38px;height:34px}
  .gb-mushroom:before{content:'';position:absolute;bottom:0;left:14px;width:9px;height:19px;background:#e6d7b8;border-radius:4px}
  .gb-mushroom:after{content:'';position:absolute;top:0;left:0;width:38px;height:18px;background:#b83b3b;border-radius:50% 50% 20% 20%/80% 80% 20% 20%;box-shadow:inset 0 4px 5px #ffbaba}
  .gb-poppy{width:36px;height:44px}
  .gb-poppy:before{content:'';position:absolute;bottom:0;left:5px;width:4px;height:26px;background:#4a7a3a;box-shadow:11px 3px 0 #4a7a3a,22px 0 0 #4a7a3a}
  .gb-poppy:after{content:'';position:absolute;top:0;left:1px;width:14px;height:14px;background:#d44b4b;border-radius:50%;box-shadow:12px 5px 0 #d44b4b,24px 0 0 #b32e2e}
  .gb-oak{width:64px;height:92px}
  .gb-oak:before{content:'';position:absolute;bottom:0;left:27px;width:10px;height:44px;background:#5d4630;border-radius:3px}
  .gb-oak:after{content:'';position:absolute;top:0;left:2px;width:60px;height:52px;background:#3f6b2f;border-radius:50%;box-shadow:-14px 14px 0 -4px #4c7a38,14px 14px 0 -4px #355f27,0 16px 0 -2px #457035}
  .gb-pine{width:44px;height:96px}
  .gb-pine:before{content:'';position:absolute;bottom:0;left:19px;width:6px;height:26px;background:#684f34}
  .gb-pine:after{content:'';position:absolute;bottom:22px;left:4px;width:36px;height:64px;background:#2c5e2c;clip-path:polygon(50% 0,0 100%,100% 100%);box-shadow:0 -12px 0 #2c5e2c,0 -26px 0 #26511f}
  .gb-ash{width:56px;height:98px}
  .gb-ash:before{content:'';position:absolute;bottom:0;left:24px;width:8px;height:52px;background:#6d5a41;border-radius:3px}
  .gb-ash:after{content:'';position:absolute;top:0;left:6px;width:44px;height:50px;background:#5c8140;border-radius:48% 52% 50% 50%;box-shadow:-10px 12px 0 -5px #51763a,10px 12px 0 -5px #678c48}
  .gb-willow{width:72px;height:94px}
  .gb-willow:before{content:'';position:absolute;bottom:0;left:32px;width:9px;height:40px;background:#4f3d2a;border-radius:3px}
  .gb-willow:after{content:'';position:absolute;top:0;left:4px;width:64px;height:58px;background:#5d7d35;border-radius:50% 50% 46% 46%;box-shadow:0 22px 0 -6px #526f2e, -12px 16px 0 -8px #5d7d35, 12px 16px 0 -8px #526f2e}
  .gb-birch{width:48px;height:94px}
  .gb-birch:before{content:'';position:absolute;bottom:0;left:21px;width:6px;height:56px;background:#ddd6c4;border-radius:3px;box-shadow:inset -2px 0 0 #2e2a22}
  .gb-birch:after{content:'';position:absolute;top:0;left:2px;width:44px;height:44px;background:#7d9b52;border-radius:50%;box-shadow:-9px 10px 0 -4px #6d8a46,9px 10px 0 -4px #87a75e}
  .gb-yew{width:58px;height:90px}
  .gb-yew:before{content:'';position:absolute;bottom:0;left:25px;width:9px;height:38px;background:#4a3423;border-radius:3px}
  .gb-yew:after{content:'';position:absolute;top:0;left:3px;width:52px;height:56px;background:#274d27;border-radius:46% 54% 50% 50%;box-shadow:-11px 12px 0 -5px #1f4020,11px 12px 0 -5px #2f572f,0 6px 0 0 #b83b3b22}
  .gb-rowan{width:54px;height:92px}
  .gb-rowan:before{content:'';position:absolute;bottom:0;left:23px;width:8px;height:46px;background:#5d4630;border-radius:3px}
  .gb-rowan:after{content:'';position:absolute;top:0;left:3px;width:48px;height:50px;background:#4c7038;border-radius:50%;box-shadow:-10px 12px 0 -5px #42622f,10px 12px 0 -5px #557c41,6px 20px 0 -1px #c93a2e,-8px 24px 0 -1px #c93a2e,16px 8px 0 -1px #d44b4b}
  .gb-olive{width:58px;height:88px}
  .gb-olive:before{content:'';position:absolute;bottom:0;left:22px;width:13px;height:40px;background:#5a4632;border-radius:40% 60% 4px 4px;transform:rotate(-3deg)}
  .gb-olive:after{content:'';position:absolute;top:0;left:2px;width:54px;height:50px;background:#6d7f52;border-radius:50%;box-shadow:-11px 12px 0 -5px #5f7046,11px 12px 0 -5px #7a8c5e,0 14px 0 -2px #66794a}
  .gb-laurel{width:50px;height:92px}
  .gb-laurel:before{content:'';position:absolute;bottom:0;left:21px;width:8px;height:46px;background:#4f3d2a;border-radius:3px}
  .gb-laurel:after{content:'';position:absolute;top:0;left:3px;width:44px;height:52px;background:#2f6030;border-radius:48% 52% 46% 54%;box-shadow:-9px 12px 0 -5px #285227,9px 12px 0 -5px #38703a,0 4px 0 0 #c9a25f33}
  .gb-cypress{width:34px;height:104px}
  .gb-cypress:before{content:'';position:absolute;bottom:0;left:14px;width:6px;height:16px;background:#3d2c1c}
  .gb-cypress:after{content:'';position:absolute;bottom:12px;left:2px;width:30px;height:90px;background:#1e4020;border-radius:50% 50% 50% 50%/62% 62% 38% 38%;box-shadow:inset -6px 0 0 #173318,inset 5px 0 0 #2a5229}
  .gb-elder{width:66px;height:90px}
  .gb-elder:before{content:'';position:absolute;bottom:0;left:28px;width:9px;height:42px;background:#66503a;border-radius:3px}
  .gb-elder:after{content:'';position:absolute;top:0;left:2px;width:62px;height:52px;background:#567a3c;border-radius:50%;box-shadow:-13px 13px 0 -5px #4c6d34,13px 13px 0 -5px #608748,10px 6px 0 -1px #e9e2c8,-12px 4px 0 -1px #e9e2c8,2px 16px 0 -1px #ded4b4}
  .gb-cedar{width:84px;height:92px}
  .gb-cedar:before{content:'';position:absolute;bottom:0;left:38px;width:9px;height:34px;background:#4a3423;border-radius:3px}
  .gb-cedar:after{content:'';position:absolute;top:6px;left:2px;width:80px;height:56px;background:#2c5e3a;border-radius:44% 56% 50% 50%;box-shadow:0 14px 0 -4px #26522f,-16px 22px 0 -8px #2c5e3a,16px 22px 0 -8px #26522f,0 -8px 0 -4px #38734a}
  .gb-hawthorn{width:52px;height:86px}
  .gb-hawthorn:before{content:'';position:absolute;bottom:0;left:22px;width:8px;height:42px;background:#54402c;border-radius:3px}
  .gb-hawthorn:after{content:'';position:absolute;top:0;left:2px;width:48px;height:48px;background:#4a7038;border-radius:50%;box-shadow:-10px 11px 0 -5px #3f612f,10px 11px 0 -5px #557c41,-4px 8px 0 -1px #f2d7da,8px 14px 0 -1px #eec9cd,14px 2px 0 -1px #f2d7da}
  .gb-banyan{width:96px;height:96px}
  .gb-banyan:before{content:'';position:absolute;bottom:0;left:42px;width:12px;height:48px;background:#5d4630;border-radius:4px;box-shadow:-30px 10px 0 -4px #54402c,30px 10px 0 -4px #54402c,-16px 16px 0 -5px #66503a,16px 16px 0 -5px #66503a}
  .gb-banyan:after{content:'';position:absolute;top:0;left:0;width:96px;height:52px;background:#3c6630;border-radius:50%;box-shadow:-16px 12px 0 -6px #355f27,16px 12px 0 -6px #47743a,0 12px 0 -2px #3f6b2f}
  .gb-fig{width:70px;height:90px}
  .gb-fig:before{content:'';position:absolute;bottom:0;left:30px;width:10px;height:40px;background:#6b5138;border-radius:3px}
  .gb-fig:after{content:'';position:absolute;top:0;left:2px;width:66px;height:54px;background:#4f7d33;border-radius:52% 48% 50% 50%;box-shadow:-13px 13px 0 -5px #446e2c,13px 13px 0 -5px #5c8c3e,4px 20px 0 -1px #7a4a6e,-10px 22px 0 -1px #8a5a7e}
  .gb-yggdrasil{width:150px;height:210px}
  .gb-yggdrasil:before{content:'';position:absolute;bottom:26px;left:66px;width:18px;height:104px;background:linear-gradient(#6d5636,#4a3423);border-radius:6px;box-shadow:-26px 66px 0 -6px #4a3423,26px 66px 0 -6px #4a3423}
  .gb-yggdrasil:after{content:'';position:absolute;top:0;left:0;width:150px;height:118px;background:radial-gradient(circle at 50% 60%,#4c7a38 0 34%,#3f6b2f 55%,#355f27 78%,transparent 79%);border-radius:50%;box-shadow:-34px 26px 0 -12px #457035,34px 26px 0 -12px #3f6b2f,0 -16px 0 -6px #557c41,0 30px 24px -18px #c9a25f}
  `;
  var style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);

  var SPECIES = [
    {king:'fauna',form:'fox',words:['fox','vulpine'],behavior:'dart'},
    {king:'fauna',form:'hare',words:['hare','rabbit','bunny'],behavior:'hop'},
    {king:'fauna',form:'snail',words:['snail','slug'],behavior:'crawl'},
    {king:'fauna',form:'bee',words:['bee','bumblebee','honeybee'],behavior:'flutter'},
    {king:'fauna',form:'butterfly',words:['butterfly','moth'],behavior:'flutter'},
    {king:'fauna',form:'frog',words:['frog','toad'],behavior:'hop'},
    {king:'flora',form:'fern',words:['fern','bracken','frond'],behavior:'sway'},
    {king:'flora',form:'mushroom',words:['mushroom','toadstool','fungus'],behavior:'sway'},
    {king:'flora',form:'poppy',words:['poppy','anemone','wildflower'],behavior:'sway'},
    {king:'tree',form:'oak',words:['oak'],behavior:'sway'},
    {king:'tree',form:'pine',words:['pine','fir','spruce','evergreen'],behavior:'sway'},
    {king:'tree',form:'ash',words:['ash'],behavior:'sway'},
    {king:'tree',form:'willow',words:['willow'],behavior:'sway'},
    {king:'tree',form:'birch',words:['birch'],behavior:'sway'},
    {king:'tree',form:'yew',words:['yew'],behavior:'sway'},
    {king:'tree',form:'rowan',words:['rowan'],behavior:'sway'},
    {king:'tree',form:'olive',words:['olive'],behavior:'sway'},
    {king:'tree',form:'laurel',words:['laurel','bay'],behavior:'sway'},
    {king:'tree',form:'cypress',words:['cypress'],behavior:'sway'},
    {king:'tree',form:'elder',words:['elder','elderberry'],behavior:'sway'},
    {king:'tree',form:'cedar',words:['cedar'],behavior:'sway'},
    {king:'tree',form:'hawthorn',words:['hawthorn','thorn'],behavior:'sway'},
    {king:'tree',form:'banyan',words:['banyan'],behavior:'sway'},
    {king:'tree',form:'fig',words:['fig','ficus','sycamore'],behavior:'sway'}
  ];
  function hash(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
  function classify(word){
    var w=String(word||'seed').toLowerCase().trim();
    if(w==='yggdrasil'||w==='world tree'||w==='world-tree') return {king:'tree',form:'yggdrasil',behavior:'sway',apex:true,h:hash(w)};
    for(var i=0;i<SPECIES.length;i++){var s=SPECIES[i];
      for(var j=0;j<s.words.length;j++){if(w===s.words[j]||w.indexOf(s.words[j])>=0) return {king:s.king,form:s.form,behavior:s.behavior,h:hash(w)};}}
    var h=hash(w); var spec=SPECIES[h%SPECIES.length];
    return {king:spec.king,form:spec.form,behavior:spec.behavior,h:h};
  }
  function grow(word){
    var c=classify(word);
    return {id:'gb-'+c.h.toString(36), kind:c.king+'/'+c.form, god:'demeter', seed:String(word),
      generation: c.apex?99:1, attrs:{hue:(c.h>>>3)%360, size:c.apex?1:.8+(c.h%50)/100},
      presentation:{template:c.form, vars:{}}, state:{stage:c.apex?'full':'young'}};
  }
  function render(el){
    var d=document.createElement('div');
    d.className='gb gb-'+el.presentation.template+' gb-'+(classify(el.seed).behavior);
    d.title=el.seed+' · '+el.kind;
    return d;
  }
  function scatter(container, words){
    words.forEach(function(w){ container.appendChild(render(grow(w))); });
  }
  window.GaiaBeings = { grow: grow, render: render, scatter: scatter, classify: classify,
    TREES: ['oak','pine','ash','willow','birch','yew','rowan','olive','laurel','cypress','elder','cedar','hawthorn','banyan','fig'], APEX: 'yggdrasil' };
})();
