// The lake game (George 2026-12-23): every Clayson is a VHS cassette. Sinking is a throw off the dock, and the fishing net reels it back out.
// This file only draws and scores the games. It never signs or saves: the page passes sign(ids), and the record changes there.
// LAKEGAME.open({mode:'toss'|'net', ids, done, bulk, bg, thumb(id), say(ids), sign(ids), kept(ids), sfx(name)})
(function(){
  var $=function(id){ return document.getElementById(id) }, TAU=Math.PI*2;
  var ov, cv, cx, W=640, H=400, raf=0, O=null, G=null, last=0, busy=false, KEYS={}, IMG={}, TAPES={}, ptr=null, opener=null;
  // bg pictures are 1344x768: the far shore meets the water at y 470, the dock boards start at y 615
  var VIEW_TOP=330, HAND=[672,900], FAR=482, NEAR=604, RING=[64,21];

  function build(){
    var css=document.createElement('style');
    css.textContent='#lake{gap:9px;padding:12px 10px;background:radial-gradient(ellipse at 50% 45%,rgba(10,34,66,.95),rgba(2,5,14,.98))}#lake h2{font-size:clamp(22px,4.4vw,36px);color:#9fc6ff}#lake p{font-size:14px;min-height:4.5em;max-width:640px;display:grid;align-content:center}#lake p>span{display:block}@media(max-width:500px){#lake p{min-height:7.5em}}@media(max-height:420px){#lake{gap:4px;padding:6px 10px}#lake h2{font-size:18px}#lake p{font-size:12px;min-height:3em}#lake .btn{padding-top:5px;padding-bottom:5px}}'+
      '#lakeCv{display:block;border-radius:14px;box-shadow:0 10px 30px #000;touch-action:none;cursor:crosshair;background:#0b1c33}#lakeCv:focus-visible{outline:3px solid #9fc6ff;outline-offset:3px}'+
      '#lake .row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:0;min-height:44px}#lakeHud{font-family:var(--clay);font-weight:700;font-size:16px;color:#dff0ff;min-height:1.3em}';
    document.head.appendChild(css);
    ov=document.createElement('div'); ov.className='overlay'; ov.id='lake'; ov.hidden=true; ov.setAttribute('role','dialog'); ov.setAttribute('aria-modal','true'); ov.setAttribute('aria-labelledby','lakeH');
    ov.innerHTML='<h2 id="lakeH"></h2><p id="lakeP"></p><div id="lakeHud" aria-live="polite"></div><canvas id="lakeCv" tabindex="0"></canvas><div class="row"><button class="btn green" type="button" id="lakeSign"></button><button class="btn" type="button" id="lakeX">Leave</button></div>';
    document.body.appendChild(ov);
    cv=$('lakeCv'); cx=cv.getContext('2d');
    ov.addEventListener('click',function(e){ e.stopPropagation() });
    $('lakeX').addEventListener('click',close);
    $('lakeSign').addEventListener('click',sign);
    cv.addEventListener('pointerdown',function(e){ e.preventDefault(); cv.focus({preventScroll:true}); ptr=pt(e); if(G) G.tap(ptr) });
    cv.addEventListener('pointermove',function(e){ ptr=pt(e); if(G&&G.move) G.move(ptr) });
    var KM={ArrowLeft:'l',a:'l',ArrowRight:'r',d:'r',ArrowUp:'u',w:'u',ArrowDown:'d',s:'d'};
    document.addEventListener('keyup',function(e){ delete KEYS[KM[e.key]] });
    // capture: Escape and the arrows belong to the game while it is open, not to the cabin behind it
    document.addEventListener('keydown',function(e){ if(ov.hidden) return;
      if(e.key==='Escape'){ e.preventDefault(); e.stopImmediatePropagation(); close(); return }
      if(e.key==='Tab'){ var f=[cv,$('lakeSign'),$('lakeX')].filter(function(x){ return !x.hidden&&!x.disabled }), i=f.indexOf(document.activeElement); e.preventDefault(); f[(i+(e.shiftKey?f.length-1:1)+(i<0&&e.shiftKey?1:0))%f.length].focus(); return }
      if(document.activeElement!==cv) return;
      if(KM[e.key]){ e.preventDefault(); e.stopImmediatePropagation(); KEYS[KM[e.key]]=1 }
      else if(e.key===' '||e.key==='Enter'){ e.preventDefault(); e.stopImmediatePropagation(); if(G&&!e.repeat) G.tap(null) } },true);
    window.addEventListener('resize',function(){ if(!ov.hidden) size() });
  }
  function pt(e){ var r=cv.getBoundingClientRect(); return [(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H] }
  function size(){ var ow=W, oh=H, w=Math.min(innerWidth-20,860), h=Math.max(165,Math.min(innerHeight-(innerWidth<500?300:270),w*(innerWidth<innerHeight?1.1:.62))), d=Math.min(2,window.devicePixelRatio||1);
    w=Math.min(w,h*1.75); W=Math.round(w); H=Math.round(h); cv.style.width=W+'px'; cv.style.height=H+'px'; cv.width=W*d; cv.height=H*d; cx.setTransform(d,0,0,d,0,0);
    if(G&&G.resize) G.resize(W/ow,H/oh) }
  function load(u){ if(!IMG[u]){ IMG[u]=new Image(); IMG[u].src=u } return IMG[u] }
  function ok(i){ return i&&i.complete&&i.naturalWidth }
  function clamp(v,a,b){ return Math.max(a,Math.min(b,v)) }
  function txt(s,x,y,c,sz){ cx.font='700 '+(sz||20)+'px Fredoka,system-ui,sans-serif'; cx.textAlign='center'; var w=cx.measureText(s).width/2+8; x=clamp(x,w,Math.max(w,W-w)); cx.lineWidth=5; cx.lineJoin='round'; cx.strokeStyle='rgba(0,0,0,.75)'; cx.strokeText(s,x,y); cx.fillStyle=c||'#dff0ff'; cx.fillText(s,x,y) }
  var hold=0; // a message from signing stays up for a few seconds before the score line takes over again
  function hud(s,ms){ if(!ms&&performance.now()<hold) return; hold=ms?performance.now()+ms:0; var h=$('lakeHud'); if(h.innerHTML!==s) h.innerHTML=s }

  // one cassette, with the Clayson's face and number on its label
  function tape(id){ var T=TAPES[id]; if(T&&T.done) return T.c;
    var shell=load('img/vhs-tape.png'), th=O.thumb(id), face=load(th.src); if(!T){ T=TAPES[id]={c:document.createElement('canvas')}; T.c.width=360; T.c.height=252 }
    var x=T.c.getContext('2d'); x.clearRect(0,0,360,252);
    if(ok(shell)) x.drawImage(shell,0,0,360,252); else { x.fillStyle='#1c1c1e'; x.fillRect(0,0,360,252); x.fillStyle='#ead9bd'; x.fillRect(20,32,320,86) }
    if(ok(face)){ var s=face.naturalWidth/10; x.drawImage(face,th.col*s,th.row*s,s,s,28,36,78,78) }
    x.font='700 60px Fredoka,system-ui,sans-serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillStyle='#2a1a15'; x.fillText('#'+id,224,78,200);
    T.done=ok(shell)&&ok(face); return T.c }
  function drawTape(ids,x,y,w,rot,alpha){ cx.save(); cx.globalAlpha*=alpha==null?1:alpha; cx.translate(x,y); cx.rotate(rot||0); var h=w*.7, n=Math.min(5,ids.length);
    for(var i=n-1;i>=0;i--) cx.drawImage(tape(ids[i]),-w/2+(i%2?1:-1)*i*w*.03,-h/2-i*h*.17,w,h); cx.restore() }

  // splashes, ripples and drips, shared by both games
  var FXS=[];
  function splash(x,y,s){ for(var i=0;i<16;i++) FXS.push({k:'d',x:x,y:y,vx:(Math.random()*2-1)*110*s,vy:-(80+Math.random()*190)*s,r:(2+Math.random()*4)*s,t:0,life:.8}); for(i=0;i<3;i++) FXS.push({k:'r',x:x,y:y,r:16*s,t:-i*.16,life:1}) }
  function fx(dt){ FXS=FXS.filter(function(p){ p.t+=dt; if(p.t<0) return true; var a=1-p.t/p.life; if(a<=0) return false;
    if(p.k==='r'){ cx.strokeStyle='rgba(225,242,255,'+(a*.8).toFixed(2)+')'; cx.lineWidth=2.5; cx.beginPath(); cx.ellipse(p.x,p.y,p.r*(1+p.t*4),p.r*(1+p.t*4)*.34,0,0,TAU); cx.stroke() }
    else { p.vy+=420*dt; p.x+=p.vx*dt; p.y+=p.vy*dt; cx.fillStyle='rgba(205,232,255,'+a.toFixed(2)+')'; cx.beginPath(); cx.arc(p.x,p.y,p.r,0,TAU); cx.fill() } return true }) }

  // ===== the toss: tap once to fix the direction, tap again to fix the distance. Land it in the dark water and it sinks. A miss is pulled back in. =====
  function Toss(ids){ var left=ids.slice(), ph='x', t0=0, now=0, aim=0, fly=null, pop=null, tgt=null, end=false, v={};
    function view(){ var k=Math.max(H/(768-VIEW_TOP),W/1344); v={k:k,x:W/2-672*k,y:H-768*k} }
    function X(x){ return v.x+x*v.k } function Y(y){ return v.y+y*v.k }
    function reach(){ return Math.min(330,W/v.k/2-50) }
    function at(a,y){ return HAND[0]+a*(HAND[1]-y)/(HAND[1]-FAR) }
    function place(){ var r=reach()*.72; tgt=[672+(Math.random()*2-1)*r,FAR+24+Math.random()*(NEAR-FAR-52)] }
    function sweep(p){ return Math.sin((now-t0)*p) }
    function dist(){ return (FAR+NEAR)/2+(NEAR-FAR)/2*Math.cos((now-t0)*2.5) }
    function batch(){ return O.bulk?left:left.slice(0,1) }
    function name(b){ return b.length>1?'All '+b.length+' cassettes':'#'+b[0] }
    view(); place();
    return {left:left, resize:view,
      on:function(){ if(fly) return false; var y=ph==='x'?tgt[1]:dist(), x=at(ph==='x'?reach()*sweep(1.9):aim,y); return Math.hypot((x-tgt[0])/RING[0],(y-tgt[1])/RING[1])<.7 }, // is the aim over the dark water right now
      tap:function(){ if(!left.length||fly) return; if(ph==='x'){ aim=reach()*sweep(1.9); ph='y'; t0=now; O.sfx('tick') }
        else { var y=dist(), x=at(aim,y); fly={t:0,x:x,y:y,ids:batch(),hit:Math.hypot((x-tgt[0])/RING[0],(y-tgt[1])/RING[1])<1.15,splashed:false}; O.sfx('throw') } },
      step:function(dt){ now+=dt; view(); var b=O.bg&&load(O.bg); if(ok(b)) cx.drawImage(b,v.x,v.y,1344*v.k,768*v.k); else { cx.fillStyle='#16407a'; cx.fillRect(0,0,W,H) }
        var tw=W<500?96:130;
        if(left.length){ // the dark water, slowly turning
          var rx=RING[0]*v.k, ry=RING[1]*v.k, gx=X(tgt[0]), gy=Y(tgt[1]); cx.fillStyle='rgba(4,12,34,.62)'; cx.beginPath(); cx.ellipse(gx,gy,rx,ry,0,0,TAU); cx.fill();
          cx.strokeStyle='rgba(225,242,255,.85)'; cx.lineWidth=2.5; for(var i=0;i<3;i++){ cx.beginPath(); cx.ellipse(gx,gy,rx*(1-i*.28),ry*(1-i*.28),0,now*(1+i*.5)+i,now*(1+i*.5)+i+4.2); cx.stroke() } }
        if(left.length&&!fly){ var a=ph==='x'?reach()*sweep(1.9):aim; cx.strokeStyle='rgba(255,224,138,.95)'; cx.lineWidth=3; cx.setLineDash([9,7]); cx.beginPath(); cx.moveTo(X(at(a,768)),Y(768)); cx.lineTo(X(at(a,FAR)),Y(FAR)); cx.stroke(); cx.setLineDash([]);
          if(ph==='y'){ var dy=dist(), dx=at(a,dy); cx.fillStyle='rgba(255,224,138,.35)'; cx.beginPath(); cx.ellipse(X(dx),Y(dy),24*v.k,9*v.k,0,0,TAU); cx.fill(); cx.stroke() }
          drawTape(batch(),X(at(a,768)*.35+672*.65),H-tw*.42,tw,Math.sin(now*3)*.04) }
        if(fly){ fly.t+=dt; var F=.75, u=Math.min(1,fly.t/F), sx=X(672), sy=H-tw*.42, ex=X(fly.x), ey=Y(fly.y), sc=tw*(1-u*.62);
          if(u<1) drawTape(fly.ids,sx+(ex-sx)*u,sy+(ey-sy)*u-Math.sin(u*Math.PI)*H*.3,sc,u*TAU*1.5);
          else { if(!fly.splashed){ fly.splashed=true; splash(ex,ey,fly.ids.length>1?1.5:1); O.sfx('splash'); if(fly.hit) O.got(left.splice(0,fly.ids.length)); pop={t:0,x:ex,y:ey,s:fly.hit?(fly.ids.length>1?'They’re':'It’s')+' going down!':'Too shallow! Pull it back',c:fly.hit?'#dff0ff':'#ffd08a'} }
            var s=(fly.t-F)/1.1;
            if(fly.hit){ // tips up and slides under
              if(s<1){ cx.save(); cx.beginPath(); cx.rect(0,0,W,ey+2); cx.clip(); drawTape(fly.ids,ex,ey-sc*.1+s*sc*.9,sc,-.35-s*.4,1-s*.3); cx.restore() }
              else { fly=null; ph='x'; t0=now; place() } }
            else if(s<1){ var q=Math.max(0,(s-.35)/.65); cx.strokeStyle='rgba(240,230,210,.8)'; cx.lineWidth=1.5; cx.beginPath(); cx.moveTo(sx,sy); cx.lineTo(ex+(sx-ex)*q,ey+(sy-ey)*q); cx.stroke(); drawTape(fly.ids,ex+(sx-ex)*q,ey+(sy-ey)*q+Math.sin(now*9)*2,sc+(tw-sc)*q,Math.sin(now*6)*.12) }
            else { fly=null; ph='x'; t0=now } } }
        fx(dt); if(pop){ pop.t+=dt; if(pop.t<1.3) txt(pop.s,pop.x,Math.max(26,pop.y-34-pop.t*22),pop.c); else pop=null }
        if(left.length) hud(name(batch())+(!O.bulk&&O.ids.length>1?' &middot; '+(O.ids.length-left.length+1)+' of '+O.ids.length:'')+' &middot; '+(fly?'&hellip;':ph==='x'?'tap to set your aim':'tap to throw')) } } }

  // ===== the net: cassettes drift by under the water. Put the net over one and swing. A miss, or a clay fish, is just another try. =====
  function Net(ids){ var left=ids.slice(), swim=[], now=0, net={x:W/2,y:H*.5}, sw=null, up=null, pop=null, R=0;
    function rad(){ return clamp(H*.15,38,70) }
    function tw(){ return clamp(W*.19,74,130) }
    function add(k,id,spread){ var d=Math.random()<.5?-1:1, lanes=[.2,.36,.52,.68], used=swim.map(function(s){ return s.lane }), free=lanes.filter(function(l){ return used.indexOf(l)<0 }), lane=(free.length?free:lanes)[Math.floor(Math.random()*(free.length||4))];
      swim.push({k:k,id:id,d:d,lane:lane,x:spread?W*(.15+Math.random()*.7):d>0?-tw():W+tw(),y:0,v:W*(.1+Math.random()*.07)*(k==='fish'?1.6:1),p:Math.random()*6}) }
    function fill(spread){ var out=swim.filter(function(s){ return s.k==='tape' }).map(function(s){ return s.id }), wait=left.filter(function(id){ return out.indexOf(id)<0 });
      while(out.length<3&&wait.length){ var id=wait.shift(); out.push(id); add('tape',id,spread) }
      if(!swim.some(function(s){ return s.k==='fish' })) add('fish',0,false) }
    fill(true);
    function mesh(x,y,r,squash){ cx.save(); cx.translate(x,y); cx.scale(1,squash);
      cx.strokeStyle='rgba(60,36,20,.9)'; cx.lineWidth=Math.max(7,r*.14); cx.lineCap='round'; cx.beginPath(); cx.moveTo(r*.7,r*.7); cx.lineTo(r*.7+H*.5,r*.7+H*.9); cx.stroke(); cx.strokeStyle='#9a6538'; cx.lineWidth=Math.max(4,r*.08); cx.stroke();
      cx.save(); cx.beginPath(); cx.arc(0,0,r,0,TAU); cx.clip(); cx.strokeStyle='rgba(240,228,204,.72)'; cx.lineWidth=1.6; for(var i=-8;i<=8;i++){ var o=i*r*.25; cx.beginPath(); cx.moveTo(o-r,-r); cx.quadraticCurveTo(o+r*.1,0,o+r,r); cx.moveTo(o+r,-r); cx.quadraticCurveTo(o-r*.1,0,o-r,r); cx.stroke() } cx.restore();
      cx.strokeStyle='#5a3418'; cx.lineWidth=r*.15; cx.beginPath(); cx.arc(0,0,r,0,TAU); cx.stroke(); cx.strokeStyle='#b9824c'; cx.lineWidth=r*.07; cx.beginPath(); cx.arc(-1,-2,r,0,TAU); cx.stroke(); cx.restore() }
    function water(){ var b=O.bg&&load(O.bg); // open water beside the dock, from the same picture, so time of day matches
      if(ok(b)){ var k=Math.max(W/320,H/280), w=W/k, h=H/k; cx.drawImage(b,1016+(320-w)/2,486+(280-h)/2,w,h,0,0,W,H) } else { cx.fillStyle='#16407a'; cx.fillRect(0,0,W,H) }
      var g=cx.createLinearGradient(0,0,0,H); g.addColorStop(0,'rgba(6,20,52,.15)'); g.addColorStop(1,'rgba(3,10,30,.55)'); cx.fillStyle=g; cx.fillRect(0,0,W,H) }
    return {left:left, swim:function(){ return swim },
      resize:function(a,b){ net.x*=a; net.y*=b; swim.forEach(function(s){ s.x*=a; s.v*=a }) },
      move:function(p){ if(!sw&&!up){ net.x=p[0]; net.y=p[1] } },
      tap:function(p){ if(!left.length||sw||up) return; if(p){ net.x=p[0]; net.y=p[1] } sw={t:0,hit:false}; O.sfx('throw') },
      step:function(dt){ now+=dt; R=rad(); water();
        if(!sw&&!up){ var mv=W*.7*dt; if(KEYS.l) net.x-=mv; if(KEYS.r) net.x+=mv; if(KEYS.u) net.y-=mv; if(KEYS.d) net.y+=mv; net.x=clamp(net.x,0,W); net.y=clamp(net.y,0,H) }
        swim.forEach(function(s){ s.x+=s.d*s.v*dt; s.y=H*s.lane+Math.sin(now*1.4+s.p)*H*.035; cx.save();
          if(s.k==='tape'){ cx.fillStyle='rgba(2,8,26,.35)'; cx.beginPath(); cx.ellipse(s.x+8,s.y+tw()*.34,tw()*.5,tw()*.16,0,0,TAU); cx.fill(); drawTape([s.id],s.x,s.y,tw(),Math.sin(now+s.p)*.16,.82) }
          else { var f=load('img/lake/fish.webp?v=2'); if(ok(f)){ cx.translate(s.x,s.y); cx.scale(s.d,1); cx.globalAlpha=.75; var fw=tw()*.6; cx.drawImage(f,-fw/2,-fw*f.naturalHeight/f.naturalWidth/2,fw,fw*f.naturalHeight/f.naturalWidth) } }
          cx.restore() });
        swim=swim.filter(function(s){ var out=s.d>0?s.x>W+tw():s.x<-tw(); if(out&&s.k==='tape'){ var i=left.indexOf(s.id); if(i>=0) left.push(left.splice(i,1)[0]) } return !out }); // one that drifts off goes to the back of the line
        if(left.length) fill(false);
        cx.fillStyle='rgba(120,180,240,.10)'; for(var i=0;i<6;i++){ cx.beginPath(); cx.ellipse(((i*197+now*14)%(W+160))-80,H*(.1+i*.16),70,5,0,0,TAU); cx.fill() }
        if(sw){ sw.t+=dt; if(!sw.hit&&sw.t>.2){ sw.hit=true; splash(net.x,net.y,.9); O.sfx('splash');
            var c=swim.filter(function(s){ return Math.hypot(s.x-net.x,s.y-net.y)<R*1.02 }).sort(function(a,b){ return Math.hypot(a.x-net.x,a.y-net.y)-Math.hypot(b.x-net.x,b.y-net.y) }), t=c.filter(function(s){ return s.k==='tape' }).slice(0,1).map(function(s){ return s.id }); // one reel per cassette (George): the closest one
            if(t.length){ swim=swim.filter(function(s){ return s.id!==t[0] }); left.splice(left.indexOf(t[0]),1); up={t:0,ids:t}; sw=null; O.got(t) }
            else pop={t:0,x:net.x,y:net.y-R,s:c.length?'A clay fish. Back it goes':'Just water. Swing again',c:'#ffd08a'} }
          if(sw&&sw.t>.55) sw=null }
        if(up){ up.t+=dt; var z=clamp(up.t/1.2,0,1), ny=net.y-Math.sin(z*Math.PI*.5)*H*.12; if(Math.random()<.5) FXS.push({k:'d',x:net.x+(Math.random()*2-1)*R*.7,y:ny+R*.7,vx:0,vy:20,r:2+Math.random()*3,t:0,life:.7});
          mesh(net.x,ny,R*(1+z*.15),1); drawTape(up.ids,net.x,ny,Math.max(tw(),R*1.5)*(1+z*.15),Math.sin(now*5)*.08);
          txt('#'+up.ids[0]+', dripping wet!',net.x,Math.max(28,ny-R-16));
          if(up.t>1.5) up=null }
        else mesh(net.x,net.y,R*(sw?1-.22*Math.sin(Math.min(1,sw.t/.4)*Math.PI):1),sw?.8:.94);
        fx(dt); if(pop){ pop.t+=dt; if(pop.t<1.2) txt(pop.s,pop.x,Math.max(26,pop.y-pop.t*20),pop.c); else pop=null }
        if(left.length) hud('Netted '+(O.ids.length-left.length)+' of '+O.ids.length+' &middot; swing over a cassette') } } }

  function loop(t){ raf=requestAnimationFrame(loop); var dt=Math.min(.05,(t-last)/1000||0); last=t; if(G) G.step(dt) }
  function panel(){ var n=O.done.length, all=!G||!G.left.length, b=$('lakeSign'); b.hidden=!n; b.disabled=busy;
    b.textContent=busy?'Check your wallet…':'Sign to '+(O.mode==='toss'?'sink ':'keep ')+(n===1?'#'+O.done[0]:(all?'all ':'these ')+n);
    $('lakeP').innerHTML='<span>'+(n?O.say(O.done):O.bulk?'The whole stack in one throw. <b>Tap once</b> to aim, <b>tap again</b> to throw. Land it in the dark, swirling water.'
      :O.mode==='toss'?'<b>Tap once</b> to aim, <b>tap again</b> to throw. Land it in the dark, swirling water and it sinks. A miss is just another try.':'Your cassettes are drifting under the dock. <b>Swing the net</b> over one to reel it out. A miss is just another try.')+'</span>';
    if(n&&all){ hud(O.mode==='toss'?'Splash! Not sunk until you sign.':'Reeled in! Not out until you sign.'); if(!busy) b.focus({preventScroll:true}) } }
  function sign(){ if(busy||!O||!O.done.length) return; var o=O, ids=O.done.slice(); busy=true; panel();
    o.sign(ids).then(function(){ busy=false; if(O===o){ O.done=[]; close() } },function(e){ busy=false; if(O!==o) return;
      if(e==='connect'){ close(); return } panel(); hud(e&&e.say||'Not signed, so nothing changed. Try again when you’re ready.',6000) }) }
  function close(){ if(ov.hidden) return; cancelAnimationFrame(raf); ov.hidden=true; KEYS={}; FXS=[]; var o=O; O=G=null; if(o) o.kept(o.done.slice()); if(opener&&opener.isConnected) opener.focus({preventScroll:true}) }
  function open(o){ if(!ov) build(); if(busy) return; opener=document.activeElement; O=o; O.done=(o.done||[]).slice(); FXS=[]; ptr=null;
    O.got=function(g){ O.done=O.done.concat(g); panel() };
    $('lakeH').textContent=o.mode==='toss'?'Toss them in the lake':'The fishing net'; cv.setAttribute('aria-label',o.mode==='toss'?'The lake from the dock. Press Space to aim, then Space to throw.':'The water by the dock. Move the net with the arrow keys and press Space to swing.');
    load('img/vhs-tape.png'); o.ids.forEach(function(id){ load(o.thumb(id).src) });
    ov.hidden=false; size(); hold=0; hud(''); var rest=o.ids.filter(function(id){ return O.done.indexOf(id)<0 }); G=(o.mode==='toss'?Toss:Net)(rest);
    cv.focus({preventScroll:true}); panel(); last=performance.now(); cancelAnimationFrame(raf); raf=requestAnimationFrame(loop) }
  window.LAKEGAME={open:open,close:close,__state:function(){ return {G:G,O:O} }};
})();
