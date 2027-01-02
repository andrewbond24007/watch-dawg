/* checks run only while the app is on screen (a phone or a desktop tab left open in the background would otherwise keep
   calling the Vercel functions all day, which is what used up the free plan in Dec 2026); coming back catches up at once */
const every=(fn,ms)=>setInterval(()=>{if(!document.hidden)fn();},ms);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;try{loadNews();loadLive();loadQuotes();loadYahoo();loadExtended();loadStatus();loadCrypto();}catch(e){}});
/* ---------- start ---------- */
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{buildTape();buildStocks();buildMetals();if(chItem){drawChart();}});
clock();buildCrypto();buildStocks();buildMetals();buildTape();
loadCrypto();loadFng();loadQuotes();
every(loadCrypto,30000);
every(()=>{loadQuotes();loadFng();},60000);
every(loadMetalsLive,30000);loadMetalsLive();
every(loadYahoo,120000);loadYahoo();
every(()=>loadExtended(),60000);loadExtended();
loadNews();every(()=>loadNews(),120000);loadLive();every(()=>loadLive(),30000);every(()=>{if(activeTab==='news'){loadCal();renderNewsTab();}},30000);
every(()=>{if(activeTab==='health'){loadHealth();loadHealthNews();}},5*60e3);
// DawgSniper: refreshes itself every 15s only while its tab is open and the page is visible (js/dawgsniper.js)
setInterval(()=>{if(activeTab==='sniper')dsStamp();},5e3);document.addEventListener('visibilitychange',dsVisibility);
every(()=>{if(activeTab!=='health')loadHealth();},30*60e3);setTimeout(()=>{updateHealthDot();loadHealth();},4000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')loadHealth();});
setInterval(()=>{clock();fresh();},1000);
loadStatus();every(loadStatus,5*60e3);

document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadCrypto();loadQuotes();loadFng();loadMetalsLive();loadYahoo();loadExtended();}});
setInterval(tickRates,1000);every(()=>{if(activeTab==="rates")loadRatesLive();},120e3);setTimeout(()=>loadRates(),6000);every(()=>loadRates(),30*60e3);
every(()=>{if(activeTab==='markets')renderTape();},10e3);
// scheduled figures: check for newly released numbers every minute wherever you are in the app
const relTick=async()=>{if(!CAL.at||Date.now()-CAL.at>15*60e3){if(!CAL.busy){CAL.busy=true;try{const j=await fetch('/.netlify/functions/calendar').then(r=>r.json());if(Array.isArray(j.events)){CAL.events=j.events;CAL.at=Date.now();}}catch(e){}CAL.busy=false;}}loadActuals();};
setTimeout(relTick,8000);every(relTick,60e3);
every(()=>ratesDueCheck(),60e3);
// rate decisions and big US releases: checked every 5 seconds while one is due (otherwise this does nothing)
every(()=>{decTick();if(typeof fastActuals==='function')fastActuals();},5e3);
