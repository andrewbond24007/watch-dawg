/* ---------- DawgSniper helpers: pure functions (no DOM, no network), tested in tests/dawgsniper.test.mjs ---------- */
const DSU=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=v=>{if(v==null||v===''||typeof v==='boolean')return null;const n=typeof v==='number'?v:Number(v);return Number.isFinite(n)?n:null;};
 const str=(v,max=200)=>v==null||typeof v==='object'?'':String(v).slice(0,max);
 const arr=v=>Array.isArray(v)?v:[];
 const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
 const DASH='—';

 /* the bot's address: https only, except plain http to this machine for testing. No user:pass@, query or fragment */
 const LOCAL=new Set(['localhost','127.0.0.1','[::1]']);
 function checkBase(input){
  const raw=String(input??'').trim();
  if(!raw)return {ok:false,error:'Enter the bot’s address'};
  let u;try{u=new URL(raw);}catch(e){return {ok:false,error:'That isn’t a valid web address'};}
  const local=LOCAL.has(u.hostname);
  if(u.protocol!=='https:'&&!(u.protocol==='http:'&&local))return {ok:false,error:'The address must start with https:// (http:// is allowed only for localhost)'};
  if(u.username||u.password)return {ok:false,error:'Don’t put a username or password in the address; use the token field'};
  if(u.search||u.hash)return {ok:false,error:'Leave out ? and # parts; enter just the base address'};
  return {ok:true,url:(u.origin+u.pathname).replace(/\/+$/,'')};
 }
 /* the token goes in a header, so it must be one line of visible ASCII */
 function checkToken(t){const s=String(t??'').trim().replace(/^Bearer\s+/i,'');
  if(!s)return {ok:false,error:'Enter the token'};
  if(!/^[\x21-\x7e]{8,512}$/.test(s))return {ok:false,error:'The token should be 8–512 characters with no spaces'};
  return {ok:true,token:s};}

 /* chains: native unit and explorers */
 const CHAINS={
  solana:{sym:'SOL',name:'Solana',tok:'https://solscan.io/token/',tx:'https://solscan.io/tx/',dex:'solana'},
  base:{sym:'ETH',name:'Base',tok:'https://basescan.org/token/',tx:'https://basescan.org/tx/',dex:'base'},
  ethereum:{sym:'ETH',name:'Ethereum',tok:'https://etherscan.io/token/',tx:'https://etherscan.io/tx/',dex:'ethereum'},
  bsc:{sym:'BNB',name:'BNB Chain',tok:'https://bscscan.com/token/',tx:'https://bscscan.com/tx/',dex:'bsc'},
  arbitrum:{sym:'ETH',name:'Arbitrum',tok:'https://arbiscan.io/token/',tx:'https://arbiscan.io/tx/',dex:'arbitrum'}};
 const ALIAS={sol:'solana',eth:'ethereum',mainnet:'ethereum',bnb:'bsc',binance:'bsc',arb:'arbitrum'};
 const chainKey=c=>{const k=str(c,40).toLowerCase().trim();return ALIAS[k]||k;};
 const chainInfo=c=>CHAINS[chainKey(c)]||null;
 const chainName=c=>chainInfo(c)?.name||str(c,40)||DASH;
 const nativeSym=c=>chainInfo(c)?.sym||'';
 const isEvm=s=>/^0x[0-9a-fA-F]{40}$/.test(s);
 const isSol=s=>/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
 /* links are built only from fixed hosts and addresses that match a strict pattern; anything else gets no link */
 function tokenLinks(chain,token){const t=str(token,100).trim(),i=chainInfo(chain);
  if(!i||!(chainKey(chain)==='solana'?isSol(t):isEvm(t)))return null;
  return {explorer:i.tok+t,dex:`https://dexscreener.com/${i.dex}/${t}`};}
 function txLink(chain,hash){const h=str(hash,120).trim(),i=chainInfo(chain);if(!i)return null;
  const ok=chainKey(chain)==='solana'?/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(h):/^0x[0-9a-fA-F]{64}$/.test(h);
  return ok?i.tx+h:null;}
 const shortAddr=a=>{const s=str(a,100).trim();if(!s)return DASH;return s.length>12?s.slice(0,4)+'…'+s.slice(-4):s;};

 /* formatting */
 const minus=n=>n<0?'−':'';
 function fmtPct(v,dp=1){const n=num(v);if(n==null)return DASH;const r=Math.abs(n).toFixed(dp);return (+r===0?'':n>0?'+':minus(n))+r+'%';}
 function fmtNative(v,chain){const n=num(v);if(n==null)return DASH;const a=Math.abs(n);
  const dp=a>=100?1:a>=1?3:a>=0.001?4:a===0?2:6;const r=a.toFixed(dp);
  const sym=nativeSym(chain);return (+r===0?'':n>0?'+':minus(n))+r+(sym?' '+sym:'');}
 function fmtUsd(v){const n=num(v);if(n==null)return DASH;const a=Math.abs(n);
  if(a===0)return '$0';if(a<1e-4)return '$'+n.toExponential(2);
  const dp=a>=1000?0:a>=1?2:a>=0.01?4:6;return (n<0?'−':'')+'$'+a.toLocaleString('en-US',{minimumFractionDigits:dp,maximumFractionDigits:dp});}
 function fmtDur(sec){const n=num(sec);if(n==null||n<0)return DASH;const s=Math.floor(n);
  if(s<60)return s+'s';const m=Math.floor(s/60);if(m<60)return m+'m';
  const h=Math.floor(m/60);if(h<24)return h+'h'+(m%60?' '+(m%60)+'m':'');
  const d=Math.floor(h/24);return d+'d'+(h%24?' '+(h%24)+'h':'');}
 /* timestamps: seconds, milliseconds or ISO text */
 function toMs(ts){const n=num(ts);if(n!=null)return n<1e11?n*1000:n;if(typeof ts==='string'){const t=Date.parse(ts);return Number.isFinite(t)?t:null;}return null;}
 function fmtAgo(ts,now=Date.now()){const t=toMs(ts);if(t==null)return DASH;const s=Math.max(0,(now-t)/1000);return s<5?'now':fmtDur(s)+' ago';}
 const tone=v=>{const n=num(v);return n==null||n===0?'':n>0?'up':'down';};

 /* exponential backoff after failed loads: 15s, 30s, 60s … capped at 5 min */
 const backoff=(fails,base=15e3,cap=300e3)=>Math.min(cap,base*2**Math.max(0,Math.min(fails|0,10)));

 /* what went wrong, in plain words */
 function explainError(e,base){
  if(e&&e.status===401||e&&e.status===403)return {kind:'auth',title:'Wrong token',text:'The bot rejected the token ('+e.status+'). Check it in settings.'};
  if(e&&e.status)return {kind:'http',title:'Bot error',text:'The bot answered with HTTP '+e.status+'.'};
  if(e&&e.kind==='json')return {kind:'json',title:'Unexpected reply',text:'The bot answered, but not with the expected JSON.'};
  if(e&&e.kind==='timeout')return {kind:'timeout',title:'Bot not answering',text:'No reply within 10 seconds.'};
  let origin='this site';try{origin=location.origin;}catch(x){}
  return {kind:'net',title:'Can’t reach the bot',text:`The VPS may be down, or it isn’t allowing this site (CORS). The bot must send Access-Control-Allow-Origin: ${origin} and allow the Authorization header.`};
 }

 /* make the API reply safe to render: fixed shapes, missing fields become null, odd types are dropped */
 /* leaderboard: array of rows with .split, or the bot's {shadow7d:[...], real7d:[...]} object */
 function boardRows(lb){
  if(Array.isArray(lb))return lb;
  const o=obj(lb);
  return [...arr(o.real7d).map(r=>({...obj(r),split:'real'})),...arr(o.shadow7d).map(r=>({...obj(r),split:'shadow'}))];
 }
 function normalize(j){
  const o=obj(j),pnl=obj(o.pnl);
  const perChain=x=>Object.entries(obj(x)).map(([k,v])=>[str(k,40),num(v)]).filter(([k])=>k);
  const ks=obj;
  return {
   mode:/^(paper|live)$/i.test(str(o.mode))?str(o.mode).toLowerCase():null,
   uptimeSec:num(o.uptimeSec),
   chains:arr(o.chains).map(ks).map(c=>({chain:str(c.chain,40),executor:str(c.executor,60),paused:c.paused===true||c.manualPause===true,
    kill:obj(c.killSwitch).tripped===true||c.killSwitchPaused===true,killUntil:obj(c.killSwitch).until??obj(c.killSwitch).pausedUntil??null})).filter(c=>c.chain),
   positions:arr(o.openPositions??o.open).map(ks).map(p=>({chain:str(p.chain,40),token:str(p.token,100),strategy:str(p.strategy,60),mode:str(p.mode,10).toLowerCase(),
    entry:num(p.entryPriceUsd),price:num(p.priceUsd),pnlPct:num(p.pnlPct),ageSec:num(p.ageSec),remaining:num(p.remainingFrac)})),
   pnlToday:perChain(pnl.today),pnl7d:perChain(pnl.d7),
   board:boardRows(o.leaderboard).map(ks).map(b=>({strategy:str(b.strategy,60),split:str(b.split,10).toLowerCase()==='shadow'?'shadow':'real',trades:num(b.trades),
    win:num(b.winRatePct),exp:num(b.expectancyPct),pf:num(b.profitFactor),label:str(b.label,20).toLowerCase()})),
   trades:arr(o.recentTrades??o.trades).map(ks).map(t=>({ts:t.ts??t.closedAt??t.openedAt??null,chain:str(t.chain,40),token:str(t.token,100),
    side:str(t.side??(t.closedAt!=null?'sell':''),10).toLowerCase(),strategy:str(t.strategy,60),pnlPct:num(t.pnlPct),tx:str(t.txHash,120)})),
   decisions:arr(o.decisions).map(ks).map(d=>({ts:d.ts??null,chain:str(d.chain,40),token:str(d.token,100),action:str(d.action,30),reason:str(d.reason,300)})),
   metrics:Object.entries(obj(o.metrics)).filter(([,v])=>v==null||['number','string','boolean'].includes(typeof v)).slice(0,30).map(([k,v])=>[str(k,60),v==null?DASH:typeof v==='number'?(Number.isFinite(v)?+v.toFixed(4):DASH):str(v,80)])
  };
 }
 return {esc,num,DASH,checkBase,checkToken,chainKey,chainName,nativeSym,tokenLinks,txLink,shortAddr,fmtPct,fmtNative,fmtUsd,fmtDur,fmtAgo,toMs,tone,backoff,explainError,normalize};
})();
