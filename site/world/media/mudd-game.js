// The daily MUDD game at the bottom of the lake (agreed with George 2027-01-02: 3,000 MUDD to each of a wallet's drowned Claysons, once a Pacific day).
// A drowned Clayson swings on its own chain and catches 13 lumps of MUDD as they sink. Old tapes and a hungry fish knock them off again. There is no losing, only longer.
// This file only draws and scores the game. It never signs, saves or pays: the page passes won(), which answers with the words to show.
// MUDDGAME.open({id, pics:[drawing, cut-out, portrait], need, intro, won:function(){ return Promise<{h,p}> }})
(function(){
  var $=function(id){ return document.getElementById(id) }, TAU=Math.PI*2, MAX=1.12;
  var ov, cv, cx, W=640, H=400, raf=0, last=0, O=null, G=null, KEYS={}, IMG={}, opener=null, turn=0;
  var KM={ArrowLeft:-1,a:-1,A:-1,ArrowRight:1,d:1,D:1};

  function img(u){ if(!IMG[u]){ IMG[u]=new Image(); IMG[u].src=u } return IMG[u] }
  function ok(i){ return i&&i.complete&&i.naturalWidth>0 }
  function clamp(v,a,b){ return Math.max(a,Math.min(b,v)) }
  function R(a,b){ return a+Math.random()*(b-a) }

  function build(){
    var css=document.createElement('style');
    css.textContent='#mudd{gap:10px;padding:10px;background:radial-gradient(ellipse at 50% 45%,rgba(8,52,54,.95),rgba(1,9,12,.98))}#mudd h2{font-size:clamp(22px,4.4vw,34px);color:#a5ece2}'+
      '#muddBox{position:relative;line-height:0}#muddCv{display:block;border-radius:16px;box-shadow:0 10px 30px #000;touch-action:none;cursor:grab;background:#0c2b2d}#muddCv:focus-visible{outline:3px solid #a5ece2;outline-offset:3px}'+
      '#muddHud{font-family:var(--clay);font-weight:700;font-size:17px;color:#e6fbf6;min-height:1.3em}'+
      '#muddSay{position:absolute;left:50%;top:50%;translate:-50% -50%;width:min(88%,400px);padding:16px 18px 18px;border-radius:22px;background:linear-gradient(180deg,#3d2a23,#24170f);box-shadow:inset 0 2px 1px rgba(255,236,214,.22),0 5px 0 #170d0a,0 12px 22px rgba(0,0,0,.55);font-size:15px;line-height:1.4;color:#f3e6d0}#muddSay[hidden]{display:none}'+
      '#muddSay h3{margin:0;font-family:var(--clay);font-size:22px;line-height:1.2}#muddSay p{margin:6px 0 0;max-width:none;font-size:15px}#muddSay .row{justify-content:center;margin-top:12px}#mudd>.row{margin:0;justify-content:center}@media(max-height:460px){#mudd{gap:5px;padding:6px}#mudd h2{display:none}#muddSay{padding:10px 14px 12px}#muddSay p{font-size:13px;margin-top:3px}}';
    document.head.appendChild(css);
    ov=document.createElement('div'); ov.className='overlay'; ov.id='mudd'; ov.hidden=true; ov.setAttribute('role','dialog'); ov.setAttribute('aria-modal','true'); ov.setAttribute('aria-labelledby','muddH');
    ov.innerHTML='<h2 id="muddH">Catch the MUDD</h2><div id="muddHud" role="status"></div><div id="muddBox"><canvas id="muddCv" tabindex="0" aria-label="A drowned Clayson on its chain. Swing it with the left and right arrow keys."></canvas><div id="muddSay" aria-live="polite"></div></div><div class="row"><button class="btn" type="button" id="muddX">Leave</button></div>';
    document.body.appendChild(ov); cv=$('muddCv'); cx=cv.getContext('2d');
    ov.addEventListener('click',function(e){ e.stopPropagation() }); $('muddX').addEventListener('click',close);
    function aim(e){ if(!G||!G.on) return; var r=cv.getBoundingClientRect(); G.want=clamp(Math.asin(clamp(((e.clientX-r.left)/r.width*W-G.px)/G.len,-.95,.95)),-MAX,MAX) }
    cv.addEventListener('pointerdown',function(e){ e.preventDefault(); cv.focus({preventScroll:true}); try{ cv.setPointerCapture(e.pointerId) }catch(x){} aim(e) }); cv.addEventListener('pointermove',aim);
    document.addEventListener('keyup',function(e){ delete KEYS[KM[e.key]] }); window.addEventListener('blur',function(){ KEYS={} });
    // capture: Escape and the arrows belong to the game while it is open, not to the lake behind it
    document.addEventListener('keydown',function(e){ if(ov.hidden) return;
      if(e.key==='Escape'){ e.preventDefault(); e.stopImmediatePropagation(); close(); return }
      if(e.key==='Tab'){ var f=[].slice.call(ov.querySelectorAll('canvas,button')).filter(function(x){ return x.offsetParent&&!x.disabled }), i=f.indexOf(document.activeElement); e.preventDefault(); f[(i+(e.shiftKey?f.length-1:1)+(i<0&&e.shiftKey?1:0))%f.length].focus(); return }
      if(KM[e.key]&&G&&G.on){ e.preventDefault(); e.stopImmediatePropagation(); KEYS[KM[e.key]]=1 } },true);
    window.addEventListener('resize',function(){ if(!ov.hidden) size() });
  }
  function size(){ var short=innerHeight<461, w=Math.min(innerWidth-20,900), h=Math.max(190,Math.min(innerHeight-(short?104:190),w*(innerWidth<innerHeight?1.45:.6))), d=Math.min(2,window.devicePixelRatio||1), ow=W, oh=H;
    w=Math.min(w,h*1.8); W=Math.round(w); H=Math.round(h); cv.style.width=W+'px'; cv.style.height=H+'px'; cv.width=W*d; cv.height=H*d; cx.setTransform(d,0,0,d,0,0);
    if(G){ G.fall.forEach(function(f){ f.x*=W/ow; f.y*=H/oh }); if(G.fish){ G.fish.x*=W/ow; G.fish.y*=H/oh } G.fx=[]; fit() } }
  // the ring on the block, the length of the chain and the size of the Clayson
  function fit(){ G.px=W/2; G.py=H*.865; G.fh=Math.min(H*.42,W*.5); G.len=Math.min(H*.44,W*.47) }

  function Game(){ return {on:false,a:0,v:0,b:0,u:0,want:0,t:0,got:0,stuck:[],fall:[],fx:[],fish:null,next:.3,fishAt:6,lastX:0,pop:null,won:false} }
  function collar(){ return {x:G.px+Math.sin(G.a)*G.len,y:G.py-Math.cos(G.a)*G.len} }
  function pop(s,c){ G.pop={s:s,c:c||'#e6fbf6',t:0} }
  function puff(x,y,c,n){ for(var i=0;i<n;i++) G.fx.push({x:x,y:y,vx:R(-60,60),vy:R(-70,10),r:R(2,6),t:0,c:c}) }
  function hud(){ var s=G.won?'All '+O.need+' caught':G.got+' of '+O.need+' MUDD caught', h=$('muddHud'); if(h.textContent!==s) h.textContent=s }
  // knocked off: lumps float away and have to be caught again
  function lose(n,why){ n=Math.min(n,G.stuck.length); for(var i=0;i<n;i++){ var s=G.stuck.pop(), c=collar(); puff(c.x+s.x*G.fh,c.y+s.y*G.fh,'#6d4c36',7) } G.got-=n; pop(n?why+' \u2212'+n:why,'#ffc48a'); hud() }

  function drop(){ var reach=Math.min(G.len*Math.sin(MAX)*.93,W/2-24), last=G.lastX, x=clamp(last+R(.35,1.25)*(Math.random()<.5?-1:1),-1,1); if(Math.abs(x-last)<.22) x=last>0?x-.5:x+.5; G.lastX=x;
    var tape=G.t>4&&!G.tape&&Math.random()<.3; G.tape=tape; // never two tapes in a row
    G.fall.push({k:tape?'tape':'mudd',x:G.px+x*reach,y:-30,p:R(0,6),n:Math.floor(R(0,3)),rot:R(0,6),s:R(.9,1.15),spin:R(-1,1)}) }

  function step(dt){ G.t+=dt; var k=KEYS[1]&&!KEYS[-1]?1:KEYS[-1]&&!KEYS[1]?-1:0;
    if(G.on){ if(k) G.want=clamp(G.want+k*2.3*dt,-MAX,MAX) } else G.want=Math.sin(G.t*.8)*(G.won?.34:.16);
    G.v+=(34*(G.want-G.a)-8.4*G.v)*dt; G.a=clamp(G.a+G.v*dt,-MAX-.05,MAX+.05);
    G.u+=(22*(clamp(G.v*.3,-.55,.55)-G.b)-6*G.u)*dt; G.b+=G.u*dt;
    G.fx=G.fx.filter(function(p){ p.t+=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vx*=.96; p.vy=p.vy*.96+14*dt; return p.t<1 });
    if(G.pop&&(G.pop.t+=dt)>1.3) G.pop=null;
    if(!G.on) return;
    var c=collar(), hit=G.fh*.3, by=c.y+G.fh*.06, lump=G.fh*.12, sp=H*(.25+.011*G.got);
    if((G.next-=dt)<=0){ drop(); G.next=1.12-.02*G.got }
    G.fall=G.fall.filter(function(f){ f.y+=sp*(f.k==='tape'?1.12:1)*dt; f.x+=Math.sin(G.t*2+f.p)*9*dt; f.rot+=f.spin*dt;
      if(Math.hypot(f.x-c.x,(f.y-by)*.85)<hit+lump*.35){
        if(f.k==='tape'){ puff(f.x,f.y,'#cfe9e4',8); lose(2,'An old tape!'); G.v+=(c.x-f.x>0?1:-1)*1.6; return false }
        G.got++; G.stuck.push({x:R(-.17,.17),y:R(-.2,.3),n:f.n,rot:f.rot,s:R(.75,1)}); puff(f.x,f.y,'#8a6044',6); pop('+1'); hud(); if(G.got>=O.need) win(); return false }
      if(f.y>H*.9){ puff(f.x,H*.9,f.k==='tape'?'#33433f':'#5b4030',8); return false } return true });
    if(!G.on){ G.fall=[]; return }
    // the fish crosses at the height where the Clayson is when it hangs straight up, so swinging low lets it pass
    if(!G.fish&&(G.fishAt-=dt)<=0){ var d=Math.random()<.5?1:-1; G.fish={d:d,x:d>0?-G.fh*.3:W+G.fh*.3,y:G.py-G.len-G.fh*.02,fed:false}; G.fishAt=R(7,10) }
    if(G.fish){ var s=G.fish; s.x+=s.d*W*.27*dt; if(!s.fed&&Math.hypot(s.x-c.x,s.y-by)<hit*.95){ s.fed=true; lose(1,'The fish took a bite!') } if(s.d>0?s.x>W+G.fh*.3:s.x<-G.fh*.3) G.fish=null } }

  function sprite(im,x,y,w,rot,sx,sy,sw,sh){ if(!ok(im)) return; var iw=sw||im.naturalWidth, ih=sh||im.naturalHeight, h=w*ih/iw; cx.save(); cx.translate(x,y); cx.rotate(rot||0); cx.drawImage(im,sx||0,sy||0,iw,ih,-w/2,-h/2,w,h); cx.restore() }
  function mudd(n,x,y,w,rot){ sprite(img('img/lake/mudd.webp?v=1'),x,y,w,rot,n*200,0,200,200) }
  function draw(){ var bg=img('img/bottom.jpg?v=3'), k=Math.max(W/1344,H/768), c=collar(), fh=G.fh, i;
    cx.fillStyle='#0c2b2d'; cx.fillRect(0,0,W,H); if(ok(bg)) cx.drawImage(bg,W/2-660*k,H-768*k,1344*k,768*k);
    // the chain, link by link, from the ring up to the collar
    var ch=img('img/lakebed/chain.webp?v=1'), cw=fh*.045, seg=cw*329/40; cx.save(); cx.translate(G.px,G.py); cx.rotate(G.a); cx.beginPath(); cx.rect(-cw,-G.len,cw*2,G.len+2); cx.clip(); if(ok(ch)) for(i=0;i*seg<G.len;i++) cx.drawImage(ch,-cw/2,-(i+1)*seg,cw,seg+1); cx.restore();
    sprite(img('img/lakebed/block.webp?v=2'),G.px,G.py+fh*.15,fh*.34,0);
    // the Clayson, held by the collar
    var me=O.pics.map(img), n=ok(me[0])?0:ok(me[1])?1:ok(me[2])?2:-1; cx.save(); cx.translate(c.x,c.y); cx.rotate(G.a*.55+G.b);
    if(n===0) cx.drawImage(me[0],-fh*.4722,-fh*.375,fh*.9444,fh);
    // a number that hasn't been redrawn yet: the top of its cut-out without the painted chain, or its portrait
    else if(n===1){ var w=me[1].naturalWidth, h=me[1].naturalHeight; cx.drawImage(me[1],0,0,w,h*.75,-fh*w/(h*.75)/2,-fh*.38,fh*w/(h*.75),fh) }
    else if(n===2){ cx.beginPath(); cx.arc(0,-fh*.1,fh*.27,0,TAU); cx.clip(); cx.drawImage(me[2],-fh*.27,-fh*.37,fh*.54,fh*.54) }
    G.stuck.forEach(function(s){ mudd(s.n,s.x*fh,s.y*fh,fh*.13*s.s,s.rot) }); cx.restore();
    G.fall.forEach(function(f){ if(f.k==='tape') sprite(img('img/vhs-tape.png'),f.x,f.y,fh*.27,Math.sin(f.rot)*.5); else mudd(f.n,f.x,f.y,fh*.17*f.s,f.rot) });
    if(G.fish){ var im=img('img/lake/fish.webp?v=2'), q=G.fish; cx.save(); cx.translate(q.x,q.y+Math.sin(G.t*5)*3); cx.scale(q.d,1); sprite(im,0,0,fh*.42,Math.sin(G.t*9)*.05); cx.restore() }
    G.fx.forEach(function(p){ cx.globalAlpha=(1-p.t)*.85; cx.fillStyle=p.c; cx.beginPath(); cx.arc(p.x,p.y,p.r*(1+p.t),0,TAU); cx.fill() }); cx.globalAlpha=1;
    // the same green water over everything
    var g=cx.createLinearGradient(0,0,0,H); g.addColorStop(0,'rgba(20,90,86,.20)'); g.addColorStop(1,'rgba(2,20,22,.26)'); cx.fillStyle=g; cx.fillRect(0,0,W,H);
    if(G.pop){ cx.font='700 '+Math.round(clamp(fh*.13,17,26))+'px Fredoka,system-ui,sans-serif'; cx.textAlign='center'; var t=G.pop.s, tw=cx.measureText(t).width/2+8, x=clamp(c.x,tw,W-tw), y=Math.max(28,c.y-fh*.46-G.pop.t*18); cx.lineWidth=5; cx.lineJoin='round'; cx.strokeStyle='rgba(0,0,0,.75)'; cx.strokeText(t,x,y); cx.fillStyle=G.pop.c; cx.fillText(t,x,y) } }
  function loop(t){ raf=requestAnimationFrame(loop); var dt=Math.min(.04,(t-last)/1000||0); last=t; step(dt); draw() }

  function panel(h,p,btn,act){ var s=$('muddSay'); s.innerHTML='<h3></h3><p></p>'+(btn?'<div class="row"><button class="btn green" type="button"></button></div>':''); s.querySelector('h3').textContent=h; s.querySelector('p').innerHTML=p; s.hidden=false;
    if(btn){ var b=s.querySelector('button'); b.textContent=btn; b.addEventListener('click',act); b.focus({preventScroll:true}) } }
  function play(){ $('muddSay').hidden=true; G.on=true; G.t=0; cv.focus({preventScroll:true}) }
  function win(){ var me=turn, o=O; G.on=false; G.won=true; G.fall=[]; G.fish=null; hud(); panel('#'+o.id+' is caked in it','Writing it down\u2026');
    o.won().then(function(r){ if(me!==turn||O!==o) return; $('muddX').style.visibility='hidden'; panel(r.h,r.p,'Done',close) }) }
  function close(){ if(!ov||ov.hidden) return; turn++; cancelAnimationFrame(raf); ov.hidden=true; KEYS={}; O=G=null; if(opener&&opener.isConnected) opener.focus({preventScroll:true}) }
  function open(o){ if(!ov) build(); if(!ov.hidden) return; turn++; opener=document.activeElement; O=o; O.need=o.need||13; G=Game(); KEYS={};
    o.pics.concat('img/bottom.jpg?v=3','img/lake/mudd.webp?v=1','img/vhs-tape.png','img/lake/fish.webp?v=2','img/lakebed/chain.webp?v=1','img/lakebed/block.webp?v=2').forEach(img);
    $('muddX').style.visibility=''; ov.hidden=false; size(); hud(); panel('#'+o.id+' is hungry',o.intro,'Start',play); last=performance.now(); cancelAnimationFrame(raf); raf=requestAnimationFrame(loop) }
  window.MUDDGAME={open:open,close:close,__state:function(){ return G }};
})();
