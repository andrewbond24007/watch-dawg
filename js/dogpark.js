/* ---------- dog park (top-down Dobermans in a paddock) ---------- */
function dobie(kind,level){
 const evil=kind==='evil',good=kind==='good',sleep=kind==='sleep';
 const fur=sleep?'#34303f':'#0d0b14',tan=sleep?'#8a6a55':'#c46d2c';
 const eye=evil?'#ff2b2b':'#20d36a';
 let s='<svg viewBox="-12 -16 84 122" aria-hidden="true">';
 if(good&&level>=2)s+=`<ellipse cx="30" cy="42" rx="${level>=3?40:33}" ry="${level>=3?56:49}" fill="#b8ff9f" opacity="${level>=3?.3:.16}" stroke="#eaffd9" stroke-width="2" stroke-opacity=".8"/>`;
 if(evil&&level>=2)s+=`<ellipse cx="30" cy="42" rx="${level>=3?40:33}" ry="${level>=3?56:49}" fill="#ff1f3d" fill-opacity="${level>=3?.28:.16}" stroke="#ff3b3b" stroke-width="2.2" stroke-dasharray="${level>=3?'0':'5 4'}"/>`;
 s+='<ellipse cx="33" cy="58" rx="17" ry="31" fill="#000" opacity=".18"/>';
 s+=`<g class="legA"><rect x="10.5" y="27" width="7" height="14" rx="3.5" fill="${tan}"/><rect x="42.5" y="66" width="7" height="14" rx="3.5" fill="${tan}"/></g>`;
 s+=`<g class="legB"><rect x="42.5" y="27" width="7" height="14" rx="3.5" fill="${tan}"/><rect x="10.5" y="66" width="7" height="14" rx="3.5" fill="${tan}"/></g>`;
 s+=`<g class="tail"><rect x="27.5" y="77" width="5" height="12" rx="2.5" fill="${fur}"/></g>`;
 s+=`<ellipse cx="30" cy="55" rx="14.5" ry="26" fill="${fur}"/>`;
 s+='<path d="M30 34 L30 76" stroke="#fff" stroke-opacity=".08" stroke-width="2.4" stroke-linecap="round"/>';
 s+='<path d="M19.5 33 Q30 38.5 40.5 33 L40.5 38 Q30 43.5 19.5 38 Z" fill="var(--ring)"/>';
 if(evil&&level>=2)s+='<path d="M19.5 35.5 l-5 -1.8 l5 -1.8z M40.5 35.5 l5 -1.8 l-5 -1.8z M24.5 40 l-1.5 4.5 l3.8 -3.6z M35.5 40 l1.5 4.5 l-3.8 -3.6z M30 41.3 l-1.4 4.6 l2.8 0z" fill="#d6dbe3"/>';
 if(good&&level>=2)s+='<circle cx="30" cy="41.5" r="2.6" fill="#ffd84a" stroke="#c99a10" stroke-width=".8"/>';
 s+=`<path d="M23 27 L11.5 7 L26.5 19 Z" fill="${fur}"/><path d="M37 27 L48.5 7 L33.5 19 Z" fill="${fur}"/>`;
 s+='<path d="M22.6 23.5 L15.4 11 L25.4 19.4 Z" fill="#43263a"/><path d="M37.4 23.5 L44.6 11 L34.6 19.4 Z" fill="#43263a"/>';
 s+=`<path d="M21 33 L22.8 19 L27.4 2.5 L32.6 2.5 L37.2 19 L39 33 Q30 37.5 21 33 Z" fill="${fur}"/>`;
 s+=`<path d="M27.5 4.5 L32.5 4.5 L34 13 L26 13 Z" fill="${tan}"/><circle cx="25.4" cy="23.4" r="1.7" fill="${tan}"/><circle cx="34.6" cy="23.4" r="1.7" fill="${tan}"/>`;
 if(good&&level>=2)s+='<path d="M28.2 4 Q30 -6.5 31.8 4 Z" fill="#ff6f8f"/>';
 s+='<ellipse cx="30" cy="3.4" rx="2.9" ry="2.1" fill="#000"/>';
 if(sleep)s+='<path d="M22.8 19.6 L26 20.4 M37.2 19.6 L34 20.4" stroke="#8e88a6" stroke-width="1.4" stroke-linecap="round"/>';
 else{
  if(evil)s+=`<circle cx="24.6" cy="19.3" r="${level>=2?4:3}" fill="#ff2b2b" opacity="${level>=2?.5:.3}"/><circle cx="35.4" cy="19.3" r="${level>=2?4:3}" fill="#ff2b2b" opacity="${level>=2?.5:.3}"/>`;
  s+=`<path d="M22.4 17.8 L26.6 19.6 L23.2 20.8 Z" fill="${eye}"/><path d="M37.6 17.8 L33.4 19.6 L36.8 20.8 Z" fill="${eye}"/>`;
 }
 if(evil&&level>=3)s+='<path d="M24.5 22 Q15 18 15.5 8.5 Q20.5 16 27 17.5 Z" fill="#c4122f"/><path d="M35.5 22 Q45 18 44.5 8.5 Q39.5 16 33 17.5 Z" fill="#c4122f"/>';
 if(good&&level>=3)s+='<circle cx="30" cy="19" r="15" fill="none" stroke="#ffd84a" stroke-width="2.8" opacity=".95"/><path class="spark" d="M4 2 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6z" fill="#fff6b0"/><path class="spark s2" d="M52 30 l1.3 -3.2 l1.3 3.2 l3.2 1.3 l-3.2 1.3 l-1.3 3.2 l-1.3 -3.2 l-3.2 -1.3z" fill="#fff6b0"/>';
 return s+'</svg>';
}
let park={nodes:[],raf:0,w:0,h:0,last:0};
const FENCE=18;
function parkItems(){
 const o=[];
 W.crypto.forEach(c=>{const d=cryptoData[c.id];o.push({key:'c:'+c.id,label:c.s,name:c.n,pct:d?d.pct:null,c:c.c,item:{kind:'crypto',...c}});});
 W.stocks.forEach(s=>{o.push({key:'s:'+s.sym,label:s.tk,name:s.name,pct:pctFor(s),c:s.c,item:{kind:'stock',...s}});});
 W.metals.forEach(m=>{o.push({key:'m:'+m.sym,label:m.n,name:m.n,pct:pctFor(m),c:m.c,item:{kind:'metal',...m}});});
 return o;
}
function drawPaddock(){
 const box=$('park');let svg=box.querySelector('.fence');
 if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','fence');svg.setAttribute('aria-hidden','true');box.appendChild(svg);}
 const w=park.w,h=park.h,i1=7,i2=13;let posts='';
 const along=(x1,y1,x2,y2)=>{const len=Math.hypot(x2-x1,y2-y1),n=Math.max(2,Math.round(len/46));for(let k=0;k<=n;k++){const x=x1+(x2-x1)*k/n,y=y1+(y2-y1)*k/n;posts+=`<rect x="${(x-3.5).toFixed(1)}" y="${(y-3.5).toFixed(1)}" width="7" height="7" rx="1.5"/>`;}};
 along(10,10,w-10,10);along(w-10,10,w-10,h-10);along(w-10,h-10,10,h-10);along(10,h-10,10,10);
 svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
 svg.innerHTML=`
  <g class="deco"><g transform="translate(${w-52} ${h-50})"><ellipse cx="0" cy="3" rx="17" ry="11" fill="#000" opacity=".15"/><ellipse cx="0" cy="0" rx="16" ry="10.5" fill="#9aa3ad"/><ellipse cx="0" cy="-1" rx="11.5" ry="7" fill="#5fb3e8"/><ellipse cx="-3" cy="-3" rx="4" ry="1.6" fill="#fff" opacity=".6"/></g>
  <g transform="translate(46 ${h-44}) rotate(-24)"><path d="M-12 -2.2 h24 v4.4 h-24z M-14 -5 a3.2 3.2 0 1 0 0.01 0 M-14 1 a3.2 3.2 0 1 0 0.01 0 M14 -5 a3.2 3.2 0 1 0 0.01 0 M14 1 a3.2 3.2 0 1 0 0.01 0" fill="#f3ead8"/></g>
  <g transform="translate(${w*0.28} 46)" fill="#3f8a33" opacity=".55"><path d="M0 0 l-3 -9 l3 4 l1 -10 l2 10 l3 -5 l-2 10z"/></g><g transform="translate(${w*0.74} ${h*0.55})" fill="#3f8a33" opacity=".55"><path d="M0 0 l-3 -9 l3 4 l1 -10 l2 10 l3 -5 l-2 10z"/></g>
  <g transform="translate(${w*0.15} ${h*0.4})"><circle r="2.6" fill="#fff"/><circle r="1.1" fill="#ffd84a"/></g><g transform="translate(${w*0.62} ${h*0.2})"><circle r="2.6" fill="#fff"/><circle r="1.1" fill="#ffd84a"/></g><g transform="translate(${w*0.45} ${h*0.86})"><circle r="2.6" fill="#fff"/><circle r="1.1" fill="#ffd84a"/></g></g>
  <g fill="none" stroke="var(--fence)" stroke-width="3"><rect x="${i1}" y="${i1}" width="${w-2*i1}" height="${h-2*i1}" rx="14"/><rect x="${i2}" y="${i2}" width="${w-2*i2}" height="${h-2*i2}" rx="10"/></g>
  <g fill="var(--fence)" stroke="rgba(0,0,0,.18)" stroke-width="1">${posts}</g>`;
}
function syncPark(){
 const box=$('park');const rect=box.getBoundingClientRect();if(!rect.width)return;
 const resized=rect.width!==park.w||rect.height!==park.h;
 park.w=rect.width;park.h=rect.height;
 if(resized||!box.querySelector('.fence'))drawPaddock();
 const items=parkItems();
 const maxAbs=Math.max(1,...items.map(i=>Math.abs(i.pct??0)));
 items.forEach(i=>i.wt=i.pct==null?0.55:0.6+0.9*Math.sqrt(Math.abs(i.pct)/maxAbs));
 const sum=items.reduce((a,i)=>a+i.wt*i.wt,0)||1;
 const k=Math.sqrt((park.w-2*FENCE)*(park.h-2*FENCE)*0.34/(0.69*sum));
 const keep=new Map(park.nodes.map(n=>[n.key,n]));
 park.nodes=items.map(i=>{
  let n=keep.get(i.key);
  if(!n){n={key:i.key,x:FENCE+40+Math.random()*(park.w-2*FENCE-80),y:FENCE+40+Math.random()*(park.h-2*FENCE-80),ang:Math.random()*6.283,L:10,pause:0,tt:0,el:document.createElement('button')};
   n.el.className='dog';n.el.innerHTML='<span class="spr"></span><span class="say"></span><span class="tag num"></span>';box.appendChild(n.el);
   n.el.addEventListener('pointerdown',()=>{n.pause=performance.now()/1000+1.4;});
   n.el.addEventListener('click',()=>openDog(n.item));}
  keep.delete(i.key);
  n.tL=Math.max(58,Math.min(i.wt*k,Math.min(park.w,park.h)*0.4));
  const flat=i.pct!=null&&Math.abs(i.pct)<0.05;
  n.kind=i.pct==null||flat?'sleep':i.pct>0?'good':'evil';
  const mag=i.pct==null?0:Math.abs(i.pct);n.level=mag>=3?3:mag>=1?2:1;
  n.sp=n.kind==='sleep'?0:(n.kind==='good'?55+n.level*18:40+n.level*22);
  n.item=i.item;n.pct=i.pct;
  const sig=n.kind+n.level+i.label+(i.pct==null?'':i.pct.toFixed(2))+i.c;
  if(n.sig!==sig){n.sig=sig;
   n.el.className=`dog ${n.kind} lv${n.level}`;n.mode='wander';
   n.el.style.setProperty('--ring',colorVar(i.c));
   n.el.setAttribute('aria-label',`${i.name}: ${i.pct==null?'no data':fmtPct(i.pct)}. Open chart`);
   n.el.querySelector('.spr').innerHTML=dobie(n.kind,n.level);
   const ex=i.item.kind==='stock'?extFor(i.item):null;
   n.el.querySelector('.tag').innerHTML=`${esc(i.label)}<span>${i.pct==null?'zzz':fmtPct(i.pct)}</span>${ex?`<small class="ah">${ex.session==='pre'?'PM':'AH'} ${fmtPct(ex.chg)}</small>`:''}`;
  }
  return n;
 });
 keep.forEach(n=>n.el.remove());
 renderMovers(items);renderParkStatus();
 const need=!tdKey||(!Object.keys(quotes).length&&(W.stocks.length||W.metals.length));
 $('parkNotice').innerHTML=need?`<div class="notice">${tdKey?'Stocks and metals are still loading, or your data key isn’t returning prices.':'Stocks and metals are asleep because there’s no data key.'}<br><button id="toKey">Check data key</button></div>`:'';
 const tk=$('toKey');if(tk)tk.onclick=()=>{openEditor();setTimeout(()=>$('tdKey').scrollIntoView({behavior:'smooth',block:'center'}),350);};
 if(!park.raf){park.last=performance.now();park.raf=requestAnimationFrame(tick);}
}
function angDiff(a,b){let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d;}
/* ---- dog behaviour: wander, sniff, play, chase, fight, flee ---- */
function say(n,txt,ms=1200){const s=n.el.querySelector('.say');if(!s)return;s.textContent=txt;s.classList.remove('on');void s.offsetWidth;s.classList.add('on');clearTimeout(n.sayT);n.sayT=setTimeout(()=>s.classList.remove('on'),ms);}
function fx(kind,x,y,ms=1800){const e=document.createElement('div');e.className='fx '+kind;e.style.left=x+'px';e.style.top=y+'px';
 e.innerHTML=kind==='brawl'?'<i></i><i></i><i></i><i></i><b>✶</b><b>✶</b><b>✶</b>':'<span>♥</span><span>♥</span><span>♥</span>';$('park').appendChild(e);setTimeout(()=>e.remove(),ms);}
function resolveFight(a,b,t){
 const evil=a.kind==='evil'?a:b,good=evil===a?b:a;
 const evilWins=Math.abs(evil.pct||0)>Math.abs(good.pct||0)||(Math.abs(evil.pct||0)===Math.abs(good.pct||0)&&Math.random()<.5);
 const win=evilWins?evil:good,lose=evilWins?good:evil;
 win.mode='win';win.until=t+1.3;win.foe=null;win.cool=t+(win.kind==='evil'?16:9)+Math.random()*8;
 lose.mode='flee';lose.until=t+1.7;lose.foe=win;lose.cool=t+7+Math.random()*4;
 say(win,evilWins?'GRRR!':'WOOF!');say(lose,evilWins?'yelp!':'whimper');
}
function tick(now){
 const dt=Math.min(0.05,(now-park.last)/1000);park.last=now;const t=now/1000;
 const N=park.nodes,minX=FENCE,minY=FENCE,maxX=park.w-FENCE,maxY=park.h-FENCE;
 const awake=N.filter(n=>n.kind!=='sleep');
 // state changes and new social events
 for(const n of awake){
  if(!n.mode)n.mode='wander';
  if(n.mode!=='wander'&&t>n.until){
   if(n.mode==='fight'&&n.foe&&n.foe.mode==='fight')resolveFight(n,n.foe,t);
   else if(n.mode!=='fight'||!n.foe||n.foe.mode!=='fight'){if(n.mode==='chase')n.cool=t+10;n.mode='wander';n.tt=0;if(n.mode!=='flee')n.mate=null;}
  }
  if(n.mode==='wander'&&t>(n.cool||0)){
   if(n.kind==='evil'&&Math.random()<dt*(0.012+0.008*n.level)){
    const prey=awake.filter(o=>o.kind==='good'&&o.mode==='wander'&&t>(o.cool||0)).sort((x,y)=>Math.hypot(x.x-n.x,x.y-n.y)-Math.hypot(y.x-n.x,y.y-n.y))[0];
    if(prey){n.mode='chase';n.until=t+6;n.foe=prey;say(n,'GRRR');}
   }else if(Math.random()<dt*0.08){n.mode='sniff';n.until=t+0.8+Math.random()*1.5;}
  }
 }
 for(const n of N){
  n.L+=(n.tL-n.L)*0.08;const r=n.L*0.36;
  if(n.kind==='sleep'){n.v=0;continue;}
  let tx=null,ty=null,spd=n.sp,turnRate=n.kind==='good'?3.4:2.6;
  if(n.mode==='chase'&&n.foe&&N.includes(n.foe)&&n.foe.kind==='good'){
   const f=n.foe,d=Math.hypot(f.x-n.x,f.y-n.y);tx=f.x;ty=f.y;spd=n.sp*1.9;turnRate=5;
   if(d<(n.L+f.L)*0.8&&f.mode==='wander'){f.mode='alert';f.until=t+0.7;f.foe=n;say(f,'!?',800);}
   if(d<(n.L+f.L)*0.42&&f.mode!=='fight'&&f.mode!=='flee'){
    const cx=(n.x+f.x)/2,cy=(n.y+f.y)/2;[n,f].forEach(x=>{x.mode='fight';x.until=t+1.9;x.cx=cx;x.cy=cy;});n.foe=f;f.foe=n;fx('brawl',cx,cy,2000);buzz();
   }
  }else if(n.mode==='chase'){n.mode='wander';}
  if(n.mode==='fight'){
   const a=t*13+(n.kind==='evil'?0:Math.PI);n.x=n.cx+Math.cos(a)*n.L*0.2+(Math.random()-.5)*5;n.y=n.cy+Math.sin(a)*n.L*0.2+(Math.random()-.5)*5;
   n.ang+=dt*(n.kind==='evil'?10:-10);n.v=n.sp*2.2;continue;
  }
  if(n.mode==='alert'&&n.foe){n.ang+=Math.max(-7*dt,Math.min(7*dt,angDiff(n.ang,Math.atan2(n.foe.y-n.y,n.foe.x-n.x))));n.v=0;continue;}
  if(n.mode==='sniff'||n.mode==='win'){n.v=0;n.ang+=Math.sin(t*6+n.L)*dt*0.9;continue;}
  if(n.mode==='flee'&&n.foe){tx=n.x+(n.x-n.foe.x)*2;ty=n.y+(n.y-n.foe.y)*2;spd=n.sp*2.3;turnRate=7;}
  if(n.mode==='play'&&n.mate){n.pa+=dt*3.4;const R=(n.L+n.mate.L)*0.3;tx=n.pcx+Math.cos(n.pa+n.pside)*R;ty=n.pcy+Math.sin(n.pa+n.pside)*R;spd=n.sp*1.5;turnRate=8;}
  if(tx==null){
   if(!n.tx||t>n.tt||Math.hypot(n.tx-n.x,n.ty-n.y)<n.L*0.5){n.tx=minX+r+Math.random()*(maxX-minX-2*r);n.ty=minY+r+Math.random()*(maxY-minY-2*r);n.tt=t+2.5+Math.random()*4;}
   tx=n.tx;ty=n.ty;
  }
  let dx=tx-n.x,dy=ty-n.y;const dl=Math.hypot(dx,dy)||1;dx=dx/dl*120;dy=dy/dl*120;
  // walk around other dogs: push away and sidestep so they pass each other
  for(const o of N){if(o===n||(n.mode==='chase'&&o===n.foe)||o===n.mate)continue;
   const ex=n.x-o.x,ey=n.y-o.y,d=Math.hypot(ex,ey)||1,near=(n.L+o.L)*0.7;
   if(d<near){const f=(near-d)/near*200;dx+=ex/d*f-ey/d*f*0.7;dy+=ey/d*f+ex/d*f*0.7;}}
  const edge=n.L*0.7;
  if(n.x-minX<edge)dx+=(edge-(n.x-minX))*6;if(maxX-n.x<edge)dx-=(edge-(maxX-n.x))*6;
  if(n.y-minY<edge)dy+=(edge-(n.y-minY))*6;if(maxY-n.y<edge)dy-=(edge-(maxY-n.y))*6;
  const want=Math.atan2(dy,dx),turn=turnRate*dt;
  n.ang+=Math.max(-turn,Math.min(turn,angDiff(n.ang,want)));
  const bob=n.kind==='good'?1+0.2*Math.sin(t*6+n.L):1;
  n.v=t<n.pause?0:spd*bob*(0.55+0.45*Math.max(0,Math.cos(angDiff(n.ang,want))));
  n.x+=Math.cos(n.ang)*n.v*dt;n.y+=Math.sin(n.ang)*n.v*dt;
 }
 // good dogs that bump into each other play for a moment
 for(let i=0;i<awake.length;i++)for(let j=i+1;j<awake.length;j++){const a=awake[i],b=awake[j];
  if(a.kind==='good'&&b.kind==='good'&&a.mode==='wander'&&b.mode==='wander'&&t>(a.cool||0)&&t>(b.cool||0)&&Math.hypot(a.x-b.x,a.y-b.y)<(a.L+b.L)*0.65){
   const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;[a,b].forEach((x,k)=>{x.mode='play';x.until=t+2.4;x.mate=k?a:b;x.pcx=cx;x.pcy=cy;x.pa=Math.atan2(x.y-cy,x.x-cx)-k*Math.PI;x.pside=k*Math.PI;x.cool=t+10+Math.random()*5;});
   fx('hearts',cx,cy-12,1900);say(a,'yip!',900);
  }}
 // keep dogs from overlapping (except a fighting pair)
 for(let i=0;i<N.length;i++)for(let j=i+1;j<N.length;j++){const a=N[i],b=N[j];if(a.mode==='fight'&&a.foe===b)continue;
  let ex=b.x-a.x,ey=b.y-a.y,d=Math.hypot(ex,ey)||0.01;const m=(a.L+b.L)*0.4;
  if(d<m){const p=(m-d)/d*0.5;ex*=p;ey*=p;if(a.kind!=='sleep'){a.x-=ex;a.y-=ey;}if(b.kind!=='sleep'){b.x+=ex;b.y+=ey;}}}
 for(const n of N){
  const r=n.L*0.36;n.x=Math.max(minX+r,Math.min(maxX-r,n.x));n.y=Math.max(minY+r,Math.min(maxY-r,n.y));
  const L=n.L,W2=L*84/122;
  n.el.style.width=L+'px';n.el.style.height=L+'px';
  n.el.style.transform=`translate(${(n.x-L/2).toFixed(1)}px,${(n.y-L/2).toFixed(1)}px)`;
  n.el.style.zIndex=n.mode==='fight'?5:2;
  const spr=n.el.firstChild;spr.style.width=W2+'px';spr.style.left=((L-W2)/2)+'px';
  spr.style.transform=`rotate(${(n.ang*180/Math.PI+90).toFixed(1)}deg)`;
  const g=n.v>1?Math.max(0.12,Math.min(0.45,14/n.v)):0;
  n.el.style.setProperty('--gait',g?g.toFixed(2)+'s':'0s');n.el.classList.toggle('still',!g);
  n.el.classList.toggle('fighting',n.mode==='fight');n.el.classList.toggle('won',n.mode==='win');n.el.classList.toggle('sniffing',n.mode==='sniff');
  const tg=n.el.lastChild;tg.style.fontSize=Math.max(9,Math.min(14,L*0.15))+'px';
 }
 park.raf=activeTab==='park'?requestAnimationFrame(tick):0;
}

/* unusual moves: today's move against the asset's normal daily move (90-day volatility, saved by the refresh) */
let VOL={sd:{},at:0};
async function loadVol(){if(Date.now()-VOL.at<60*60e3)return;VOL.at=Date.now();try{const j=await fetch('/data/vol.json?t='+Math.floor(Date.now()/36e5)).then(r=>r.ok?r.json():null);if(j&&j.sd){VOL.sd=j.sd;renderRecap();}}catch(e){VOL.at=0;}}
function ySym(it){if(it.kind==='crypto')return (it.s||'')+'-USD';if(it.kind==='metal')return it.y||'';if(it.tk==='S&P 500')return '^GSPC';if(it.tk==='NDX')return '^NDX';return it.y||it.q||it.tk||'';}
// how many "normal days" today's move is; without a baseline (new listings, custom assets) a fixed guess of a
// normal day is used: 2% for stocks and metals, 4% for crypto, and no "× normal" figure is shown
const hasBase=i=>!!VOL.sd[ySym(i.item)];
function zOf(i){if(i.pct==null)return 0;const sd=VOL.sd[ySym(i.item)]||(i.item.kind==='crypto'?4:2);return Math.abs(i.pct)/sd;}
const zTxt=i=>hasBase(i)?`${zOf(i).toFixed(1)}× normal`:'unusual';
const isUnusual=i=>zOf(i)>=2&&Math.abs(i.pct)>=.5;
function renderRecap(){if(typeof renderTape==="function")renderTape();if(typeof renderCompact==="function")renderCompact();
 const el=$('recap');if(!el)return;loadVol();loadAI();
 const big=parkItems().filter(isUnusual).sort((a,b)=>zOf(b)-zOf(a)).slice(0,3);
 if(!big.length){el.hidden=true;return;}
 el.hidden=false;
 const p1=v=>(v>0?'+':'−')+Math.abs(v).toFixed(1)+'%';
 // the likeliest reason for the most unusual one, from the news it's mentioned in
 let why='';const am=aiOk()&&big.map(i=>(AIX.d.movers||[]).find(m=>m.sym===ySym(i.item))).find(Boolean);
 if(am){const t=am.text.length>110?am.text.slice(0,107)+'…':am.text;why=`<span class="rwhy">✨ ${esc(t)}</span>`;}else try{const r=pickReason(whyFor(big[0].item).direct);if(r){const t=calm(splitTag(r.text).body.split('\n')[0]);why=`<span class="rwhy">${esc(big[0].label)}: ${esc(t.length>90?t.slice(0,87)+'…':t)}</span>`;}}catch(e){}
 el.innerHTML=`<span class="rl">Unusual moves</span><span class="rcs">${big.map(i=>`<span class="rc">${esc(i.label)} <b class="${i.pct>0?'up':'down'}">${p1(i.pct)}</b><small>${zTxt(i)}</small></span>`).join(' ')}</span><span class="rw">Why ›</span>${why}`;
}
let moverFetch=0;
function renderMovers(items){
 const known=items.filter(i=>i.pct!=null).sort((a,b)=>b.pct-a.pct);
 const box=$('movers');
 if(!known.length){box.hidden=true;return;}box.hidden=false;
 box.innerHTML=known.map((i,ix)=>{const top=(isUnusual(i)||Math.abs(i.pct)>=1.5)?pickReason(whyFor(i.item).direct):null;return `<button class="mv" data-ix="${ix}" style="--c:${colorVar(i.c)}"><i></i><span class="mvn"><b>${esc(i.name)}</b>${i.label!==i.name?`<small>${esc(i.label)}</small>`:''}${isUnusual(i)?`<small class="unus">Unusual${hasBase(i)?' · '+zTxt(i):''}</small>`:''}${(ex=>ex?`<em class="why ahl">${extLabel(ex)} <b class="${ex.chg>0?'up':ex.chg<0?'down':''}">${fmtPct(ex.chg)}</b> · ${money(ex.price)}</em>`:'')(i.item.kind==='stock'?extFor(i.item):null)}${top?`<em class="why">${esc(splitTag(top.text).body.split('\n')[0])}</em>`:''}</span><span class="p num ${i.pct>0?'up':i.pct<0?'down':''}">${fmtPct(i.pct)}</span></button>`;}).join('');
 box.querySelectorAll('.mv').forEach(b=>b.addEventListener('click',()=>openChart(known[+b.dataset.ix].item)));
 const need=known.filter(i=>isUnusual(i)||Math.abs(i.pct)>=1.5).map(i=>i.item).filter(it=>{const c=ASSETNEWS[assetKey(it)];return !c||(!c.busy&&Date.now()-c.at>8*60e3);}).slice(0,6);
 if(need.length&&Date.now()-moverFetch>20e3){moverFetch=Date.now();Promise.all(need.map(it=>loadAssetNews(it))).then(()=>{if(activeTab==='park')renderMovers(parkItems());});}
}
addEventListener('resize',()=>{if(activeTab==='park')syncPark();});

/* ---------- dog profile: the dog faces you and explains its move ---------- */
// original front-facing Doberman, drawn in SVG; the mood follows the price move
function dogFace(mood,col){
 const B='#1d1a22',T='#b5652f',ear=mood==='sad'
  ?'<path d="M60 66 L10 58 L58 40 Z" fill="'+B+'"/><path d="M140 66 L190 58 L142 40 Z" fill="'+B+'"/><path d="M54 58 L22 55 L52 46 Z" fill="#6b3f33"/><path d="M146 58 L178 55 L148 46 Z" fill="#6b3f33"/>'
  :'<path d="M54 72 L40 6 L88 50 Z" fill="'+B+'"/><path d="M146 72 L160 6 L112 50 Z" fill="'+B+'"/><path d="M58 60 L48 22 L76 50 Z" fill="#6b3f33"/><path d="M142 60 L152 22 L124 50 Z" fill="#6b3f33"/>';
 const eyes=mood==='happy'
  ?'<path d="M70 92 Q80 82 90 92" stroke="#fff" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M110 92 Q120 82 130 92" stroke="#fff" stroke-width="4.5" fill="none" stroke-linecap="round"/>'
  :mood==='sad'
  ?'<circle cx="80" cy="94" r="8" fill="#fff"/><circle cx="120" cy="94" r="8" fill="#fff"/><circle cx="80" cy="97" r="4.5" fill="#2a1c14"/><circle cx="120" cy="97" r="4.5" fill="#2a1c14"/><path d="M70 88 L90 84" stroke="'+B+'" stroke-width="7" stroke-linecap="round"/><path d="M130 88 L110 84" stroke="'+B+'" stroke-width="7" stroke-linecap="round"/><path d="M68 80 L86 74" stroke="'+T+'" stroke-width="5" stroke-linecap="round"/><path d="M132 80 L114 74" stroke="'+T+'" stroke-width="5" stroke-linecap="round"/>'
  :'<circle cx="80" cy="92" r="8" fill="#fff"/><circle cx="120" cy="92" r="8" fill="#fff"/><circle cx="81" cy="93" r="4.5" fill="#2a1c14"/><circle cx="119" cy="93" r="4.5" fill="#2a1c14"/><circle cx="82.5" cy="91" r="1.4" fill="#fff"/><circle cx="120.5" cy="91" r="1.4" fill="#fff"/>';
 const brows=mood==='sad'?'':'<ellipse cx="78" cy="76" rx="7" ry="5" fill="'+T+'"/><ellipse cx="122" cy="76" rx="7" ry="5" fill="'+T+'"/>';
 const mouth=mood==='happy'
  ?'<path d="M84 132 Q100 148 116 132" stroke="#0d0b10" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M93 137 Q100 160 107 137 Z" fill="#e86b7a"/>'
  :mood==='sad'?'<path d="M88 144 Q100 134 112 144" stroke="#0d0b10" stroke-width="4" fill="none" stroke-linecap="round"/>'
  :'<path d="M90 138 Q100 142 110 138" stroke="#0d0b10" stroke-width="4" fill="none" stroke-linecap="round"/>';
 return `<svg viewBox="0 0 200 230" class="dogface ${mood}" aria-hidden="true"><path d="M58 150 Q100 176 142 150 L166 230 L34 230 Z" fill="${B}"/>
  <ellipse cx="82" cy="206" rx="13" ry="10" fill="${T}"/><ellipse cx="118" cy="206" rx="13" ry="10" fill="${T}"/>
  <g class="head">${ear}<path d="M50 72 Q50 38 100 36 Q150 38 150 72 L144 120 Q138 152 100 162 Q62 152 56 120 Z" fill="${B}"/>
  <path d="M72 112 Q100 98 128 112 L124 142 Q100 164 76 142 Z" fill="${T}"/>${brows}${eyes}<ellipse cx="100" cy="117" rx="12" ry="8.5" fill="#0d0b10"/><ellipse cx="96" cy="114.5" rx="3" ry="1.8" fill="#55505c"/>${mouth}</g>
  <path d="M56 152 Q100 178 144 152 L146 165 Q100 190 54 165 Z" fill="${col}"/><circle cx="100" cy="186" r="9" fill="#d9b13b"/><circle cx="100" cy="186" r="4" fill="#b8902a"/></svg>`;
}
let dogItem=null;
function dogPct(it){return it.kind==='crypto'?cryptoData[it.id]?.pct:pctFor(it);}
function dogLines(it,fetched){
 const pc=dogPct(it),ex=it.kind==='stock'?extFor(it):null,name=it.kind==='crypto'?it.n:it.name||it.n;
 const when=it.kind==='crypto'?'over the last 24 hours':it.kind==='stock'&&!usOpen()?'at the last close':'today';
 let first=pc==null?`I’m asleep: no price for ${name} yet.`:Math.abs(pc)<0.05?`I’m flat ${when}.`:`I’m ${pc>0?'up':'down'} ${Math.abs(pc).toFixed(1)}% ${when}`;
 if(pc!=null&&Math.abs(pc)>=0.05)first+=ex?`, and ${ex.chg>=0?'up':'down'} another ${Math.abs(ex.chg).toFixed(1)}% ${extLabel(ex).toLowerCase()}.`:'.';
 const w=whyFor(it,24),r=pickReason(w.direct),cut=t=>{const b=calm(splitTag(t).body.split('\n')[0]);return b.length>170?b.slice(0,167)+'…':b;};
 let why;
 if(r)why=`Here’s why: “${cut(r.text)}”`;
 else if(!fetched)why='Sniffing out why…';
 else if(w.broad[0])why=`Nothing about me specifically, but the wider market is moving: “${cut(w.broad[0].text)}”`;
 else why='I can’t find a news reason. It may just be the wider market drifting.';
 return {first,why,src:r?`${r.src==='news'?(r.source||'News'):SRC[r.src]?.n||r.src} · ${timeAgo(r.time)}`:''};
}
function renderDog(it,fetched){
 if(!dogItem||assetKey(dogItem)!==assetKey(it))return;
 const pc=dogPct(it),mood=pc==null?'neutral':pc>=1?'happy':pc<=-1?'sad':'neutral',L=dogLines(it,fetched);
 $('dogTitle').textContent=it.kind==='crypto'?`${it.n} (${it.s})`:(it.name||it.n);
 $('dogStage').innerHTML=`${dogFace(mood,colorVar(it.c))}<div class="bubble"><p>${esc(L.first)}</p><p>${esc(L.why)}</p>${L.src?`<small>${esc(L.src)}</small>`:''}</div>`;
 const w=whyFor(it,48),posts=w.direct.filter(isPost).slice(0,8),heads=w.direct.filter(p=>!isPost(p)).slice(0,6);
 $('dogPosts').innerHTML=(posts.length?`<h3>Recent posts</h3><div class="posts">${posts.map(p=>postCard(p,false)).join('')}</div>`:'')
  +(heads.length?`<h3>Headlines</h3><div class="posts">${heads.map(p=>postCard(p,false)).join('')}</div>`:'')
  +(!posts.length&&!heads.length?`<div class="empty">${fetched?'Nothing about '+esc(it.n||it.name)+' in the last 48 hours.':'Finding posts…'}</div>`:'')
  +'<p class="hint" style="margin-top:8px">Posts from Walter Bloomberg and Watcher Guru, the breaking-news accounts also on X (read from their public channels), plus news headlines from the last 48 hours.</p>';
}
function openDog(it){
 dogItem=it;buzz();openSheet('dogSheet');renderDog(it,false);
 loadAssetNews(it).then(()=>renderDog(it,true));
}
$('dogChart').addEventListener('click',()=>{const it=dogItem;closeSheet('dogSheet');setTimeout(()=>openChart(it),180);});

/* ---------- park gate: the first visit each day walks you in ---------- */
const gateDay=()=>new Date().toLocaleDateString('en-CA');
function gateMood(){
 const ps=parkItems().map(o=>o.pct).filter(v=>v!=null&&isFinite(v));
 const avg=ps.length?ps.reduce((a,b)=>a+b,0)/ps.length:0;
 const night=!usOpen();
 return {night,wx:avg<=-2?'storm':avg<=-0.3?'rain':avg<0.3?'cloudy':'sun',avg};
}
function placeGate(){
 const g=$('pgate');if(!g||g.hidden)return;const W=innerWidth,H=innerHeight,s=Math.max(W/360,H/640),ox=(W-360*s)/2,oy=H-640*s;
 const L=ox+124*s,T=oy+304*s,el=g.querySelector('.pg-gates');
 Object.assign(el.style,{left:L+'px',top:T+'px',width:112*s+'px',height:152*s+'px',transformOrigin:`${W/2-L}px ${H*.7-T}px`});
}
function paintGate(){
 const g=$('pgate'),m=gateMood();
 g.className='pgate'+(m.night?' night':'')+(m.wx==='sun'?'':m.wx==='cloudy'?' cloudy':' rain')+(m.wx==='storm'?' storm':'');
 const r=g.querySelector('.pg-rain');
 r.innerHTML=m.wx==='rain'||m.wx==='storm'?Array.from({length:m.wx==='storm'?70:42},()=>{const x=Math.random()*380,y=Math.random()*560;return `<line x1="${x.toFixed(0)}" y1="${y.toFixed(0)}" x2="${(x-4).toFixed(0)}" y2="${(y+16).toFixed(0)}" style="animation-delay:-${(Math.random()*.7).toFixed(2)}s"/>`;}).join(''):'';
}
function maybeGate(){
 const g=$('pgate');if(!g)return false;
 if(store.get('wd.gate','')===gateDay())return false;
 paintGate();g.hidden=false;placeGate();document.body.style.overflow='hidden';
 return true;
}
function enterPark(){
 const g=$('pgate');if(g.classList.contains('open'))return;
 store.set('wd.gate',gateDay());buzz();g.classList.add('open');
 setTimeout(()=>g.classList.add('gone'),1250);
 setTimeout(()=>{g.hidden=true;g.classList.remove('open','gone');document.body.style.overflow='';syncPark();},1750);
}
$('pgEnter').addEventListener('click',enterPark);
addEventListener('resize',placeGate);

window.addEventListener('wd-ai',()=>renderRecap());
