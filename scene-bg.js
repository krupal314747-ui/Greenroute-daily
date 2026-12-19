/* GreenRoute Daily: fixed scenic background for the app pages (sky, sun, clouds, birds, forest, traffic).
   Drop-in: add <script src="scene-bg.js"></script> just before </body> in app.html. No libraries needed. */
(function(){
  'use strict';
  if(window.__grBg){return}window.__grBg=1;
  var NS='http://www.w3.org/2000/svg';
  function rng(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

  /* ---------- vehicles (origin = bottom centre, facing right) ---------- */
  var wh='<circle cx="-28" cy="-10" r="10" fill="#0d1110"/><circle cx="28" cy="-10" r="10" fill="#0d1110"/><circle cx="-28" cy="-10" r="4" fill="#9aa5a1"/><circle cx="28" cy="-10" r="4" fill="#9aa5a1"/>';
  function car(c){return '<rect x="-46" y="-32" width="92" height="22" rx="9" fill="'+c+'"/><path d="M-26 -32L-12 -52H18L32 -32Z" fill="'+c+'"/><path d="M-17 -34L-9 -48H3V-34ZM8 -34V-48H15L25 -34Z" fill="#dff6ef" opacity=".85"/>'+wh+'<path d="M2 -30L-5 -20H0L-3 -12L6 -24H1Z" fill="#fde047"/>'}
  function bus(c){var w='';for(var i=0;i<5;i++){w+='<rect x="'+(-54+i*22)+'" y="-42" width="16" height="14" rx="3" fill="#dff6ef" opacity=".8"/>'}return '<rect x="-64" y="-50" width="128" height="40" rx="9" fill="'+c+'"/>'+w+'<circle cx="-38" cy="-10" r="10" fill="#0d1110"/><circle cx="38" cy="-10" r="10" fill="#0d1110"/><rect x="-60" y="-24" width="120" height="3" fill="#ecfdf5" opacity=".6"/>'}
  function scoot(c){return '<circle cx="-22" cy="-9" r="9" fill="none" stroke="#0d1110" stroke-width="5"/><circle cx="22" cy="-9" r="9" fill="none" stroke="#0d1110" stroke-width="5"/><path d="M-22 -9L-8 -26H8L22 -9M6 -26L10 -40H18" fill="none" stroke="'+c+'" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="0" cy="-48" r="7" fill="#e5e7eb"/><rect x="-6" y="-42" width="12" height="16" rx="5" fill="#1f2937"/>'}
  function cyc(c){return '<circle cx="-20" cy="-10" r="10" fill="none" stroke="#e5e7eb" stroke-width="3"/><circle cx="20" cy="-10" r="10" fill="none" stroke="#e5e7eb" stroke-width="3"/><path d="M-20 -10L-4 -28H10L20 -10M-4 -28L-8 -10H4M10 -28L8 -36" fill="none" stroke="'+c+'" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="0" cy="-48" r="7" fill="#f1f5f9"/><path d="M-3 -41L-4 -28M0 -41L8 -34" stroke="'+c+'" stroke-width="6" stroke-linecap="round"/>'}

  /* ---------- realistic trees (built once, reused with <use>) ---------- */
  var PAL=['#173f24','#1f5229','#2a6a31','#378039','#4a983f','#63ae4d','#82c35f'],PAL2=['#0f2f1b','#16422a','#1e5631','#2b6b3b'],WID=[1,1.25,.85,1.1];
  function mkTree(v){
    var r=rng(100+v*31),tk='',tips=[],fo='',blobs=[],i,wid=WID[v];
    function br(x,y,a,len,wd,d){
      var x2=x+Math.sin(a)*len,y2=y-Math.cos(a)*len;
      if(d<=2){tk+='<path d="M'+x.toFixed(1)+' '+y.toFixed(1)+'L'+x2.toFixed(1)+' '+y2.toFixed(1)+'" stroke-width="'+Math.max(.6,wd).toFixed(1)+'"/>'}
      if(d===3||d===4){tips.push([x2,y2,d])}
      if(d>=5){return}
      var n=d===0?3:(r()>.5?3:2);
      for(var k=0;k<n;k++){br(x2,y2,a+(k-(n-1)/2)*(.5+r()*.35)+(r()-.5)*.3,len*(.64+r()*.12),wd*.62,d+1)}
    }
    br(100,222,0,54+v*4,9,0);
    tips.forEach(function(t){var n=t[2]===3?3:2;for(var q=0;q<n;q++){blobs.push([t[0]+(r()-.5)*26,t[1]+(r()-.5)*24,13+r()*14])}});
    for(i=0;i<16;i++){blobs.push([100+(r()-.5)*110,150+(r()-.5)*90,17+r()*14])}
    blobs=blobs.map(function(b){return [Math.max(14,Math.min(186,100+(b[0]-100)*wid)),Math.max(22,Math.min(262,b[1])),b[2]]});
    function c(x,y,rad,f,o){return '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+rad.toFixed(1)+'" fill="'+f+'" opacity="'+o+'"/>'}
    blobs.forEach(function(b){fo+=c(b[0],b[1]+3,b[2]*1.25,PAL[r()>.5?0:1],.96)});
    blobs.forEach(function(b){var lt=(1-(b[0]-30)/150)*.5+(1-(b[1]-50)/200)*.5+(r()-.5)*.35,ix=Math.max(1,Math.min(5,Math.round(lt*6)));fo+=c(b[0],b[1],b[2],PAL[ix],1);b.push(ix)});
    blobs.forEach(function(b){fo+=c(b[0]-b[2]*.3,b[1]-b[2]*.35,b[2]*.55,PAL[Math.min(6,b[3]+2)],.9)});
    blobs.forEach(function(b,q){if(q%2){for(var s=0;s<2;s++){var an=r()*6.28;fo+=c(b[0]+Math.cos(an)*b[2]*.9,b[1]+Math.sin(an)*b[2]*.9,2+r()*2.4,PAL[Math.min(6,b[3]+1+(r()>.5?1:0))],.95)}}});
    return '<path d="M88 300C92 262 95 238 96 218H104C105 238 108 262 112 300Z" fill="url(#gtrg)"/><path d="M96 296L97 230M101 296L101 226M106 294L105 232" stroke="#2c2016" stroke-opacity=".35" fill="none"/><g stroke="#4a3623" stroke-linecap="round" fill="none">'+tk+'</g>'+fo;
  }
  function mkPine(v){
    var r=rng(500+v*13),fo='',t;
    function tier(cy,hw,hh){
      var R=[],L=[],k,f,xk,yk;
      for(k=1;k<=4;k++){f=k/4;xk=hw*f*(1+(r()-.5)*.22);yk=-hh+(hh+8)*f;R.push([xk,yk]);L.push([-hw*f*(1+(r()-.5)*.22),yk]);if(k<4){R.push([xk*.8,yk+(hh+8)/4*.5]);L.push([-xk*.8,yk+(hh+8)/4*.5])}}
      var P=[[0,-hh]].concat(R,[[hw*.5,4],[0,7],[-hw*.5,4]],L.reverse());
      return 'M'+P.map(function(p){return (100+p[0]).toFixed(1)+' '+(cy+p[1]).toFixed(1)}).join('L')+'Z';
    }
    for(t=0;t<9;t++){var cy=64+t*22,hw=15+t*8.5,hh=34+t*2,p=tier(cy,hw,hh);fo+='<path d="'+p+'" fill="'+PAL2[1+(t%2)]+'"/><path d="'+p+'" transform="translate('+(-hw*.16).toFixed(1)+' -2) scale(.72 .92)" transform-origin="100 '+cy+'" fill="'+PAL2[3]+'" opacity=".55"/>'}
    return '<path d="M95 300C97 270 98 240 99 110H101C102 240 103 270 105 300Z" fill="url(#gtrg)"/>'+fo;
  }

  /* ---------- scene markup ---------- */
  var defs='<linearGradient id="gtrg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d5d3f"/><stop offset=".55" stop-color="#4f3a26"/><stop offset="1" stop-color="#2f2217"/></linearGradient>',tv;
  for(tv=0;tv<6;tv++){defs+='<g id="gt'+tv+'">'+(tv<4?mkTree(tv):mkPine(tv))+'</g>'}
  var h='<defs>'+defs+'<radialGradient id="gsg"><stop offset="0" stop-color="#fff3b0"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></radialGradient><linearGradient id="grg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1000"><stop offset="0" stop-color="#fff3b0" stop-opacity=".3"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></linearGradient></defs>';
  var i,r=rng(3),x=0,rays='',cl='',bl='';
  [-62,-42,-24,-8,8,24,42,62].forEach(function(a,q){rays+='<path d="M0 0L'+(-18-q%3*10)+' 1000L'+(18+q%3*10)+' 1000Z" fill="url(#grg)" transform="rotate('+a+')"/>'});
  h+='<g transform="translate(1180 170)"><g style="mix-blend-mode:screen;filter:blur(7px)" opacity=".8">'+rays+'</g><circle r="200" fill="url(#gsg)" opacity=".9"/><circle r="48" fill="#fde68a"/></g>';
  for(i=0;i<5;i++){cl+='<g class="gc" style="animation:gcloud '+(40+i*9)+'s ease-in-out infinite alternate;animation-delay:-'+(i*7)+'s" opacity=".88"><ellipse cx="'+(120+i*340)+'" cy="'+(120+(i%2)*95)+'" rx="100" ry="27" fill="#fff"/><ellipse cx="'+(80+i*340)+'" cy="'+(136+(i%2)*95)+'" rx="62" ry="20" fill="#fff"/></g>'}
  h+=cl;
  while(x<1600){var w2=40+r()*70,bh=40+r()*130;bl+='<rect x="'+x+'" y="'+(730-bh)+'" width="'+w2+'" height="'+bh+'"/>';x+=w2+3}
  h+='<g fill="#2d8a78" opacity=".55">'+bl+'</g>';
  h+='<path d="M-100 760C100 650 360 730 600 690S980 620 1220 690 1500 680 1700 720V900H-100Z" fill="#2f9a5d"/><path d="M-100 800C200 740 460 790 760 760S1200 740 1700 790V900H-100Z" fill="#23824d"/>';
  h+='<rect y="808" width="1600" height="92" fill="#25423a"/><path d="M0 810H1600" stroke="#cbd5e1" stroke-opacity=".4" stroke-width="3"/><path d="M0 855H1600" stroke="#e2e8f0" stroke-opacity=".6" stroke-width="3" stroke-dasharray="30 24"/>';
  function veh(svg,y,d,o,sc){return '<g transform="translate(0 '+y+')"><g class="gv" style="animation:gdrive '+d+'s linear infinite;animation-delay:-'+(d*o).toFixed(1)+'s"><g transform="scale('+sc+')">'+svg+'</g></g></g>'}
  h+=veh(car('#34d399'),894,16,.15,.95)+veh(bus('#2dd4bf'),852,24,.5,.78)+veh(car('#60a5fa'),852,19,.8,.75)+veh(scoot('#a3e635'),894,14,.4,.85)+veh(cyc('#fb923c'),886,32,.2,1)+veh(cyc('#f472b6'),886,32,.72,1)+veh(bus('#34d399'),894,28,.88,.9);
  for(i=0;i<7;i++){var yb=110+((i*83)%280),d2=18+((i*37)%10)*1.6;h+='<g transform="translate(0 '+yb+')"><g class="gb" style="animation:gfly '+d2+'s linear infinite;animation-delay:-'+((i*5.3)%d2).toFixed(1)+'s"><g transform="scale('+(.8+((i*29)%10)/14).toFixed(2)+')"><g class="gwg" style="animation-delay:-'+(i*.13).toFixed(2)+'s"><path d="M0 0Q-9 -10 -22 -2M0 0Q9 -10 22 -2" fill="none" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/></g></g></g></g>'}

  /* forest: far, mid and near trees on both sides, fixed in place */
  var fr=rng(9),trees='',L=[{n:6,w:[6,9],b:[16,22],op:.6,bl:1,br:1},{n:4,w:[11,14],b:[5,12],op:.95,bl:0,br:1},{n:3,w:[20,26],b:[-7,1],op:1,bl:2.5,br:.8}];
  ['l','r'].forEach(function(sd){L.forEach(function(ly){for(var k=0;k<ly.n;k++){
    var xv=fr()*30,w=ly.w[0]+fr()*(ly.w[1]-ly.w[0]),b=ly.b[0]+fr()*(ly.b[1]-ly.b[0]),v=fr()<.3?4+Math.floor(fr()*2):Math.floor(fr()*4);
    trees+='<div class="gt" style="'+(sd==='l'?'left:'+(xv-3).toFixed(1):'right:'+(xv-3).toFixed(1))+'vw;bottom:'+b.toFixed(1)+'vh;width:'+w.toFixed(1)+'vw;opacity:'+ly.op+';filter:'+(ly.bl?'blur('+ly.bl+'px) ':'')+(ly.br<1?'brightness('+ly.br+')':'')+';transform:scaleX('+(fr()>.5?-1:1)+')"><svg viewBox="0 0 200 300" style="animation-delay:-'+(fr()*7).toFixed(1)+'s;animation-duration:'+(6+fr()*4).toFixed(1)+'s"><use href="#gt'+v+'"/></svg></div>';
  }})});

  var css='html,body{background:transparent!important;background-image:none!important}'+
  '#grbg{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:linear-gradient(180deg,#2a8fc0 0%,#5cc0c9 42%,#c4efdc 100%)}'+
  '#grbg .gsv{position:absolute;inset:0;width:100%;height:100%}'+
  '#grbg .gt{position:absolute}#grbg .gt svg{display:block;width:100%;height:auto;overflow:visible;transform-origin:50% 100%;animation:gsway 7s ease-in-out infinite}'+
  '@keyframes gsway{0%,100%{transform:rotate(-.6deg)}50%{transform:rotate(.6deg)}}'+
  '@keyframes gdrive{from{transform:translateX(-230px)}to{transform:translateX(1830px)}}'+
  '@keyframes gfly{from{transform:translateX(-90px)}to{transform:translateX(1700px)}}'+
  '@keyframes gcloud{from{transform:translateX(0)}to{transform:translateX(130px)}}'+
  '@keyframes gflap{0%,100%{transform:scaleY(1)}50%{transform:scaleY(-.65)}}'+
  '#grbg .gwg{transform-box:fill-box;transform-origin:50% 100%;animation:gflap .55s ease-in-out infinite}'+
  '#grbg .gmist{position:absolute;left:-10%;right:-10%;bottom:0;height:40%;background:linear-gradient(0deg,rgba(214,240,232,.3),transparent);animation:gmist 24s ease-in-out infinite alternate}'+
  '@keyframes gmist{from{transform:translateX(-3%)}to{transform:translateX(3%)}}'+
  '#grbg .gvig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(0,0,0,.35) 100%)}'+
  '#grbg .gnight{position:absolute;inset:0;background:rgba(3,14,22,.62);opacity:0;transition:opacity .5s}#grbg.dark .gnight{opacity:1}'+
  '@media (prefers-reduced-motion:reduce){#grbg *{animation:none!important}}';

  function mount(){
    var st=document.createElement('style');st.id='grbg-css';st.textContent=css;document.head.appendChild(st);
    var bg=document.createElement('div');bg.id='grbg';bg.setAttribute('aria-hidden','true');
    bg.innerHTML='<svg class="gsv" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">'+h+'</svg>'+trees+'<div class="gmist"></div><div class="gvig"></div><div class="gnight"></div>';
    document.body.insertBefore(bg,document.body.firstChild);
    return bg;
  }

  /* ---------- frosted glass: turn the app's opaque white panels see-through ---------- */
  function parse(c){var m=c&&c.match(/^rgba?\(([^)]+)\)/);if(!m){return null}var p=m[1].split(/[ ,\/]+/).filter(Boolean).map(parseFloat);return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1}}
  var SKIP={SCRIPT:1,STYLE:1,IMG:1,CANVAS:1,INPUT:1,SELECT:1,TEXTAREA:1,BUTTON:1,svg:1,path:1,circle:1,rect:1,g:1,use:1,text:1,line:1,polygon:1,ellipse:1};
  var busy=false,timer=0,bgEl;
  function glass(){
    busy=true;
    var done=document.querySelectorAll('[data-grg]'),k;
    for(k=0;k<done.length;k++){done[k].style.removeProperty('background-color');done[k].style.removeProperty('backdrop-filter');done[k].removeAttribute('data-grg')}
    var t=parse(getComputedStyle(document.body).color),dark=t&&((0.2126*t.r+0.7152*t.g+0.0722*t.b)/255>.6);
    bgEl.classList.toggle('dark',!!dark);
    var vw=window.innerWidth,vh=window.innerHeight,all=document.body.querySelectorAll('*');
    for(k=0;k<all.length;k++){
      var el=all[k];
      if(SKIP[el.tagName]||el.id==='grbg'||el.closest('#grbg')||el.closest('.leaflet-container')){continue}
      var cs=getComputedStyle(el),bg=parse(cs.backgroundColor);
      if(!bg||bg.a<.99){continue}
      var rc=el.getBoundingClientRect();
      if(rc.width<2||rc.height<2){continue}
      var area=rc.width*rc.height/(vw*vh);
      if(area<.12&&Math.max(bg.r,bg.g,bg.b)-Math.min(bg.r,bg.g,bg.b)>60){continue} /* keep small coloured chips and buttons solid */
      var a=(rc.width>=vw*.9&&rc.height>=vh*.9)?0:(area>=.12?.5:.88);
      el.style.setProperty('background-color','rgba('+bg.r+','+bg.g+','+bg.b+','+a+')','important');
      if(a>0&&a<.9){el.style.setProperty('backdrop-filter','blur('+(area>=.12?2:8)+'px) saturate(1.15)','important')}
      el.setAttribute('data-grg','1');
    }
    busy=false;
  }
  function later(ms){clearTimeout(timer);timer=setTimeout(glass,ms||220)}
  function start(){
    bgEl=mount();glass();
    /* scroll parallax: trees drift sideways as the page scrolls (near trees move most) */
    if(!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches)){
      var gts=[].slice.call(bgEl.querySelectorAll('.gt')).map(function(el){var o=parseFloat(el.style.opacity);return {el:el,k:(el.style.left?-1:1)*(o>=1?.12:(o>.9?.06:.03))}});
      var raf=0,sy=0;
      var move=function(){raf=0;var y=Math.min(sy,1500);gts.forEach(function(g){g.el.style.translate=(g.k*y).toFixed(1)+'px 0'})};
      window.addEventListener('scroll',function(){sy=window.pageYOffset||document.documentElement.scrollTop||0;if(!raf){raf=requestAnimationFrame(move)}},{passive:true});
    }
    var mo=new MutationObserver(function(){if(!busy){later(220)}});
    mo.observe(document.body,{childList:true,subtree:true});
    var tm=new MutationObserver(function(){later(450)});
    tm.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme']});
    tm.observe(document.body,{attributes:true,attributeFilter:['class','data-theme']});
    window.addEventListener('hashchange',function(){later(300)});
    window.addEventListener('resize',function(){later(300)});
  }
  if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',start)}else{start()}
})();
