// Key-in-the-padlock claymation (George 2026-12-19). Every time a key opens something (the studio door, a Nightmare Box,
// a Special Box, a gate on the lake walk, the dock) a clay padlock fills the screen: the key tumbles in, pushes into the
// keyhole, turns, and the shackle pops open and swings while the chain slides off and clay crumbs fall.
// Shot like stop-motion: poses on twos (12 a second), every exposure nudged a hair (clay boil). Tap or press a key to skip.
// play({keys:['copper'], lock:'iron', title:'The Studio key', done:'The studio door is open'}) -> Promise, resolves when it's over.
const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
let T=null,ready=null,renderer=null,scene=null,camera=null,lamp=null,ov=null,host=null,capH=null,capP=null,bump=null;

const KEYS={ // body colour, bow colour, metal-ness, flecks
  copper:{c:0xb5652e,bow:0xb5652e,metal:.35,rough:.55,fleck:'rgba(70,160,120,.55)',name:'copper'},
  blackwhite:{c:0x1f1c1b,bow:0xece6d8,metal:.15,rough:.7,skull:true,name:'black and white'},
  gold:{c:0xd9a62a,bow:0xd9a62a,metal:.55,rough:.38,fleck:'rgba(255,240,170,.5)',name:'gold'},
  lavender:{c:0x9088e8,bow:0x9088e8,metal:.05,rough:.8,fleck:'rgba(255,255,255,.35)',name:'lavender'}};
const LOCKS={ // padlock body
  iron:{base:'#58514b',dark:'rgba(30,24,20,.35)',light:'rgba(150,72,30,.4)',shackle:0x8d8a84},
  gate:{base:'#4b3e34',dark:'rgba(20,10,5,.35)',light:'rgba(170,85,30,.5)',shackle:0x7a6f66},
  nightmare:{stripes:['#f1ece2','#161414'],skin:'img/unlock/skin-nightmare.jpg',shackle:0x9a958e},
  special:{base:'#9288e6',skin:'img/unlock/skin-special.jpg',dark:'rgba(90,60,140,.35)',light:'rgba(255,255,255,.35)',shackle:0xd8cdf4}};

function tile(g,n,f){ for(const dx of [-n,0,n]) for(const dy of [-n,0,n]){ g.save();g.translate(dx,dy);f();g.restore() } }
function skinTex(o){ // clay skin: thumb dents and smears; rust or stripes underneath
  const n=256,cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d');
  if(o.stripes){ for(let i=0;i<8;i++){ g.fillStyle=o.stripes[i%2]; g.beginPath(); const x=i*n/8; g.moveTo(x-6+Math.random()*4,0); g.lineTo(x+n/8+Math.random()*4,0); g.lineTo(x+n/8+Math.random()*6-3,n); g.lineTo(x-4+Math.random()*6,n); g.fill() } }
  else { g.fillStyle=o.base; g.fillRect(0,0,n,n) }
  const dark=o.dark||'rgba(0,0,0,.25)', light=o.light||'rgba(255,255,255,.12)';
  for(let i=0;i<(o.stripes?120:260);i++){const c=Math.random()<.35?light:dark,x=Math.random()*n,y=Math.random()*n,r=Math.random()*3.2+.8;tile(g,n,()=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()})}
  for(let i=0;i<9;i++){const w=1+Math.random()*1.6,x=Math.random()*n,y=Math.random()*n,q=[Math.random()*50-25,Math.random()*50-25,Math.random()*70-35,Math.random()*70-35];tile(g,n,()=>{g.strokeStyle=dark;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+q[0],y+q[1],x+q[2],y+q[3]);g.stroke()})}
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;return t}
function bumpTex(){ if(bump) return bump; const n=256,cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d');
  g.fillStyle='#808080';g.fillRect(0,0,n,n);
  for(let i=0;i<900;i++){const x=Math.random()*n,y=Math.random()*n,r=Math.random()*5+1,d=Math.random()<.6;tile(g,n,()=>{const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,d?'rgba(0,0,0,.25)':'rgba(255,255,255,.2)');gr.addColorStop(1,'rgba(128,128,128,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill()})}
  for(let k=0;k<4;k++){const x=Math.random()*n,y=Math.random()*n,rot=Math.random()*.4;tile(g,n,()=>{g.strokeStyle='rgba(0,0,0,.18)';g.lineWidth=1; // a thumbprint
    for(let j=2;j<16;j+=2.2){g.beginPath();g.ellipse(x,y,j*1.3,j,rot,0,7);g.stroke()}})}
  bump=new T.CanvasTexture(cv);bump.wrapS=bump.wrapT=T.RepeatWrapping;return bump}
function clay(color,o={}){ return new T.MeshStandardMaterial({color,roughness:o.rough??.86,metalness:o.metal??0,map:o.map||null,bumpMap:bumpTex(),bumpScale:o.bump??1.6}) }
function wobble(geo,amt){ const p=geo.attributes.position,v=new T.Vector3(); // hand-made: nothing quite true
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const k=1+(Math.sin(v.x*23+v.z*11)+Math.cos(v.z*19-v.y*29+v.x*7))*amt;p.setXYZ(i,v.x*k,v.y*k+(Math.sin(v.x*31)*Math.cos(v.z*27))*amt*.6,v.z*k)}
  geo.computeVertexNormals();return geo}
function mesh(geo,mat){ const m=new T.Mesh(geo,mat); m.castShadow=m.receiveShadow=true; return m }

// ---------- the models ----------
const DEPTH=.42, BEV=.09, FRONT=DEPTH/2+BEV;
function holesFor(n){ return n>=4?[[-.27,.16],[.27,.16],[-.27,-.3],[.27,-.3]]:n===3?[[-.32,0],[0,0],[.32,0]]:n===2?[[-.22,-.04],[.22,-.04]]:[[0,-.06]] }
function keyhole(x,y){ const p=new T.Path(), r=.07, s=.03, b=-.17, dy=-Math.sqrt(r*r-s*s);
  p.moveTo(x-s,y+b); p.lineTo(x-s,y+dy); p.absarc(x,y,r,Math.atan2(dy,-s),Math.atan2(dy,s),true); p.lineTo(x+s,y+b); p.lineTo(x-s,y+b); return p }
function rrect(w,h,r){ const s=new T.Shape(), x=-w/2, y=-h/2; s.moveTo(x+r,y); s.lineTo(x+w-r,y); s.quadraticCurveTo(x+w,y,x+w,y+r); s.lineTo(x+w,y+h-r); s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h); s.quadraticCurveTo(x,y+h,x,y+h-r); s.lineTo(x,y+r); s.quadraticCurveTo(x,y,x+r,y); return s }
function buildLock(kind,n){
  const L=LOCKS[kind]||LOCKS.iron, g=new T.Group(), holes=holesFor(n);
  const w=n>=4?1.3:n===3?1.45:n===2?1.2:1.08, h=n>=4?1.22:.92;
  const sh=rrect(w,h,.2); holes.forEach(([x,y])=>sh.holes.push(keyhole(x,y)));
  const geo=new T.ExtrudeGeometry(sh,{depth:DEPTH,bevelEnabled:true,bevelThickness:BEV,bevelSize:.08,bevelSegments:6,curveSegments:20});
  geo.translate(0,0,-DEPTH/2); wobble(geo,.005);
  let tex; // ExtrudeGeometry UVs are in world units
  if(L.skin){ tex=new T.TextureLoader().load(new URL(L.skin,document.baseURI).href); tex.colorSpace=T.SRGBColorSpace; tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping; tex.repeat.set(1/w,1/h); tex.offset.set(.5,.5) }
  else { tex=skinTex(L); tex.repeat.set(1.6/w*1.2,1.2/h*1.1) }
  const body=mesh(geo,clay(kind==='special'?0xc4b8ff:0xffffff,{map:tex}));g.add(body);
  // the dark throat behind each keyhole, and a brass escutcheon ring round it
  const ring=clay(kind==='special'?0xf0e8ff:0xb8862e,{rough:.5,metal:.35,bump:.6});
  holes.forEach(([x,y])=>{ const back=new T.Mesh(new T.PlaneGeometry(.2,.32),new T.MeshBasicMaterial({color:0x050302})); back.position.set(x,y-.05,-.05); g.add(back);
    const e=mesh(wobble(new T.TorusGeometry(.115,.022,10,36),.01),ring); e.position.set(x,y-.02,FRONT+.005); e.scale.set(1,1.25,.6); g.add(e) });
  // the shackle: a fat clay U, pivoting on its left leg
  const span=Math.min(.36,w*.31), rise=.38, legDown=.26;
  const path=new T.CurvePath(); path.add(new T.LineCurve3(new T.Vector3(0,-legDown,0),new T.Vector3(0,rise,0)));
  path.add(new T.CubicBezierCurve3(new T.Vector3(0,rise,0),new T.Vector3(0,rise+span*1.35,0),new T.Vector3(span*2,rise+span*1.35,0),new T.Vector3(span*2,rise,0)));
  path.add(new T.LineCurve3(new T.Vector3(span*2,rise,0),new T.Vector3(span*2,-legDown,0)));
  const sm=mesh(wobble(new T.TubeGeometry(path,80,.085,14,false),.006),clay(L.shackle,{rough:.5,metal:.4,bump:.9}));
  const pivot=new T.Group(); pivot.position.set(-span,h/2,0); pivot.add(sm); g.add(pivot);
  // the chain threaded through the shackle, running off both sides of the frame
  const chain=new T.Group(), cm=clay(0x6b625a,{rough:.55,metal:.45,bump:.9}), top=h/2+rise+span*1.0;
  for(const side of [-1,1]) for(let i=0;i<7;i++){ const l=mesh(new T.TorusGeometry(.11,.032,8,22),cm); l.scale.set(1.5,1,1);
    l.position.set(side*(.05+i*.25),top+i*.11,(i%2?.02:-.02)); l.rotation.set(i%2?Math.PI/2:0,0,side*-.42); chain.add(l) }
  g.add(chain);
  return {g,body,pivot,chain,holes,w,h,crumbCol:kind==='nightmare'?0xf1ece2:kind==='special'?0x9f8ae0:0x7a4a2a}
}
function buildKey(id){
  const K=KEYS[id]||KEYS.copper, g=new T.Group(), m=clay(K.c,{rough:K.rough,metal:K.metal,bump:1.1,map:K.fleck?skinTex({base:'#ffffff',dark:'rgba(0,0,0,.12)',light:K.fleck}):null});
  const L=.5; // tip at the origin, the shaft runs back along +z to the bow
  const shaft=mesh(wobble(new T.CylinderGeometry(.034,.036,L,12),.01),m); shaft.rotation.x=Math.PI/2; shaft.position.z=L/2; g.add(shaft);
  const blade=mesh(new T.BoxGeometry(.03,.11,.2),m); blade.position.set(0,-.07,.13); g.add(blade);
  for(let i=0;i<3;i++){ const t=mesh(new T.BoxGeometry(.03,.05,.04),m); t.position.set(0,-.14+(i%2)*.02,.06+i*.07); g.add(t) }
  const collar=mesh(new T.TorusGeometry(.05,.022,8,20),m); collar.position.z=L-.02; g.add(collar);
  const bowM=K.skull?clay(K.bow,{rough:.75,bump:1.3}):m;
  if(K.skull){ // a bone-white clay skull for the Nightmare key
    const s=mesh(wobble(new T.SphereGeometry(.15,22,16),.02),bowM); s.scale.set(.42,1,.95); s.position.z=L+.14; s.position.y=.02; g.add(s);
    const jaw=mesh(new T.BoxGeometry(.06,.07,.15),bowM); jaw.position.set(0,-.1,L+.14); g.add(jaw);
    const hole=new T.MeshBasicMaterial({color:0x0a0808});
    for(const z of [-.05,.05]) for(const sx of [-1,1]){ const e=new T.Mesh(new T.SphereGeometry(.035,10,8),hole); e.scale.set(.5,1,1); e.position.set(sx*.058,.05,L+.14+z); g.add(e) }
  } else { const b=mesh(wobble(new T.TorusGeometry(.13,.048,12,30),.012),bowM); b.rotation.y=Math.PI/2; b.position.z=L+.15; g.add(b) }
  g.traverse(o=>{ if(o.isMesh&&o.material.map) o.material.map.repeat.set(.6,.6) });
  return g
}

// ---------- stage ----------
function css(){ if(document.getElementById('u3dcss')) return; const s=document.createElement('style'); s.id='u3dcss';
  s.textContent='.u3d{position:fixed;inset:0;z-index:58;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 42%,rgba(64,34,20,.96),rgba(6,3,2,.99) 70%);opacity:0;transition:opacity .3s;cursor:pointer;touch-action:none}'
  +'.u3d[hidden]{display:none!important}.u3d:not(.on){pointer-events:none}.u3d.on{opacity:1}.u3d canvas{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1}.u3d .cap,.u3d .skip{z-index:3}.u3d .grain{z-index:2}'
  +'.u3d .cap{position:absolute;left:0;right:0;bottom:calc(44px + env(safe-area-inset-bottom,0px));text-align:center;pointer-events:none;color:var(--bone,#f1e6d2);text-shadow:0 3px 10px #000}'
  +'.u3d .cap b{display:block;font-family:var(--clay,inherit);font-size:clamp(22px,4.4vw,38px);color:#ffcf7a;letter-spacing:.02em}'
  +'.u3d .cap span{display:block;margin-top:6px;font-size:15px;opacity:0;transition:opacity .4s}.u3d .cap span.on{opacity:1}'
  +'.u3d .skip{position:absolute;bottom:calc(18px + env(safe-area-inset-bottom,0px));left:50%;translate:-50% 0;font:700 11px/1 var(--mono,monospace);letter-spacing:.14em;text-transform:uppercase;color:rgba(241,230,210,.55);pointer-events:none}'
  +'.u3d .bgimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(5px) brightness(.48) saturate(1.15);transform:scale(1.08);transition:transform 9s linear;pointer-events:none}.u3d .bgimg.go{transform:scale(1.2)}.u3d .bgimg[hidden]{display:none}'
  +'.u3d .grain{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 50%,transparent 55%,rgba(0,0,0,.55));mix-blend-mode:multiply}';
  document.head.appendChild(s) }
function stage(){
  if(ov) return; css();
  ov=document.createElement('div'); ov.className='u3d'; ov.hidden=true; ov.setAttribute('role','dialog'); ov.setAttribute('aria-label','Unlocking');
  ov.innerHTML='<img class="bgimg" alt=""><div class="cap" aria-live="polite"><b></b><span></span></div><div class="grain"></div><div class="skip">Tap to skip</div>';
  capH=ov.querySelector('.cap b'); capP=ov.querySelector('.cap span'); document.body.appendChild(ov);
}
function initGL(){
  if(renderer) return;
  renderer=new T.WebGLRenderer({alpha:true,antialias:true}); renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=T.PCFSoftShadowMap; renderer.outputColorSpace=T.SRGBColorSpace; renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.1;
  ov.insertBefore(renderer.domElement,ov.firstChild);
  camera=new T.PerspectiveCamera(30,1,.1,40);
}
function fit(){ const w=innerWidth,h=innerHeight; renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix() }

export function preload(){ if(!ready) ready=import(THREE_URL).then(m=>{T=m}); return ready }

// ---------- the shot ----------
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x), back=x=>{ x=Math.min(1,Math.max(0,x)); const c=1.9; return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2) };
const seg=(t,a,b)=>(t-a)/(b-a);
let running=null;
export async function play(o={}){
  if(running) return running;
  stage();
  const ids=(o.keys&&o.keys.length?o.keys:['copper']).slice(0,4);
  running=new Promise(resolve=>{
    let over=false, timer=0;
    const bi=ov.querySelector('.bgimg'); bi.classList.remove('go'); if(o.bg){ bi.src=o.bg; bi.hidden=false; setTimeout(()=>bi.classList.add('go'),60) } else bi.hidden=true;
    capH.textContent=o.title||''; capP.textContent=o.done||''; capP.classList.remove('on');
    ov.hidden=false; requestAnimationFrame(()=>ov.classList.add('on'));
    const finish=()=>{ if(over) return; over=true; clearTimeout(timer); ov.classList.remove('on'); removeEventListener('keydown',onKey,true); ov.removeEventListener('pointerdown',onTap);
      removeEventListener('resize',onResize);
      setTimeout(()=>{ ov.hidden=true; if(scene){ scene.traverse(m=>{ if(m.isMesh){ m.geometry.dispose(); if(m.material.map) m.material.map.dispose(); m.material.dispose() } }); scene=null } running=null; resolve() },320) };
    const onTap=e=>{ e.preventDefault(); e.stopPropagation(); finish() };
    const onKey=e=>{ if(['Escape','Enter',' '].includes(e.key)){ e.preventDefault(); e.stopPropagation(); finish() } };
    const onResize=()=>renderer&&fit();
    ov.addEventListener('pointerdown',onTap); addEventListener('keydown',onKey,true); addEventListener('resize',onResize);
    // three.js comes from the CDN; if it can't load in time the unlock just carries on without the film
    Promise.race([preload(),new Promise((_,no)=>setTimeout(no,6000))]).then(()=>{ if(over) return;
      try{ initGL(); fit(); shoot(ids,o,finish,t=>{timer=t}) }catch(e){ console.warn('unlock3d',e); finish() } }).catch(()=>finish());
  });
  return running;
}
function sfx(name,v){ try{ const s=window.__G&&window.__G.sfx; if(s&&s[name]) s[name](v) }catch(e){} }

// George 2026-12-19: each film matches the place it happens in. The scene's own art sits blurred behind, the light follows its time
// of day, and the lock hangs on something from that place: the studio's boarded, paint-splattered door, the box under the tree,
// the rusted shore gate, or the dock post. Snow falls outside in December.
const LIGHT={
  night:{sky:0x8fa6d8,hemi:.6,lamp:0xffc98a,li:44,rim:0x9cc0ff,ri:1.3,exp:1.05},
  dawn:{sky:0xffc8b0,hemi:.9,lamp:0xffb37a,li:46,rim:0xb8a8ff,ri:1,exp:1.12},
  day:{sky:0xfff2dc,hemi:1.25,lamp:0xfff1d6,li:50,rim:0xffffff,ri:.7,exp:1.18},
  dusk:{sky:0xff9c6a,hemi:.85,lamp:0xff9050,li:46,rim:0x8a7cff,ri:1.1,exp:1.08},
  indoor:{sky:0xffd2a0,hemi:.75,lamp:0xffb070,li:52,rim:0xff7a3a,ri:1,exp:1.1}};
function wood(base){ const t=skinTex({base:base||'#5a3a22',dark:'rgba(25,12,5,.45)',light:'rgba(210,160,110,.16)'}); t.repeat.set(.4,2.2); return t }
function buildEnv(o,lk,floor){
  const g=new T.Group(); scene.add(g); const bottom=floor.position.y, snow=!!o.snow&&o.place!=='tree', ticks=[];
  if(o.place==='door'){ // the studio's front door: boards, a paint-splattered wall and two planks nailed in an X
    for(let i=0;i<7;i++){ const b=mesh(wobble(new T.BoxGeometry(.5,4.4,.14,2,8,1),.01),clay(0xffffff,{map:wood(['#5c3b24','#4f321e','#664329'][i%3])})); b.position.set(-1.5+i*.5,.6,-1.3); b.rotation.z=(Math.random()-.5)*.02; g.add(b) }
    const paint=[0x5fae3c,0x7d3fa6,0xd2a12c];
    for(let i=0;i<14;i++){ const d=new T.Mesh(new T.SphereGeometry(.06+Math.random()*.12,14,10),clay(paint[i%3],{rough:.5,bump:.4})); d.scale.set(1+Math.random()*.6,.7+Math.random()*.5,.04); d.position.set(-1.7+Math.random()*3.4,-1+Math.random()*3.2,-1.22); g.add(d) }
    for(const a of [.52,-.52]){ const p=mesh(wobble(new T.BoxGeometry(3.9,.42,.13,10,2,1),.01),clay(0xffffff,{map:wood('#6b4a2c')})); p.position.set(0,.25,-1.1); p.rotation.z=a; g.add(p);
      for(const x of [-1.6,1.6]){ const n=mesh(new T.CylinderGeometry(.04,.04,.05,10),clay(0x3a3330,{metal:.5,rough:.5})); n.rotation.x=Math.PI/2; n.position.set(x*Math.cos(a),.25+x*Math.sin(a),-1.03); g.add(n) } } }
  else if(o.place==='tree'){ // George 2026-12-19: the real Xmas box art stands behind the lock, its own padlock hidden behind ours
    const sp=o.lock==='special', B=sp?{src:'img/box-special.png',w:240,h:222,lx:.30,ly:.59,H:3.3}:{src:'img/box-still.png?v=2',w:451,h:480,lx:.585,ly:.37,H:3.9};
    const tex=new T.TextureLoader().load(new URL(B.src,document.baseURI).href); tex.colorSpace=T.SRGBColorSpace;
    const W=B.H*B.w/B.h, art=new T.Mesh(new T.PlaneGeometry(W,B.H),new T.MeshStandardMaterial({map:tex,alphaTest:.5,roughness:.9,metalness:0,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:sp?.45:.25,color:sp?0xb8b0ff:0xffffff}));
    const a=.52, d=1.5, right=new T.Vector3(Math.cos(a),0,-Math.sin(a)), back=new T.Vector3(-Math.sin(a),0,-Math.cos(a));
    art.rotation.y=a; art.position.copy(back.multiplyScalar(d)).addScaledVector(right,-(B.lx-.5)*W*1.25).add(new T.Vector3(0,-.2+(B.ly-.5)*B.H*1.25,0));
    art.scale.setScalar(1.25); art.receiveShadow=true; g.add(art) }
  else if(o.place==='shore'){ // the rusted gate across the shore path
    const rust=clay(0xffffff,{map:skinTex(LOCKS.gate),rough:.7,metal:.3});
    for(let i=0;i<9;i++){ const b=mesh(wobble(new T.CylinderGeometry(.05,.055,4.6,10,8),.01),rust); b.position.set(-2+i*.5,.4,-1.05); g.add(b);
      const tip=mesh(new T.ConeGeometry(.09,.22,8),rust); tip.position.set(-2+i*.5,2.75,-1.05); g.add(tip) }
    for(const y of [-1.15,1.75]){ const r=mesh(wobble(new T.BoxGeometry(4.6,.12,.1,12,1,1),.01),rust); r.position.set(0,y,-.99); g.add(r) } }
  else if(o.place==='dock'){ // the last dock post, and the boards underfoot
    const post=mesh(wobble(new T.CylinderGeometry(.42,.46,5,20,10),.012),clay(0xffffff,{map:wood('#4a3020')})); post.position.set(0,.5,-1.35); g.add(post);
    for(let i=0;i<8;i++){ const b=mesh(wobble(new T.BoxGeometry(.55,.14,4,2,1,8),.01),clay(0xffffff,{map:wood(['#5a3a22','#4c301c'][i%2])})); b.position.set(-2.1+i*.6,bottom-.07,0); g.add(b) }
    floor.visible=false }
  if(snow){ // falling clay snow, and a cap of it on the lock
    const cap=mesh(wobble(new T.SphereGeometry(.5,20,10,0,Math.PI*2,0,Math.PI/2),.03),clay(0xf4f6fb,{rough:.9,bump:1})); cap.scale.set(lk.w*.95,.16,.62); cap.position.set(0,lk.h/2+.05,0); lk.g.add(cap);
    const N=160, flake=new T.InstancedMesh(new T.IcosahedronGeometry(.022,1),new T.MeshStandardMaterial({color:0xf4f6fb,roughness:.9}),N), m=new T.Matrix4(), P=[];
    for(let i=0;i<N;i++) P.push([Math.random()*7-3.5,Math.random()*6-2.5,Math.random()*4.5-2.5,.3+Math.random()*.4,Math.random()*6]);
    scene.add(flake);
    ticks.push(t=>{ P.forEach((q,i)=>{ let y=q[1]-t*q[3]; y=((y+2.5)%6+6)%6-2.5; m.makeTranslation(q[0]+Math.sin(t*.8+q[4])*.15,y,q[2]); flake.setMatrixAt(i,m) }); flake.instanceMatrix.needsUpdate=true }) }
  g.traverse(m=>{ if(m.isMesh){ m.castShadow=false; m.receiveShadow=true } });
  return t=>ticks.forEach(f=>f(t))
}

function shoot(ids,o,finish,setTimer){
  scene=new T.Scene();
  const L=LIGHT[o.time]||LIGHT.night, avg=new T.Color(o.avg||0x402818);
  renderer.toneMappingExposure=L.exp;
  scene.add(new T.HemisphereLight(new T.Color(L.sky).lerp(avg,.25),0x0b0a10,L.hemi));
  lamp=new T.SpotLight(L.lamp,L.li,14,.55,.6,1.3); lamp.position.set(-1.6,3.2,3.4); lamp.castShadow=true; lamp.shadow.mapSize.set(1024,1024); lamp.shadow.bias=-.0006; lamp.shadow.radius=3; scene.add(lamp,lamp.target);
  const rim=new T.DirectionalLight(L.rim,L.ri); rim.position.set(2.6,1.4,-2.4); scene.add(rim); // cold lake light from behind
  const fill=new T.PointLight(new T.Color(L.lamp).lerp(avg.clone().multiplyScalar(2.2),.6),3,6); fill.position.set(1.8,-.6,2); scene.add(fill);
  const n=ids.length, lk=buildLock(o.lock||'iron',n); scene.add(lk.g);
  // a soft shadow under everything so it doesn't float in a void
  const floor=new T.Mesh(new T.CircleGeometry(3,40),new T.ShadowMaterial({opacity:.45})); floor.rotation.x=-Math.PI/2; floor.position.y=-lk.h/2-.5; floor.receiveShadow=true; scene.add(floor);
  const envTick=buildEnv(o,lk,floor);
  // the keys, each flying in from its own corner
  const keys=ids.map((id,i)=>{ const k=buildKey(id); lk.g.add(k); const [hx,hy]=lk.holes[i]; const side=i%2?-1:1;
    return {k,hx,hy:hy-.02,from:new T.Vector3(hx+side*(1.9+Math.random()*.4),hy+1.1+Math.random()*.4,FRONT+2.2),spin:(Math.random()<.5?-1:1)*(2.2+Math.random()*1.6)} });
  // timings: the first key gets the full show, later keys go quicker
  const T0=.35, KEY1=1.9, KEYN=1.15;
  const beats=keys.map((_,i)=>{ const s=T0+(i?KEY1+(i-1)*KEYN:0), d=i?KEYN:KEY1; return {s,fly:s+d*.42,push:s+d*.62,turn:s+d*.9} });
  const tPop=beats[n-1].turn+.25, tSwing=tPop+.35, tEnd=tPop+1.9;
  const crumbs=[], cg=new T.Group(); scene.add(cg); const cm=clay(lk.crumbCol,{bump:2});
  const dist=n>=4?6.8:n>=2?6.4:5.9;
  const said={};
  let last=-1;
  const t0=performance.now();
  const frame=()=>{
    const real=(performance.now()-t0)/1000, t=Math.floor(real*12)/12; // on twos
    if(t!==last){ last=t;
      // camera: a slow push in, a hair of boil every exposure
      const push=ease(seg(t,0,tEnd));
      const r=(dist-.55*push)*Math.max(1,Math.pow(1.1/camera.aspect,.85)), a=.56-.08*push; camera.position.set(r*Math.sin(a)+(Math.random()-.5)*.012,.75+(Math.random()-.5)*.012,r*Math.cos(a)); camera.lookAt(0,.12,0);
      lamp.intensity=46*(1+(Math.random()-.5)*.07);
      keys.forEach((K,i)=>{ const b=beats[i], k=K.k, end=new T.Vector3(K.hx,K.hy,FRONT+.34), inn=new T.Vector3(K.hx,K.hy,FRONT-.3);
        k.visible=t>=b.s;
        if(t<b.fly){ const u=ease(seg(t,b.s,b.fly)), mid=new T.Vector3().lerpVectors(K.from,end,.5).add(new T.Vector3(0,.55,0));
          const p=new T.Vector3().copy(K.from).multiplyScalar((1-u)*(1-u)).addScaledVector(mid,2*u*(1-u)).addScaledVector(end,u*u); k.position.copy(p);
          k.rotation.set((1-u)*1.2,(1-u)*K.spin,(1-u)*K.spin*.6); const sq=1+.25*Math.sin(u*Math.PI); k.scale.set(1/Math.sqrt(sq),1/Math.sqrt(sq),sq) }
        else if(t<b.push){ const u=ease(seg(t,b.fly,b.push)); k.position.lerpVectors(end,inn,u); k.rotation.set(0,0,0); const sq=u>.8?.9:1; k.scale.set(1/Math.sqrt(sq),1/Math.sqrt(sq),sq) }
        else { k.position.copy(inn); k.scale.set(1,1,1); const u=back(seg(t,b.push+.08,b.turn)); k.rotation.set(0,0,-Math.PI/2*u) }
        if(t>=b.push&&!said['p'+i]){ said['p'+i]=1; sfx('squish',.7) }
        if(t>=b.turn-.08&&!said['t'+i]){ said['t'+i]=1; sfx('crack',.45) } });
      // the body jolts a little every time a key bites
      let jolt=0; beats.forEach(b=>{ const u=seg(t,b.turn-.1,b.turn+.15); if(u>0&&u<1) jolt+=Math.sin(u*Math.PI)*.035 });
      lk.g.rotation.z=jolt*(Math.random()<.5?-1:1); lk.g.position.y=-.2;
      // pop, swing, the chain slides off and crumbs fall
      const pu=back(seg(t,tPop,tPop+.25)), su=back(seg(t,tSwing,tSwing+.4));
      lk.pivot.position.y=lk.h/2+.27*pu; lk.pivot.rotation.y=1.0*su; lk.pivot.rotation.z=.12*su;
      if(t>=tPop){ if(!said.pop){ said.pop=1; sfx('crack',1); setTimeout(()=>sfx('thud'),120);
          for(let i=0;i<12;i++){ const c=mesh(wobble(new T.IcosahedronGeometry(.015+Math.random()*.02,1),.08),cm); c.position.set(lk.pivot.position.x+Math.random()*lk.w*.6,lk.h/2+.05,(Math.random()-.5)*.3);
            cg.add(c); crumbs.push({c,v:new T.Vector3((Math.random()-.5)*2.4,1.4+Math.random()*1.8,(Math.random()-.2)*1.6),r:new T.Vector3(Math.random()*8,Math.random()*8,0)}) } }
        const dt=t-tPop; lk.chain.position.set(0,-2.6*dt*dt-.2*dt,0); lk.chain.rotation.z=.25*dt;
        const cy=-lk.h/2-.62; crumbs.forEach(q=>{ const p=q.c.position; if(p.y>cy){ q.v.y-=9.8/12; p.addScaledVector(q.v,1/12); q.c.rotation.x+=q.r.x/12; q.c.rotation.y+=q.r.y/12; if(p.y<cy){ p.y=cy; q.c.scale.y=.55 } } });
        lk.body.scale.set(1+.05*Math.max(0,1-dt*5),1-.05*Math.max(0,1-dt*5),1) }
      if(t>=tSwing+.3) capP.classList.add('on');
      envTick(t); renderer.render(scene,camera) }
    if(real<tEnd) setTimer(setTimeout(frame,1000/24)); else finish() };
  frame();
}
