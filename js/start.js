/* ---------- start ---------- */
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{buildTape();buildStocks();buildMetals();if(chItem){drawChart();}});
clock();buildCrypto();buildStocks();buildMetals();buildTape();
loadCrypto();loadFng();loadQuotes();
setInterval(loadCrypto,30000);
setInterval(()=>{loadQuotes();loadFng();},60000);
setInterval(loadMetalsLive,30000);loadMetalsLive();
setInterval(loadYahoo,120000);loadYahoo();
setInterval(()=>loadExtended(),60000);loadExtended();
loadNews();setInterval(()=>loadNews(),120000);setInterval(()=>{if(activeTab==='news'){loadCal();renderNewsTab();}},30000);
setInterval(()=>{if(activeTab==='park')renderParkStatus();},15000);
setInterval(()=>{if(activeTab==='health'){loadHealth();loadHealthNews();}},5*60e3);
setInterval(()=>{if(activeTab!=='health')loadHealth();},30*60e3);setTimeout(()=>{updateHealthDot();loadHealth();},4000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')loadHealth();});
$('parkRefresh').addEventListener('click',async e=>{const b=e.currentTarget;b.classList.remove('spin');void b.offsetWidth;b.classList.add('spin');buzz();await Promise.all([loadCrypto(),loadMetalsLive(),loadQuotes(true),loadYahoo(),loadExtended(true)]);syncPark();toast('Prices refreshed');});
setInterval(()=>{clock();fresh();},1000);
loadStatus();setInterval(loadStatus,5*60e3);

document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadCrypto();loadQuotes();loadFng();loadMetalsLive();loadYahoo();loadExtended();}});
setInterval(tickRates,1000);setInterval(()=>{if(activeTab==='rates')loadRatesLive();},120e3);setTimeout(()=>loadRates(),6000);setInterval(()=>loadRates(),30*60e3);
setInterval(()=>{if(activeTab==='markets')renderTape();},10e3);
// scheduled figures: check for newly released numbers every minute wherever you are in the app
const relTick=async()=>{if(!CAL.at||Date.now()-CAL.at>15*60e3){if(!CAL.busy){CAL.busy=true;try{const j=await fetch('/.netlify/functions/calendar').then(r=>r.json());if(Array.isArray(j.events)){CAL.events=j.events;CAL.at=Date.now();}}catch(e){}CAL.busy=false;}}loadActuals();};
setTimeout(relTick,8000);setInterval(relTick,60e3);
setInterval(()=>ratesDueCheck(),60e3);
