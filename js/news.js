/* ---------- news + big events (own cards) ---------- */
let NEWS={items:[],saved:[],live:new Map(),liveAt:0,at:0,busy:false,err:false,arch:[],archAt:0},CAL={events:[],at:0,busy:false,err:false},newsMode='headlines';
// live posts are kept on this device for 6 hours, so reopening the app keeps the last few hours of fast posts
try{(store.get('wd.live',[])||[]).forEach(p=>{if(p&&p.id&&Date.now()-Date.parse(p.time)<6*3600e3)NEWS.live.set(p.id,p);});}catch(e){}
const SRC={WatcherGuru:{n:'Watcher Guru',c:'#d99a00',i:'WG'},WalterBloomberg:{n:'Walter Bloomberg',c:'#2f6fde',i:'WB'},financialjuice:{n:'FinancialJuice',c:'#e2462f',i:'FJ'},marketfeed:{n:'Market Feed',c:'#15806b',i:'MF'},unfolded:{n:'Unfolded',c:'#8a4fd8',i:'UF'},bwenews:{n:'BWEnews',c:'#c2410c',i:'BW'},cointelegraph:{n:'Cointelegraph',c:'#3d8f3d',i:'CT'},
 warmonitors:{n:'War Monitor',c:'#b42318',i:'WM'},clashreport:{n:'Clash Report',c:'#475467',i:'CR'},rnintel:{n:'Rerum Novarum',c:'#93370d',i:'RN'},GeoPWatch:{n:'Geopolitics Watch',c:'#0e7090',i:'GW'},manniefabian:{n:'Mannie Fabian (Times of Israel)',c:'#1d4ed8',i:'TI'},AJENews_Official:{n:'Al Jazeera English',c:'#b77d00',i:'AJ'},OSINTdefender:{n:'OSINTdefender',c:'#344054',i:'OD'}};
// war and geopolitics monitors: fast, but their posts are first reports, not confirmed news
const WORLD_SRC=new Set(['warmonitors','clashreport','rnintel','GeoPWatch','OSINTdefender']);
const CRYPTO_RX=/\$(BTC|ETH|SOL|XRP|DOGE|BNB|ADA|USDT|USDC|LKY)\b|bitcoin|ethereum|solana|luckycoin|crypto|stablecoin|binance|coinbase|blockchain|memecoin|tokeni[sz]/i;
function timeAgo(t){const s=(Date.now()-new Date(t))/1000;if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';return Math.floor(s/86400)+'d ago';}
function richText(t){return esc(t).replace(/(\$[A-Z]{2,6})\b/g,'<b class="cash">$1</b>').replace(/([+\-−]?\d[\d,]*(?:\.\d+)?%)/g,'<b>$1</b>').replace(/\n/g,'<br>');}
// shouty ALL-CAPS posts -> sentence case (acronyms, tickers and well-known names keep their capitals)
const KEEPUP=new Set(['US','UK','EU','AI','VIX','S&P','ETF','ETFS','CPI','GDP','PCE','PPI','ECB','BOE','BOJ','PBOC','RBA','SNB','IPO','CEO','CFO','SEC','IMF','OPEC','OPEC+','NFP','FOMC','NYSE','USD','GBP','EUR','JPY','CNY','BTC','ETH','SOL','NVDA','ANT','TSMC','TSM','AMD','QQQ','SPY','DXY','LKY','XRP','UAE','NATO','IRS','NOC','LNG','WTI','API','EIA','ISM','PMI','ADP','JOLTS','GOP','DOJ','FBI','CFTC','FDIC','UN','WHO','M&A','Q1','Q2','Q3','Q4','YOY','MOM','BPD','BN','TN']);
const NAMES=new Map(['fed','powell','warsh','trump','biden','vance','bessent','lagarde','bailey','xi','putin','zelensky','netanyahu','musk','elon','huang','jensen','alice','altman','buffett','dimon','jerome','christine','andrew','kevin','hassett','waller','bowman','jefferson','williams','goolsbee','miran','kashkari','starmer','reeves','keir','rachel','macron','merz','meloni','modi','erdogan','kim','zuckerberg','bezos','cook','pichai','nadella','dario','amodei','saylor','powell’s','trump’s','china','chinese','japan','japanese','india','iran','iranian','israel','israeli','russia','russian','ukraine','ukrainian','libya','libyan','europe','european','germany','german','france','french','italy','spain','britain','british','canada','canadian','mexico','brazil','taiwan','korea','korean','saudi','arabia','qatar','turkey','gaza','hormuz','benghazi','sharara','washington','london','beijing','tokyo','moscow','brussels','frankfurt','wall','street','treasury','treasuries','congress','senate','house','white','nasdaq','dow','nikkei','ftse','dax','hang','seng','bitcoin','ethereum','solana','tether','coinbase','binance','blackrock','nvidia','apple','tesla','google','alphabet','microsoft','amazon','meta','oracle','intel','netflix','openai','anthropic','goldman','sachs','jpmorgan','morgan','stanley','citi','citigroup','bloomberg','reuters','monday','tuesday','wednesday','thursday','friday','saturday','sunday','january','february','march','april','june','july','august','september','october','november','december','christmas','thanksgiving','republican','republicans','democrat','democrats','dems'].map(w=>[w,w.charAt(0).toUpperCase()+w.slice(1)]));
['iphone:iPhone','openai:OpenAI','jpmorgan:JPMorgan','blackrock:BlackRock','coinbase:Coinbase','s&p:S&P'].forEach(x=>{const[k,v]=x.split(':');NAMES.set(k,v);});
function calm(t){return String(t).split('\n').map(calmLine).join('\n');}
function calmLine(t){const L=t.replace(/[^A-Za-z]/g,''),U=t.replace(/[^A-Z]/g,'');if(L.length<8||U.length/L.length<0.7)return t.replace(/(^|\n)(\s*\*\s*)([a-z])/g,(m,a,b,c)=>a+b+c.toUpperCase());
 let out=t.toLowerCase().replace(/[a-z&$][a-z&'’.$+]*/g,w=>{if(w[0]==='$')return w.toUpperCase();
  const core=w.replace(/[.'’]+$/,''),poss=/['’]s$/.test(core),stem=poss?core.slice(0,-2):core,tail=poss?core.slice(-2):'',U=stem.toUpperCase();
  if(KEEPUP.has(U))return w.replace(core,U+tail);if(NAMES.has(stem))return w.replace(core,NAMES.get(stem)+tail);return w;});
 // capital letter at the start and after full stops, question marks, colons and line breaks
 return out.replace(/(^[^A-Za-z0-9$]*|[.!?:]\s+[*•]?\s*|\n[\s*•\-–—]*)([a-z])/g,(m,p,c)=>p+c.toUpperCase());}
// leading tags ("BREAKING:", "⚡️#BREAKING", "#NEW", "NEW:") come off the text; breaking and just-in become a flag
function splitTag(t){const m=/^[^A-Za-z0-9$"“‘'(]*(?:#?(BREAKING|JUST IN)\b|#(?:NEW|NOW|UPDATE)\b|NEW:)\s*:?\s*/i.exec(t);return m?{tag:(m[1]||'').toUpperCase(),body:t.slice(m[0].length)}:{tag:'',body:t};}
const srcOf=p=>SRC[p.src]||{n:p.source||p.src,c:'#7a7396',i:(p.source||'N').replace(/^the /i,'').split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase()};
function postCard(p,big,story){
 const s=srcOf(p),h=splitTag(p.text),thumb=!big&&p.img;
 const head=`<div class="ph"><span class="av" style="background:${s.c}">${s.i}</span><b>${esc(s.n)}</b><span class="ago">${timeAgo(p.time)}</span>${h.tag?`<span class="flag${h.tag==='BREAKING'?' brk':''}">${h.tag==='BREAKING'?'Breaking':'Just in'}</span>`:''}</div>`;
 const main=`${head}${p.img&&big?`<img src="${esc(p.img)}" alt="" loading="lazy" onerror="this.remove()">`:''}<div class="pbody"><div class="pt">${richText(calm(h.body))}</div>${thumb?`<img class="th" src="${esc(p.img)}" alt="" loading="lazy" onerror="this.remove()">`:''}</div>`;
 if(!story||story.length<2)return `<a class="post${big?' big':''}" href="${esc(p.link)}" target="_blank" rel="noopener">${main}</a>`;
 const others=story.filter(x=>x!==p),names=[...new Set(others.map(x=>srcOf(x).n))];
 return `<div class="post story${big?' big':''}"><a class="pl" href="${esc(p.link)}" target="_blank" rel="noopener">${main}</a>
  <button class="stb" aria-expanded="false"><span class="avs">${others.slice(0,4).map(x=>{const o=srcOf(x);return `<i style="background:${o.c}">${o.i}</i>`;}).join('')}</span>Also from ${esc(names.slice(0,2).join(', '))}${names.length>2?` and ${names.length-2} more`:''}<span class="ch">▾</span></button>
  <div class="stl" hidden>${story.slice().sort((x,y)=>Date.parse(x.time)-Date.parse(y.time)).map(x=>{const o=srcOf(x);return `<a href="${esc(x.link)}" target="_blank" rel="noopener"><span class="tt">${new Date(x.time).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</span><span class="dt" style="background:${o.c}"></span><span><b>${esc(o.n)}</b> ${esc(calm(splitTag(x.text).body).slice(0,160))}</span></a>`;}).join('')}</div></div>`;
}
/* same-story grouping: headlines sharing most of their key words within 12 hours become one card */
const STOP=new Set('the a an and or of to in on for at by with from as is are was were be been it its this that after over into amid says said say will would could may new more than about up down out off his her their they we you not but has have had just breaking report reports reportedly per via sources source us'.split(' '));
/* ---------- story detection ----------
   1) clusters: posts about the same event, matched on weighted key words (rare words count more) and at
      least one shared name, ticker or number, within 18 hours
   2) threads: clusters about the same running story (sharing two distinctive names, e.g. Nvidia + Huang)
      are shown together as one story with its developments */
const JUNK=/^(upcoming dividend run|dividend (champion|aristocrat)s?\b|[A-Z]{1,5} (declares|announces) .*dividend|stock market today:? live)/i;
function storyCluster(items){
 const docs=items.map(p=>{const raw=splitTag(p.text).body,c=calm(raw).replace(/https?:\S+/g,'').split('\n')[0].slice(0,220);
  const words=c.match(/\$?[A-Za-z][A-Za-z0-9&'’.-]*|\d[\d,.]*%?/g)||[];
  const toks=[],ents=new Set();
  words.forEach((w,i)=>{let k=w.toLowerCase().replace(/['’]s$/,'').replace(/[.,]+$/,'');if(!k||STOP.has(k)||(k.length<3&&!/\d/.test(k)))return;
   if(/^\$/.test(k))k=k.slice(1);toks.push(k);
   const prev=c.slice(0,c.indexOf(w)).trim();const sentStart=!prev||/[.!?:\-–—*‼]$/.test(prev);
   if(/^\$/.test(w)||/\d/.test(w)&&w.length>=3||(/^[A-Z]/.test(w)&&!sentStart)||/^[A-Z]{2,}$/.test(w))ents.add(k);});
  return {p,toks,ents,t:Date.parse(p.time)};});
 const df=new Map();docs.forEach(d=>new Set(d.toks).forEach(k=>df.set(k,(df.get(k)||0)+1)));
 const N=docs.length,idf=k=>Math.log((N+1)/((df.get(k)||0)+0.5));
 docs.forEach(d=>{const v=new Map();d.toks.forEach(k=>v.set(k,(v.get(k)||0)+idf(k)));let n=0;v.forEach(x=>n+=x*x);d.v=v;d.n=Math.sqrt(n)||1;});
 const cl=[];
 for(const d of docs){let best=null,bs=0;
  for(const c of cl){if(Math.min(...c.ts.map(t=>Math.abs(t-d.t)))>18*3600e3)continue;
   let dot=0;d.v.forEach((x,k)=>{const y=c.v.get(k);if(y)dot+=x*y;});const s=dot/(d.n*c.n);
   let shared=0;d.ents.forEach(e=>{if(c.ents.has(e)&&idf(e)>1.2)shared++;});
   if(s>bs&&shared>=1){bs=s;best=c;}}
  if(best&&bs>=0.3){best.items.push(d);best.ts.push(d.t);d.v.forEach((x,k)=>best.v.set(k,(best.v.get(k)||0)+x));let n=0;best.v.forEach(x=>n+=x*x);best.n=Math.sqrt(n);d.ents.forEach(e=>best.ents.add(e));}
  else cl.push({items:[d],ts:[d.t],v:new Map(d.v),n:d.n,ents:new Set(d.ents)});}
 return cl.map(c=>c.items.map(d=>d.p));
}

function bestHead(ps){const sc=p=>{const t=splitTag(p.text).body.split('\n')[0],U=t.replace(/[^A-Z]/g,'').length,L=t.replace(/[^A-Za-z]/g,'').length||1;
 return (p.kind==='headline'?2:0)+(U/L<0.5?1:0)+(t.length>=35&&t.length<=120?1:0)-(/^[^A-Za-z0-9$]/.test(t)?.5:0)-(t.length>160?1:0);};
 return ps.slice().sort((a,b)=>sc(b)-sc(a)||Date.parse(a.time)-Date.parse(b.time))[0];}
const catOf=p=>(NCATS.slice(1).find(([c])=>inCat(p,c))||[])[1]||'';
function buildThreads(items){
 const cls=storyCluster(items.filter(p=>!JUNK.test(splitTag(p.text).body))).map(ps=>{const ents=new Map();
  ps.forEach(p=>(calm(splitTag(p.text).body).match(/\$[A-Z]{2,6}|\b[A-Z][a-zA-Z]{2,}\b/g)||[]).forEach((w,i)=>{if(i===0&&!/^\$/.test(w)&&!NAMES.has(w.toLowerCase()))return;const k=w.replace(/^\$/,'').toLowerCase();if(STOP.has(k))return;ents.set(k,(ents.get(k)||0)+1);}));
  const ts=ps.map(p=>Date.parse(p.time));return {ps,head:bestHead(ps),ents,t0:Math.min(...ts),t1:Math.max(...ts),srcs:new Set(ps.map(p=>p.src==='news'?p.source:p.src))};});
 // linking names: people, companies and places that appear in under 12% of posts. Months, days and data
 // terms (CPI, PMI) never link stories on their own.
 const NOLINK=/^(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|breaking|just|live|update|report|exclusive|watch|news|nasdaq|dow|nyse|wall|street|stock|stocks|market|markets|index|futures|shares)$/;
 const idf=new Map();items.forEach(p=>new Set((calm(p.text).match(/\$?[A-Za-z][A-Za-z]{2,}/g)||[]).map(w=>w.replace(/^\$/,'').toLowerCase())).forEach(k=>idf.set(k,(idf.get(k)||0)+1)));
 const rare=c=>new Set([...c.ents.keys()].filter(k=>!NOLINK.test(k)&&!KEEPUP.has(k.toUpperCase())&&(idf.get(k)||0)<items.length*0.25));
 const PLACE=/^(us|uk|eu|china|chinese|japan|japanese|india|iran|israel|russia|ukraine|europe|european|germany|german|france|french|italy|spain|britain|british|canada|mexico|brazil|taiwan|korea|saudi|washington|london|beijing|tokyo|moscow|brussels|asia|america|american)$/;
 const wt=k=>PLACE.test(k)?0.5:1;
 const threads=[];
 cls.sort((a,b)=>b.ps.length-a.ps.length).forEach(c=>{const rc=rare(c);
  const th=threads.find(t=>{if(Math.abs(t.t1-c.t1)>24*3600e3)return false;const sh=[...rc].filter(k=>t.rare.has(k)),sc=sh.reduce((a,k)=>a+wt(k),0);
   // two distinctive names in common, or one of the story's core names within six hours
   return sc>=2||(sc>=1&&Math.abs(t.t1-c.t1)<6*3600e3&&sh.some(k=>wt(k)===1&&t.seed.has(k)));});
  if(th){th.cls.push(c);rc.forEach(k=>th.rare.add(k));th.t1=Math.max(th.t1,c.t1);th.t0=Math.min(th.t0,c.t0);c.srcs.forEach(x=>th.srcs.add(x));}
  else threads.push({cls:[c],rare:rc,t0:c.t0,t1:c.t1,srcs:new Set(c.srcs),seed:new Set([...c.ents].filter(([k,v])=>rc.has(k)&&v>=Math.max(2,c.ps.length*0.4)).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]))});});
 // a cluster spanning several countries (data releases, e.g. flash PMIs) gets a round-up title instead of one country's headline
 const PL={us:'US','u.s':'US',uk:'UK',eurozone:'Eurozone','euro':'Eurozone',germany:'Germany',france:'France',japan:'Japan',china:'China',india:'India',australia:'Australia',australian:'Australia',canada:'Canada',italy:'Italy',spain:'Spain'};
 cls.forEach(c=>{if(c.ps.length<3)return;const pl=[];c.ps.forEach(p=>{const w=(hText(p).toLowerCase().match(/[a-z.]+/g)||[]).find(x=>PL[x.replace(/\.$/,'')]);if(w){const n=PL[w.replace(/\.$/,'')];if(!pl.includes(n))pl.push(n);}});
  if(pl.length<3)return;const hw=(firstLine(hText(c.head)).match(/[A-Za-z&]+/g)||[]),lw=c.ps.map(p=>new Set((hText(p).toLowerCase().match(/[a-z&]+/g)||[])));
  const common=hw.filter(w=>!PL[w.toLowerCase()]&&!STOP.has(w.toLowerCase())&&!/^(vs|expected|actual|forecast|prev|previous|at)$/i.test(w)&&lw.filter(x=>x.has(w.toLowerCase())).length>=c.ps.length*0.6);
  if(common.length)c.title=`${common.join(' ').replace(/^./,x=>x.toUpperCase())} round-up: ${pl.slice(0,5).join(', ')}`;});
 threads.forEach(t=>{t.cls.sort((a,b)=>b.t1-a.t1);t.main=t.cls.slice().sort((a,b)=>b.ps.length-a.ps.length||b.t1-a.t1)[0];t.head=t.main.head;t.title=t.main.title||null;t.all=t.cls.flatMap(c=>c.ps);t.n=t.all.length;
  t.img=(t.all.find(p=>p.img&&p.kind==='headline')||t.all.find(p=>p.img)||{}).img||null;t.cat=catOf(t.head);
  t.brk=t.all.some(p=>/^\s*\W*\s*(#?breaking)/i.test(p.text));});
 // major headline: a developing event many outlets are reporting at once, like a war flaring up. Either one event
 // reported by 3 or more separate sources in the last 3 hours, or a running story with 6 or more reports from 4 or
 // more sources in the last 90 minutes. Daily digests and round-ups never count. It goes to the top with its latest updates.
 const now=Date.now(),sk=p=>p.src==='news'?p.source:p.src,age=p=>now-Date.parse(p.time);
 const DIGEST=/\b(digest|morning minute|round-?up|recap|newsletter|what to watch|week ahead|live updates?|live blog|stock market today|markets? wrap|the day in)\b|^live:/i;
 threads.forEach(t=>{const r=t.all.filter(p=>age(p)<3*3600e3),r90=r.filter(p=>age(p)<90*60e3);t.src3=new Set(r.map(sk)).size;t.rec=r.length;
  const main3=new Set(t.main.ps.filter(p=>age(p)<3*3600e3).map(sk)).size,s90=new Set(r90.map(sk)).size;
  t.major=!DIGEST.test(firstLine(hText(t.head)))&&r90.length>=3&&(main3>=3||(s90>=4&&r90.length>=6));});
 return threads;
}
/* ---------- news cards ---------- */
// display text: no links, and no run of flags, lightning bolts and dashes in front ("🇺🇸🇮🇷⚡- Renewed strikes…")
const hText=p=>calm(splitTag(p.text).body).replace(/https?:\S+/g,'').replace(/^[^\p{L}\p{N}"“‘$(]+/u,'').trim();
const firstLine=t=>{const l=t.split('\n').map(x=>x.trim()).filter(Boolean);return l[0]||'';};
const srcName=p=>srcOf(p).n;
function hm(t){return new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});}
function avStack(ps,n=4){const seen=new Set(),out=[];for(const p of ps){const o=srcOf(p);if(seen.has(o.n))continue;seen.add(o.n);out.push(`<i style="background:${o.c}" title="${esc(o.n)}">${o.i}</i>`);if(out.length>=n)break;}return `<span class="avs">${out.join('')}</span>`;}
function coverage(t){
 const ps=t.all.slice().sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
 return `<div class="cov" hidden>${ps.map(p=>{const o=srcOf(p);return `<a href="${esc(p.link)}" target="_blank" rel="noopener"><span class="tt">${hm(p.time)}</span><span class="dt" style="background:${o.c}"></span><span><b>${esc(o.n)}</b> ${esc(firstLine(hText(p)).slice(0,150))}</span></a>`;}).join('')}</div>`;
}
function storyCard(t){
 const h=t.head,o=srcOf(h),txt=t.title||firstLine(hText(h)),ago=timeAgo(t.t1),ns=t.srcs.size;
 // a major headline lists its newest reports (what just happened); other stories list their related developments
 const devs=t.major?t.all.filter(p=>p!==h).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)).slice(0,3).map(p=>`<li><span class="tt">${hm(p.time)}</span><b>${esc(srcName(p))}</b> ${esc(firstLine(hText(p)).slice(0,120))}</li>`).join('')
  :t.cls.length>1?t.cls.filter(c=>c!==t.main).slice(0,3).map(c=>`<li><span class="tt">${hm(c.t1)}</span>${esc(firstLine(hText(c.head)).slice(0,110))}</li>`).join(''):'';
 const unv=t.all.every(p=>WORLD_SRC.has(p.src));
 return `<article class="sc${t.img?' hasimg':''}${t.major?' major':''}">
  ${t.img?`<a class="sci" href="${esc(h.link)}" target="_blank" rel="noopener"><img src="${esc(t.img)}" alt="" onerror="this.closest('.sci').remove()"></a>`:''}
  <div class="scb"><div class="scm">${t.major?`<span class="brk maj">Major · ${t.src3} sources</span>`:t.brk?'<span class="brk">Breaking</span>':''}${t.cat?`<span class="cat">${esc(t.cat)}</span>`:''}<span>${t.major?'updated ':''}${ago}</span>${unv?'<span class="unv">Unconfirmed</span>':''}</div>
  <a class="sch" href="${esc(h.link)}" target="_blank" rel="noopener">${richText(txt)}</a>
  ${devs?`<ul class="devs">${devs}</ul>`:''}
  <button class="scf" aria-expanded="false">${avStack(t.all)}<span>${ns>1?`${ns} sources · ${t.n} reports`:esc(o.n)}</span><span class="ch">▾</span></button>
  ${coverage(t)}</div></article>`;
}
/* story importance: who covers it (wire services and fast squawks count more), whether it moves markets
   (central banks, data, the assets tracked in the app, earnings), size of the move, and breaking news.
   Clickbait (insider filings, "stocks to buy", listicles) is pushed down */
const TIER={Reuters:2.2,Bloomberg:2.2,'Financial Times':2,CNBC:1.6,MarketWatch:1.4,BBC:1.4,financialjuice:1.6,marketfeed:1.4,WatcherGuru:1.3,CoinDesk:1.3,ForexLive:1.3,AJENews_Official:1.5,manniefabian:1.3,warmonitors:1.1,clashreport:1.1,rnintel:1.1,GeoPWatch:1,OSINTdefender:1};
// wars and attacks move markets (oil, gold, the dollar) and matter in their own right
const IMP_GEO=/\b(missiles?|ballistic|air ?strikes?|airstrikes?|strikes? on|struck|bomb(s|ing|ed)?|explosions?|blasts?|sirens?|air raid|invasion|invaded?|troops|ceasefire|nuclear|shelter[- ]in[- ]place|intercept(ed|ions?)|drones?|killed|casualties|assassinat\w*|declares? war|at war|resume war)\b/i;
const IMP_GEO_WHO=/\b(iran|iranian|irgc|tehran|israel|israeli|idf|us|u\.s\.|united states|american|russia|russian|ukraine|china|taiwan|nato|hezbollah|houthis?|saudi|qatar|kuwait|uae|bahrain|iraq|gulf|hormuz|pentagon)\b/i;
const IMP_MACRO=/\b(fed|fomc|powell|warsh|ecb|lagarde|bank of england|boe|bailey|boj|rate (cut|hike|decision)s?|interest rates?|cpi|inflation|payrolls|jobs report|unemployment rate|gdp|pce|recession|treasury yields?|bond (market|yields)|tariffs?|sanctions|opec|default|bailout)\b/i;
const IMP_ASSET=/\b(bitcoin|btc|ether(eum)?|eth|solana|xrp|gold|silver|nvidia|nvda|tesla|tsla|apple|aapl|alphabet|google|tsmc|tsm|oracle|coreweave|broadcom|amd|microsoft|amazon|meta|s&p|s&p 500|nasdaq|dow|ftse|nikkei|oil|crude|brent|dollar|sterling|pound|euro|yen)\b/i;
const IMP_EARN=/\b(earnings|results|revenue|guidance|profit warning|beats|misses|q[1-4] (sales|profit))\b/i;
const IMP_SMALL=/\b(norw(ay|egian)|swed(en|ish)|danish|denmark|finn(ish|land)|swiss|switzerland|czech|hungar(y|ian)|poland|polish|turk(ey|ish|iye)|thai(land)?|malaysia|indonesia|philippines|vietnam|chile|peru|colombia|argentin|south africa|nigeria|egypt|pakistan|bangladesh|sri lanka|new zealand|iceland|kenya|ghana|romania|bulgaria|croatia|serbia|ukraine's central bank)\b/i;
const IMP_MAJOR=/\b(us|u\.s\.|united states|america|fed|uk|britain|bank of england|euro(pe|zone| area)|ecb|china|japan|boj|germany)\b/i;
const IMP_MINOR=/\b(director|ceo|cfo|cto|officer|vp|chair(man)?) (buys|sells)\b|\b(sells|buys) \$[\d,.]+k?\b|takeaways|stocks? to buy|should you buy|prediction:|i think it'?s a buy|hand over fist|dividend stocks|motley|zacks rank|price target (raised|cut) to|declares \$?[\d.]+ (dividend|distribution)|declares .*dividend|earnings call transcript|price today \||per ounce \||etf declares/i;
function importance(t){
 const txt=firstLine(hText(t.head));let s=0;
 [...t.srcs].map(x=>TIER[x]||1).sort((a,b)=>b-a).slice(0,5).forEach(w=>s+=w);
 s+=Math.min(t.n,10)*.2;
 if(IMP_SMALL.test(txt)&&!IMP_MAJOR.test(txt))s-=3;
 if(IMP_MACRO.test(txt))s+=3;if(IMP_ASSET.test(txt))s+=2;if(IMP_EARN.test(txt))s+=1.2;
 if(IMP_GEO.test(txt))s+=IMP_GEO_WHO.test(txt)?3:1.5;
 if(t.major)s+=2+Math.min(4,t.src3);
 const pc=(txt.match(/[-+−]?\d+(\.\d+)?%/g)||[]).map(x=>Math.abs(parseFloat(x.replace('−','-')))).filter(x=>x<90);if(pc.length)s+=Math.min(3,Math.max(...pc)/3);
 if(t.brk)s+=3;if(IMP_MINOR.test(txt))s-=5;
 return s;
}
function newsRow(t){
 const h=t.head,o=srcOf(h),full=hText(h),txt=t.title||firstLine(full),more=full.split('\n').filter(x=>x.trim()).slice(1).join(' ').slice(0,180),ns=t.srcs.size;
 return `<div class="nr${t.imp>=7?' hot':''}"><a href="${esc(h.link)}" target="_blank" rel="noopener"><span class="nt">${hm(h.time)}</span><span class="nb"><span class="ns"><i style="background:${o.c}"></i>${esc(o.n)}${t.brk?' <em class="brk">Breaking</em>':''}</span><span class="nh">${richText(txt)}</span>${more?`<span class="nm">${esc(more)}</span>`:''}</span>${h.img?`<img src="${esc(h.img)}" alt="" loading="lazy" onerror="this.remove()">`:''}</a>
  ${t.n>1?`<button class="scf mini" aria-expanded="false">${avStack(t.all,3)}<span>${ns>1?`Also ${ns-1} other source${ns>2?'s':''}`:`${t.n} updates`}</span><span class="ch">▾</span></button>${coverage(t)}`:''}</div>`;
}
/* the scheduled refresh keeps a week of stories, so ones a source has since dropped stay in the list */
async function loadNewsArchive(){
 if(NEWS.archBusy||Date.now()-NEWS.archAt<10*60e3)return;NEWS.archBusy=true;
 try{const j=await fetch('/data/news-archive.json?t='+Math.floor(Date.now()/3e5)).then(r=>r.ok?r.json():null);if(j&&Array.isArray(j.items)){NEWS.arch=j.items;NEWS.archAt=Date.now();}}catch(e){}
 NEWS.archBusy=false;if(activeTab==='news'&&newsMode==='headlines')renderNewsTab();
}
// live stories plus archived ones, for 48 hours after each story came out (newest copy of each wins)
function newsPool(){const cut=Date.now()-48*3600e3,seen=new Set(),out=[];
 for(const p of [...NEWS.items,...NEWS.arch]){if(Date.parse(p.time)<cut)continue;const k=p.id||p.link||p.text;if(seen.has(k))continue;seen.add(k);out.push(p);}
 return out;}
async function loadNews(force){
 if(activeTab==='news')loadNewsArchive();
 if(force)loadLive(true);
 if(NEWS.busy)return;if(!force&&NEWS.at&&Date.now()-NEWS.at<90e3){renderAllNews();return;}
 NEWS.busy=true;
 try{const j=await fetch('/.netlify/functions/news').then(r=>r.json());if(Array.isArray(j.items)){NEWS.saved=j.items;mergeNews();NEWS.at=Date.now();NEWS.err=false;}}catch(e){NEWS.err=true;}
 NEWS.busy=false;renderAllNews();
}
/* live layer: the newest Telegram posts (war monitors, market squawks) and BBC World, read by the server within
   the last 20 seconds. The full feed above is built by the scheduled refresh, which can run hours late. */
const normT=t=>String(t).toLowerCase().replace(/^\W*(breaking|just in)[:\s]*/i,'').replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim().slice(0,70);
function mergeNews(){
 const cut=Date.now()-12*3600e3;NEWS.live.forEach((p,k)=>{if(Date.parse(p.time)<cut)NEWS.live.delete(k);});
 const seen=new Set(),out=[];
 for(const p of [...NEWS.live.values(),...NEWS.saved]){const k=p.id||p.link,k2=(p.src==='news'?p.source:p.src)+'|'+normT(p.text);if(seen.has(k)||seen.has(k2))continue;seen.add(k);seen.add(k2);out.push(p);}
 out.sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));NEWS.items=out;
}
async function loadLive(force){
 if(NEWS.liveBusy||(!force&&Date.now()-NEWS.liveAt<20e3))return;NEWS.liveBusy=true;let added=0;
 try{const j=await fetch('/.netlify/functions/news-live').then(r=>r.ok?r.json():null);
  if(j&&Array.isArray(j.items)){j.items.forEach(p=>{if(!NEWS.live.has(p.id))added++;NEWS.live.set(p.id,p);});NEWS.liveAt=Date.now();NEWS.liveSrc=j.sources||{};}}catch(e){}
 NEWS.liveBusy=false;
 if(added){mergeNews();checkMajors();renderAllNews();
  try{const cut=Date.now()-6*3600e3;store.set('wd.live',[...NEWS.live.values()].filter(p=>Date.parse(p.time)>cut).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)).slice(0,300));}catch(e){}}
}
/* a new major headline while the app is open: a short banner, and a dot on the News tab if it isn't showing.
   Opening the app during a big story only adds the dot (the story is at the top of the News tab anyway). */
let MAJSEEN=null;const MAJIDS=new Set();
function findMajors(items){const cut=Date.now()-3*3600e3,r=items.filter(p=>Date.parse(p.time)>cut);if(r.length<3)return [];
 return buildThreads(r).filter(t=>t.major).sort((a,b)=>b.src3-a.src3||b.t1-a.t1);}
function checkMajors(){
 let maj;try{maj=findMajors(NEWS.items);}catch(e){return;}if(!maj.length)return;
 const boot=MAJSEEN===null;if(boot)MAJSEEN=new Set(store.get('wd.majseen',[]));
 const fresh=[];
 maj.forEach(t=>{const ids=t.all.map(p=>p.id||p.link),key=t.all.slice().sort((a,b)=>Date.parse(a.time)-Date.parse(b.time))[0];const k=key.id||key.link;
  // the same story again (it grew, or merged with another): most of its reports were already in one we flagged
  const known=MAJSEEN.has(k)||ids.filter(x=>MAJIDS.has(x)).length>=ids.length*0.4;ids.forEach(x=>MAJIDS.add(x));
  if(!known){MAJSEEN.add(k);fresh.push(t);}});
 if(!fresh.length)return;store.set('wd.majseen',[...MAJSEEN].slice(-60));
 if(!(activeTab==='news'&&newsMode==='headlines')){const tab=document.querySelector('.tab[data-tab="news"]');if(tab&&!tab.querySelector('.ndot')){const d=document.createElement('i');d.className='ndot';d.dataset.maj='1';tab.appendChild(d);}}
 if(!boot){const t=fresh.sort((a,b)=>b.src3-a.src3)[0];toast(`Major: ${firstLine(hText(t.head)).slice(0,90)} · ${t.src3} sources`);buzz();}
}
async function loadCal(force){
 if(CAL.busy)return;if(!force&&CAL.at&&Date.now()-CAL.at<15*60e3){renderNewsTab();if(activeTab==='health')renderHealthCal();return;}
 CAL.busy=true;
 try{const j=await fetch('/.netlify/functions/calendar').then(r=>r.json());if(Array.isArray(j.events)){CAL.events=j.events;CAL.at=Date.now();CAL.err=false;}}catch(e){CAL.err=true;}
 CAL.busy=false;renderNewsTab();if(activeTab==='health')renderHealthCal();
}
function renderAllNews(){renderCryptoNews();renderNewsTab();if(chItem)renderSymbolNews(chItem);}
function renderCryptoNews(){
 const box=$('cryptoNews');if(!box)return;const items=NEWS.items.filter(p=>CRYPTO_RX.test(p.text)).slice(0,5);
 box.innerHTML=items.length?items.map(p=>postCard(p,false)).join(''):`<div class="empty">${NEWS.err?'Headlines can’t load in this viewer.':NEWS.at?'No crypto headlines in the latest posts.':'Loading headlines…'}</div>`;
}
const HINTS=[[/speaks|testifies|press conference/i,'Speech: watch for hints on interest rates'],[/core pce/i,'The Fed’s preferred inflation gauge'],[/core cpi/i,'Inflation excluding food and energy'],[/\bcpi\b/i,'Consumer price inflation'],[/non-farm/i,'Jobs added last month'],[/unemployment claims/i,'Weekly jobless claims'],[/unemployment rate/i,'Share of people out of work'],[/federal funds|fomc statement/i,'Federal Reserve interest-rate decision'],[/fomc/i,'Federal Reserve'],[/\bppi\b/i,'Producer (wholesale) inflation'],[/gdp/i,'Economic growth'],[/retail sales/i,'Consumer spending'],[/official bank rate|mpc/i,'Bank of England rate decision'],[/main refinancing|ecb/i,'European Central Bank rate decision'],[/boj|policy rate/i,'Bank of Japan decision'],[/ism/i,'Business activity survey'],[/jolts/i,'Job openings']];
const FLAGS={USD:'🇺🇸',GBP:'🇬🇧',EUR:'🇪🇺',JPY:'🇯🇵',CNY:'🇨🇳'};
/* actual figures (BLS) and 30-minute market reaction for released events */
let ACT={data:null,at:0,key:''},REACT=store.get('wd.react',{}),showEarlier=false;
const ACT_MAP=[[/core cpi m\/m/i,['coreCpiMoM']],[/core cpi y\/y/i,['coreCpiYoY']],[/^cpi m\/m/i,['cpiMoM']],[/^cpi y\/y/i,['cpiYoY']],[/^cpi and core cpi/i,['coreCpiMoM','cpiYoY']],
 [/non-farm payrolls and unemployment/i,['nfp','unemp']],[/non-farm employment change/i,['nfp']],[/^unemployment rate/i,['unemp']],[/core ppi m\/m/i,['corePpiMoM']],[/^ppi m\/m|^ppi \(/i,['ppiMoM']],
 [/core pce price index m\/m/i,['corePceMoM']],[/core pce price index y\/y/i,['corePceYoY']],[/^core pce price index \(/i,['corePceMoM','corePceYoY']],[/^pce price index m\/m/i,['pceMoM']],[/^pce price index y\/y/i,['pceYoY']],[/\bgdp\b(?!.*price)/i,['gdp']]];
const ACT_LABEL={coreCpiMoM:['Core CPI m/m','%','infl'],coreCpiYoY:['Core CPI y/y','%','infl'],cpiMoM:['CPI m/m','%','infl'],cpiYoY:['CPI y/y','%','infl'],nfp:['Jobs added','K','jobs'],unemp:['Unemployment','%','unemp'],ppiMoM:['PPI m/m','%','infl'],corePpiMoM:['Core PPI m/m','%','infl'],corePceMoM:['Core PCE m/m','%','infl'],corePceYoY:['Core PCE y/y','%','infl'],pceMoM:['PCE m/m','%','infl'],pceYoY:['PCE y/y','%','infl'],gdp:['GDP (annualised)','%','growth']};
// GDP releases refer to the quarter that ended about 1–3 months earlier
const refQuarter=d=>{const x=new Date(new Date(d).getTime()-90*864e5);return x.getUTCFullYear()+'-Q'+(Math.floor(x.getUTCMonth()/3)+1);};
/* Cleveland Fed inflation nowcasts: 2-decimal expectations (and unrounded actuals) for CPI and PCE */
let NOWC={data:null,at:0};
const NOW_MAP=[[/^cpi and core cpi/i,[['CPI','mom','cpi'],['Core','mom','coreCpi'],['CPI y/y','yoy','cpi'],['Core y/y','yoy','coreCpi']]],
 [/core cpi m\/m/i,[['','mom','coreCpi']]],[/core cpi y\/y/i,[['','yoy','coreCpi']]],[/^cpi m\/m/i,[['','mom','cpi']]],[/^cpi y\/y/i,[['','yoy','cpi']]],
 [/core pce price index m\/m/i,[['','mom','corePce']]],[/core pce price index y\/y/i,[['','yoy','corePce']]],[/^core pce price index \(/i,[['Core','mom','corePce'],['Core y/y','yoy','corePce']]],
 [/^pce price index m\/m/i,[['','mom','pce']]],[/^pce price index y\/y/i,[['','yoy','pce']]]];
async function loadNowcast(){if(NOWC.data&&Date.now()-NOWC.at<60*60e3)return;try{let j=await fetch('/data/nowcast.json?t='+Math.floor(Date.now()/3e5)).then(r=>r.ok?r.json():null).catch(()=>null);if(!j||!j.months)j=await fetch('/.netlify/functions/nowcast').then(r=>r.json());if(j&&j.months){NOWC={data:j,at:Date.now()};renderNewsTab();}}catch(e){NOWC.at=Date.now();}}
const prevMonthKey=k=>{const [y,m]=k.split('-').map(Number);const d=new Date(Date.UTC(y,m-2,1));return d.toISOString().slice(0,7);};
function nowcastFor(e){if(e.country!=='USD'||!NOWC.data)return null;const m=NOW_MAP.find(([rx])=>rx.test(e.title));if(!m)return null;
 const k=refMonth(e.date),cur=NOWC.data.months[k],prev=NOWC.data.months[prevMonthKey(k)];
 const items=m[1].map(([lab,kind,id])=>({lab,kind,id,exp:cur?.[kind]?.[id],act:cur?.act?.[kind]?.[id],prev:prev?.act?.[kind]?.[id]}));
 return items.some(x=>x.exp!=null||x.prev!=null||x.act!=null)?items:null;}
function refMonth(d){const x=new Date(d);x.setUTCDate(1);x.setUTCMonth(x.getUTCMonth()-1);return x.getUTCFullYear()+'-'+String(x.getUTCMonth()+1).padStart(2,'0');}
function actualsFor(e){
 if(e.country==='USD'&&/pce price index/i.test(e.title)&&!(ACT.data&&(ACT.data.corePceMoM||{}).p===refMonth(e.date))){const nc=nowcastFor(e);if(!nc)return [];const fs=String(e.forecast||''),f=parseFloat(fs.replace(/[^0-9.\-]/g,'')),dec=(fs.split('.')[1]||'').replace(/[^0-9]/g,'').length;
  return nc.filter(x=>x.act!=null).map((x,i,arr)=>{let tag='';if(arr.length===1&&!isNaN(f)){const d=+(x.act.toFixed(dec))-f;tag=Math.abs(d)<1e-9?'In line':d>0?'Hotter':'Cooler';}return {label:(x.lab||'PCE')+(x.kind==='mom'&&!/m\/m|y\/y/.test(x.lab)?' m/m':''),val:x.act.toFixed(2)+'%',tag,multi:arr.length>1};});}
 if(e.country!=='USD'||!ACT.data)return [];const m=ACT_MAP.find(([rx])=>rx.test(e.title));if(!m)return [];
 const want=refMonth(e.date),wantQ=refQuarter(e.date);
 const NC_ID={cpiMoM:['mom','cpi'],coreCpiMoM:['mom','coreCpi'],cpiYoY:['yoy','cpi'],coreCpiYoY:['yoy','coreCpi']};
 return m[1].map(k=>{let a=ACT.data[k];
  if((!a||a.v==null)&&NC_ID[k]){const v=NOWC.data?.months?.[want]?.act?.[NC_ID[k][0]]?.[NC_ID[k][1]];if(v!=null)a={p:want,v};}
  if(!a||a.v==null||a.p!==(k==='gdp'?wantQ:want))return null;
  const [label,unit,kind]=ACT_LABEL[k];const fs=String(e.forecast||''),f=m[1].length===1?parseFloat(fs.replace(/[^0-9.\-]/g,'')):NaN;
  const dec=(fs.split('.')[1]||'').replace(/[^0-9]/g,'').length,v=k==='unemp'&&a.v2!=null?a.v2:a.v;
  let tag='';if(!isNaN(f)){const d=+(v.toFixed(dec))-f;tag=Math.abs(d)<1e-9?'In line':kind==='infl'?(d>0?'Hotter':'Cooler'):kind==='jobs'||kind==='growth'?(d>0?'Stronger':'Weaker'):(d>0?'Weaker':'Stronger');}
  return {label,val:(kind==='jobs'?(v>0?'+':'')+v+'K':kind==='growth'?(v>0?'+':'')+v.toFixed(1)+unit:v.toFixed(2)+unit),tag,multi:m[1].length>1};}).filter(Boolean);
}
async function loadActuals(){
 loadNowcast();const now=Date.now();
 const rel=CAL.events.filter(e=>e.country==='USD'&&ACT_MAP.some(([rx])=>rx.test(e.title))&&new Date(e.date)<=now-5e3&&now-new Date(e.date)<12*864e5);
 if(!rel.length)return;
 // a figure due in the last 6 hours that hasn't shown up yet: ask again every 2 minutes (fresh, not the cached copy)
 const waiting=rel.filter(e=>now-new Date(e.date)<6*3600e3&&!actualsFor(e).length);
 // poll every 2 minutes for the first half hour after a release, then every 10; only the agency that's late is asked
 const fresh10=waiting.some(e=>now-new Date(e.date)<10*60e3),fresh30=waiting.some(e=>now-new Date(e.date)<30*60e3),step=fresh10?15e3:fresh30?60e3:600e3;
 const isBea=e=>/\bpce\b|\bgdp\b|personal (income|spending)/i.test(e.title);
 const only=waiting.length&&ACT.data&&!ACT.data.error?(waiting.every(isBea)?'bea':waiting.some(isBea)?'':'bls'):'';
 const key=rel.map(e=>e.date.slice(0,13)).sort().pop()+(waiting.length?'|'+Math.floor(now/step)+(only?'|'+only:''):'');
 if(ACT.key===key&&ACT.data&&!ACT.data.error&&now-ACT.at<60*60e3)return;
 if(ACT.key===key&&now-ACT.at<(waiting.length?Math.max(step*0.8,step-20e3):10*60e3))return;
 try{const j=await fetch('/.netlify/functions/actuals?r='+encodeURIComponent(key)+(only?'&only='+only:'')).then(r=>r.json());
  // a one-agency answer keeps the other agency's figures from the last full one
  if(only&&ACT.data&&!ACT.data.error){for(const k in ACT.data)if(j[k]==null)j[k]=ACT.data[k];delete j.error;}
  ACT={data:j,at:Date.now(),key};checkNewActuals();renderNewsTab();}catch(e){ACT.at=Date.now();ACT.key=key;}
}
/* alert when a scheduled figure comes out: a dot on the News tab, a "New" tag on the event and a short banner */
let ACTSEEN=store.get('wd.actseen',null);const ACTFRESH=new Set();
const evId=e=>e.title+'@'+e.date.slice(0,16);
function checkNewActuals(){
 const got=CAL.events.filter(e=>actualsFor(e).length).map(evId);
 if(!ACTSEEN){ACTSEEN=Object.fromEntries(got.map(k=>[k,1]));store.set('wd.actseen',ACTSEEN);return;}
 const fresh=got.filter(k=>!ACTSEEN[k]);
 if(fresh.length){fresh.forEach(k=>{ACTFRESH.add(k);ACTSEEN[k]=1;});store.set('wd.actseen',ACTSEEN);
  if(!(activeTab==='news'&&newsMode==='calendar')){const tab=document.querySelector('.tab[data-tab="news"]');if(tab&&!tab.querySelector('.ndot')){const d=document.createElement('i');d.className='ndot';tab.appendChild(d);}}
  const e=CAL.events.find(x=>evId(x)===fresh[0]),a=e&&actualsFor(e)[0];
  if(a)toast(`${e.title.replace(/\s*\(.*\)$/,'')}: ${a.val}${a.tag?' · '+a.tag:''}${fresh.length>1?` (+${fresh.length-1} more)`:''}`);}
}
// the dot clears on the view it points to: the calendar for new figures, top news for a new major headline
function clearNewsDot(){const d=document.querySelector('.tab[data-tab="news"] .ndot');if(d&&(newsMode==='calendar'||(newsMode==='headlines'&&d.dataset.maj)))d.remove();}
async function loadReactions(){
 const now=Date.now();
 const todo=CAL.events.filter(e=>e.key&&new Date(e.date)<now-31*60e3&&now-new Date(e.date)<10*864e5).map(e=>Math.floor(new Date(e.date)/1000)).filter((t,i,a)=>a.indexOf(t)===i&&!(REACT[t]&&REACT[t].done));
 for(const t of todo.slice(0,6)){
  if(REACT[t]&&now-(REACT[t].at||0)<5*60e3)continue;
  try{const j=await fetch('/.netlify/functions/reaction?at='+t).then(r=>r.json());REACT[t]={...j,at:Date.now()};}catch(e){REACT[t]={at:Date.now()};}
 }
 const keep={};Object.entries(REACT).forEach(([t,v])=>{if(now/1000-t<20*86400)keep[t]=v;});REACT=keep;store.set('wd.react',REACT);
 if(todo.length)renderNewsTab();
}
function aiRelease(e){if(!aiOk())return '';const r=(AIX.d.releases||[]).find(x=>x.title===e.title);return r?aiNote(r.text,'evai','ev:'+e.title):'';}
function resultRows(e){
 const db=decBankOf(e);if(db){const t=new Date(e.date).getTime(),d=decOf(db,t);if(!d)return '';const b=(RATES.data?.banks||[]).find(x=>x.id===db);
  const nw=RFRESH.has('bank:'+db)&&Date.now()-t<6*3600e3;
  return `<div class="evres${nw?' isnew':''}">${nw?'<span class="newtag">Just out</span>':''}<span>Decision <b>${esc(decText(db,d,b))}</b>${d.change!=null&&d.change!==0?` <i class="tg">${d.change>0?'Hike':'Cut'}</i>`:''}</span></div><div class="evsrc">From the ${esc(d.src||'statement')}</div>`+aiRelease(e);}
 if(e.result)return `<div class="evres"><span>Actual <b>${esc(e.result)}</b></span></div>`+aiRelease(e);
 if(e.earn){const x=e.earn;if(x.act==null)return '';const beat=x.est!=null?x.act>x.est?'Beat':x.act<x.est?'Miss':'In line':'';
  const c=x.cur||'$';return `<div class="evres"><span>EPS <b>${c}${x.act.toFixed(2)}</b>${x.est!=null?` vs ${c}${x.est.toFixed(2)} expected`:''}${beat?` <i class="tg">${beat}${x.surprise!=null&&beat!=='In line'?` ${x.surprise>0?'+':''}${x.surprise}%`:''}</i>`:''}</span></div>`+aiRelease(e);}
 const acts=actualsFor(e);const nw=ACTFRESH.has(evId(e));const r=REACT[Math.floor(new Date(e.date)/1000)];let h='';
 if(acts.length)h+=`<div class="evres${nw?' isnew':''}">${nw?'<span class="newtag">Just out</span>':''}${acts.map(a=>`<span>${a.multi?esc(a.label)+' ':'Actual '}<b>${esc(a.val)}</b>${a.tag?` <i class="tg">${a.tag}</i>`:''}</span>`).join('')}</div>`;
 if(r&&r.done){const parts=[['S&P fut.',r.spx],['Gold',r.gold],['BTC',r.btc]].filter(x=>x[1]!=null);
  if(parts.length)h+=`<div class="evrx">30 min after: ${parts.map(([n,v])=>`${n} <b class="${v>0?'up':v<0?'down':''}">${fmtPct(v)}</b>`).join(' · ')}</div>`;}
 return h+(h?aiRelease(e):'');
}
function evCard(e){
 const t=new Date(e.date).getTime(),now=Date.now(),d=t-now;
 const past=d<-15*60e3;let when='';
 if(d<=0&&!past)when=decBankOf(e)&&!decOf(decBankOf(e),t)?'<small class="soon">Due now · checking</small>':'<small class="soon">Out now</small>';else if(past)when='<small>Released</small>';
 else if(d<3600e3)when=`<small class="soon">in ${Math.max(1,Math.round(d/60e3))}m</small>`;else if(d<24*3600e3)when=`<small>in ${Math.round(d/3600e3)}h</small>`;
 const hint=e.hint||(HINTS.find(([rx])=>rx.test(e.title))||[])[1]||'';
 const tm=new Date(e.date).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
 const res=d<=0?resultRows(e):''; // results show as soon as they're out
 return `<div class="ev${e.key?' key':''}${past?' past':''}${res?' res':''}">
  <div class="evt"><b class="num">${tm}</b>${when}</div>
  <div><div class="evh"><span class="fl">${FLAGS[e.country]||''}</span>${esc(e.country)}${e.key?'<span class="mm">Market mover</span>':''}${e.earn?'<span class="mm earn">Earnings</span>':''}</div>
  <div class="evn">${esc(e.title)}</div>${hint?`<div class="evhint">${hint}</div>`:''}
  ${(()=>{const nc=past?null:nowcastFor(e),one=nc&&nc.length===1?nc[0]:null;
   const ncTxt=nc?nc.filter(x=>x.exp!=null).map(x=>`<span>${x.lab?esc(x.lab)+' nowcast':'Nowcast'} <b>${x.exp.toFixed(2)}%</b></span>`).join(''):'';
   const prevTxt=one&&one.prev!=null?`<span>Previous <b>${one.prev.toFixed(2)}%</b></span>`:e.previous?`<span>Previous <b>${esc(e.previous)}</b></span>`:'';
   const fc=e.forecast?`<span>Consensus <b>${esc(e.forecast)}</b></span>`:'';
   return ncTxt||fc||prevTxt?`<div class="evx">${ncTxt}${fc}${prevTxt}</div>${ncTxt?'<div class="evsrc">Nowcast: Cleveland Fed model, updated daily</div>':''}`:e.earn?'':e.official?'<div class="evx"><span>Official date · forecasts appear in the week of release</span></div>':'';})()}${res}</div></div>`;
}
/* news categories: a post can belong to more than one */
const NCATS=[['all','All'],['world','World'],['crypto','Crypto'],['stocks','Stocks'],['economy','Economy'],['metals','Metals'],['property','Property']];
const NCAT_RX={crypto:CRYPTO_RX,
 world:/\b(iran|iranian|irgc|tehran|israel|israeli|idf|gaza|hamas|hezbollah|houthis?|yemen|lebanon|syria|iraq|baghdad|ukraine|ukrainian|russia|russian|kremlin|putin|zelensky|taiwan|north korea|pentagon|hegseth|nato|missiles?|ballistic|air ?strikes?|airstrikes?|drones?|air raid|sirens?|explosions?|blasts?|troops|warplanes?|military|ceasefire|invasion|nuclear|embassy|shelter[- ]in[- ]place|intercept(ed|ions?)|assassinat\w*|casualties|geopolitic\w*)\b|(?<!(trade|price|currency|bidding|talent|culture|tariff) )\bwar\b(?! chest)/i,
 stocks:/\b(stocks?|shares|earnings|equit(y|ies)|S&P|Nasdaq|Dow|IPO|market cap|Wall Street|Apple|Tesla|Microsoft|Nvidia|Amazon|Alphabet|Google|Meta|Oracle|Broadcom|AMD|Intel|Netflix|Anthropic|OpenAI|TSMC|Palantir)\b|\$[A-Z]{1,5}\b/i,
 economy:/\b(Fed|FOMC|Powell|Warsh|interest rates?|rate (cut|hike)s?|inflation|CPI|PCE|PPI|jobs|payrolls?|unemployment|jobless|GDP|recession|Treasur(y|ies)|yields?|bond (market|yields?|sell-?off)|bonds\b|gilts?|tariffs?|ECB|Bank of England|BoE|Lagarde|Bailey|dollar|DXY|oil|OPEC|economy|economic|deficit|debt ceiling|shutdown)\b/i,
 metals:/\b(gold|silver|platinum|palladium|copper|bullion|precious metals?|XAU|XAG)\b/i,
 property:/\b(housing|home ?sales|home prices|house prices|homebuilders?|mortgages?|real estate|property|properties|REITs?|rents?|landlords?|office (space|market|buildings?|loans?)|CMBS)\b/i};
let newsCat=store.get('wd.newscat','all');
const inCat=(p,c)=>c==='all'||(p.cats||[]).includes(c)||NCAT_RX[c].test(p.text);
let newsShown=40,newsMinor=false;
function renderNewsCats(){
 const el=$('newsCats');if(!el)return;el.hidden=newsMode!=='headlines';if(el.hidden)return;
 const day2=Date.now()-48*3600e3,recent=NEWS.items.filter(p=>new Date(p.time)>day2);
 el.innerHTML=NCATS.map(([k,l])=>{const n=k==='all'?recent.length:recent.filter(p=>inCat(p,k)).length;return `<button data-c="${k}" class="${k===newsCat?'on':''}" aria-pressed="${k===newsCat}">${l}${n?` <span>${n}</span>`:''}</button>`;}).join('');
}
$('newsCats').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.dataset.c===newsCat)return;newsCat=b.dataset.c;newsShown=40;store.set('wd.newscat',newsCat);buzz();renderNewsTab();});
/* News mood: was the day's market news bullish or bearish? 0-100, worked out by the scheduled refresh */
let MOOD={data:null,at:0},moodMonth=null,moodSel=null;
async function loadMood(){if(Date.now()-MOOD.at<5*60e3)return;MOOD.at=Date.now();
 try{const j=await fetch('/data/news-mood.json?t='+Math.floor(Date.now()/3e5)).then(r=>r.ok?r.json():null);if(j&&j.days){MOOD.data=j;if(activeTab==='news'&&newsMode==='mood')renderNewsTab();}}catch(e){MOOD.at=0;}}
const MOODC=['#d03b3b','#ef7d32','#a3a3a3','#8bc34a','#0ca30c'];
const moodBand=s=>s<25?0:s<45?1:s<=55?2:s<=75?3:4;
const moodLab=s=>['Very bearish','Bearish','Neutral','Bullish','Very bullish'][moodBand(s)];
const ldnDay=d=>new Date(d).toLocaleDateString('en-CA',{timeZone:'Europe/London'});
function moodGauge(v){const cx=74,cy=76,R=62,pt=a=>[cx+R*Math.cos(a),cy-R*Math.sin(a)];let arcs='';
 for(let i=0;i<5;i++){const a1=Math.PI-i*Math.PI/5-0.03,a2=Math.PI-(i+1)*Math.PI/5+0.03;const[p1,q1]=pt(a1),[p2,q2]=pt(a2);arcs+=`<path d="M${p1.toFixed(1)} ${q1.toFixed(1)} A${R} ${R} 0 0 1 ${p2.toFixed(1)} ${q2.toFixed(1)}" stroke="${MOODC[i]}" stroke-width="13" fill="none" stroke-linecap="round"/>`;}
 return `<svg viewBox="0 0 148 86" aria-hidden="true">${arcs}<g class="needle" style="transform:rotate(${-90+v*1.8}deg);transform-origin:${cx}px ${cy}px"><path d="M${cx-4} ${cy} L${cx} ${cy-52} L${cx+4} ${cy} Z" fill="var(--ink)"/><circle cx="${cx}" cy="${cy}" r="6" fill="var(--ink)"/></g></svg>`;}
// did the mood call the S&P's direction? (only clear days: score outside 45-55 and a move of 0.2% or more)
function moodHit(m){const x=m.mkt?.spx;if(x==null||Math.abs(x)<.2||(m.s>=45&&m.s<=55)||m.live)return null;return (m.s>55)===(x>0);}
function moodCall(m){const h=moodHit(m);return h==null?'':`<span class="mcall ${h?'ok':'no'}">${h?'Mood matched the S&amp;P':'Mood and S&amp;P disagreed'}</span>`;}
function moodDetail(d,m){if(!m)return `<div class="mdet"><b>${new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</b><p class="hint">No score for this day.</p></div>`;
 const li=a=>a.map(x=>`<li>${x.l?`<a href="${esc(x.l)}" target="_blank" rel="noopener">${esc(calm(x.t))}</a>`:esc(calm(x.t))}</li>`).join('');
 return `<div class="mdet"><div class="mhead"><b>${new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</b><span class="mpill" style="background:${MOODC[moodBand(m.s)]}">${m.s} · ${moodLab(m.s)}</span></div>
  ${m.mkt?`<div class="mmk">${m.mkt.spx!=null?`<span>S&amp;P 500 <b class="${m.mkt.spx>=0?'up':'down'}">${m.mkt.spx>0?'+':''}${m.mkt.spx.toFixed(1)}%</b></span>`:''}${m.mkt.btc!=null?`<span>Bitcoin <b class="${m.mkt.btc>=0?'up':'down'}">${m.mkt.btc>0?'+':''}${m.mkt.btc.toFixed(1)}%</b></span>`:''}${moodCall(m)}</div>`:''}
  ${m.sFb!=null?`<p class="hint mhow">Readings before scaling: FinBERT ${m.sFb} · word list ${m.sLex}</p>`:''}
  <p class="hint">${m.live?'So far today: ':''}${m.n} stories read, ${m.k} with a clear lean (bullish weight ${m.b}, bearish ${m.r})${m.src==='search'?'. Scored from that day’s market headlines on Google News (before the full feed was kept)':''}.</p>
  ${m.up?.length?`<div class="mlist up"><small>Most bullish</small><ul>${li(m.up)}</ul></div>`:''}${m.dn?.length?`<div class="mlist dn"><small>Most bearish</small><ul>${li(m.dn)}</ul></div>`:''}</div>`;}
function renderMood(box){
 loadMood();const D=MOOD.data?.days;if(!D){box.innerHTML='<div class="empty">Loading the news mood…</div>';return;}
 const today=ldnDay(Date.now()),t=D[today],yd=D[ldnDay(Date.now()-864e5)];
 const last7=Object.keys(D).sort().filter(k=>k<today).slice(-7).map(k=>D[k].s),avg7=last7.length?Math.round(last7.reduce((a,b)=>a+b,0)/last7.length):null;
 if(!moodMonth)moodMonth=today.slice(0,7);if(!moodSel)moodSel=today;
 const [y,m]=moodMonth.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1)),days=new Date(Date.UTC(y,m,0)).getUTCDate(),lead=(first.getUTCDay()+6)%7;
 let cells='';for(let i=0;i<lead;i++)cells+='<span></span>';
 for(let d=1;d<=days;d++){const k=`${moodMonth}-${String(d).padStart(2,'0')}`,x=D[k],fut=k>today;
  cells+=`<button class="mcell${k===today?' today':''}${k===moodSel?' sel':''}${x?'':' none'}" data-d="${k}" ${fut?'disabled':''} style="${x?`--c:${MOODC[moodBand(x.s)]}`:''}" aria-label="${k}${x?': '+x.s+' '+moodLab(x.s):''}"><i>${d}${x?.mkt?.spx!=null&&Math.abs(x.mkt.spx)>=.2?`<em class="${x.mkt.spx>0?'up':'down'}">${x.mkt.spx>0?'▲':'▼'}</em>`:''}</i>${x?`<b>${x.s}</b>`:''}</button>`;}
 const has=k=>Object.keys(D).some(d=>d.startsWith(k));
 const pm=new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7),nm=new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);
 box.innerHTML=`${t?`<div class="card fng mood"><div>${moodGauge(t.s)}</div><div><div class="hint">News mood today</div><div class="val num" style="color:${MOODC[moodBand(t.s)]}">${t.s}</div><div class="cls">${moodLab(t.s)}</div><div class="hist num">${yd?`Yesterday ${yd.s}`:''}${avg7!=null?` · 7-day average ${avg7}`:''}</div></div></div>`:''}
  <div class="card mcal"><div class="mnav"><button class="iconbtn" id="mPrev" ${has(pm)?'':'disabled'} aria-label="Previous month">‹</button><b>${first.toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</b><button class="iconbtn" id="mNext" ${nm<=today.slice(0,7)?'':'disabled'} aria-label="Next month">›</button></div>
  <div class="mgrid mwk">${['M','T','W','T','F','S','S'].map(x=>`<span>${x}</span>`).join('')}</div><div class="mgrid">${cells}</div>
  ${(()=>{const hs=Object.entries(D).filter(([k])=>k.startsWith(moodMonth)).map(([,m])=>moodHit(m)).filter(h=>h!=null);return hs.length>=3?`<p class="mrate">Called the S&amp;P’s direction on <b>${hs.filter(Boolean).length} of ${hs.length}</b> clear days this month <span>(▲▼ = S&amp;P that day)</span></p>`:'';})()}
  <div class="mkey">${[0,1,2,3,4].map(i=>`<span><i style="background:${MOODC[i]}"></i>${['Very bearish','Bearish','Neutral','Bullish','Very bullish'][i]}</span>`).join('')}</div></div>
  ${moodDetail(moodSel,D[moodSel])}
  <p class="hint" style="margin-top:10px">Every headline is read by FinBERT, a free AI model trained on financial news, alongside a list of market words (surges, plunges, beats, rate cut, tariffs…). A rise in something bad for markets, like yields, inflation or oil, counts as bearish. Wire services (Reuters, Bloomberg, FT) and fast market squawks count more, stories about markets and the assets in this app count more, and clickbait (“if the market crashes…”, “stocks to buy”) barely counts. The app tunes itself weekly: it gives more weight to whichever reader has tracked the S&amp;P better, and rescales so 50 is a typical day (news leans gloomy on average)${MOOD.data?.cal?` · now FinBERT ${Math.round(MOOD.data.cal.w*100)}%, words ${100-Math.round(MOOD.data.cal.w*100)}%`:''}. Each day shows what the S&amp;P 500 and bitcoin actually did, so you can see how often the mood called it. Days are UK days; today’s score moves as the news comes in.</p>`;
 box.querySelectorAll('.mcell[data-d]').forEach(b=>b.onclick=()=>{moodSel=b.dataset.d;buzz();renderNewsTab();});
 const pv=$('mPrev'),nx=$('mNext');if(pv)pv.onclick=()=>{moodMonth=pm;buzz();renderNewsTab();};if(nx)nx.onclick=()=>{moodMonth=nm;buzz();renderNewsTab();};
}
function renderNewsTab(){
 if(activeTab!=='news')return;const box=$('newsBox');renderNewsCats();
 if(newsMode==='mood'){$('newsHint').textContent='How bullish or bearish each day’s market news was, out of 100. Tap a day to see the stories that moved it.';renderMood(box);return;}
 if(newsMode==='calendar'){
  $('newsHint').textContent='High-impact releases and central-bank decisions in UK time. This week’s come from the Forex Factory calendar with forecasts; later dates come from the official BLS, Fed, BEA, Bank of England and ECB schedules. Highlighted cards are the big market movers.';
  const start=new Date();start.setHours(0,0,0,0);
  const wk=new Date(start);wk.setDate(wk.getDate()-((wk.getDay()+6)%7));
  const earlier=CAL.events.filter(e=>{const d=new Date(e.date);return d>=wk&&d<start;});
  const ev=CAL.events.filter(e=>new Date(e.date)>=(showEarlier?wk:start));
  if(!ev.length){box.innerHTML=`<div class="empty">${CAL.err?'Events can’t load in this viewer.':CAL.at?'No big events left this week.':'Loading events…'}</div>`;return;}
  const today=start.toDateString(),tom=new Date(start.getTime()+864e5).toDateString();
  let html='',cur='';
  ev.forEach(e=>{const d=new Date(e.date),k=d.toDateString();
   if(k!==cur){cur=k;html+=`<div class="day">${k===today?'Today':k===tom?'Tomorrow':d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</div>`;}
   html+=evCard(e);});
  if(earlier.length)html+=`<button class="linkbtn earlier" id="earlierBtn">${showEarlier?'Hide earlier releases':'Show earlier releases this week ('+earlier.length+')'}</button>`;
  box.innerHTML=html;
  const eb=$('earlierBtn');if(eb)eb.onclick=()=>{showEarlier=!showEarlier;buzz();renderNewsTab();};
  loadActuals();loadReactions();
 }else{
  $('newsHint').textContent='The last 48 hours from fast news accounts (Watcher Guru, FinancialJuice, Market Feed and others, via their public Telegram channels), war and geopolitics monitors (War Monitor, Clash Report, Rerum Novarum, Geopolitics Watch, Al Jazeera English, Times of Israel’s Mannie Fabian) and headlines from CNBC, Reuters, Bloomberg, the FT, MarketWatch, BBC, CoinDesk, HousingWire and more. The Telegram channels and BBC World are checked about every 30 seconds. Reports on the same story are grouped into one; when 3 or more separate sources report the same developing event within 3 hours it becomes a major headline at the top, with its newest updates. War monitors post first reports, not confirmed news: a story only they carry is marked Unconfirmed. Top stories are ranked by importance: how many outlets cover it (wire services count most) and whether it moves markets (central banks, data releases, the assets in this app, big moves). Bold rows are major stories; minor single-source items are tucked away at the bottom. Tap a story’s sources to see who reported what, and when. Tap one to open it.';
  loadNewsArchive();
  const pool=newsPool(),items=pool.filter(p=>inCat(p,newsCat)),label=NCATS.find(c=>c[0]===newsCat)?.[1]||'All';
  if(!NEWS.items.length){box.innerHTML=`<div class="empty">${NEWS.err?'News can’t load in this viewer.':'Loading news…'}</div>`;return;}
  if(!items.length){box.innerHTML=`<div class="empty">No ${esc(label.toLowerCase())} news in the latest posts.</div>`;return;}
  const day=Date.now()-24*3600e3;
  // major headlines come from the last 3 hours on their own (over 48 hours, common names like Trump chain unrelated
  // stories together); their reports then leave the pool, so nothing shows twice
  const majors=findMajors(items).slice(0,4),mids=new Set(majors.flatMap(t=>t.all.map(p=>p.id||p.link)));
  const threads=buildThreads(items.filter(p=>!mids.has(p.id||p.link))),now=Date.now();
  // top stories: the most important of the last day (coverage + market relevance), fading over about 8 hours
  threads.forEach(t=>{t.major=false;t.imp=importance(t);});
  const score=t=>t.imp-(now-t.t1)/3600e3*.3;
  // major headlines (developing, 3+ sources) first, then the top stories
  majors.forEach(t=>t.imp=importance(t));
  const top=threads.filter(t=>!t.major&&now-t.t1<24*3600e3&&t.imp>=6&&(t.srcs.size>=2||t.imp>=9)).sort((a,b)=>score(b)-score(a)).slice(0,majors.length?6:8),ts=new Set([...top,...majors]);
  // the timeline keeps everything else in time order, minus minor items unless asked for
  const all=threads.filter(t=>!ts.has(t)).sort((a,b)=>Date.parse(b.head.time)-Date.parse(a.head.time)),minor=all.filter(t=>t.imp<2.2);
  const rest=newsMinor?all:all.filter(t=>t.imp>=2.2),shown=rest.slice(0,newsShown),more=rest.length-shown.length;
  const bucket=t=>{const a=now-Date.parse(t.head.time),d=new Date(t.head.time),td=new Date();return a<3600e3?'Last hour':d.toDateString()===td.toDateString()?'Earlier today':d.toDateString()===new Date(now-864e5).toDateString()?'Yesterday':d.toLocaleDateString('en-GB',{weekday:'long'});};
  loadAI();const A=AIX.d;
  let html=majors.length?`<div class="day maj">Major headlines · developing</div><div class="scs">${majors.map(storyCard).join('')}</div>`:'';
  html+=newsCat==='all'&&aiOk()&&A.brief?`<div class="card aibrief"><div class="aih"><span class="aib">✨ AI brief</span><small>written ${aiAgo()} from the app’s data</small></div><p class="aihl">${esc(A.brief.headline||'')}</p><details class="aimore" data-aid="brief"${AIOPEN.has('brief')?' open':''}><summary>What’s moving and what’s next<span class="aich">▾</span></summary><ul>${(A.brief.bullets||[]).map(b=>`<li>${esc(b)}</li>`).join('')}</ul>${(A.brief.watch||[]).length?`<div class="aiw"><b>Coming up</b><ul>${A.brief.watch.map(b=>`<li>${esc(b)}</li>`).join('')}</ul></div>`:''}<small class="aifoot">Summarised by Google Gemini from the prices, data and headlines in WatchDawg. It can get things wrong; the figures in the app come first.</small></details></div>`:'';
  html+=top.length?`<div class="day">Top stories${newsCat==='all'?'':' · '+esc(label)}</div><div class="scs">${top.map(storyCard).join('')}</div>`:'';
  let cur='';shown.forEach(t=>{const b=bucket(t);if(b!==cur){html+=(cur?'</div>':'')+`<div class="day">${b}</div><div class="nlist">`;cur=b;}html+=newsRow(t);});
  if(cur)html+='</div>';
  if(more>0)html+=`<button class="linkbtn earlier" id="newsMore">Show more (${more} left)</button>`;
  if(minor.length&&!more)html+=`<button class="linkbtn earlier" id="newsMinor">${newsMinor?'Hide':'Show'} ${minor.length} minor stor${minor.length===1?'y':'ies'} (single-source filings, tips and listicles)</button>`;
  box.innerHTML=html;
  box.querySelectorAll('.scf').forEach(b=>b.onclick=()=>{const l=b.nextElementSibling,o=l.hidden;l.hidden=!o;b.setAttribute('aria-expanded',o);buzz();});
  const nm=$('newsMore');if(nm)nm.onclick=()=>{newsShown+=40;buzz();renderNewsTab();};
  const mn=$('newsMinor');if(mn)mn.onclick=()=>{newsMinor=!newsMinor;buzz();renderNewsTab();};
 }
}
$('newsSeg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.dataset.n===newsMode)return;newsMode=b.dataset.n;clearNewsDot();[...$('newsSeg').children].forEach(x=>x.classList.toggle('on',x===b));buzz();renderNewsTab();window.scrollTo({top:0,behavior:'smooth'});});
$('newsRefresh').addEventListener('click',async e=>{const b=e.currentTarget;b.classList.remove('spin');void b.offsetWidth;b.classList.add('spin');buzz();await Promise.all([loadNews(true),loadCal(true)]);toast('News refreshed');});
/* match breaking posts to an asset: direct words first, then broader market words */
const ALIAS={'S&P 500':['S&P','SPX','SPY','S&P 500','Wall Street','stocks','equities','Dow'],'Nasdaq 100':['Nasdaq','NDX','QQQ','tech stocks'],
 Gold:['gold','XAU','bullion','precious metals'],Silver:['silver','XAG','precious metals'],Palladium:['palladium','PGM'],Platinum:['platinum','PGM'],Copper:['copper'],Bitcoin:['bitcoin','BTC'],Ethereum:['ethereum','ether','ETH'],
 Tesla:['Tesla','TSLA','Cybertruck','robotaxi'],Apple:['Apple','AAPL','iPhone'],Google:['Google','Alphabet','GOOGL','GOOG','Gemini','Waymo'],TSMC:['TSMC','TSM','Taiwan Semiconductor','chipmaker','chipmakers']};
const BROAD={crypto:['crypto','digital assets'],metal:['metals','commodities','dollar','DXY'],stock:['Fed','yields','tariff','Treasury','markets']};
const wordRx=ws=>new RegExp('(^|[^a-z0-9])\\$?('+ws.filter(w=>w&&w.length>1).map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')(?![a-z0-9])','i');
let ASSETNEWS={};
const assetKey=it=>it.kind+':'+(it.id||it.sym);
function assetTerms(it){
 const name=it.kind==='crypto'?it.n:it.kind==='stock'?it.name:it.n;
 const extra={Bitcoin:['BTC'],Ethereum:['ETH'],Solana:['SOL'],Gold:['XAU'],Silver:['XAG'],Palladium:['palladium price'],'S&P 500':['Wall Street'],'Nasdaq 100':['Nasdaq']}[name]||[];
 const tk=it.kind==='crypto'?it.s:it.kind==='stock'?it.tk:'';
 return [...new Set([name,...extra,tk&&tk!==name?'$'+tk.replace(/^\$/,''):''].filter(Boolean))].slice(0,4);
}
/* Google News query tuned to market stories (avoids "Silver Springs", sports teams, etc.) */
function gQuery(it){
 const q=x=>'"'+x+'"';
 if(it.kind==='metal')return [q(it.n+' price'),q(it.n+' prices'),q(it.n+' futures'),q('spot '+it.n.toLowerCase())].join(' OR ');
 if(it.kind==='crypto')return [q(it.n+' price'),q(it.n+' crypto'),q(it.s+' price')].join(' OR ');
 if(it.name==='S&P 500')return [q('S&P 500'),q('stock market'),q('Wall Street')].join(' OR ');
 if(it.name==='Nasdaq 100')return [q('Nasdaq'),q('tech stocks')].join(' OR ');
 return [q(it.name+' stock'),q(it.name+' shares'),q(it.tk+' stock')].join(' OR ');
}
const isPost=p=>p.src!=='news';
function pickReason(list){const day=Date.now()-24*3600e3;return list.find(p=>isPost(p)&&new Date(p.time)>day)||list[0]||null;}
async function loadAssetNews(it,force){
 const k=assetKey(it),c=ASSETNEWS[k];
 if(c&&(c.busy||(!force&&Date.now()-c.at<8*60e3)))return c.items;
 ASSETNEWS[k]={...(c||{items:[]}),busy:true,at:c?c.at:0};
 try{const j=await fetch('/.netlify/functions/asset-news?hours=48&q='+encodeURIComponent(assetTerms(it).join(','))+'&g='+encodeURIComponent(gQuery(it))).then(r=>r.json());
  ASSETNEWS[k]={items:Array.isArray(j.items)?j.items:[],at:Date.now(),busy:false};}
 catch(e){ASSETNEWS[k]={items:(c&&c.items)||[],at:Date.now(),busy:false,err:true};}
 return ASSETNEWS[k].items;
}
function whyFor(it,hours=24){
 const name=it.kind==='crypto'?it.n:it.kind==='stock'?it.name:it.n;
 const direct=[...new Set([...(it.kind==='crypto'?[it.s,it.n]:it.kind==='stock'?[it.tk,it.name]:[it.n]),...(ALIAS[name]||[])])];
 const since=Date.now()-hours*3600e3,recent=NEWS.items.filter(p=>new Date(p.time)>since);
 const extra=(ASSETNEWS[assetKey(it)]?.items||[]).filter(p=>new Date(p.time)>since);
 const seen=new Set(),d=[...recent.filter(p=>wordRx(direct).test(p.text)),...extra]
  .sort((a,b)=>new Date(b.time)-new Date(a.time)).filter(p=>{const k=p.text.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,60);if(seen.has(k))return false;seen.add(k);return true;});
 return {direct:d,broad:d.length?[]:recent.filter(p=>wordRx(BROAD[it.kind]||[]).test(p.text))};
}
function renderSymbolNews(it,fetched){
 const w=whyFor(it,48),items=[...w.direct.filter(isPost).slice(0,6),...w.direct.filter(p=>!isPost(p))].slice(0,10);
 const pc=it.kind==='crypto'?cryptoData[it.id]?.pct:pctFor(it);
 $('chNewsH').textContent=items.length&&pc!=null&&Math.abs(pc)>=1.5?'Why it’s moving':'Latest news';
 const box=$('chNews');
 if(items.length)box.innerHTML=`<div class="posts">${items.map(p=>postCard(p,false)).join('')}</div><p class="hint" style="margin-top:8px">From the last 48 hours: Watcher Guru and FinancialJuice posts, plus news headlines.</p>`;
 else box.innerHTML=`<div class="empty">${fetched?'No news about '+esc(it.n||it.name)+' in the last 48 hours.':'Finding the latest news…'}</div>`;
 if(!fetched)loadAssetNews(it).then(()=>{if(chItem&&assetKey(chItem)===assetKey(it))renderSymbolNews(it,true);});
}

window.addEventListener('wd-ai',()=>{if(activeTab==='news')renderNewsTab();});

/* in the first 10 minutes after a big US release that hasn't shown up yet, ask every 15 seconds (called every 5 seconds) */
function fastActuals(){if(!CAL.events?.length)return;const now=Date.now();
 if(CAL.events.some(e=>e.country==='USD'&&ACT_MAP.some(([rx])=>rx.test(e.title))&&now-new Date(e.date)>0&&now-new Date(e.date)<10*60e3&&!actualsFor(e).length))loadActuals();}
