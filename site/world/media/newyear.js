// New Year 2027 decorations (George 2026-12-31): clay 2027 garland and fireworks on the cabin, garland and a party hat on the mask in the living room.
// They take themselves down after Sunday January 3, 2027, in the visitor's time. ?ny=0|1 forces them off or on.
// To remove for good: delete this file, img/newyear/ and the newyear.js line at the end of index.html and page.html.
(function(){
  var q=(/[?&]ny=(0|1)/.exec(location.search)||[])[1], END=new Date(2027,0,4), box=[];
  if(q==='0'||(q!=='1'&&new Date()>=END)) return;
  var css=document.createElement('style');
  css.textContent='.ny{position:absolute;inset:0;pointer-events:none;z-index:2}.ny img{position:absolute;display:block;height:auto;user-select:none;-webkit-user-drag:none}'
    +'#s-inside .ny .hat{filter:brightness(.72) drop-shadow(0 .3vh .3vh rgba(0,0,0,.6))}'
    +'.ny .fw{opacity:0;animation:nyburst var(--d) steps(1) var(--w) infinite;filter:drop-shadow(0 0 1.2vh var(--g))}'
    +'.ny.mid .fw{animation-duration:calc(var(--d)*.45)}'
    // stop-motion: six held poses, then it droops away
    +'@keyframes nyburst{0%{opacity:1;transform:scale(.12)}3%{transform:scale(.35) rotate(5deg)}6%{transform:scale(.62) rotate(-3deg)}9%{transform:scale(.86) rotate(2deg)}12%{transform:scale(1)}20%{opacity:1;transform:scale(1.03) rotate(3deg)}28%{opacity:1;transform:scale(1) rotate(-2deg)}35%{opacity:.7;transform:translateY(5%) scale(.97)}39%{opacity:.35;transform:translateY(11%) scale(.94)}43%,100%{opacity:0;transform:translateY(15%) scale(.9)}}'
    +'@media (max-aspect-ratio:4/5){.intro{left:53.8%}}'
    +'@media (prefers-reduced-motion:reduce){.ny .fw{animation:none}.ny .fw{opacity:1}}';
  document.head.appendChild(css);
  function put(scene,items){ var s=document.getElementById('s-'+scene); if(!s) return; var d=document.createElement('div'); d.className='ny'; d.setAttribute('aria-hidden','true');
    items.forEach(function(i){ var im=document.createElement('img'); im.src='img/newyear/'+i[0]+'.webp?v=1'; im.alt=''; im.className=i[1]; im.style.cssText='left:'+i[2]+'%;top:'+i[3]+'%;width:'+i[4]+'%;'+(i[5]||''); d.appendChild(im) });
    s.insertBefore(d,s.querySelector('.hot')); box.push(d) }
  function fw(n,x,y,w,d,wait,glow){ return ['fire-'+n,'fw',x,y,w,'--d:'+d+'s;--w:-'+wait+'s;--g:'+glow] }
  var R='rgba(255,90,60,.55)', G='rgba(255,205,90,.55)', S='rgba(120,230,110,.5)';
  put('exterior',[ fw('gold',3,13,11,7.1,1.2,G), fw('green',26.5,5,8.5,8.3,5.4,S), fw('red',73.5,6,11.5,6.7,.3,R), fw('green',84,20,10.5,7.9,3.1,S), fw('gold',57.5,3,7.5,9.1,7.2,G) ]);
  put('inside',[ ['hat','hat',47.2,3.5,5.4,'transform:rotate(-7deg)'] ]);
  // George 2026-12-31: the 2027 garland is nailed to the cabin. Each picture is a see-through piece of the scene itself, so its place is fixed
  // (left, top, width in % of the scene) and it follows the scene's picture: time of day outside, back door shut or open inside.
  var GAR={
    'cabin-night':[38.740,28.950,17.758],
    'cabin-dawn':[39.782,29.948,15.650],
    'cabin-day':[39.559,30.990,16.493],
    'cabin-dusk':[38.740,28.950,17.634],
    'room':[39.453,24.360,18.632],
    'room-open':[39.856,24.251,18.012]
  };
  function garland(scene,bg,pick){ var s=document.getElementById('s-'+scene), b=document.getElementById(bg), d=s&&s.querySelector('.ny'); if(!b||!d) return; var im=document.createElement('img'); im.alt=''; d.insertBefore(im,d.firstChild);
    function fit(){ var n=pick(b.getAttribute('src')||''), g=GAR[n]; im.style.display=g?'':'none'; if(!g) return; var u='img/newyear/'+n+'.webp?v=1'; if(im.getAttribute('src')!==u) im.setAttribute('src',u); im.style.left=g[0]+'%'; im.style.top=g[1]+'%'; im.style.width=g[2]+'%' }
    fit(); new MutationObserver(fit).observe(b,{attributes:true,attributeFilter:['src']}) }
  garland('exterior','extImg',function(u){ var m=/snow\/exterior(?:-(dawn|day|dusk))?\.jpg/.exec(u); return m?'cabin-'+(m[1]||'night'):'' });
  garland('inside','insideImg',function(u){ return /inside-open/.test(u)?'room-open':'room' });
  window.MIDX=.538; window.dispatchEvent(new Event('resize')); // a phone first looks a touch further left, so the whole 2027 shows beside the gifts stand
  // the sky goes wild for the first 13 minutes of 2027, and everything comes down on time even in a tab left open
  function tick(){ var n=new Date(), m=n-new Date(2027,0,1), on=m>=0&&m<13*6e4; box.forEach(function(d){ d.classList.toggle('mid',on); if(q!=='1'&&n>=END) d.remove() }); if(q!=='1'&&n>=END){ window.MIDX=0; css.remove() } }
  tick(); setInterval(tick,5000);
})();
