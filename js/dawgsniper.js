/* ---------- DawgSniper: read-only overview of the memecoin bot ----------
   The bot runs its own small JSON API on the VPS. Its address and token are typed in this tab's settings and
   kept only in this browser's storage (never in the repo); the token is sent only to that address.
   Every string from the API is escaped (DSU.esc) before it goes into the page. Helpers live in js/dsutil.js. */
const DS={base:'',token:'',data:null,at:0,err:null,fails:0,timer:0,busy:false,split:'real'};
(function dsInit(){const b=DSU.checkBase(store.get('wd.ds.base','')),t=DSU.checkToken(store.get('wd.ds.token',''));
 if(b.ok&&t.ok){DS.base=b.url;DS.token=t.token;}})();
const dsConfigured=()=>!!(DS.base&&DS.token);
const dsE=DSU.esc;

/* ---- network: only ever to the address the user entered ---- */
async function dsFetch(base,path,token){
 const ctrl=new AbortController(),to=setTimeout(()=>ctrl.abort(),10e3);
 try{
  let r;
  try{r=await fetch(base+path,{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:ctrl.signal});}
  catch(e){throw {kind:e&&e.name==='AbortError'?'timeout':'net'};}
  if(!r.ok)throw {status:r.status};
  try{return await r.json();}catch(e){throw {kind:'json'};}
 }finally{clearTimeout(to);}
}
async function dsLoad(){
 if(!dsConfigured()){dsRender();return;}
 if(DS.busy)return;DS.busy=true;clearTimeout(DS.timer);
 const base=DS.base;
 try{const j=await dsFetch(base,'/overview',DS.token);if(base!==DS.base)return;DS.data=DSU.normalize(j);DS.at=Date.now();DS.err=null;DS.fails=0;}
 catch(e){if(base!==DS.base)return;DS.err=DSU.explainError(e);DS.fails++;}
 finally{DS.busy=false;dsRender();dsSchedule();}
}
/* refresh every 15s only while this tab is open and the phone/browser is showing it; back off after errors */
function dsSchedule(){
 clearTimeout(DS.timer);DS.timer=0;
 if(activeTab!=='sniper'||document.visibilityState!=='visible'||!dsConfigured())return;
 DS.timer=setTimeout(dsLoad,DS.err?DSU.backoff(DS.fails-1):15e3);
}
function dsShow(){dsRender();if(!dsConfigured())return;if(Date.now()-DS.at>=15e3&&!DS.err)dsLoad();else dsSchedule();}
function dsHide(){clearTimeout(DS.timer);DS.timer=0;}
function dsVisibility(){if(document.visibilityState==='visible'&&activeTab==='sniper'){if(!DS.busy)dsLoad();}else dsHide();}

/* ---- sample data for the demo (shown until a bot is connected) ---- */
function dsDemoData(){
 const now=Date.now(),m=60e3;
 const SOL1='7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',SOL2='DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',SOL3='EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',BASE1='0x4ed4e862860bed51a9570b96d89af5e1b0efefed',BASE2='0x532f27101965dd16442e59d40670faf5ebb142e4';
 return {mode:'paper',uptimeSec:3*86400+4*3600+620,
  chains:[{chain:'solana',executor:'jupiter'},{chain:'base',executor:'uniswap-v3',paused:true},{chain:'bsc',executor:'pancake',killSwitch:{tripped:true,until:new Date(now+95*m).toISOString()}}],
  openPositions:[
   {chain:'solana',token:SOL1,strategy:'early-volume',mode:'paper',entryPriceUsd:0.000412,priceUsd:0.000531,pnlPct:28.9,ageSec:1260,remainingFrac:0.5},
   {chain:'solana',token:SOL2,strategy:'dev-sold-skip',mode:'paper',entryPriceUsd:0.0000231,priceUsd:0.0000198,pnlPct:-14.3,ageSec:340,remainingFrac:1},
   {chain:'base',token:BASE1,strategy:'liq-lock',mode:'paper',entryPriceUsd:0.0091,priceUsd:0.0093,pnlPct:2.2,ageSec:7380,remainingFrac:1}],
  pnl:{today:{solana:1.284,base:-0.0123},d7:{solana:6.912,base:0.0441,bsc:-0.31}},
  leaderboard:[
   {strategy:'early-volume',split:'real',trades:142,winRatePct:41.5,expectancyPct:6.8,profitFactor:1.62,label:'proven'},
   {strategy:'liq-lock',split:'real',trades:88,winRatePct:52.3,expectancyPct:2.1,profitFactor:1.21,label:'proven'},
   {strategy:'dev-sold-skip',split:'real',trades:9,winRatePct:33.3,expectancyPct:-4.2,profitFactor:0.71,label:'too early'},
   {strategy:'kol-follow',split:'shadow',trades:311,winRatePct:29.9,expectancyPct:3.4,profitFactor:1.18,label:'proven'},
   {strategy:'migration-snipe',split:'shadow',trades:17,winRatePct:58.8,expectancyPct:11.9,profitFactor:2.4,label:'too early'}],
  recentTrades:[
   {ts:now-3*m,chain:'solana',token:SOL1,side:'sell',strategy:'early-volume',pnlPct:61.2},
   {ts:now-6*m,chain:'solana',token:SOL2,side:'buy',strategy:'dev-sold-skip'},
   {ts:now-22*m,chain:'base',token:BASE2,side:'sell',strategy:'liq-lock',pnlPct:-18.4},
   {ts:now-21*m,chain:'solana',token:SOL1,side:'buy',strategy:'early-volume'},
   {ts:now-2*3600e3,chain:'base',token:BASE1,side:'buy',strategy:'liq-lock'}],
  decisions:[
   {ts:now-40e3,chain:'solana',token:SOL3,action:'skip',reason:'Top 10 holders own 64% (limit 35%)'},
   {ts:now-2*m,chain:'solana',token:SOL2,action:'buy',reason:'Volume 5m above 40 SOL, dev wallet sold nothing'},
   {ts:now-9*m,chain:'base',token:BASE2,action:'skip',reason:'Chain paused'},
   {ts:now-14*m,chain:'bsc',token:'0x55d398326f99059ff775485246999027b3197955',action:'skip',reason:'Kill switch: 3 losses in a row'}],
  metrics:{decisionsPerMin:14.2,rpcLatencyMs:183,skipped24h:4102,errors24h:3}};
}

/* ---- rendering ---- */
const dsTone=v=>DSU.tone(v);
function dsTok(chain,token){
 const l=DSU.tokenLinks(chain,token),s=dsE(DSU.shortAddr(token));
 return l?`<a class="ds-tok" href="${dsE(l.explorer)}" target="_blank" rel="noopener noreferrer">${s}</a><a class="ds-dex" href="${dsE(l.dex)}" target="_blank" rel="noopener noreferrer" aria-label="Chart on DexScreener">DEX</a>`:`<span class="ds-tok">${s}</span>`;
}
const dsChainTag=c=>`<span class="ds-ch">${dsE(DSU.nativeSym(c)||DSU.chainName(c))}</span>`;
function dsHead(d,demo){
 const mode=d.mode?`<span class="ds-mode ${d.mode}">${d.mode==='live'?'LIVE':'PAPER'}</span>`:`<span class="ds-mode">${DSU.DASH}</span>`;
 const chips=d.chains.map(c=>{
  let cls='green',st='Running';
  if(c.kill){cls='red';const t=DSU.toMs(c.killUntil);st='Kill switch'+(t?' until '+new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'');}
  else if(c.paused){cls='amber';st='Paused';}
  return `<span class="sig ${cls}"><b>${dsE(DSU.chainName(c.chain))}</b>${c.executor?' · '+dsE(c.executor):''} · ${dsE(st)}</span>`;}).join('');
 return `<div class="card ds-head">${demo?'<span class="ds-demo">DEMO</span>':''}${mode}<span class="ds-up">Up <b class="num">${dsE(DSU.fmtDur(d.uptimeSec))}</b></span>
  <div class="ds-chips">${chips||`<span class="hint">No chains reported</span>`}</div></div>`;
}
function dsPnl(d){
 const keys=[...new Set([...d.pnlToday.map(x=>x[0]),...d.pnl7d.map(x=>x[0])])];
 if(!keys.length)return `<div class="empty">No profit and loss yet</div>`;
 const T=Object.fromEntries(d.pnlToday),S=Object.fromEntries(d.pnl7d);
 return keys.map(k=>`<div class="card ds-pc"><div class="ds-pcn">${dsE(DSU.chainName(k))}</div>
  <div class="ds-pct"><small>Today</small><b class="num ${dsTone(T[k])}">${dsE(DSU.fmtNative(T[k],k))}</b></div>
  <div class="ds-pct"><small>7 days</small><span class="num ${dsTone(S[k])}">${dsE(DSU.fmtNative(S[k],k))}</span></div></div>`).join('');
}
function dsPositions(d){
 if(!d.positions.length)return `<div class="ds-none">No open positions</div>`;
 return [...d.positions].sort((a,b)=>(a.ageSec??1e12)-(b.ageSec??1e12)).map(p=>{
  const left=p.remaining!=null&&p.remaining<0.999?` · ${Math.round(Math.max(0,p.remaining)*100)}% left`:'';
  return `<div class="ds-row"><div class="ds-main"><div class="ds-l1">${dsTok(p.chain,p.token)}${dsChainTag(p.chain)}${p.mode==='live'?'<span class="ds-live">live</span>':''}</div>
   <small>${dsE(p.strategy||DSU.DASH)} · ${dsE(DSU.fmtDur(p.ageSec))}${dsE(left)} · ${dsE(DSU.fmtUsd(p.entry))} → ${dsE(DSU.fmtUsd(p.price))}</small></div>
   <div class="ds-p num ${dsTone(p.pnlPct)}">${dsE(DSU.fmtPct(p.pnlPct))}</div></div>`;}).join('');
}
function dsBoard(d){
 const rows=d.board.filter(b=>b.split===DS.split).sort((a,b)=>(a.label==='too early')-(b.label==='too early')||(b.exp??-1e9)-(a.exp??-1e9));
 if(!rows.length)return `<div class="ds-none">No ${DS.split==='real'?'real':'shadow'} strategies reported</div>`;
 return rows.map(b=>{const early=b.label==='too early';
  return `<div class="ds-row${early?' early':''}"><div class="ds-main"><div class="ds-l1"><b>${dsE(b.strategy||DSU.DASH)}</b>${b.label?`<span class="ds-lab ${early?'':'ok'}">${dsE(b.label)}</span>`:''}</div>
   <small class="num">${dsE(b.trades??DSU.DASH)} trades · ${dsE(DSU.fmtPct(b.win).replace('+',''))} win · PF ${dsE(b.pf==null?DSU.DASH:b.pf.toFixed(2))}</small></div>
   <div class="ds-p num ${early?'':dsTone(b.exp)}">${dsE(DSU.fmtPct(b.exp))}<small>per trade</small></div></div>`;}).join('');
}
function dsTrades(d){
 if(!d.trades.length)return `<div class="ds-none">No trades yet</div>`;
 return d.trades.slice(0,25).map(t=>{const tx=DSU.txLink(t.chain,t.tx),side=t.side==='buy'||t.side==='sell'?t.side:'';
  return `<div class="ds-row"><div class="ds-main"><div class="ds-l1"><span class="ds-side ${side}">${dsE((t.side||DSU.DASH).toUpperCase())}</span>${dsTok(t.chain,t.token)}${dsChainTag(t.chain)}</div>
   <small>${dsE(t.strategy||DSU.DASH)} · ${dsE(DSU.fmtAgo(t.ts))}${tx?` · <a href="${dsE(tx)}" target="_blank" rel="noopener noreferrer">tx ↗</a>`:''}</small></div>
   <div class="ds-p num ${dsTone(t.pnlPct)}">${t.pnlPct==null?'':dsE(DSU.fmtPct(t.pnlPct))}</div></div>`;}).join('');
}
function dsDecisions(d){
 if(!d.decisions.length)return `<div class="ds-none">No decisions yet</div>`;
 return d.decisions.slice(0,40).map(x=>`<div class="ds-dec"><div class="ds-l1"><b class="ds-act ${/^(buy|enter)/i.test(x.action)?'go':''}">${dsE(x.action||DSU.DASH)}</b>${x.token?dsTok(x.chain,x.token):''}${x.chain?dsChainTag(x.chain):''}<span class="ds-when">${dsE(DSU.fmtAgo(x.ts))}</span></div>
  ${x.reason?`<p>${dsE(x.reason)}</p>`:''}</div>`).join('');
}
function dsStamp(){
 const el=$('dsStatus');if(!el)return;
 if(!dsConfigured()){el.innerHTML='<span><b>Demo</b> sample data, not your bot</span>';return;}
 const parts=[];
 if(DS.at)parts.push(`<span><b>Updated</b> ${dsE(DSU.fmtAgo(DS.at))}</span>`);else parts.push(`<span>${DS.busy||!DS.err?'Connecting…':'Not loaded'}</span>`);
 parts.push(`<span>every 15s while open</span>`);
 if(DS.err)parts.push(`<span class="bad">${dsE(DS.err.title)}, retrying in ${dsE(DSU.fmtDur(DSU.backoff(DS.fails-1)/1000))}</span>`);
 el.innerHTML=parts.join('');
}
function dsRender(){
 if(!$('v-sniper'))return;
 const demo=!dsConfigured();
 const d=demo?DSU.normalize(dsDemoData()):DS.data;
 dsStamp();
 $('dsDemo').innerHTML=demo?`<div class="card ds-banner"><b>This is a demo with sample data.</b> Connect your DawgSniper bot to see its real positions, PnL and decisions.<button class="btn" id="dsConnect">Connect your bot</button></div>`:'';
 const c=$('dsConnect');if(c)c.onclick=()=>dsOpenSettings(true);
 $('dsErr').innerHTML=!demo&&DS.err?`<div class="card ds-err ${DS.err.kind}"><b>${dsE(DS.err.title)}</b><p>${dsE(DS.err.text)}</p>${DS.data?'<p class="hint">Showing the last figures that loaded.</p>':''}<div class="ds-btns"><button class="btn" data-ds="retry">Retry now</button><button class="btn ghost" data-ds="settings">Settings</button></div></div>`:'';
 $('dsBody').hidden=!d;
 if(!d){$('dsHead').innerHTML=DS.err?'':'<div class="empty">Connecting to your bot…</div>';return;}
 $('dsHead').innerHTML=dsHead(d,demo);
 $('dsPnl').innerHTML=dsPnl(d);
 $('dsPosN').textContent=d.positions.length?d.positions.length+' open':'';
 $('dsPos').innerHTML=dsPositions(d);
 $('dsLb').innerHTML=dsBoard(d);
 $('dsTrades').innerHTML=dsTrades(d);
 $('dsDecN').textContent=d.decisions.length?`(${d.decisions.length})`:'';
 $('dsDec').innerHTML=dsDecisions(d);
 $('dsMetWrap').hidden=!d.metrics.length;
 $('dsMet').innerHTML=d.metrics.map(([k,v])=>`<div><dt>${dsE(k)}</dt><dd class="num">${dsE(v)}</dd></div>`).join('');
}

/* ---- settings panel ---- */
function dsSetMsg(t,bad){const el=$('dsSetStatus');el.className='status'+(bad?' bad':'');el.textContent=t;}
function dsOpenSettings(open){
 const p=$('dsSettings');p.hidden=!open;$('dsGear').setAttribute('aria-expanded',String(open));
 if(open){$('dsBase').value=DS.base;$('dsToken').value='';$('dsToken').placeholder=DS.token?'Token saved on this device (leave blank to keep)':'Bearer token';dsSetMsg('');
  p.scrollIntoView({behavior:'smooth',block:'start'});setTimeout(()=>$('dsBase').focus({preventScroll:true}),300);}
}
// the saved token is reused only for the address it was saved with
function dsFormValues(){
 const b=DSU.checkBase($('dsBase').value);if(!b.ok)return {error:b.error};
 const typed=$('dsToken').value.trim();
 if(!typed&&DS.token&&b.url===DS.base)return {base:b.url,token:DS.token};
 if(!typed)return {base:b.url,token:''};
 const t=DSU.checkToken(typed);if(!t.ok)return {error:t.error};
 return {base:b.url,token:t.token};
}
$('dsGear').addEventListener('click',()=>{buzz();dsOpenSettings($('dsSettings').hidden);});
$('dsSave').addEventListener('click',()=>{
 const v=dsFormValues();if(v.error)return dsSetMsg(v.error,true);
 if(!v.token)return dsSetMsg('Enter the token',true);
 store.set('wd.ds.base',v.base);store.set('wd.ds.token',v.token);
 DS.base=v.base;DS.token=v.token;DS.data=null;DS.at=0;DS.err=null;DS.fails=0;
 $('dsToken').value='';dsOpenSettings(false);buzz();toast('Bot connection saved');dsRender();dsLoad();
});
$('dsTest').addEventListener('click',async()=>{
 const v=dsFormValues();if(v.error)return dsSetMsg(v.error,true);
 dsSetMsg('Testing…');
 try{await dsFetch(v.base,'/health',null);}
 catch(e){return dsSetMsg(DSU.explainError(e).title+'. '+DSU.explainError(e).text,true);}
 if(!v.token)return dsSetMsg('The bot is reachable (health OK). Enter the token to check it too.');
 try{await dsFetch(v.base,'/overview',v.token);dsSetMsg('Connected: the bot is reachable and the token works.');}
 catch(e){const x=DSU.explainError(e);dsSetMsg('The bot is reachable, but /overview failed: '+x.title+'. '+x.text,true);}
});
$('dsClear').addEventListener('click',()=>{
 if(!confirm('Remove the bot address and token from this device?'))return;
 try{localStorage.removeItem('wd.ds.base');localStorage.removeItem('wd.ds.token');}catch(e){}
 DS.base='';DS.token='';DS.data=null;DS.at=0;DS.err=null;DS.fails=0;dsHide();
 $('dsBase').value='';$('dsToken').value='';$('dsToken').placeholder='Bearer token';dsSetMsg('Cleared. Showing the demo.');toast('Bot connection cleared');dsRender();
});
$('dsErr').addEventListener('click',e=>{const b=e.target.closest('[data-ds]');if(!b)return;if(b.dataset.ds==='retry'){DS.fails=Math.max(0,DS.fails-1);dsLoad();}else dsOpenSettings(true);});
$('dsSplit').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.dataset.s===DS.split)return;DS.split=b.dataset.s;
 [...$('dsSplit').children].forEach(x=>x.classList.toggle('on',x===b));$('dsLb').innerHTML=dsBoard(DS.data&&dsConfigured()?DS.data:DSU.normalize(dsDemoData()));});
$('dsRefresh').addEventListener('click',e=>{const b=e.currentTarget;b.classList.remove('spin');void b.offsetWidth;b.classList.add('spin');buzz();
 if(!dsConfigured()){toast('Demo data: connect your bot first');return;}DS.fails=0;dsLoad();});
