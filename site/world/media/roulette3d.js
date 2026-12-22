// The Peddler's roulette wheel as a clay model (George 2026-12-14).
// A wooden clay bowl, 37 pressed-in pockets, a gold turret and a white clay ball.
// Shot like stop-motion: the wheel steps 12 poses a second, the ball 24 with smear ghosts while it's fast,
// every pose nudged a hair (clay boil). spin(r) always lands the ball in pocket r: 0 green, odd red, even black.
const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
const N=37, STEP=Math.PI*2/N;
let T,ready=null,renderer,scene,camera,host,rotor,ball,ghosts=[],lamp,timer=0,wheelA=0,ballLocal=0,ballR=.5,ballY=0,idle=true;

function tile(g,n,f){ for(const dx of [-n,0,n]) for(const dy of [-n,0,n]){ g.save();g.translate(dx,dy);f();g.restore() } }
function noiseTex(base,spots,dark,light){ // clay skin: thumb dents, smears, a few hairline cracks
  const n=256,cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d');
  g.fillStyle=base;g.fillRect(0,0,n,n);
  for(let i=0;i<spots;i++){const c=Math.random()<.5?light:dark,x=Math.random()*n,y=Math.random()*n,r=Math.random()*2.4+.4;tile(g,n,()=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()})}
  for(let i=0;i<10;i++){const w=1+Math.random()*1.6,x=Math.random()*n,y=Math.random()*n,q=[Math.random()*50-25,Math.random()*50-25,Math.random()*70-35,Math.random()*70-35];tile(g,n,()=>{g.strokeStyle=dark;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+q[0],y+q[1],x+q[2],y+q[3]);g.stroke()})}
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;return t}
let bump;
function bumpTex(){ if(bump) return bump; const n=256,cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d');
  g.fillStyle='#808080';g.fillRect(0,0,n,n);
  for(let i=0;i<900;i++){const x=Math.random()*n,y=Math.random()*n,r=Math.random()*5+1,d=Math.random()<.6;tile(g,n,()=>{const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,d?'rgba(0,0,0,.25)':'rgba(255,255,255,.2)');gr.addColorStop(1,'rgba(128,128,128,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill()})}
  for(let k=0;k<4;k++){const x=Math.random()*n,y=Math.random()*n,rot=Math.random()*.4;tile(g,n,()=>{g.strokeStyle='rgba(0,0,0,.18)';g.lineWidth=1; // a thumbprint
    for(let j=2;j<16;j+=2.2){g.beginPath();g.ellipse(x,y,j*1.3,j,rot,0,7);g.stroke()}})}
  bump=new T.CanvasTexture(cv);bump.wrapS=bump.wrapT=T.RepeatWrapping;return bump}
function clay(color,o={}){ return new T.MeshStandardMaterial({color,roughness:o.rough??.86,metalness:o.metal??0,map:o.map||null,bumpMap:bumpTex(),bumpScale:o.bump??1.6}) }
function wobble(geo,amt){ const p=geo.attributes.position,v=new T.Vector3(); // hand-made: nothing quite true
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const k=1+(Math.sin(v.x*23+v.z*11)+Math.cos(v.z*19-v.y*29+v.x*7))*amt;p.setXYZ(i,v.x*k,v.y+(Math.sin(v.x*31)*Math.cos(v.z*27))*amt*.6,v.z*k)}
  geo.computeVertexNormals();return geo}

function build(){
  scene=new T.Scene();
  camera=new T.PerspectiveCamera(30,1,.1,30);camera.position.set(0,2.75,2.2);camera.lookAt(0,-.08,.02);
  scene.add(new T.HemisphereLight(0xffe2b8,0x1a0c06,.75));
  lamp=new T.SpotLight(0xffc98a,40,10,.62,.55,1.4);lamp.position.set(-.5,3.4,.5);lamp.castShadow=true;lamp.shadow.mapSize.set(1024,1024);lamp.shadow.bias=-.0008;lamp.shadow.radius=3;scene.add(lamp,lamp.target);
  const rim=new T.DirectionalLight(0xff7a3a,.6);rim.position.set(2.5,1,-2);scene.add(rim); // candlelight from behind
  const wood=noiseTex('#4b2716',2200,'rgba(20,8,2,.2)','rgba(255,200,150,.07)');wood.repeat.set(3,1);
  // the bowl: rim, ball track, sloping apron down to the pockets
  const prof=[[1.06,-.16],[1.09,.07],[1.06,.15],[1.0,.16],[.97,.12],[.93,.08],[.88,.065],[.83,.04],[.77,.0],[.73,-.03],[.71,-.05],[.69,-.16]].map(([x,y])=>new T.Vector2(x,y));
  const bm0=clay(0xffffff,{map:wood});bm0.side=T.DoubleSide;const bowl=new T.Mesh(wobble(new T.LatheGeometry(prof,96),.004),bm0);bowl.receiveShadow=true;bowl.castShadow=true;scene.add(bowl);
  // eight brass deflectors on the apron
  const brass=clay(0xc9973a,{rough:.5,metal:.35,bump:.8});
  for(let k=0;k<8;k++){const a=k*Math.PI/4+.2,d=new T.Mesh(wobble(new T.OctahedronGeometry(.035,1),.02),brass);d.scale.set(1,.45,1.8);d.position.set(.8*Math.sin(a),.02,.8*Math.cos(a));d.rotation.y=a;d.castShadow=true;scene.add(d)}
  // the rotor: pockets, frets, cone, turret
  rotor=new T.Group();scene.add(rotor);
  const cols={g:clay(0x2f9a4a),r:clay(0xc8231c),b:clay(0x1e1716,{bump:2})},floor={g:clay(0x22743a),r:clay(0x941913),b:clay(0x120d0c,{bump:2})};
  for(let i=0;i<N;i++){const a=i*STEP,c=i===0?'g':i%2?'r':'b',t0=a-STEP/2-Math.PI/2;
    const band=new T.Mesh(wobble(new T.RingGeometry(.57,.7,3,1,t0,STEP),.002),cols[c]);band.rotation.x=-Math.PI/2;band.position.y=-.06;band.receiveShadow=true;rotor.add(band);
    const pk=new T.Mesh(new T.RingGeometry(.44,.57,3,1,t0,STEP),floor[c]);pk.rotation.x=-Math.PI/2;pk.position.y=-.085;pk.receiveShadow=true;rotor.add(pk)}
  const fretM=clay(0xb88a2c,{rough:.55,metal:.3,bump:.6});
  for(let i=0;i<N;i++){const a=i*STEP+STEP/2,f=new T.Mesh(new T.BoxGeometry(.014,.04,.13),fretM);f.position.set(.51*Math.sin(a),-.07,.51*Math.cos(a));f.rotation.y=a;f.castShadow=true;rotor.add(f)}
  const ringLip=new T.Mesh(new T.TorusGeometry(.7,.014,6,96),fretM);ringLip.rotation.x=Math.PI/2;ringLip.position.y=-.055;rotor.add(ringLip);
  const cone=new T.Mesh(wobble(new T.LatheGeometry([[.45,-.09],[.44,-.06],[.34,-.02],[.18,.03],[.08,.05],[0,.06]].map(([x,y])=>new T.Vector2(x,y)),64),.004),clay(0xffffff,{map:wood}));cone.castShadow=cone.receiveShadow=true;rotor.add(cone);
  const turret=new T.Group();rotor.add(turret);
  const post=new T.Mesh(new T.CylinderGeometry(.03,.045,.16,16),brass);post.position.y=.13;turret.add(post);
  const knob=new T.Mesh(new T.SphereGeometry(.035,16,12),brass);knob.position.y=.22;turret.add(knob);
  for(let k=0;k<4;k++){const a=k*Math.PI/2,arm=new T.Mesh(new T.CylinderGeometry(.012,.012,.2,8),brass);arm.rotation.z=Math.PI/2;arm.rotation.y=a;arm.position.set(.1*Math.cos(a),.12,-.1*Math.sin(a));turret.add(arm);
    const end=new T.Mesh(new T.SphereGeometry(.022,12,10),brass);end.position.set(.2*Math.cos(a),.12,-.2*Math.sin(a));turret.add(end)}
  turret.children.forEach(m=>m.castShadow=true);
  // the ball, and its smear ghosts
  const bm=clay(0xf2ebe0,{rough:.6,bump:.5});
  ball=new T.Mesh(new T.SphereGeometry(.036,20,14),bm);ball.castShadow=true;scene.add(ball);
  for(let k=0;k<4;k++){const g=new T.Mesh(new T.SphereGeometry(.03,12,10),new T.MeshBasicMaterial({color:0xf2ebe0,transparent:true,opacity:.32-k*.07,depthWrite:false}));g.visible=false;scene.add(g);ghosts.push(g)}
  // a soft shadow catcher under everything
  const sh=new T.Mesh(new T.CircleGeometry(1.5,48),new T.ShadowMaterial({opacity:.5}));sh.rotation.x=-Math.PI/2;sh.position.y=-.161;sh.receiveShadow=true;scene.add(sh);
  ballLocal=Math.floor(Math.random()*N)*STEP;ballR=.505;ballY=-.045;
}
function setBall(world,r,y){ball.position.set(r*Math.sin(world),y,r*Math.cos(world))}
function draw(){ renderer&&renderer.render(scene,camera) }
function pose(boil){ // one exposure: tiny nudges so the clay feels handled between frames
  if(boil){camera.position.x=(Math.random()-.5)*.006;camera.position.y=2.75+(Math.random()-.5)*.006;camera.lookAt(0,-.08,.02);lamp.intensity=40*(1+(Math.random()-.5)*.06)}
  draw()}

function init(el){
  host=el;build();
  renderer=new T.WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  const cv=renderer.domElement;cv.className='roul3d';host.appendChild(cv);host.classList.add('r3d');
  const fit=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();rest()};
  new ResizeObserver(fit).observe(host);fit();
}
function rest(){ rotor.rotation.y=wheelA;setBall(wheelA+ballLocal,ballR,ballY);ghosts.forEach(g=>g.visible=false);pose(false) }

export async function load(el){
  if(!ready) ready=(async()=>{T=await import(THREE_URL);init(el)})();
  return ready;
}
// spin so the ball drops into pocket r. done() fires once it has settled. Returns the run time in ms, or 0 if 3D isn't up.
export function spin(r,done){
  if(!renderer) return 0;
  clearTimeout(timer);
  const D=5600, TL=4300; // total, and when the ball is home
  const w0=wheelA, W=7.5+Math.random()*1.5;           // wheel turns ~1.3 revolutions, slowing
  const wheel=t=>w0+W*(1-Math.exp(-t/2.2))/(1-Math.exp(-D/1000/2.2));
  const end=r*STEP;
  // relative angle (ball minus wheel) eases from where it is to the pocket, after several laps the other way
  const laps=5+Math.floor(Math.random()*2);
  const rel0=ballLocal, relEnd=end-Math.PI*2*Math.ceil((end-rel0)/(Math.PI*2)+laps);
  // hops over the frets on the way in: random kicks that die away to nothing
  const kicks=[0,1,2,3].map(k=>({t:.66+k*.07+Math.random()*.03,a:(Math.random()<.5?-1:1)*(.18-k*.035)*(1+Math.random()*.6)}));
  const sm=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
  const relAt=s=>{let g=s>=1?0:Math.pow(1-s,2.4),v=relEnd+(rel0-relEnd)*g;
    kicks.forEach(k=>{const u=(s-k.t)/.09;if(u>0)v+=k.a*sm(u)*Math.max(0,1-(s-k.t)/(.98-k.t))});return v};
  const radAt=s=>{ if(s<.5) return {r:.91,y:.09};                                   // on the track
    if(s<.66){const u=sm((s-.5)/.16);return {r:.91-(.91-.505)*u,y:.09-(.09+.05)*u}}   // drops down the apron
    let y=-.05,r=.505;kicks.forEach((k,j)=>{const u=(s-k.t)/.07;if(u>0&&u<1){y+=Math.sin(u*Math.PI)*(.055-j*.011);r+=Math.sin(u*Math.PI)*(.04-j*.008)}});return {r,y} };
  const t0=performance.now();let lastW=-1,trail=[];idle=false;
  const tick=()=>{const t=Math.min(D,performance.now()-t0),s=Math.min(1,t/TL);
    // the wheel steps on twos, the ball on ones while it's fast
    const wt=Math.floor(t/(1000/12))*(1000/12);if(wt!==lastW){lastW=wt;wheelA=wheel(wt/1000)}
    rotor.rotation.y=wheelA;
    const rel=relAt(s),p=radAt(s),world=wheel(t/1000)+rel; // ball follows the true wheel so it never slips in its pocket
    setBall(world,p.r,p.y);
    trail.unshift([world,p.r,p.y]);trail=trail.slice(0,5);
    const fast=s<.6;ghosts.forEach((g,k)=>{const q=trail[k+1];g.visible=fast&&!!q;if(q){g.position.set(q[1]*Math.sin(q[0]),q[2],q[1]*Math.cos(q[0]));g.scale.setScalar(1-k*.12)}});
    pose(true);
    if(t<D) timer=setTimeout(tick,1000/24);
    else{ballLocal=end;ballR=.505;ballY=-.05;wheelA=wheel(D/1000);idle=true;rest();done&&done()} };
  tick();return D;
}
