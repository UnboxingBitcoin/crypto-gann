/* ---------- Chart tab: TradingView-style BTC chart ----------
   Engine: TradingView Lightweight Charts (Apache 2.0, vendor/), loaded the first
   time the tab opens. Prices: Binance BTCUSDT spot candles (no key), Coinbase
   BTC-USD as backup. Drawing tools can be added later as series primitives on
   CH.main (see attachPrimitive in the Lightweight Charts docs). */
(()=>{
const LIB="vendor/lightweight-charts.standalone.production.js";
const BN_REST=["https://data-api.binance.vision","https://api.binance.com"];
const BN_WS=["wss://data-stream.binance.vision/ws/","wss://stream.binance.com:9443/ws/"];
const CB="https://api.exchange.coinbase.com/products/BTC-USD/candles";
const UP="#26a69a",DN="#ef5350",BLUE="#2962ff";
const TFS=[
  {k:"1m",l:"1m",sec:60,cb:60},{k:"5m",l:"5m",sec:300,cb:300},{k:"15m",l:"15m",sec:900,cb:900},
  {k:"1h",l:"1H",sec:3600,cb:3600},{k:"4h",l:"4H",sec:14400,cb:3600,agg:"4h"},
  {k:"1d",l:"1D",sec:86400,cb:86400},{k:"1w",l:"1W",sec:604800,cb:86400,agg:"w"},{k:"1M",l:"1M",sec:2592000,cb:86400,agg:"M"}];
const TYPES=[["candles","Candles"],["hollow","Hollow candles"],["bars","Bars"],["ha","Heikin Ashi"],["line","Line"],["area","Area"]];
const INDS=[["vol","Volume",null],["e20","EMA 20","#ff9800"],["e50","EMA 50","#2962ff"],["s200","SMA 200","#e040fb"]];
const MAX_BARS=20000;

const S={tf:"1d",type:"candles",ind:{vol:true,e20:false,e50:false,s200:false},log:false};
try{Object.assign(S,JSON.parse(localStorage.getItem("cg-chart")||"{}"))}catch(e){}
const save=()=>{try{localStorage.setItem("cg-chart",JSON.stringify(S))}catch(e){}};

const CH={chart:null,main:null,vol:null,ind:{},bars:[],src:"",ws:null,poll:null,loading:false,done:false,gen:0,day:null};
window.CH=CH;
const q=s=>document.querySelector(s);
const tf=()=>TFS.find(t=>t.k===S.tf)||TFS[5];
const tzOff=()=>-new Date().getTimezoneOffset()*60;
// Intraday bars are shown in local time (like TradingView); daily and longer stay on UTC dates.
const toT=(ms,t)=>Math.floor(ms/1000)+(t.sec<86400?tzOff():0);
const fp=v=>v==null||isNaN(v)?"–":v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const fv=v=>v>=1e6?(v/1e6).toFixed(2)+"M":v>=1e3?(v/1e3).toFixed(2)+"K":v.toFixed(2);

/* ---------- data ---------- */
async function getJSON(u){const r=await fetch(u,{cache:"no-store"});if(!r.ok)throw new Error(r.status);return r.json()}
const bnRow=(r,t)=>({ot:r[0],time:toT(r[0],t),open:+r[1],high:+r[2],low:+r[3],close:+r[4],volume:+r[5]});
async function bnKlines(t,qs){
  let err;for(const h of BN_REST){try{const j=await getJSON(`${h}/api/v3/klines?symbol=BTCUSDT&interval=${t.k}&${qs}`);CH.host=h;return j.map(r=>bnRow(r,t))}catch(e){err=e}}
  throw err}
function aggregate(rows,t){
  if(!t.agg)return rows;const out=[],key=b=>{const d=new Date(b.ot);
    if(t.agg==="4h")return Math.floor(b.ot/144e5);
    if(t.agg==="M")return d.getUTCFullYear()*12+d.getUTCMonth();
    return Math.floor((b.ot/864e5+3)/7)};// weeks start Monday, like Binance
  for(const b of rows){const k=key(b),l=out[out.length-1];
    if(l&&l._k===k){l.high=Math.max(l.high,b.high);l.low=Math.min(l.low,b.low);l.close=b.close;l.volume+=b.volume}
    else out.push({...b,_k:k})}
  return out.map(b=>{const d=new Date(b.ot);let ot=b.ot;
    if(t.agg==="4h")ot=b._k*144e5;else if(t.agg==="M")ot=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);else ot=(b._k*7-3)*864e5;
    return{ot,time:toT(ot,t),open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume}})}
async function cbKlines(t){
  const j=await getJSON(`${CB}?granularity=${t.cb}`);
  const rows=j.map(r=>({ot:r[0]*1000,time:toT(r[0]*1000,t),open:r[3],high:r[2],low:r[1],close:r[4],volume:r[5]})).sort((a,b)=>a.ot-b.ot);
  return aggregate(rows,t)}
async function loadBars(){
  const t=tf();try{const b=await bnKlines(t,"limit=1000");CH.src="Binance";return b}
  catch(e){const b=await cbKlines(t);CH.src="Coinbase";return b}}
async function loadOlder(){
  if(CH.loading||CH.done||CH.src!=="Binance"||!CH.bars.length||CH.bars.length>=MAX_BARS)return;
  CH.loading=true;const g=CH.gen,t=tf();
  try{const b=await bnKlines(t,"limit=1000&endTime="+(CH.bars[0].ot-1));
    if(g!==CH.gen)return;if(!b.length){CH.done=true;return}
    CH.bars=b.concat(CH.bars);drawAll()}catch(e){}finally{CH.loading=false}}

/* ---------- indicators ---------- */
function ema(c,n){const o=new Array(c.length).fill(null),k=2/(n+1);let p=null,s=0;
  for(let i=0;i<c.length;i++){if(i<n-1){s+=c[i];continue}if(i===n-1){s+=c[i];p=s/n}else p=c[i]*k+p*(1-k);o[i]=p}return o}
function sma(c,n){const o=new Array(c.length).fill(null);let s=0;for(let i=0;i<c.length;i++){s+=c[i];if(i>=n)s-=c[i-n];if(i>=n-1)o[i]=s/n}return o}
const calc={e20:c=>ema(c,20),e50:c=>ema(c,50),s200:c=>sma(c,200)};
function heikin(b){const o=[];b.forEach((x,i)=>{const c=(x.open+x.high+x.low+x.close)/4,p=o[i-1],op=p?(p.open+p.close)/2:(x.open+x.close)/2;
  o.push({time:x.time,open:op,high:Math.max(x.high,op,c),low:Math.min(x.low,op,c),close:c})});return o}

/* ---------- chart ---------- */
function colors(){const cs=getComputedStyle(document.documentElement),v=k=>cs.getPropertyValue(k).trim();
  const dark=cs.colorScheme==="dark"||["night","noir"].includes(document.documentElement.getAttribute("data-theme"));
  return{bg:v("--card")||"#fff",text:v("--muted")||"#555",ink:v("--ink")||"#111",grid:dark?"rgba(255,255,255,.07)":"rgba(0,0,0,.06)",
    border:dark?"rgba(255,255,255,.18)":"rgba(0,0,0,.15)",cross:dark?"rgba(255,255,255,.45)":"rgba(0,0,0,.4)",label:dark?"#363a45":"#131722"}}
function chartTheme(){if(!CH.chart)return;const c=colors();
  CH.chart.applyOptions({layout:{background:{type:"solid",color:c.bg},textColor:c.text},
    grid:{vertLines:{color:c.grid},horzLines:{color:c.grid}},
    rightPriceScale:{borderColor:c.border},timeScale:{borderColor:c.border},
    crosshair:{vertLine:{color:c.cross,labelBackgroundColor:c.label},horzLine:{color:c.cross,labelBackgroundColor:c.label}}})}
window.chartTheme=chartTheme;
function mainSeries(){
  const L=LightweightCharts,pf={type:"price",precision:2,minMove:.01};
  if(CH.main){CH.chart.removeSeries(CH.main);CH.main=null}
  const t=S.type;let s;
  if(t==="line")s=CH.chart.addSeries(L.LineSeries,{color:BLUE,lineWidth:2,priceFormat:pf});
  else if(t==="area")s=CH.chart.addSeries(L.AreaSeries,{lineColor:BLUE,topColor:"rgba(41,98,255,.28)",bottomColor:"rgba(41,98,255,.02)",lineWidth:2,priceFormat:pf});
  else if(t==="bars")s=CH.chart.addSeries(L.BarSeries,{upColor:UP,downColor:DN,thinBars:false,priceFormat:pf});
  else if(t==="hollow")s=CH.chart.addSeries(L.CandlestickSeries,{upColor:"rgba(0,0,0,0)",downColor:DN,borderUpColor:UP,borderDownColor:DN,wickUpColor:UP,wickDownColor:DN,priceFormat:pf});
  else s=CH.chart.addSeries(L.CandlestickSeries,{upColor:UP,downColor:DN,borderVisible:false,wickUpColor:UP,wickDownColor:DN,priceFormat:pf});
  CH.main=s}
function mainData(){const b=CH.bars;
  if(S.type==="line"||S.type==="area")return b.map(x=>({time:x.time,value:x.close}));
  if(S.type==="ha")return heikin(b);
  return b.map(x=>({time:x.time,open:x.open,high:x.high,low:x.low,close:x.close}))}
function volData(b){return b.map(x=>({time:x.time,value:x.volume,color:x.close>=x.open?"rgba(38,166,154,.45)":"rgba(239,83,80,.45)"}))}
function syncIndicators(){
  const L=LightweightCharts;
  if(S.ind.vol&&!CH.vol){CH.vol=CH.chart.addSeries(L.HistogramSeries,{priceScaleId:"vol",priceFormat:{type:"volume"},lastValueVisible:false,priceLineVisible:false});
    CH.chart.priceScale("vol").applyOptions({scaleMargins:{top:.82,bottom:0}})}
  if(!S.ind.vol&&CH.vol){CH.chart.removeSeries(CH.vol);CH.vol=null}
  for(const [k,,col] of INDS){if(k==="vol")continue;
    if(S.ind[k]&&!CH.ind[k])CH.ind[k]=CH.chart.addSeries(L.LineSeries,{color:col,lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
    if(!S.ind[k]&&CH.ind[k]){CH.chart.removeSeries(CH.ind[k]);delete CH.ind[k]}}}
function indData(k){const c=CH.bars.map(x=>x.close),v=calc[k](c);return CH.bars.map((x,i)=>v[i]==null?{time:x.time}:{time:x.time,value:v[i]})}
function drawAll(){if(!CH.chart)return;
  CH.byTime=new Map(CH.bars.map((b,i)=>[b.time,i]));
  CH.main.setData(mainData());syncIndicators();
  if(CH.vol)CH.vol.setData(volData(CH.bars));
  for(const k in CH.ind)CH.ind[k].setData(indData(k));
  legend()}
function pushLive(b){// b: one bar from the live feed
  const a=CH.bars,l=a[a.length-1];if(!l||b.time<l.time)return;
  const isNew=b.time>l.time;if(isNew){a.push(b);CH.byTime.set(b.time,a.length-1)}else a[a.length-1]=b;
  if(S.type==="line"||S.type==="area")CH.main.update({time:b.time,value:b.close});
  else if(S.type==="ha"){const p=a.length>1?heikin(a.slice(-60)):[];CH.main.update(p[p.length-1])}
  else CH.main.update({time:b.time,open:b.open,high:b.high,low:b.low,close:b.close});
  if(CH.vol)CH.vol.update(volData([b])[0]);
  for(const k in CH.ind){const n=k==="s200"?200:k==="e50"?50:20,c=a.slice(-Math.max(n*5,400)).map(x=>x.close),v=calc[k](c),x=v[v.length-1];if(x!=null)CH.ind[k].update({time:b.time,value:x})}
  if(!CH.hover)legend();header()}

/* ---------- live feed ---------- */
function stopLive(){if(CH.ws){CH.ws.onclose=null;try{CH.ws.close()}catch(e){}CH.ws=null}clearInterval(CH.poll);CH.poll=null;clearTimeout(CH.wsRetry)}
function startLive(i=0){
  stopLive();const t=tf(),g=CH.gen;
  if(CH.src!=="Binance")return startPoll();
  if(i>=BN_WS.length)return startPoll();
  let opened=false;const ws=new WebSocket(BN_WS[i]+"btcusdt@kline_"+t.k);CH.ws=ws;
  ws.onopen=()=>{opened=true};
  ws.onmessage=e=>{if(g!==CH.gen)return;try{const k=JSON.parse(e.data).k;if(!k)return;
    pushLive({ot:k.t,time:toT(k.t,t),open:+k.o,high:+k.h,low:+k.l,close:+k.c,volume:+k.v});setLive(true)}catch(x){}};
  ws.onerror=()=>{};
  ws.onclose=()=>{if(g!==CH.gen||CH.ws!==ws)return;CH.ws=null;
    if(!opened)startLive(i+1);else CH.wsRetry=setTimeout(()=>{if(CH.on)startLive(0)},3000)}}
function startPoll(){clearInterval(CH.poll);const g=CH.gen;
  const run=async()=>{if(g!==CH.gen||document.hidden)return;const t=tf();
    try{let b;if(CH.src==="Binance")b=await bnKlines(t,"limit=2");else{b=await cbKlines(t);b=b.slice(-2)}
      if(g!==CH.gen)return;b.forEach(pushLive);setLive(true)}catch(e){setLive(false)}};
  CH.poll=setInterval(run,CH.src==="Binance"?5000:15000)}
function setLive(ok){const d=q("#cg-live");if(d)d.classList.toggle("on",!!ok)}
async function day(){// 24h change for the header
  for(const h of BN_REST){try{const j=await getJSON(`${h}/api/v3/ticker/24hr?symbol=BTCUSDT`);CH.day={chg:+j.priceChangePercent/100,hi:+j.highPrice,lo:+j.lowPrice};header();return}catch(e){}}}

/* ---------- legend & header ---------- */
function legend(p){
  const el=q("#cg-legend");if(!el||!CH.bars.length)return;
  let i=CH.bars.length-1;if(p&&p.time!=null&&CH.byTime.has(p.time))i=CH.byTime.get(p.time);
  const b=CH.bars[i],pr=CH.bars[i-1],ch=pr?b.close/pr.close-1:b.close/b.open-1,cls=b.close>=b.open?"u":"d";
  let h=`<div class="lg1"><b>BTCUSDT</b> · ${tf().l} · ${CH.src||""}</div><div class="lg2 ${cls}"><span>O<i>${fp(b.open)}</i></span><span>H<i>${fp(b.high)}</i></span><span>L<i>${fp(b.low)}</i></span><span>C<i>${fp(b.close)}</i></span><span><i>${ch>=0?"+":""}${(ch*100).toFixed(2)}%</i></span></div>`;
  if(CH.vol)h+=`<div class="lg3">Vol <i class="${cls}">${fv(b.volume)}</i> BTC</div>`;
  const iv=[];for(const [k,n,col] of INDS){if(!CH.ind[k])continue;const v=calc[k](CH.bars.slice(Math.max(0,i-(k==="s200"?199:600)),i+1).map(x=>x.close));const x=v[v.length-1];iv.push(`<span style="color:${col}">${n} ${x!=null?fp(x):"–"}</span>`)}
  if(iv.length)h+=`<div class="lg3">${iv.join(" ")}</div>`;
  el.innerHTML=h}
function header(){const el=q("#cg-px");if(!el||!CH.bars.length)return;const b=CH.bars[CH.bars.length-1];
  const c=CH.day?.chg;el.innerHTML=`<span class="p">${fp(b.close)}</span>${c!=null?`<span class="c ${c>=0?"u":"d"}">${c>=0?"+":""}${(c*100).toFixed(2)}% 24h</span>`:""}`;
  document.title=CH.on?`${fp(b.close)} BTCUSDT · Crypto Gann`:"Crypto Gann"}

/* ---------- toolbar ---------- */
function toolbar(){
  q("#cg-tf").innerHTML=TFS.map(t=>`<button data-k="${t.k}" class="${t.k===S.tf?"on":""}">${t.l}</button>`).join("");
  q("#cg-tf").querySelectorAll("button").forEach(b=>b.onclick=()=>{if(S.tf===b.dataset.k)return;S.tf=b.dataset.k;save();toolbar();reload()});
  const ty=q("#cg-type");ty.innerHTML=TYPES.map(([k,n])=>`<option value="${k}" ${k===S.type?"selected":""}>${n}</option>`).join("");
  ty.onchange=()=>{S.type=ty.value;save();mainSeries();drawAll()};
  q("#cg-ind").innerHTML=INDS.map(([k,n,col])=>`<button data-k="${k}" class="${S.ind[k]?"on":""}">${col?`<i style="background:${col}"></i>`:""}${n}</button>`).join("");
  q("#cg-ind").querySelectorAll("button").forEach(b=>b.onclick=()=>{S.ind[b.dataset.k]=!S.ind[b.dataset.k];save();toolbar();syncIndicators();drawAll()});
  const lg=q("#cg-log");lg.classList.toggle("on",!!S.log);lg.onclick=()=>{S.log=!S.log;save();lg.classList.toggle("on",S.log);
    CH.chart.priceScale("right").applyOptions({mode:S.log?LightweightCharts.PriceScaleMode.Logarithmic:LightweightCharts.PriceScaleMode.Normal})}}

/* ---------- full screen ---------- */
function setFull(on,fromPop){const card=q("#cg-card");if(!card)return;const was=card.classList.contains("full");if(was===on)return;
  card.classList.toggle("full",on);document.body.classList.toggle("chart-full",on);
  q("#cg-full").innerHTML=on?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  q("#cg-full").setAttribute("aria-label",on?"Exit full screen":"Full screen");
  if(CH.chart)CH.chart.applyOptions({handleScroll:{vertTouchDrag:on}});
  if(on)history.pushState({cgFull:1},"");else if(!fromPop&&history.state&&history.state.cgFull)history.back()}
window.addEventListener("popstate",()=>setFull(false,true));
document.addEventListener("keydown",e=>{if(e.key==="Escape")setFull(false)});

/* ---------- lifecycle ---------- */
function loadLib(){if(window.LightweightCharts)return Promise.resolve();
  return CH.libP||(CH.libP=new Promise((ok,no)=>{const s=document.createElement("script");s.src=LIB;s.onload=ok;s.onerror=()=>{CH.libP=null;no(new Error("lib"))};document.head.appendChild(s)}))}
function create(){
  const L=LightweightCharts,el=q("#cg-chart");
  CH.chart=L.createChart(el,{autoSize:true,
    layout:{fontFamily:"-apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,Ubuntu,sans-serif",fontSize:12,attributionLogo:true},
    crosshair:{mode:L.CrosshairMode.Normal},
    localization:{priceFormatter:v=>v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})},
    rightPriceScale:{scaleMargins:{top:.12,bottom:.2},mode:S.log?L.PriceScaleMode.Logarithmic:L.PriceScaleMode.Normal},
    timeScale:{timeVisible:true,secondsVisible:false,rightOffset:6,barSpacing:7},
    handleScroll:{vertTouchDrag:false},kineticScroll:{touch:true,mouse:false}});
  chartTheme();mainSeries();
  CH.chart.subscribeCrosshairMove(p=>{CH.hover=!!(p&&p.time);legend(p)});
  CH.chart.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(!r)return;
    q("#cg-latest").classList.toggle("on",r.to<CH.bars.length-3);
    if(r.from<60)loadOlder()});
  q("#cg-latest").onclick=()=>CH.chart.timeScale().scrollToRealTime();
  q("#cg-full").onclick=()=>setFull(!q("#cg-card").classList.contains("full"));
  toolbar()}
function status(t){const s=q("#cg-status");if(!s)return;s.textContent=t||"";s.style.display=t?"flex":"none"}
async function reload(){
  const g=++CH.gen;stopLive();CH.done=false;CH.loading=false;status("Loading BTC candles…");
  CH.chart.applyOptions({timeScale:{timeVisible:tf().sec<86400}});
  try{const b=await loadBars();if(g!==CH.gen)return;CH.bars=b;status("");drawAll();
    CH.chart.timeScale().scrollToRealTime();header();startLive();day()}
  catch(e){if(g!==CH.gen)return;status("Prices didn't load. Tap refresh to try again.")}}
async function open(){
  CH.on=true;document.body.classList.add("wide");
  if(!CH.chart){status("Loading chart…");try{await loadLib()}catch(e){status("The chart didn't load. Tap refresh to try again.");return}
    if(!CH.chart){create();reload()}return}
  if(CH.bars.length)catchUp();else reload()}
async function catchUp(){// back on the tab: fill in bars missed while away, keep the view
  const t=tf(),l=CH.bars[CH.bars.length-1];
  if(!l||Date.now()-l.ot<2*t.sec*1000){startLive();day();header();return}
  if(CH.src!=="Binance")return reload();
  const g=CH.gen;try{const b=await bnKlines(t,"limit=1000");if(g!==CH.gen)return;
    const f=b[0].time;CH.bars=CH.bars.filter(x=>x.time<f).concat(b);drawAll();header()}catch(e){}
  if(g===CH.gen){startLive();day()}}
function close(){CH.on=false;document.body.classList.remove("wide");setFull(false);stopLive();document.title="Crypto Gann"}
window.chartView=v=>v==="chart"?open():CH.on&&close();
window.chartRefresh=()=>{if(!CH.on)return;if(!CH.chart)open();else reload()};
document.addEventListener("visibilitychange",()=>{if(!CH.on||!CH.chart)return;if(document.hidden)stopLive();else catchUp()});
})();
