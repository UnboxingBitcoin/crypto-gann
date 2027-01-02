/* ---------- Chart tab: TradingView-style BTC chart ----------
   Engine: TradingView Lightweight Charts (Apache 2.0, vendor/), loaded the first
   time the tab opens, with indicators.js (the indicator maths). Prices: Binance
   BTCUSDT spot candles (no key), Coinbase BTC-USD as backup. */
(()=>{
// The vendored chart library has two small changes: zoom and price-column drag scaled by these numbers (1.4 = 40% faster).
self.__lwcZoom=2.1;self.__lwcScale=1.4;
// Dec 23 (speed): on very sharp phone screens (3 device pixels per point) the chart drew 9 pixels for each one; painting them was most
// of the work while panning. The chart's canvases now draw at 2 pixels per point at most (still sharp; 44% of the pixels at 3x)
self.__lwcDprF=r=>{const d=r||window.devicePixelRatio||1;return d>2.55?2.5/d:1};
const PRE=n=>{const l=document.querySelector(`link[rel=preload][href^="${n}"]`);return l&&l.getAttribute("href")};// Dec 23: the address the page preloads, so the file is downloaded once
const LIB=PRE("vendor/lightweight-charts")||"vendor/lightweight-charts.standalone.production.js?v=4",INDJS=PRE("indicators.js")||"indicators.js?v=26";
const BN_REST=["https://data-api.binance.vision","https://api.binance.com"];
const BN_WS=["wss://data-stream.binance.vision/ws/","wss://stream.binance.com:9443/ws/"];
const CB=()=>`https://api.exchange.coinbase.com/products/${base()}-USD/candles`;
const BLUE="#2962ff";
/* Dec 20: candle colour sets, one choice for the light themes and one for the dark (••• › Theme). TradingView's green and red are the
   default ("set this color as default, the screenshot one"); the deep pair from earlier today stays as a choice ("I liked it. Keep
   it that option"); dark mode has its own sets, with white candles among them ("For the dark mode ... like white"). */
const CSETS=[["tv","TradingView","#089981","#f23645"],["deep","Deep","#00875a","#d32f2f"],["classic","Classic","#26a69a","#ef5350"],["ink","Black and red","#131722","#f23645"],["blue","Blue and red","#2962ff","#f23645"]];
const DSETS=[["wy","White and yellow","#ffffff","#ffd600"],["tv","TradingView","#089981","#f23645"],["white","White and red","#e0e3eb","#f23645"],["neon","Neon","#00e676","#ff1744"],["classic","Classic","#26a69a","#ef5350"],["whiteblue","White and blue","#e0e3eb","#2962ff"]];
let UP="#089981",DN="#f23645";
function candleSet(){const dk=colors().dark,L=dk?DSETS:CSETS,k=dk?S.cuD:S.cuL;return L.find(x=>x[0]===k)||L[0]}
function candleCols(){const c=candleSet();UP=c[2];DN=c[3];const r=document.documentElement.style;r.setProperty("--cg-up",UP);r.setProperty("--cg-dn",DN)}
/* in dark mode a black line (like an RSI average set to black) turns light, and in light mode a white one turns dark, so every line
   stays visible ("in dark mode some indicators are in black color only ... it should go into white") */
function rgbOf(c){let m=/^#([0-9a-f]{3})$/i.exec(c);if(m)return[...m[1]].map(h=>parseInt(h+h,16)).concat(1);
  m=/^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);if(m){const n=parseInt(m[1],16);return[n>>16,(n>>8)&255,n&255,m[2]?parseInt(m[2],16)/255:1]}
  m=/^rgba?\(([^)]+)\)/i.exec(c);if(m){const v=m[1].split(",").map(x=>parseFloat(x));return[v[0],v[1],v[2],v[3]??1]}return null}
function cx(c){const v=typeof c==="string"&&rgbOf(c);if(!v)return c;const L=(.2126*v[0]+.7152*v[1]+.0722*v[2])/255,dk=colors().dark;
  if(dk&&L<.2)return`rgba(209,212,220,${v[3]})`;if(!dk&&L>.92)return`rgba(19,23,34,${v[3]})`;return c}
// b: Binance interval fetched; n: how many of those make one bar (built here); g: how bars group (for building and for Coinbase)
const TFS=[
  {k:"1m",l:"1m",sec:60,b:"1m",cb:60},{k:"5m",l:"5m",sec:300,b:"5m",cb:300},{k:"15m",l:"15m",sec:900,b:"15m",cb:900},
  {k:"30m",l:"30m",sec:1800,b:"30m",cb:900,g:{ms:18e5}},{k:"45m",l:"45m",sec:2700,b:"15m",n:3,cb:900,g:{ms:27e5}},
  {k:"1h",l:"1H",sec:3600,b:"1h",cb:3600},{k:"2h",l:"2H",sec:7200,b:"2h",cb:3600,g:{ms:72e5}},{k:"4h",l:"4H",sec:14400,b:"4h",cb:3600,g:{ms:144e5}},
  {k:"1d",l:"1D",sec:86400,b:"1d",cb:86400},{k:"3d",l:"3D",sec:259200,b:"3d",cb:86400,g:{ms:2592e5}},
  {k:"1w",l:"1W",sec:604800,b:"1w",cb:86400,g:{wk:1}},{k:"2w",l:"2W",sec:1209600,b:"1w",n:2,cb:86400,g:{wk:2}},
  {k:"1M",l:"1M",sec:2592000,b:"1M",cb:86400,g:{mo:1}},{k:"3M",l:"3M",sec:7776000,b:"1M",n:3,cb:86400,g:{mo:3}},
  {k:"6M",l:"6M",sec:15552000,b:"1M",n:6,cb:86400,g:{mo:6}},{k:"12M",l:"12M",sec:31536000,b:"1M",n:12,cb:86400,g:{mo:12}}];
const FAV0=["1m","5m","15m","1h","4h","1d","1w","1M"];
const TFB0=["5m","10m","15m","1h","4h","1d","1w","1M"];// the quick timeframe row (Dec 20): the user's own list, 10m is a custom interval
const TYPES=[["candles","Candles"],["hollow","Hollow candles"],["bars","Bars"],["ha","Heikin Ashi"],["line","Line"],["area","Area"]];
const MAX_BARS=20000,JUMP_MAX=75000;// scrolling back loads up to 20,000 candles; jumping to a date seen on another timeframe up to 60,000

const S={tf:"1d",type:"candles",log:false,inv:false,inds:null,gannP:null,sym:"BTCUSDT"};
const HI={st:[],i:-1,mute:0,t:0};// undo / redo history
let saved={};try{saved=JSON.parse(localStorage.getItem("cg-chart")||"{}")}catch(e){}
Object.assign(S,saved);
if(!S.cuD2){S.cuD2=1;if(S.cuD)S.cuD="wy"}
// Dec 20: Cubes lines 1 px and 50% ("need it at 1 px like light line only and at the 50% opacity by default"): saved Cubes settings move once
if(!S.gnC){S.gnC=1;S.gn50=1;const fx=g=>{if(!g)return;g.p=Object.assign(g.p||{},{lw:1,opP:55,opS:34,opT:21,opPD:70,opSD:50,opTD:30});g.c=g.c||[];g.c[0]="#1565c0";g.c[1]="#26c6da";g.c[2]="#f23645";delete g.cD};
  (S.inds||[]).filter(x=>x&&x.id==="gann").forEach(fx);if(S.gannP)fx(S.gannP)}// Dec 20: the cube colours above, once, on saved settings too ("Keep it default")
// Dec 20: Key levels lines 1 px and 50% ("make the line 1px and 50% opacity"): saved widths go back to 1 and each colour keeps its hue at 50%
if(!S.lv50){S.lv50=1;(S.inds||[]).filter(x=>x&&x.id==="lvl").forEach(g=>{delete g.w;if(Array.isArray(g.c))g.c=g.c.map(c=>{const m=/^#([0-9a-f]{6})/i.exec(String(c||""));return m?"#"+m[1]+"80":c})})}
// Dec 20: Key levels lines at 30% ("50% is still strong, make it 30%"): each saved colour keeps its hue at 30%
if(!S.lv30){S.lv30=1;(S.inds||[]).filter(x=>x&&x.id==="lvl").forEach(g=>{if(Array.isArray(g.c))g.c=g.c.map(c=>{const m=/^#([0-9a-f]{6})/i.exec(String(c||""));return m?"#"+m[1]+"4d":c})})}
// Dec 22: Key levels colours at 50% once; this period's lines draw at half of that ("today's ... 25% opacity, and the yesterday's ... 50%")
if(!S.lv50b){S.lv50b=1;(S.inds||[]).filter(x=>x&&x.id==="lvl").forEach(g=>{if(Array.isArray(g.c))g.c=g.c.map(c=>{const m=/^#([0-9a-f]{6})/i.exec(String(c||""));return m?"#"+m[1]+"80":c})})}
if(!S.gn50){S.gn50=1;const fx=g=>{if(!g)return;g.p=Object.assign(g.p||{},{lw:1,opP:50,opS:50,opT:50,op:50})};(S.inds||[]).filter(x=>x&&x.id==="gann").forEach(fx);if(S.gannP)fx(S.gannP)}// Dec 20: white and yellow candles become the dark-mode default ("make it default in dark mode")
if(!Array.isArray(S.inds)){// first visit, or settings from the first version of the tab
  const o=saved.ind||{vol:true},a=[];let u=1;
  if(o.vol)a.push({u:u++,id:"vol"});
  if(o.e20)a.push({u:u++,id:"ema",p:{n:20},c:["#ff9800"]});
  if(o.e50)a.push({u:u++,id:"ema",p:{n:50},c:["#2962ff"]});
  if(o.s200)a.push({u:u++,id:"sma",p:{n:200},c:["#e040fb"]});
  S.inds=a;delete S.ind}
/* ---------- your settings, indicators and drawings stay on this device through every site update ----------
   They live in this browser's storage (cg-chart, cg-draw…). Updates never touch them. As a safety copy they are also mirrored
   into IndexedDB, and the browser is asked to keep this site's storage for good; if the main copy ever goes missing, it comes back. */
const KEEP={db:null,t:0};
function keepDB(){return KEEP.db||(KEEP.db=new Promise((ok,no)=>{try{const r=indexedDB.open("cg-keep",1);r.onupgradeneeded=()=>r.result.createObjectStore("kv");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}}))}
function keepAll(){clearTimeout(KEEP.t);KEEP.t=setTimeout(async()=>{try{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^cg-/.test(k))o[k]=localStorage.getItem(k)}
  const db=await keepDB();db.transaction("kv","readwrite").objectStore("kv").put({at:Date.now(),o},"all")}catch(e){}
  try{if(!KEEP.asked&&navigator.storage&&navigator.storage.persist){KEEP.asked=1;navigator.storage.persist()}}catch(e){}},800)}
(function keepBack(){// main copy missing (storage cleared by the browser)? put the safety copy back, then start again once
  try{if(localStorage.getItem("cg-chart")||sessionStorage.getItem("cg-kept"))return}catch(e){return}
  keepDB().then(db=>new Promise(ok=>{const r=db.transaction("kv").objectStore("kv").get("all");r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)})).then(v=>{
    if(!v||!v.o||!v.o["cg-chart"]||localStorage.getItem("cg-chart"))return;
    for(const k in v.o)if(localStorage.getItem(k)==null)localStorage.setItem(k,v.o[k]);sessionStorage.setItem("cg-kept","1");location.reload()}).catch(()=>{})})();
const quiet=()=>{try{localStorage.setItem("cg-chart",JSON.stringify(S,(k,v)=>k[0]==="_"?undefined:v))}catch(e){}keepAll();if(window.cgSync)cgSync.touch()};// save without an undo step
const save=()=>{quiet();rec()};
try{if(localStorage.getItem("cg-chart"))keepAll()}catch(e){}

const CH={chart:null,main:null,lock:[],bars:[],src:"",ws:null,poll:null,loading:false,done:false,gen:0,day:null};
window.CH=CH;
const q=s=>document.querySelector(s);
function norm(){
if(!Array.isArray(S.inds))S.inds=[];
if(!Array.isArray(S.fav))S.fav=FAV0.slice();
if(!Array.isArray(S.cust))S.cust=[];
if(!Array.isArray(S.tfBar)){S.tfBar=TFB0.slice();if(!S.cust.includes("10m"))S.cust.push("10m")}
if(typeof S.sym!=="string"||!/^[A-Z0-9]{2,20}(\.\d{1,2})?$/.test(S.sym))S.sym="BTCUSDT";
if(!Array.isArray(S.wls)||!S.wls.length)S.wls=[{n:"Crypto",s:["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT","XRPUSDT","DOGEUSDT"]}];
S.wls=S.wls.filter(w=>w&&typeof w==="object");if(!S.wls.length)S.wls=[{n:"Crypto",s:["BTCUSDT"]}];
S.wls.forEach(w=>{if(!Array.isArray(w.s))w.s=[];w.n=String(w.n||"Watchlist")});
/* Dec 30: the gold charts go into the watchlist that holds BTC ALL (else the first) once, so they're there to find; removing them keeps them out */
if(!S.xauAdd){S.xauAdd=1;const L=S.wls.find(w=>w.s.includes("BTCHIST"))||S.wls[0];["XAUHIST","XAUUSDT","BTCXAU"].forEach(k=>{if(!L.s.includes(k))L.s.push(k)})}
if(!(S.wi>=0&&S.wi<S.wls.length))S.wi=0}
norm();
// Extra charts of the same coin: "BTCUSDT.2", "BTCUSDT.3"… use the same prices but keep their own drawings and price-column settings.
const api=k=>String(k).split(".")[0],cpy=k=>String(k).split(".")[1]||"";
const symLab=k=>{const a=SPEC[api(k)]?SPEC[api(k)].lab:api(k);return cpy(k)?a+" "+cpy(k):a},symShort=k=>SPEC[api(k)]?symLab(k):cpy(k)?api(k).replace(/(USDT|USDC|FDUSD|BUSD)$/,"")+" "+cpy(k):k;
// Full-history charts, read from daily files that the site's daily build writes to the data branch (scripts/build_history.py).
// BTCHIST: Bitcoin in US dollars every day since July 2010, with today's live Binance BTCUSDT candle on top (daily and larger timeframes;
// smaller ones use Binance as usual). IBIT: the iShares Bitcoin Trust ETF, daily bars refreshed after the US close.
const SPEC={BTCHIST:{lab:"BTC ALL",nm:"Bitcoin full history (USD)",b:"BTC",file:"h/btc.json",live:"BTCUSDT"},
  IBIT:{lab:"IBIT",nm:"iShares Bitcoin Trust ETF · daily",b:"IBIT",file:"h/ibit.json",live:null},
  /* Dec 30 ("need a gold chart ... XAU chart, XAUUSDT, and BTC XAU chart ... the history as far as I can get"): XAU ALL is gold in US dollars,
     monthly from 1833 and daily from Aug 2000 (scripts/build_history.py), with Binance's gold perpetual for the newest days and the smaller
     timeframes; XAUUSDT is that perpetual alone (Binance futures, trading since Jan 2026); BTC/XAU is Bitcoin in ounces of gold, every day
     since July 2010, today's bar from the live BTC and gold prices */
  XAUHIST:{lab:"XAU ALL",nm:"Gold full history (USD)",b:"XAU",file:"h/xau.json",live:"XAUUSDT",fut:1,kw:"gold"},
  XAUUSDT:{lab:"XAUUSDT",nm:"Gold perpetual · Binance (XAU/USDT)",b:"XAU",live:"XAUUSDT",fut:1,kw:"gold"},
  BTCXAU:{lab:"BTC/XAU",nm:"Bitcoin in ounces of gold",b:"BTC",file:"h/btcxau.json",live:null,ratio:1,kw:"gold bitcoin btc"}};
const FAPI="https://fapi.binance.com",isFut=k=>{const p=spec(k);return!!(p&&p.fut)},wsH=()=>isFut()?["wss://fstream.binance.com/ws/"]:BN_WS;
const spec=(k=S.sym)=>SPEC[api(k)]||null,lgB=k=>{const p=spec(k);return p?p.b:api(k).replace(/USDT$/,"")};
const sym=()=>{const p=spec();return p?p.live||api(S.sym):api(S.sym)},base=()=>sym().replace(/(USDT|USDC|FDUSD|BUSD)$/,"");
const NAMES={BTC:"Bitcoin",ETH:"Ethereum",SOL:"Solana",BNB:"BNB",XRP:"XRP",DOGE:"Dogecoin",ADA:"Cardano",TRX:"TRON",AVAX:"Avalanche",LINK:"Chainlink",DOT:"Polkadot",LTC:"Litecoin",BCH:"Bitcoin Cash",SHIB:"Shiba Inu",TON:"Toncoin",SUI:"Sui",NEAR:"NEAR",PEPE:"Pepe",UNI:"Uniswap",APT:"Aptos",ARB:"Arbitrum",OP:"Optimism",POL:"Polygon",ATOM:"Cosmos",XLM:"Stellar",ETC:"Ethereum Classic",FIL:"Filecoin",HBAR:"Hedera",ICP:"Internet Computer",INJ:"Injective",AAVE:"Aave",ALGO:"Algorand",TAO:"Bittensor",RENDER:"Render",WIF:"dogwifhat",ENA:"Ethena",SEI:"Sei",TIA:"Celestia",FET:"Artificial Superintelligence",PAXG:"PAX Gold",WLD:"Worldcoin",XMR:"Monero",ZEC:"Zcash"};
const symName=s0=>{const s=api(s0),n=cpy(s0)?` · chart ${cpy(s0)}`:"";if(SPEC[s])return SPEC[s].nm+n;const b=s.replace(/(USDT|USDC|FDUSD|BUSD)$/,""),q=s.slice(b.length);return`${NAMES[b]||b} / ${q==="USDT"?"TetherUS":q}${n}`};
S.inds.forEach(i=>{if(i.id==="gann"&&i.c&&i.c[1]==="#00897b")i.c[1]=null;if((i.id==="ema"||i.id==="sma")&&i.p&&i.p.n!=null&&i.p.l1==null){i.p.l1=i.p.n;i.p.o1=true;delete i.p.n}});// secondary cube is light cyan now
/* custom intervals: a number and a unit (m, h, d, w, M). Each is fetched as the largest Binance interval that fits into it evenly, then grouped. */
const UNITS={m:["Minutes","minute",6e4,999],h:["Hours","hour",36e5,999],d:["Days","day",864e5,365],w:["Weeks","week",6048e5,52],M:["Months","month",0,24]};
const BNI=[["1m",6e4],["3m",18e4],["5m",3e5],["15m",9e5],["30m",18e5],["1h",36e5],["2h",72e5],["4h",144e5],["6h",216e5],["8h",288e5],["12h",432e5],["1d",864e5]];
const CBG=[60,300,900,3600,21600,86400];
function mkTf(k){const m=/^(\d{1,3})([mhdwM])$/.exec(k||"");if(!m)return null;const n=+m[1],u=m[2],U=UNITS[u];if(!n||n>U[3])return null;
  const lab=n+(u==="m"?"m":u.toUpperCase());
  if(u==="w")return{k,l:lab,sec:604800*n,b:"1w",n:n>1?n:undefined,cb:86400,g:{wk:n},c:1};
  if(u==="M")return{k,l:lab,sec:2592000*n,b:"1M",n:n>1?n:undefined,cb:86400,g:{mo:n},c:1};
  const T=n*U[2],[b,bm]=BNI.filter(([,x])=>T%x===0).pop(),c=CBG.filter(x=>T/1000%x===0).pop();
  return{k,l:lab,sec:T/1000,b,n:T/bm>1?T/bm:undefined,cb:c,g:{ms:T},c:1}}
const unitOf=t=>t.k.replace(/\d+/,"");
// Dec 22 ("the chart's movement is not smooth"): every drawing point and level asks for the timeframe on every frame of a pan, so the
// sorted list is kept until the custom intervals change, and the current timeframe until it changes
const TFC={k:null,a:null,t:null,f:null};
function allTfs(){const ck=S.cust.join(",");if(TFC.k===ck&&TFC.a)return TFC.a;TFC.k=ck;TFC.t=null;return TFC.a=allTfs0()}
function allTfs0(){const a=TFS.slice();S.cust.forEach(k=>{if(!a.some(t=>t.k===k)){const t=mkTf(k);if(t)a.push(t)}});
  const o="mhdwM";return a.sort((x,y)=>o.indexOf(unitOf(x))-o.indexOf(unitOf(y))||x.sec-y.sec)}
const tf=()=>{const a=allTfs();if(TFC.t&&TFC.f===S.tf)return TFC.t;TFC.f=S.tf;return TFC.t=a.find(t=>t.k===S.tf)||TFS.find(t=>t.k==="1d")};
const tzOff=()=>-new Date().getTimezoneOffset()*60;
// Intraday bars are shown in local time (like TradingView); daily and longer stay on UTC dates.
const toT=(ms,t)=>Math.floor(ms/1000)+(t.sec<86400?tzOff():0);
const dec=v=>{const a=Math.abs(v);return a>=1||!a?2:a>=.01?4:a>=1e-4?6:8};
// numbers with thousands commas and a fixed count of decimals, like en-US. Written by hand (Dec 20): the price columns format many
// numbers on every frame of a drag, and the browser's number formatter was one of the slowest parts of it on phones
const fmtN=(v,d)=>{let s=Math.abs(v).toFixed(d);const i=s.indexOf("."),w=i<0?s:s.slice(0,i);if(w.length>3)s=w.replace(/\B(?=(\d{3})+(?!\d))/g,",")+(i<0?"":s.slice(i));
  return v<0&&/[1-9]/.test(s)?"-"+s:s};
const NF={},nf=d=>NF[d]||(NF[d]={format:v=>fmtN(+v,d)});// one formatter per decimal count
const fp=v=>v==null||isNaN(v)?"–":nf(dec(v)).format(v);
const fv=v=>{const a=Math.abs(v),s=v<0?"-":"";return a>=1e9?s+(a/1e9).toFixed(2)+"B":a>=1e6?s+(a/1e6).toFixed(2)+"M":a>=1e3?s+(a/1e3).toFixed(2)+"K":v.toFixed(2)};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

/* ---------- data ---------- */
async function getJSON(u){const r=await fetch(u,{cache:"no-store"});if(!r.ok)throw new Error(r.status);return r.json()}
const bnRow=(r,t)=>({ot:r[0],time:toT(r[0],t),open:+r[1],high:+r[2],low:+r[3],close:+r[4],volume:+r[5]});
async function bnKlines(t,qs){
  if(isFut()){const j=await getJSON(`${FAPI}/fapi/v1/klines?symbol=${sym()}&interval=${t.b||t.k}&${qs}`);CH.host=FAPI;return j.map(r=>bnRow(r,t))}// gold perpetual (Binance futures)
  let err;for(const h of BN_REST){try{const j=await getJSON(`${h}/api/v3/klines?symbol=${sym()}&interval=${t.b||t.k}&${qs}`);CH.host=h;return j.map(r=>bnRow(r,t))}catch(e){err=e}}
  throw err}
function gKey(ot,g){if(g.ms)return Math.floor(ot/g.ms);
  if(g.wk)return Math.floor(Math.floor((ot/864e5+3)/7)/g.wk);// weeks start Monday, like Binance
  const d=new Date(ot);return Math.floor((d.getUTCFullYear()*12+d.getUTCMonth())/g.mo)}
function gStart(k,g){if(g.ms)return k*g.ms;if(g.wk)return(k*g.wk*7-3)*864e5;const m=k*g.mo;return Date.UTC(Math.floor(m/12),m%12,1)}
function aggregate(rows,t){// group smaller bars into this timeframe's bars
  const g=t.g;if(!g)return rows;const out=[];
  for(const b of rows){const k=gKey(b.ot,g),l=out[out.length-1];
    if(l&&l._k===k){l.high=Math.max(l.high,b.high);l.low=Math.min(l.low,b.low);l.close=b.close;l.volume+=b.volume}
    else out.push({_k:k,ot:gStart(k,g),open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume})}
  return out.map(b=>({ot:b.ot,time:toT(b.ot,t),open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume}))}
async function cbKlines(t){
  const j=await getJSON(`${CB()}?granularity=${t.cb}`);
  const rows=j.map(r=>({ot:r[0]*1000,time:toT(r[0]*1000,t),open:r[3],high:r[2],low:r[1],close:r[4],volume:r[5]})).sort((a,b)=>a.ot-b.ot);
  return aggregate(rows,t)}
function built(t){// Binance has no such interval: build it from smaller bars (the first may be partial, so it is dropped)
  const b=aggregate(CH.raw,t);return CH.done||b.length<3?b:b.slice(1)}
const TF1D=()=>TFS.find(x=>x.k==="1d");
const HF={};// history files, kept for 10 minutes
async function hfile(p){const c=HF[p.file];if(c&&Date.now()-c.at<6e5)return c.j;const j=await getJSON(DATA+p.file);if(!j||!Array.isArray(j.rows)||!j.rows.length)throw new Error("empty");HF[p.file]={at:Date.now(),j};return j}
const kraw=async(s,f,iv,qs)=>(await getJSON(f?`${FAPI}/fapi/v1/klines?symbol=${s}&interval=${iv}&${qs}`:`${BN_REST[0]}/api/v3/klines?symbol=${s}&interval=${iv}&${qs}`)).map(r=>({ot:r[0],open:+r[1],high:+r[2],low:+r[3],close:+r[4],volume:+r[5]}));
async function specRows(p){// the file's daily rows plus the newer days: Binance's for BTC ALL and XAU ALL, live BTC over live gold for BTC/XAU
  const j=await hfile(p);let rows=j.rows.map(a=>({ot:a[0]*1000,open:a[1],high:a[2],low:a[3],close:a[4],volume:a[5]||0})),src=p.live?"History":"Daily file";
  const last=rows[rows.length-1].ot;
  if(p.live){try{const b=await bnKlines(TF1D(),"limit=1000&startTime="+(last+1));const nw=b.filter(x=>x.ot>last);if(nw.length){rows=rows.concat(nw);src="History + Binance"}}catch(e){}}
  if(p.ratio){try{const[b,gd]=await Promise.all([kraw("BTCUSDT",0,"1d","limit=1000&startTime="+(last+1)),kraw("XAUUSDT",1,"1d","limit=40")]);
      const nw=b.filter(x=>x.ot>last).map(x=>{let g=null;for(const y of gd)if(y.ot<=x.ot)g=y.close;g=g||(gd.length?gd[gd.length-1].close:null);
        return g?{ot:x.ot,open:x.open/g,high:x.high/g,low:x.low/g,close:x.close/g,volume:0}:null}).filter(Boolean);
      if(nw.length){rows=rows.concat(nw);src="History + Binance"}}catch(e){}}
  return{rows,src}}
async function specBars(p,t){// daily rows from the file (+ the newer days), grouped into the timeframe
  const g=CH.gen,R=await specRows(p);if(g!==CH.gen)return[];let rows=R.rows;CH.src=R.src;const d=t.sec<86400?TF1D():t;CH.tx={...d,n:1,g:d.g||{ms:d.sec*1000}};CH.raw=rows;CH.done=true;
  if(t.sec<86400){CH.chart.applyOptions({timeScale:{timeVisible:false}});toast(`${p.lab} has daily bars only`)}
  return aggregate(rows,CH.tx)}
async function loadBars(){
  if(RP.on)return rpBars();
  const t=tf();CH.raw=null;CH.tx=null;const p=spec();
  if(p&&p.file&&(!p.live||t.sec>=86400)){try{return await specBars(p,t)}catch(e){CH.raw=null;CH.tx=null;if(!p.live)throw e;toast(`The ${p.lab} history file isn't ready yet, so this shows Binance's history`)}}
  const g=CH.gen;try{const b=await bnKlines(t,"limit=1000");if(g!==CH.gen)return[];CH.src="Binance";if(t.n){CH.raw=b;let p=0;
      while(t.n>3&&built(t).length<150&&p++<6&&CH.raw.length){const o=await bnKlines(t,"limit=1000&endTime="+(CH.raw[0].ot-1));if(g!==CH.gen)return[];if(!o.length){CH.done=true;break}CH.raw=o.concat(CH.raw)}
      return built(t)}return b}
  catch(e){if(g!==CH.gen)return[];const b=await cbKlines(t);if(g===CH.gen)CH.src="Coinbase";return b}}
async function loadOlder(){
  if(CH.loading||CH.done||CH.src!=="Binance"||!CH.bars.length||CH.bars.length>=MAX_BARS)return;
  CH.loading=true;const g=CH.gen,t=tf();
  try{const first=CH.raw?CH.raw[0].ot:CH.bars[0].ot;let b,err;
    for(let k=0;k<3&&!b;k++){try{b=await bnKlines(t,"limit=1000&endTime="+(first-1))}catch(e){err=e;if(k<2)await new Promise(r=>setTimeout(r,1000*3**k));if(g!==CH.gen)return}}
    if(!b){toast("Older candles didn't load. Scroll back to try again");throw err}// Dec 20: tried 3 times (1 s, 3 s apart); paging stays open
    if(g!==CH.gen)return;if(!b.length){CH.done=true;if(CH.raw){CH.bars=built(t);drawAll()}return}
    if(CH.raw){CH.raw=b.concat(CH.raw);CH.bars=built(t)}else CH.bars=b.concat(CH.bars);drawAll()}catch(e){}finally{CH.loading=false}}

/* ---------- chart ---------- */
function heikin(b){const o=[];b.forEach((x,i)=>{const c=(x.open+x.high+x.low+x.close)/4,p=o[i-1],op=p?(p.open+p.close)/2:(x.open+x.close)/2;
  o.push({time:x.time,open:op,high:Math.max(x.high,op,c),low:Math.min(x.low,op,c),close:c})});return o}
// Dec 20: colours are read once per theme, not on every frame (the RSI band and other drawings asked for them on each frame of a
// drag, and reading the page's styles there slowed touch on phones)
let COL=null;const colReset=()=>{COL=null};
try{new MutationObserver(colReset).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme","class","style"]});matchMedia("(prefers-color-scheme: dark)").addEventListener("change",colReset)}catch(e){}
function colors(){return COL||(COL=colorsNow())}
// Dec 24 (Apple guidelines): with Increase Contrast on in the phone's settings, the chart's text is full ink and its dividers stronger
const HCQ=matchMedia("(prefers-contrast: more)");
function colorsNow(){const cs=getComputedStyle(document.documentElement),v=k=>cs.getPropertyValue(k).trim(),hc=HCQ.matches;
  const dark=cs.colorScheme==="dark"||["night","noir"].includes(document.documentElement.getAttribute("data-theme"));
  return{dark,bg:dark?(v("--card")||"#000"):"#ffffff",text:(hc?v("--ink"):v("--muted"))||"#555",ink:v("--ink")||"#111",grid:"rgba(0,0,0,0)",
    border:hc?(dark?"rgba(255,255,255,.45)":"rgba(0,0,0,.4)"):dark?"rgba(255,255,255,.18)":"rgba(0,0,0,.15)",cross:dark?"rgba(255,255,255,.45)":"rgba(0,0,0,.4)",label:dark?"#363a45":"#131722",
    lvl:dark?"rgba(255,255,255,.28)":"rgba(0,0,0,.25)"}}
// Dec 24: the line (and area) chart is white in dark mode, blue in light ("in dark mode I want it to switch to white color")
const lineCols=()=>({color:S.lineCol==="blue"?BLUE:(colors().dark?"#ffffff":"#000000")});// the Line chart is black unless the user picks blue in ••• (Dec 24)
const areaCols=()=>colors().dark?{lineColor:"#ffffff",topColor:"rgba(255,255,255,.22)",bottomColor:"rgba(255,255,255,.02)"}:{lineColor:BLUE,topColor:"rgba(41,98,255,.28)",bottomColor:"rgba(41,98,255,.02)"};
function candleApply(){if(!CH.main)return;const t=S.type;
  if(t==="line"){try{CH.main.applyOptions(lineCols())}catch(e){}return}
  if(t==="area"){try{CH.main.applyOptions(areaCols())}catch(e){}return}
  try{if(t==="bars")CH.main.applyOptions({upColor:UP,downColor:DN});else if(t==="hollow")CH.main.applyOptions({downColor:DN,borderUpColor:UP,borderDownColor:DN,wickUpColor:UP,wickDownColor:DN});
    else if(t==="candles"||t==="ha"||!t)CH.main.applyOptions({upColor:UP,downColor:DN,wickUpColor:UP,wickDownColor:DN})}catch(e){}}
try{HCQ.addEventListener("change",()=>chartTheme())}catch(e){}
function chartTheme(){COL=null;candleCols();if(!CH.chart)return;const c=colors();candleApply();
  CH.chart.applyOptions({layout:{background:{type:"solid",color:c.bg},textColor:c.text,panes:{separatorColor:c.border,separatorHoverColor:c.dark?"rgba(110,149,255,.25)":"rgba(41,98,255,.15)"}},
    grid:{vertLines:{color:c.grid},horzLines:{color:c.grid}},
    rightPriceScale:{borderColor:c.border},timeScale:{borderColor:c.border},
    crosshair:{vertLine:{color:c.cross,labelBackgroundColor:c.label},horzLine:{color:c.cross,labelBackgroundColor:c.label}}});
  if(CH.chart&&CH.main)buildInds()}
window.chartTheme=chartTheme;
const PX={type:"custom",minMove:.01,formatter:v=>fp(v)};
/* the price column (Dec 20: "the price column is too wide. Make it 15% smaller"): no thousands commas there, one decimal from 10,000 up
   (like TradingView), and round numbers on the scale itself; the legend and the sheets keep the full price */
const axF=v=>{if(v==null||isNaN(v))return"";return Math.abs(v)>=1e4?v.toFixed(1):v.toFixed(dec(v))};
const axTicks=ps=>{if(!ps.length)return[];let st=Infinity;for(let i=1;i<ps.length;i++)st=Math.min(st,Math.abs(ps[i]-ps[i-1]));
  return ps.map(v=>Math.abs(v)>=1000?v.toFixed(st>=1||!isFinite(st)?0:st>=.1?1:2):axF(v))};
const pxFmt=()=>{const l=CH.bars.length?CH.bars[CH.bars.length-1].close:1000;return{type:"custom",minMove:Math.pow(10,-dec(l)),formatter:axF,tickmarksFormatter:axTicks}};
// the dot where the crosshair meets a line (RSI, moving averages): tiny but still there (Dec 19: "extremely small but existing")
const DOT={crosshairMarkerRadius:1.5,crosshairMarkerBorderWidth:0};
function mainSeries(){candleCols();
  const L=LightweightCharts,pf=pxFmt();
  if(CH.main){if(CH.gp){try{CH.main.detachPrimitive(CH.gp)}catch(e){}}if(CH.kp&&CH.kpOn){try{CH.kpOn.detachPrimitive(CH.kp)}catch(e){}CH.kpOn=null}if(CH.ap&&CH.apOn){try{CH.apOn.detachPrimitive(CH.ap)}catch(e){}CH.apOn=null}if(CH.dps&&CH.dps.has(CH.main)){try{CH.main.detachPrimitive(CH.dps.get(CH.main))}catch(e){}CH.dps.delete(CH.main)}CH.chart.removeSeries(CH.main);CH.main=null}
  const t=S.type;let s;
  if(t==="line")s=CH.chart.addSeries(L.LineSeries,{...lineCols(),lineWidth:2,priceFormat:pf,...DOT});
  else if(t==="area")s=CH.chart.addSeries(L.AreaSeries,{...areaCols(),lineWidth:2,priceFormat:pf,...DOT});
  else if(t==="bars")s=CH.chart.addSeries(L.BarSeries,{upColor:UP,downColor:DN,thinBars:false,priceFormat:pf});
  else if(t==="hollow")s=CH.chart.addSeries(L.CandlestickSeries,{upColor:"rgba(0,0,0,0)",downColor:DN,borderUpColor:UP,borderDownColor:DN,wickUpColor:UP,wickDownColor:DN,priceFormat:pf});
  else s=CH.chart.addSeries(L.CandlestickSeries,{upColor:UP,downColor:DN,borderVisible:false,wickUpColor:UP,wickDownColor:DN,priceFormat:pf});
  CH.main=s;CH.gpOn=null;CH.dpOn=null}
function mainData(){const b=CH.bars;
  if(S.type==="line"||S.type==="area")return b.map(x=>({time:x.time,value:x.close}));
  if(S.type==="ha")return heikin(b);
  return b.map(x=>({time:x.time,open:x.open,high:x.high,low:x.low,close:x.close}))}
function volData(b){return b.map(x=>({time:x.time,value:x.volume,color:hexA(x.close>=x.open?UP:DN,.5)}))}
function scaleOpts(){const L=LightweightCharts;return{mode:S.log?L.PriceScaleMode.Logarithmic:L.PriceScaleMode.Normal,invertScale:!!S.inv}}

/* ---------- indicators ---------- */
const DEF=id=>(window.IND||[]).find(d=>d.id===id);
let uid=Math.max(0,...S.inds.map(x=>x.u||0))+1;
function instP(inst){const d=DEF(inst.id),p={};(d?.params||[]).forEach(x=>p[x.k]=inst.p&&inst.p[x.k]!=null?inst.p[x.k]:x.v);return p}
function instC(inst,i){const d=DEF(inst.id);return(inst.c&&inst.c[i])||(d?.colors||[])[i]||BLUE}
/* dark mode: indicator lines are drawn from a bright set, yellow, white, light orange and so on, in line order ("Use bright colour like
   yellow white light orange for rsi and other indicator line in the dark mode", Dec 20). Lines whose colours mean up and down (volume,
   Supertrend, Ichimoku) only turn light. Saved colours don't change. */
const DPAL=["#ffd600","#ffffff","#ffab40","#80d8ff","#ff80ab","#b9f6ca","#ea80fc","#ffe57f"],DKEEP=new Set(["vol","st","ichi","gann","lvl","astro"]);
function dBright(inst,i,c){const v=rgbOf(c);if(!v)return c;if(DKEEP.has(inst.id))return cx(c);const h=DPAL[i%DPAL.length],n=parseInt(h.slice(1),16),a=Math.max(.7,v[3]);
  return a>=1?h:`rgba(${n>>16},${(n>>8)&255},${n&255},${a})`}
const instCD=(inst,i)=>{const c=instC(inst,i);return colors().dark?dBright(inst,i,c):cx(c)};// the colour as drawn: black turns light in dark mode, white turns dark in light mode
function instW(inst,ci,def){return(inst.w&&inst.w[ci])||def||(DEF(inst.id)||{}).lw||1.5}// lw: the indicator's default thickness (EMA, SMA: 1)
function instName(inst,full){const d=DEF(inst.id);if(!d)return inst.id;if(full)return d.name;
  if(d.multi){const p=instP(inst),on=[];for(let i=1;i<=d.multi;i++)if(p["o"+i])on.push(p["l"+i]);return d.short+(on.length?" "+on.join(" "):"")+(p.src&&p.src!=="close"?" "+p.src:"")}
  const p=instP(inst),v=(d.params||[]).filter(x=>!x.b&&!x.opts&&!x.h).map(x=>p[x.k]);
  if(p.src&&p.src!=="close")v.push(p.src);return(d.short||d.name)+(v.length?" "+v.join(" "):"")}
function bArr(){const b=CH.bars;return{o:b.map(x=>x.open),h:b.map(x=>x.high),l:b.map(x=>x.low),c:b.map(x=>x.close),v:b.map(x=>x.volume),ot:b.map(x=>x.ot),t:b.map(x=>x.time),sec:tf().sec}}
// time k bars after the latest candle: the empty future bars on the axis (CH.ft), then evenly spaced past them
function ftAt(k){const b=CH.bars,f=CH.ft||[],L=b[b.length-1].time;if(k<=0)return L+k*tf().sec;if(k<=f.length)return f[k-1];
  const i=Math.floor(k);if(i!==k){const a=ftAt(i),c=ftAt(i+1);return a+(k-i)*(c-a)}return(f.length?f[f.length-1]:L)+(k-f.length)*tf().sec}
const tAt=i=>{const b=CH.bars;return i<b.length?b[i].time:ftAt(i-b.length+1)};
function fmtFor(m){// series price format for a lower panel, by the size of its values
  if(m>=1e5)return{type:"custom",minMove:1,formatter:fv};
  const d=m>=1?2:m>=.01?4:6;return{type:"custom",minMove:10**-d,formatter:v=>nf(d).format(v)}}
function compute(inst,B){const d=DEF(inst.id);inst._r=null;if(!d||!d.calc)return;try{inst._r=d.calc(B,instP(inst))}catch(e){console.warn("indicator",inst.id,e)}}
function plotData(pl,from=0){const o=[];for(let i=from;i<pl.d.length;i++){const v=pl.d[i],t=tAt(i);
  if(v==null||!isFinite(v))o.push({time:t});else if(pl.t==="hist")o.push({time:t,value:v,color:pl.cs&&pl.cs[i]||UP});else o.push({time:t,value:v})}return o}
function clearInds(){// removes every indicator line that is on the chart, also those of indicators already taken out of the list
  // (a removed EMA or other line on the main chart used to stay there, because only listed indicators were cleared)
  const all=new Set([...(CH.indS||[]),...S.inds.flatMap(x=>x._s||[])]);all.forEach(s=>{try{CH.chart.removeSeries(s)}catch(e){}});CH.indS=[];
  for(const inst of S.inds){inst._s=null;inst._pane=null}
  if(CH.gp&&CH.gpOn){try{CH.gpOn.detachPrimitive(CH.gp)}catch(e){}CH.gpOn=null}
  if(CH.kp&&CH.kpOn){try{CH.kpOn.detachPrimitive(CH.kp)}catch(e){}CH.kpOn=null}
  if(CH.ap&&CH.apOn){try{CH.apOn.detachPrimitive(CH.ap)}catch(e){}CH.apOn=null}
  try{while(CH.chart.panes().length>1)CH.chart.removePane(CH.chart.panes().length-1)}catch(e){}}
function buildInds(keep=true){// (re)create every indicator's series and panels, keeping the view where it was
  if(!CH.chart||!CH.main||!window.IND)return;const v=keep?snapView():null;const L=LightweightCharts,c=colors();
  clearInds();let pane=0;const B=CH.bars.length?bArr():null;
  for(const inst of S.inds){const d=DEF(inst.id);if(!d||inst.hide)continue;
    if(d.id==="vol"){const s=CH.chart.addSeries(L.HistogramSeries,{priceScaleId:"vol",priceFormat:{type:"custom",minMove:.01,formatter:fv},lastValueVisible:false,priceLineVisible:false},0);
      CH.chart.priceScale("vol",0).applyOptions({scaleMargins:{top:.84,bottom:0}});inst._s=[s];inst._pane=0;continue}
    if(d.id==="lvl"){if(!CH.kp)CH.kp=new KeyPrim();CH.kp.inst=inst;CH.main.attachPrimitive(CH.kp);CH.kpOn=CH.main;inst._pane=0;lvlLoad();continue}
    if(d.id==="gann"){if(!CH.gp)CH.gp=new GannPrim();CH.gp.inst=inst;CH.main.attachPrimitive(CH.gp);CH.gpOn=CH.main;inst._pane=0;continue}
    if(d.id==="astro"){if(!CH.ap)CH.ap=new AstroPrim();CH.ap.inst=inst;CH.main.attachPrimitive(CH.ap);CH.apOn=CH.main;inst._pane=0;astroLoad();continue}
    if(B)compute(inst,B);const r=inst._r,pi=d.group==="pane"?++pane:0;inst._pane=pi;
    let m=0;if(pi&&r)for(const pl of r.plots)for(const v of pl.d)if(v!=null&&isFinite(v)&&Math.abs(v)>m)m=Math.abs(v);
    const pf=pi?fmtFor(m):pxFmt(),ser=[];
    (r?r.plots:[]).forEach((pl,k)=>{const col=instCD(inst,pl.ci??k),base={priceFormat:pf,priceLineVisible:false,lastValueVisible:!!pi,title:"",crosshairMarkerVisible:pl.t!=="dots",...DOT};
      if(d.range&&k===0){const g=d.view||d.range;base.autoscaleInfoProvider=()=>({priceRange:{minValue:g[0],maxValue:g[1]}})}// RSI opens zoomed to 20-80 (d.view); drag its price column to see more
      let s;
      if(pl.t==="hist")s=CH.chart.addSeries(L.HistogramSeries,{...base,color:col},pi);
      else if(pl.t==="dots")s=CH.chart.addSeries(L.LineSeries,{...base,color:col,lineVisible:false,pointMarkersVisible:true,pointMarkersRadius:1.6*instW(inst,pl.ci??k,1.5)/1.5,lastValueVisible:false},pi);
      else s=CH.chart.addSeries(L.LineSeries,{...base,color:col,lineWidth:instW(inst,pl.ci??k,pl.w),lineStyle:pl.ls||0},pi);
      ser.push(s)});
    if(ser.length&&d.hl)d.hl.forEach(v=>ser[ser.length-1].createPriceLine({price:v,color:c.lvl,lineWidth:1,lineStyle:2,axisLabelVisible:!!d.band,axisLabelColor:c.bg,axisLabelTextColor:c.text}));// banded oscillators show their levels (70, 50, 30) on the scale
    if(ser.length&&d.band){const bp=new BandPrim(d.band,cx(instC(inst,0)));ser[0].attachPrimitive(bp)}
    if(pi)CH.chart.priceScale("right",pi).applyOptions({autoScale:true,mode:LightweightCharts.PriceScaleMode.Normal,invertScale:!!S.inv,scaleMargins:d.view?{top:0,bottom:0}:d.range?{top:.03,bottom:.03}:{top:.25,bottom:.08}});
    inst._s=ser}
  CH.indS=S.inds.flatMap(x=>x._s||[]);
  CH.panes=pane;{const ps=CH.chart.priceScale("right",0),o=ps.options(),w=scaleOpts();if(o.mode!==w.mode||!!o.invertScale!==w.invertScale)ps.applyOptions(w)}
  attachDraw();sizePanes(v&&(()=>restoreView({...v,auto:true},true)));fillInds(false);paneScales()}
function paneScales(){// a lower panel's price column stays where the user stretched it (saved per indicator); double-tap or Reset fits it again
  const go=()=>{if(!CH.chart||!CH.bars.length)return;for(const inst of S.inds){if(!inst._pane||!Array.isArray(inst.sc))continue;
    if(inst.sc[2]&&inst.sc[2]!==scKey()){delete inst.sc;quiet();continue}// an open-ended indicator's stretch belongs to one coin and timeframe
    try{const ps=CH.chart.priceScale("right",inst._pane);ps.applyOptions({autoScale:false});ps.setVisibleRange({from:inst.sc[0],to:inst.sc[1]})}catch(e){}}};
  go();requestAnimationFrame(go)}
const scKey=()=>S.sym+"|"+S.tf;
function keepPaneScales(){// remember (or forget) each lower panel's stretched price column
  if(!CH.chart||!CH.bars.length)return;let ch=false;
  for(const inst of S.inds){if(!inst._pane||!inst._s)continue;try{const ps=CH.chart.priceScale("right",inst._pane);
    if(ps.options().autoScale){if(inst.sc){delete inst.sc;ch=true}}
    else{const r=ps.getVisibleRange();if(r&&isFinite(r.from)&&isFinite(r.to)&&(!inst.sc||inst.sc[0]!==r.from||inst.sc[1]!==r.to)){inst.sc=[r.from,r.to,DEF(inst.id)?.range?"":scKey()];ch=true}}}catch(e){}}
  if(ch)quiet()}
// lower panels (RSI, MACD…): 40% shorter than before by default (108 px on phones, 120 px on bigger screens; user, Dec 15).
// Drag the line between panels to change a panel's height; it is kept per indicator (inst.ph). Reset in ••• brings back the default.
const PANE_DEF=()=>Math.round((innerWidth<700?180:200)*.69);// Dec 15: then 15% taller: 124 px on phones, 138 px on bigger screens
if(S.phv!==2){(S.inds||[]).forEach(x=>{delete x.ph});S.phv=2}// heights saved before the Dec 15 fix may have shrunk: start from the default once
function paneInsts(){const m=[];for(const inst of S.inds){if(!inst._s||!inst._s[0]||inst.hide)continue;try{const i=inst._s[0].getPane().paneIndex();if(i>0&&!m[i])m[i]=inst}catch(e){}}return m}
function paneHs(n,H){const m=paneInsts(),hs=[];let sum=0;for(let i=1;i<n;i++){hs[i]=Math.max(40,(m[i]&&m[i].ph)||PANE_DEF());sum+=hs[i]}
  const cap=H?H*.7:1/0;if(sum>cap){const f=cap/sum;for(let i=1;i<n;i++)hs[i]=Math.max(36,Math.floor(hs[i]*f))}return hs}
function fitPanes(){// main chart on top, the lower panels under it at their own heights
  if(!CH.chart)return;const el=q("#cg-chart"),ps=CH.chart.panes();if(ps.length<2)return;let ta=0;try{ta=CH.chart.timeScale().height()||0}catch(e){}const H=el.clientHeight-ta,hs=paneHs(ps.length,H);// the date row is not panel space (Dec 20)
  let sum=0;for(let i=1;i<ps.length;i++)sum+=hs[i]+1;const h0=Math.max(120,H-sum);CH.paneSet=hs;
  if(Math.abs(ps[0].getHeight()-h0)<2&&ps.slice(1).every((p,i)=>Math.abs(p.getHeight()-hs[i+1])<2))return;
  if(ps[0].setStretchFactor){ps[0].setStretchFactor(h0);for(let i=1;i<ps.length;i++)ps[i].setStretchFactor(hs[i])}else{ps[0].setHeight(h0);for(let i=1;i<ps.length;i++)ps[i].setHeight(hs[i])}}
// Dec 20: panel heights change only through the grip (grips() below). The old hook that compared panel heights at the start and
// end of every touch is gone: a touch that began while panels were being rebuilt (a timeframe change) saved the rebuild as a drag.
function sizePanes(cb){const el=q("#cg-chart"),full=q("#cg-card").classList.contains("full"),n=CH.panes||0;
  const H0=el.clientHeight,hs=paneHs(n+1).slice(1,4);el.style.setProperty("--cgx",full?"0px":hs.reduce((a,b)=>a+b,0)+"px");CH.fitAt=Date.now();
  if(CH.chart)fitPanes();// at once too: a panel rebuilt on a timeframe change was 2 px tall for a frame until the next one
  requestAnimationFrame(()=>{if(!CH.chart)return;fitPanes();cb&&cb();requestAnimationFrame(()=>{fitPanes();legend()})})}
function fillInds(recompute=true){if(!CH.chart||!CH.bars.length)return;const B=bArr();
  for(const inst of S.inds){if(!inst._s)continue;
    if(inst.id==="vol"){inst._s[0].setData(volData(CH.bars));continue}
    if(recompute)compute(inst,B);const r=inst._r;if(!r)continue;
    r.plots.forEach((pl,k)=>inst._s[k]&&inst._s[k].setData(plotData(pl)))}
  CH.gp&&CH.gp.req&&CH.gp.req()}
let tickT=0,tickNew=false;
const fingerOn=()=>CH.pd&&Date.now()-CH.pd<15000;// a finger on the chart (a missed lift counts for 15 s at most)
function tickInds(isNew){tickNew=tickNew||isNew;if(tickT)return;
  tickT=setTimeout(()=>{tickT=0;if(fingerOn()){tickInds(false);return}// a finger is on the chart: sum up after it lifts, so a drag stays smooth
const nw=tickNew;tickNew=false;if(!CH.chart||!CH.bars.length)return;const B=bArr(),n=CH.bars.length;
    for(const inst of S.inds){if(!inst._s||inst.id==="vol")continue;compute(inst,B);const r=inst._r;if(!r)continue;
      r.plots.forEach((pl,k)=>{const s=inst._s[k];if(!s)return;
        if(pl.d.length>n){s.setData(plotData(pl));return}// shifted forward (Ichimoku cloud)
        try{s.update(plotData(pl,n-(nw?2:1))[0]);if(nw)s.update(plotData(pl,n-1)[0])}catch(e){s.setData(plotData(pl))}})}
    if(!CH.hover)legend()},700)}

/* ---------- Gann Cubes & Squares (drawn straight onto the price pane) ---------- */
const GT=[["P","Primary cube"],["S","Secondary cube"],["T","Tertiary cube"],["SQ","Square"],["S9","Sq9"],["S12","Sq12"]];
const GSTY=[{w:2,d:[]},{w:1.5,d:[]},{w:1.2,d:[6,4]},{w:1.2,d:[2,3]},{w:1,d:[8,3,2,3]},{w:1,d:[8,3,2,3]}];
/* Dec 28 (user: "tertiary cubes up to 9-hour time frame ... primary and secondary view up to 3-day time frame ... primary cube up to
   weekly time frame"; the fourth cube is India Gann's only): up to 9h all three; over 9h up to 3D primary and secondary; over 3D up to
   1W primary only; above 1W the cubes turn off by themselves (cubeAuto). Squares are not affected. */
const gTier=()=>{if(typeof RP!=="undefined"&&RP.on)return 0;const s=(tf()||{}).sec||86400;return s<=32400?2:s<=259200?1:0};// replay: the primary cube only (Dec 30)
function gannLevels(inst,lo,hi){
  const p=instP(inst),out=[],b=CH.bars;if(!b.length)return out;const last=b[b.length-1].close;
  const r=calcLevelsSafe(last),short={Primary:"P",Secondary:"S",Tertiary:"T"};
  const near=(ci,pre,lab)=>{for(const k in r){if(!k.startsWith(pre))continue;const v=+r[k];if(isFinite(v))out.push({p:v,ci,lab:lab(k)})}};
  const tier=gTier();
  [["P","Primary",0,10**0],["S","Secondary",1,10],["T","Tertiary",2,100]].forEach(([k,nm,ci,m])=>{if(!p[k]||ci>tier)return;
    if(p.whole&&lo!=null){const D=(last<100?10:1)*m,a=Math.max(1,Math.ceil(Math.cbrt(lo*D)-1e-9)),z=Math.floor(Math.cbrt(hi*D)+1e-9);
      if(z-a<=70){for(let n=a;n<=z;n++)out.push({p:n**3/D,ci,lab:`${short[nm]} ${n}³`});return}}
    // near the price: n cube lines above and n below (primary 2, secondary 3, tertiary 4 unless changed in settings)
    const D=(last<100?10:1)*m,c=Math.floor(Math.cbrt(last*D)+1e-9),N=Math.max(1,Math.min(12,+p["n"+k]||[2,2,4][ci]));
    for(let j=1;j<=N;j++){const lo=c-j+1,up=c+j;if(lo>0)out.push({p:lo**3/D,ci,lab:`${short[nm]} −${j}`});out.push({p:up**3/D,ci,lab:`${short[nm]} +${j}`})}});
  // Dec 28: squares only where the tertiary cubes show, 9h and below ("Squares should only be visible when the tertiary cubes are there")
  if(p.SQ&&tier>=2)near(3,"Square",x=>"Sq "+x.split(" ").pop());
  if(p.S9&&tier>=2)near(4,"Sq9 ",x=>"Sq9 "+x.split(" ").pop());
  if(p.S12&&tier>=2)near(5,"Sq12 ",x=>"Sq12 "+x.split(" ").pop());
  return out}
function calcLevelsSafe(P){if(typeof calcLevels==="function")return calcLevels(P);// same maths as the Bitcoin tab
  const cb=n=>n**3,e=Math.floor(Math.cbrt(P)+1e-6),f=Math.floor(Math.cbrt(P*10)+1e-6),g=Math.floor(Math.cbrt(P*100)+1e-6),h=Math.sqrt(P),r={};
  r["Primary cube −1"]=cb(e);r["Primary cube +1"]=cb(e+1);
  [[f,"Secondary",10],[g,"Tertiary",100]].forEach(([n,nm,d])=>{[-3,-2,-1].forEach(k=>r[`${nm} cube −${-k}`]=cb(n+k+1)/d);[1,2,3].forEach(k=>r[`${nm} cube +${k}`]=cb(n+k)/d)});
  r["Square −1"]=Math.floor(h)**2;r["Square +1"]=(Math.floor(h)+1)**2;return r}
const gOp=(p,ci)=>{const v=[p.opP,p.opS,p.opT][ci]??p.op;return Math.max(.05,Math.min(1,(+v||50)/100))};// 50% by default (Dec 20)
/* dark mode: the cube and square lines are drawn in a light version of their own colour and a little stronger, so they show on black
   ("the red, blue and cyan is not visible ... choose some light color in the dark mode"). Saved colours and opacities stay as set. */
const GLC=new Map();
function gLite(c){if(GLC.has(c))return GLC.get(c);const v=rgbOf(c);if(!v){GLC.set(c,c);return c}
  let[r,g,b]=v.map((x,i)=>i<3?x/255:x),mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,d=mx-mn,h=0,sa=0;
  if(d){sa=d/(1-Math.abs(2*l-1));h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360}
  l=Math.max(l,.76);sa=Math.min(sa,.9);const C=(1-Math.abs(2*l-1))*sa,X=C*(1-Math.abs((h/60)%2-1)),m=l-C/2;
  const q=h<60?[C,X,0]:h<120?[X,C,0]:h<180?[0,C,X]:h<240?[0,X,C]:h<300?[X,0,C]:[C,0,X];
  const o="#"+q.map(x=>Math.round((x+m)*255).toString(16).padStart(2,"0")).join("");GLC.set(c,o);return o}
/* Dec 20: the cubes have their own colours in dark mode ("In light mode, primary cube, blue color 55% opacity, secondary 34% opacity cyan
   colour, tertiary 21% red. In dark mode: primary white 70%, secondary yellow 50%, tertiary 30% red. Keep it default."). Squares turn light. */
const GDC=["#ffffff","#ffd600","#ff5252"];
const gColI=(inst,ci)=>!colors().dark?instC(inst,ci):ci<3?((inst.cD&&inst.cD[ci])||GDC[ci]):gLite(instC(inst,ci));
const gOpI=(p,ci)=>{if(!colors().dark||ci>2)return gOp(p,ci);const v=[p.opPD,p.opSD,p.opTD][ci];return Math.max(.05,Math.min(1,(+v||[70,50,30][ci])/100))};// Dec 20: dark mode uses the set opacity too (50% by default), only the colour turns light
function solidA(c,a,bg){// the soft label colour, made solid so the scale's own numbers don't show through
  const p=x=>{const m=/^#([0-9a-f]{6})$/i.exec(x);if(m){const n=parseInt(m[1],16);return[n>>16,(n>>8)&255,n&255]}const r=/rgba?\(([^)]+)\)/.exec(x);return r?r[1].split(",").slice(0,3).map(Number):null};
  const f=p(c),b=p(bg)||[255,255,255];if(!f)return c;const k=Math.min(1,Math.max(.18,a*1.6));return`rgb(${f.map((v,i)=>Math.round(v*k+b[i]*(1-k))).join(",")})`}
function mix30(c,bg){const f=rgbOf(c),b=rgbOf(bg)||[255,255,255];if(!f)return c;return`rgb(${[0,1,2].map(i=>Math.round(f[i]*.3+b[i]*.7)).join(",")})`}
function hexA(c,a){const m=/^#([0-9a-f]{6})$/i.exec(c);if(!m)return c;const n=parseInt(m[1],16);return`rgba(${n>>16},${(n>>8)&255},${n&255},${a})`}
class BandPrim{// shaded zone between two levels of an oscillator (RSI 30 to 70 and the like)
  constructor(b,col){this.b=b;this.col=col;const self=this;this.pv={zOrder:()=>"bottom",renderer:()=>({draw:t=>self.draw(t)})}}
  attached(x){this.series=x.series}detached(){this.series=null}
  paneViews(){return[this.pv]}
  draw(t){const s=this.series;if(!s)return;const a=s.priceToCoordinate(this.b[0]),b=s.priceToCoordinate(this.b[1]);if(a==null||b==null)return;
    t.useBitmapCoordinateSpace(({context:x,bitmapSize:m,verticalPixelRatio:vr})=>{const y0=Math.round(Math.min(a,b)*vr),y1=Math.round(Math.max(a,b)*vr);
      x.fillStyle=hexA(this.col,colors().dark?.13:.09);x.fillRect(0,y0,m.width,y1-y0)})}}
function stackY(ys,s){// price-column labels side by side in a column like TradingView: none covers another or the current price
  const H=CH.chart?CH.chart.paneSize(0).height:0,h=19,out=ys.map(()=>null),last=CH.bars[CH.bars.length-1];
  let c=last&&s?s.priceToCoordinate(last.close):null;if(c==null||c<0||c>H)c=null;
  const idx=ys.map((y,i)=>[y,i]).filter(a=>a[0]!=null&&isFinite(a[0]));
  if(c==null){idx.sort((a,b)=>a[0]-b[0]);let lim=-1e9;for(const[y,i]of idx){const p=Math.max(y,lim);out[i]=p;lim=p+h}}
  else{const dn=idx.filter(a=>a[0]>=c).sort((a,b)=>a[0]-b[0]),up=idx.filter(a=>a[0]<c).sort((a,b)=>b[0]-a[0]);
    let lim=c+h;for(const[y,i]of dn){const p=Math.max(y,lim);out[i]=p;lim=p+h}
    lim=c-h;for(const[y,i]of up){const p=Math.min(y,lim);out[i]=p;lim=p-h}}
  return out.map(p=>p==null||p<-h||p>H+h?null:p)}

/* ---------- Key levels (Dec 16): today, yesterday, this and last week, this and last month ----------
   One button beside Cubes. Lines across the chart with a short label on the left: D O/H/L (today), PD O/H/L/C (yesterday),
   W and PW (week, starting Monday), M and PM (month). Current periods solid, previous ones dashed. Today's, this week's and this
   month's high and low follow the live price. Daily candles come from the exchange once a minute while it is on. */
// files with their own history (XAU ALL, BTC/XAU, IBIT) take their levels from it, as Binance has little or none
const lvlFile=()=>{const p=spec();return p&&p.file&&(!p.live||p.fut)?p:null};
async function lvlDaily(){const t=allTfs().find(z=>z.k==="1d"),p=lvlFile();if(p){const r=(await specRows(p)).rows;return aggregate(r.slice(-200),{...t,g:{ms:864e5}})}return bnKlines(t,"limit=200")}
const lvlKey=()=>String(S.sym);
// Dec 22: weekly and monthly history for the old levels ("whenever the price enters the new territory ... the old monthly and old weekly
// and old quarterly and old yearly lines should be active"): a year of weeks, all the months there are. Fetched again every 30 minutes
async function lvlLong(){const A=allTfs(),w=A.find(z=>z.k==="1w"),m=A.find(z=>z.k==="1M"),p=lvlFile();
  if(p){const r=(await specRows(p)).rows;return{wk:aggregate(r,w).slice(-60),mo:aggregate(r,m).slice(-240)}}
  const[wk,mo]=await Promise.all([bnKlines(w,"limit=60"),bnKlines(m,"limit=240")]);return{wk,mo}}
async function lvlLoad(force){const k=lvlKey();if(!force&&CH.lvl&&CH.lvl.k===k&&Date.now()-CH.lvl.at<6e4)return;if(CH.lvlBusy===k)return;CH.lvlBusy=k;
  try{const rows=await lvlDaily();if(k!==lvlKey())return;CH.lvl={k,at:Date.now(),rows:rows.filter(r=>r&&r.high>0).sort((a,b)=>a.ot-b.ot)};if(CH.kp&&CH.kp.req)CH.kp.req();
    if(!CH.lvlL||CH.lvlL.k!==k||Date.now()-CH.lvlL.at>18e5){try{const L2=await lvlLong();if(k===lvlKey()){const ok=a=>(a||[]).filter(r=>r&&r.high>0).sort((x,y)=>x.ot-y.ot);
      CH.lvlL={k,at:Date.now(),wk:ok(L2.wk),mo:ok(L2.mo)};if(CH.kp&&CH.kp.req)CH.kp.req()}}catch(e){}}}catch(e){}finally{CH.lvlBusy=null}}
setInterval(()=>{if(S.inds.some(x=>x.id==="lvl"&&!x.hide)&&!document.hidden)lvlLoad(true)},6e4);
function lvlLevels(inst){if(RP.on)return[];/* replay: Key levels off ("For the key level, only keep the primary cube") */const L=CH.lvl;if(!L||L.k!==lvlKey()||!L.rows.length)return[];const p=instP(inst),r=L.rows,last=CH.bars[CH.bars.length-1],lp=last?last.close:null;
  const O=0,wk=ot=>Math.floor(((ot+O)/864e5+3)/7),mo=ot=>{const d=new Date(ot+O);return d.getUTCFullYear()*12+d.getUTCMonth()},qt=ot=>{const d=new Date(ot+O);return d.getUTCFullYear()*4+Math.floor(d.getUTCMonth()/3)};
  const grp=(f,rr=r)=>{const out=[];for(const b of rr){const k=f(b.ot),l=out[out.length-1];if(l&&l.k===k){l.h=Math.max(l.h,b.high);l.l=Math.min(l.l,b.low);l.c=b.close}else out.push({k,s:b.ot,o:b.open,h:b.high,l:b.low,c:b.close})}return out};
  const D=r.map(b=>({s:b.ot,o:b.open,h:b.high,l:b.low,c:b.close})),W=grp(wk),M=grp(mo),Q=grp(qt),out=[];
  // Dec 22: half-year lines ("half yearly and annually lines"): months from the monthly history, then this period's days, so the
  // current half-year is up to date
  const hy=ot=>{const d=new Date(ot+O);return d.getUTCFullYear()*2+Math.floor(d.getUTCMonth()/6)},L0=CH.lvlL,m1=r.length?mo(r[0].ot)+1:0,
    HY=L0&&L0.k===L.k&&L0.mo.length?grp(hy,L0.mo.filter(b=>mo(b.ot)<m1).concat(r.filter(b=>mo(b.ot)>=m1))):[];
  // Dec 20: each line starts at its own period's first candle (s), and day and week lines show only near the price ("daily and weekly
  // line only turn on if price is near 3% of the level")
  const nr=Math.max(0,+p.near||3)/100,near=v=>lp==null||Math.abs(v-lp)<=lp*nr;
  const put=(arr,cur,pre,ci,tag)=>{const a=arr[arr.length-1],b=arr[arr.length-2],o=[];
    if(cur&&a){let h=a.h,l=a.l;if(lp!=null){h=Math.max(h,lp);l=Math.min(l,lp)}o.push({p:a.o,lab:tag+"O",ci,s:a.s,cur:1},{p:h,lab:tag+"H",ci,s:a.s,cur:1},{p:l,lab:tag+"L",ci,s:a.s,cur:1})}
    // Dec 22: the last period's close is left out when it is this period's open ("daily open is there, so previous day close should not be there")
    if(pre&&b){o.push({p:b.o,lab:"P"+tag+"O",ci,s:b.s},{p:b.h,lab:"P"+tag+"H",ci,s:b.s},{p:b.l,lab:"P"+tag+"L",ci,s:b.s});if(!(cur&&a&&Math.abs(a.o-b.c)<=Math.abs(a.o)*1e-4))o.push({p:b.c,lab:"P"+tag+"C",ci,s:b.s})}// Dec 27: within 0.01%, not only the exact price: a new day's first trade is often a few cents off yesterday's close ("PDC and DO, both are same. Just keep the daily open")
    // Dec 21: yesterday's and last week's open, high, low and close always show ("why previous weekly low high open is not marked");
    // the % rule now keeps only today's and this week's lines near the price (setting "Yesterday and last week: always show")
    for(const x of o)if(ci>1||near(x.p)||(p.pAll!==false&&x.lab[0]==="P"))out.push(x)};
  // Dec 26: the Lvl button has two steps ("One tap will only turn on ... daily, weekly and monthly lines, not the old quarterly lines
  // and annual lines. And when I tap it second time, then it show me all the regular lines"): step 1 (S.lvlM 1) day, week and month
  // only; step 2 everything below as before
  // Dec 26 (later): four taps ("instead of 3 tap we'll do it for 4 tap"): S.lvlS 1 = this week's daily opens only (Monday to today,
  // charts under 4h: "I want the daily open of Monday, Tuesday, Wednesday, Thursday, Friday, and Saturday"), 2 = those plus the day,
  // week and month lines (a day, week or month line at the same price as a day of the week is left out), 3 = all the levels as before (user chose "A"), then off. From 4h up the daily opens are left out and tap 1
  // is skipped (later: 12h and below, "the level 1 should be visible in the 12 hour time frame and below"). Setting "This week's days: high and low too" adds each day's high and low
  const st0=S.lvlS==null||(!S.lvlS&&!(S.lvlC||[]).length)?3:S.lvlS,st=st0||3,lo4=((tf()||{}).sec||0)<=43200,onlyWD=st===1&&lo4,basic=st<=2;// Dec 28: S.lvlS 0 = no Lvl1/2/3, only the D W M Q Y chips
  if(st0&&lo4&&st<=2&&D.length){const wl=wk(D[D.length-1].s),DN=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
    for(let i=0;i<D.length;i++){const b=D[i];if(wk(b.s)!==wl)continue;const today=i===D.length-1;
      const nm=DN[new Date(b.s+O).getUTCDay()];out.push({p:b.o,lab:nm+" O",ci:0,s:b.s,op:.3});// Dec 26: every daily-open line at 30%, today's too ("Opacity 50", then "Still too bright 30%")
      if(p.wdHL){let h=b.h,l=b.l;if(today&&lp!=null){h=Math.max(h,lp);l=Math.min(l,lp)}out.push({p:h,lab:nm+" H",ci:0,s:b.s,op:.3},{p:l,lab:nm+" L",ci:0,s:b.s,op:.3})}}}
  if(st0&&!onlyWD){if(!basic){put(HY,p.H,p.PH,5,"6M");put(Q,p.Q,p.PQ,3,"Q")}put(M,p.M,p.PM,2,"M");put(W,p.W,p.PW,1,"W");put(D,p.D,p.PD,0,"D")}
  // Dec 22: old highs and lows. Weeks from the last year (within 5% of the price), months from the last 8 years, and every quarter and
  // year (within 10%): "if the price enters a new territory, the old monthly level should be visible there". This and last week, month
  // and quarter are left out (they have their own lines above), and so is this year. Nearest few of each kind above and below the price
  const LL=CH.lvlL;if(st0&&!basic&&!onlyWD&&p.old!==false&&lp!=null&&LL&&LL.k===L.k){const N=Math.max(1,Math.round(+p.oN||3)),fw=Math.max(0,+p.nOW||5)/100,fm=Math.max(0,+p.nOM||10)/100,
      gap=Math.max(0,+(p.oGap??7))/100,mB=Math.max(1,Math.round(+p.oMn||12));
    const yr=ot=>new Date(ot+O).getUTCFullYear(),MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],dd=ot=>new Date(ot+O),y2=ot=>String(yr(ot)).slice(2);
    const skip=a=>new Set(a.slice(-2).map(x=>x.k)),sW=skip(W),sM=skip(M),sQ=skip(Q),yNow=r.length?yr(r[r.length-1].ot):null,now=r.length?r[r.length-1].ot:Date.now();
    // Dec 22: an old line within 7% of an old line already placed is left out ("if you mark one high or one low, then the next ... is
    // within ... 7%, then you should not mark it. Apply this logic everywhere"). Years are placed first, then quarters, months, weeks,
    // so the bigger period wins
    const kept=[],free=v=>!kept.some(k=>Math.abs(k-v)<=Math.max(k,v)*gap),add=x=>{kept.push(x.p);out.push(x)};
    const old=(arr,sk,f,ci,tag,nm,oc,ng)=>{const c=[];for(const b of arr){if(sk(b))continue;for(const[v,hl]of oc?[[b.o,"O"],[b.c,"C"]]:[[b.h,"H"],[b.l,"L"]])if(Math.abs(v-lp)<=lp*f)c.push({p:v,lab:tag+hl+"·"+nm(b.s),ci,s:b.s})}
      for(const side of[c.filter(x=>x.p>=lp).sort((a,b)=>a.p-b.p),c.filter(x=>x.p<lp).sort((a,b)=>b.p-a.p)]){let n=0;for(const x of side){if(n>=N)break;if(ng||free(x.p)){add(x);n++}}}};
    const Y=grp(yr,LL.mo).filter(b=>b.k!==yNow);
    // Dec 22: the closest old year high above the price and the closest old year low below it always show, however far
    // ("2024 Low in the current btc chart should be marked"): the next big levels either way
    if(p.yAll!==false){let up=null,dn=null;for(const b of Y){if(b.h>lp&&(!up||b.h<up.h))up=b;if(b.l<lp&&(!dn||b.l>dn.l))dn=b}
      if(up)add({p:up.h,lab:"YH·"+yr(up.s),ci:4,s:up.s});if(dn&&free(dn.l))add({p:dn.l,lab:"YL·"+yr(dn.s),ci:4,s:dn.s})}
    // Dec 22: old years' open and close too, when turned on ("I want an option that can turn on the open and yearly close")
    old(Y,()=>false,fm,4,"Y",ot=>String(yr(ot)));
    // (they skip the 7% gap: "the 2024 opening price is not visible" next to the 2023 high; still within 10% of the price)
    if(p.yOC)old(Y,()=>false,fm,4,"Y",ot=>String(yr(ot)),true,true);
    // Dec 22: old quarters are off unless turned on ("too many quarterly lines ... give the option ... by default keep it off")
    if(p.oQ)old(grp(qt,LL.mo),b=>sQ.has(b.k),fm,3,"Q",ot=>"Q"+(Math.floor(dd(ot).getUTCMonth()/3)+1)+"'"+y2(ot));
    // Dec 22: old months only from the last 12 ("I don't want the old 2024's month high and low"); older ones are the years' job
    old(grp(mo,LL.mo),b=>sM.has(b.k)||b.s<now-mB*31*864e5,fm,2,"M",ot=>MN[dd(ot).getUTCMonth()]+y2(ot));
    old(grp(wk,LL.wk),b=>sW.has(b.k)||b.s<now-371*864e5,fw,1,"W",ot=>{const d=dd(ot);return d.getUTCDate()+MN[d.getUTCMonth()]+y2(ot)})}
  // Dec 22: switches for the high and low lines and the open and close lines, of every kind ("one button will turn off high and low,
  // and the other button will turn off the open and close")
  const kd=l=>l.lab.includes("·")?l.lab[1]:l.lab[l.lab.length-1];
  // Dec 22: only lines from periods bigger than the chart's timeframe ("if I'm on a daily time frame, then only the weekly, monthly,
  // and only the higher time frame ... lines will be there"); on 12M the year lines stay, as nothing is bigger. Setting to turn it off
  const PER=[864e2,6048e2,2592e3,7776e3,31536e3,15552e3],ts=(tf()||{}).sec||0,big=l=>p.tfOnly===false||PER[l.ci]>ts||(l.ci===4&&ts>=PER[4]);
  const fo=out.filter(l=>{const k=kd(l);return big(l)&&(k==="H"||k==="L"?p.hl!==false:p.oc!==false)});
  // Dec 26: where a day of this week has the same price as a day, week or month line, only the day's name shows ("Friday open is
  // previous day open only": Fri O, not Fri O PDO; likewise today's open, Monday's open = week open)
  const wp=fo.filter(l=>l.op!=null).map(l=>l.p);
  const base=wp.length?fo.filter(l=>l.op!=null||!wp.some(v=>Math.abs(v-l.p)<=Math.abs(v)*1e-4)):fo;
  // Dec 28 (Crypto Gann): the D W M Q Y chips in the Lvl menu ("I press W there, then it marks me the previous 7 weeks of open, low,
  // high, close ... even if I am on a weekly time frame, and I press the monthly button ... it give me all the monthly levels ... If
  // the price is roaming around, then there are some very older days"). On any timeframe: this period's open, high and low, the last
  // 7 periods' open, high, low and close (a close is left out when it is the next period's open), older ones fading, and older highs
  // and lows near the price (days within 3%, weeks 5%, months, quarters and years 10%; nearest 3 above and below)
  const CK=Array.isArray(S.lvlC)?S.lvlC:[];if(!CK.length||lp==null)return base;
  const yr=ot=>new Date(ot+O).getUTCFullYear(),DN=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],dd=ot=>new Date(ot+O),y2=ot=>"'"+String(yr(ot)).slice(2);
  const okL=L0&&L0.k===L.k,mix=f=>okL&&L0.mo.length?grp(f,L0.mo.filter(b=>mo(b.ot)<m1).concat(r.filter(b=>mo(b.ot)>=m1))):grp(f),
    w1=r.length?wk(r[0].ot)+1:0,WX=okL&&L0.wk&&L0.wk.length?grp(wk,L0.wk.filter(b=>wk(b.ot)<w1).concat(r.filter(b=>wk(b.ot)>=w1))):W;
  const CH5={D:[D,0,"D",.03,b=>DN[dd(b.s).getUTCDay()],b=>dd(b.s).getUTCDate()+MN[dd(b.s).getUTCMonth()]],W:[WX,1,"W",.05,(b,i)=>"W-"+i,b=>"W "+dd(b.s).getUTCDate()+MN[dd(b.s).getUTCMonth()]+y2(b.s)],
    M:[mix(mo),2,"M",.1,b=>MN[dd(b.s).getUTCMonth()],b=>MN[dd(b.s).getUTCMonth()]+y2(b.s)],Q:[mix(qt),3,"Q",.1,b=>"Q"+(Math.floor(dd(b.s).getUTCMonth()/3)+1),b=>"Q"+(Math.floor(dd(b.s).getUTCMonth()/3)+1)+y2(b.s)],
    H:[mix(hy),5,"6M",.1,b=>(dd(b.s).getUTCMonth()<6?"H1":"H2")+y2(b.s),b=>(dd(b.s).getUTCMonth()<6?"H1":"H2")+y2(b.s)],
    Y:[mix(yr),4,"Y",.1,b=>String(yr(b.s)),b=>String(yr(b.s))]};
  const chip=[];
  for(const c of["D","W","M","Q","H","Y"]){if(!CK.includes(c))continue;const[arr,ci,tag,f,nm,onm]=CH5[c];if(!arr||!arr.length)continue;const n=arr.length,a=arr[n-1];
    let h=Math.max(a.h,lp),l=Math.min(a.l,lp);chip.push({p:h,lab:tag+"H",ci,s:a.s,cur:1,ck:1,ag:0,hl:1},{p:l,lab:tag+"L",ci,s:a.s,cur:1,ck:1,ag:0,hl:1},{p:a.o,lab:tag+"O",ci,s:a.s,cur:1,ck:1,ag:0,op1:1});
    for(let i=1;i<=7&&n-1-i>=0;i++){const b=arr[n-1-i],nx=arr[n-i],t=nm(b,i),fa=1-(i-1)*.075;
      chip.push({p:b.h,lab:t+" H",ci,s:b.s,fa,ck:1,ag:i,hl:1},{p:b.l,lab:t+" L",ci,s:b.s,fa,ck:1,ag:i,hl:1},{p:b.o,lab:t+" O",ci,s:b.s,fa,ck:1,ag:i,op1:1});
      if(!(nx&&Math.abs(nx.o-b.c)<=Math.abs(nx.o)*1e-4))chip.push({p:b.c,lab:t+" C",ci,s:b.s,fa,ck:1,ag:i})}
    const c2=[];for(let j=0;j<n-8;j++){const b=arr[j];for(const[v,k]of[[b.h,"H"],[b.l,"L"]])if(Math.abs(v-lp)<=lp*f)c2.push({p:v,lab:onm(b)+" "+k,ci,s:b.s,fa:.5,ck:1,ag:8+(n-8-j),hl:1})}
    for(const side of[c2.filter(x=>x.p>=lp).sort((x,y)=>x.p-y.p),c2.filter(x=>x.p<lp).sort((x,y)=>y.p-x.p)])chip.push(...side.slice(0,3))}
  // Dec 28 (later, user said "Yes" to the rules): week, month, quarter, half-year and year lines ("for if open and low is less than 1%
  // away, then give away the low ... But if the price is near that level ... you should include it ... only include the latest month
  // ... if that line, the monthly line is only the quarterly line only, then use that quarterly line ... the old yearly highs or lows
  // are there, then include that also"):
  //   1. a period's open and close stay; its high or low goes when within 1% of that period's open or close, unless the price is
  //      within 1% of that open or close
  //   2. lines of the same kind from different periods within 1% of each other: only the newest period's stays; two opens or
  //      closes only within 0.5% ("for this open, make a rule for 0.5% ... if they are more than 0.5% away, then only you will show me")
  //   3. a bigger kind wins over a smaller one within 1% (half-year above quarter); year lines always stay
  //   4. this period's and the last period's lines always stay ("last week's high is also important because Bitcoin retested it ...
  //      the last week's high should not be gone"); only older periods give way
  // Day lines ("I actually want the Friday, Saturday, all this daily open to be there ... make it 0.33%"): every day open stays;
  // a day high, low or close goes when within 0.33% of a line already placed (setting, 0 keeps all)
  const bg=Math.max(0,+(p.bGap??1))/100,RK={1:1,2:2,3:3,5:4,4:5},nearP=v=>Math.abs(v-lp)<=lp*.01,BIG=chip.filter(x=>x.ci>0),DAY=chip.filter(x=>x.ci===0);
  let kb=BIG;if(bg>0){const r1=BIG.filter(x=>x.ag<=1||nearP(x.p)||!(x.hl&&BIG.some(y=>!y.hl&&y.ci===x.ci&&y.s===x.s&&Math.abs(y.p-x.p)<=y.p*bg/2&&!nearP(y.p))))/* Dec 28: a high or low gives way to its own period's open or close only within 0.5% ("make it a 0.5% rule instead of 1%") */;
    const ord=r1.slice().sort((x,y)=>RK[y.ci]-RK[x.ci]||x.ag-y.ag||(x.hl?1:0)-(y.hl?1:0));kb=[];
    const kd=l=>l.hl?l.lab.slice(-1):"OC";/* Dec 28: only like lines compete ("I also don't want to hide that"): a high gives way only to a high, a low to a low, an open or close to an open or close */
    /* Dec 31: two highs or two lows of the same chip both from the last 3 periods give way only within 0.5% ("apply this 0.5% rule to the latest 3 lines only ... If now the week 5 is near that price, then we won't show it") */
    for(const x of ord){if(x.ci!==4&&x.ag>1&&kb.some(k=>kd(k)===kd(x)&&Math.abs(k.p-x.p)<=Math.max(k.p,x.p)*(!x.hl&&!k.hl||(k.ci===x.ci&&k.ag<=3&&x.ag<=3)?bg/2:bg)&&(RK[k.ci]>RK[x.ci]||(k.ci===x.ci&&k.s!==x.s))))continue;kb.push(x)}}
  const cg=Math.max(0,+(p.cGap==null||p.cGap===.25||p.cGap===1?.33:p.cGap))/100,keep=kb.slice();
  for(const x of DAY.slice().sort((x,y)=>(y.op1?1:0)-(x.op1?1:0)||x.ag-y.ag||(y.hl?1:0)-(x.hl?1:0)))if(cg<=0||x.op1||!keep.some(k=>Math.abs(k.p-x.p)<=Math.max(k.p,x.p)*cg))keep.push(x);
  chip.length=0;chip.push(...keep);for(const x of chip)if(x.ci===0){x.op=.3;if(x.cur){x.cc="#4fc3f7";x.op=.7}}else if(x.cur)x.cc={1:"#5c6bc0",2:"#8d6e63",3:"#26a69a",4:"#fbc02d",5:"#c0ca33"}[x.ci];/* Jan 1: this week, month, quarter, year and half-year each in their own colour (indigo, brown, teal, gold, lime), apart from older lines ("current year, current month, current quarter, current week, all being shown in the different color than the previous lines") *//* Dec 31: today's D chip lines light blue ("for the today's level make it a light blue"); older days keep the D colour *//* Dec 29: every D chip line and its label at 30% ("make it ... 30% because it is too dark. Make it very light") */
  // a Lvl1/2/3 line at the same price as a chip line is left out, so the label shows once
  return base.filter(x=>!chip.some(y=>Math.abs(y.p-x.p)<=Math.abs(x.p)*1e-6)).concat(chip)}
// the chart candle where a level's period starts: the last candle that opened at or before it (-1: before the loaded candles)
function barAt(ms){const b=CH.bars;let lo=0,hi=b.length-1,r=-1;while(lo<=hi){const m=(lo+hi)>>1;if((b[m].ot??0)<=ms){r=m;lo=m+1}else hi=m-1}return r}
const opRow=(inst,ci,n)=>{const a=Math.round(lvlCol(instC(inst,ci)).a*100);return`<div class="st-r lv-op"><span>Opacity (this period: half)</span><input type="range" min="5" max="100" step="5" value="${a}" data-op="${ci}" aria-label="${esc(n)} opacity"><b class="lv-pc">${a}%</b></div>`};
function lvlCol(c){c=String(c||"");let m=/^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);if(m)return{h:"#"+m[1],a:m[2]?parseInt(m[2],16)/255:1};
  m=/rgba?\(([^)]+)\)/.exec(c);if(m){const v=m[1].split(",").map(Number);return{h:`rgb(${v[0]},${v[1]},${v[2]})`,a:v[3]??1}}return{h:c,a:1}}
class KeyPrim{
  constructor(){const self=this;this.lv=[];this.pv={zOrder:()=>"bottom",renderer:()=>({draw:t=>self.draw(t)})}}
  attached(x){this.series=x.series;this.req=x.requestUpdate}detached(){this.series=null;this.req=null}
  updateAllViews(){if(!this.inst){this.lv=[];return}const L=CH.lvl,b=CH.bars,k=[L,S.lvlS,(S.lvlC||[]).join(""),L&&L.k,lvlKey(),L&&L.rows&&L.rows.length,CH.lvlL&&CH.lvlL.at,b.length&&b[b.length-1].close,b.length,b.length&&b[0].ot,S.tf,JSON.stringify(this.inst.p||0),JSON.stringify(this.inst.c||0)];
    // worked out again only when the levels' data, the latest price or the settings change, not on every frame of a drag (Dec 20)
    if(!this.k||k.some((v,i)=>v!==this.k[i])){this.k=k;this.lv=lvlLevels(this.inst);for(const l of this.lv)l.i=barAt(l.s)}}
  paneViews(){return[this.pv]}
  draw(target){const s=this.series,inst=this.inst;if(!s||!inst||!this.lv.length)return;const p=instP(inst),dk=colors().dark;
    target.useBitmapCoordinateSpace(({context:x,bitmapSize:m,verticalPixelRatio:vr,horizontalPixelRatio:hr})=>{
      x.font=`400 ${Math.round(10*vr)}px -apple-system,BlinkMacSystemFont,Roboto,sans-serif`;x.textBaseline="bottom";// thin text (Dec 22: "Keep it 1x pixel thickness")
      const pts=this.lv.map(l=>({l,y:s.priceToCoordinate(l.p)})).filter(a=>a.y!=null).sort((a,b)=>a.y-b.y||b.l.ci-a.l.ci);let lastY=-1e9;const labs=[];
      for(const a of pts){const l=a.l,Y=Math.round(a.y*vr);if(Y<-2||Y>m.height+2)continue;const c=lvlCol(l.cc||instC(inst,l.ci)),w=Math.max(1,Math.round(vr*instW(inst,l.ci,1)));
        const hh=dk&&(c.h==="#000000"||c.h==="rgb(0,0,0)")?"#ffffff":c.h;x.globalAlpha=l.op!=null?l.op:Math.max(.05,c.a*(l.cur?.5:1)*(l.fa||1));/* this period's lines at half; this week's daily opens at 30% */x.fillStyle=hh;
        const X0=l.i<0?0:(()=>{const c=lx(l.i);return c==null?(l.i<CH.bars.length/2?0:m.width):Math.max(0,Math.round(c*hr))})();if(X0>=m.width)continue;
        x.fillRect(X0,Y-Math.floor(w/2),m.width-X0,w);// filled on the device pixel grid like the Cubes lines: a crisp 1 px line, not a 2 px blur
        if(p.lab){const la=l.op!=null?l.op:Math.max(.05,c.a*(l.cur?.5:1)*(l.fa||1)),g=labs[labs.length-1];if(g&&Math.abs(g.p-l.p)<=Math.abs(l.p)*1e-7){g.t.push(l.lab);g.a=Math.max(g.a,la)}else labs.push({Y,p:l.p,t:[l.lab],c:hh,a:la})}}
      // labels at the right end of the lines, in the empty space after the latest candle. Levels at the same price share one label
      // ("QL ML WL DL 91,394.94") so labels stay next to their lines on long timeframes; close labels step down so none covers another
      x.setLineDash([]);x.textAlign="right";
      for(const g of labs){const ty=Math.max(g.Y-Math.round(2*vr),lastY+Math.round(11*vr));lastY=ty;x.globalAlpha=g.a;x.fillStyle=g.c;x.fillText(g.t.join(" "),m.width-Math.round(6*hr),ty)}// Dec 22: the name only, like "DO", at its line's opacity ("only the label, no price level")
      x.textAlign="left";
      x.setLineDash([]);x.globalAlpha=1})}
}
// Jan 2: Astro events (Crypto Gann only). Thin vertical lines from astro.json (Swiss Ephemeris, 2009 to 2030); each kind and planet
// has its own switch in the settings and all start off, so nothing shows until picked. Moon perigee/apogee only up to 1D (every two
// weeks, too thick above that). A tap near a line shows its full name and the time in IST.
const AG={Sun:"\u2609",Moon:"\u263D",Mercury:"\u263F",Venus:"\u2640",Mars:"\u2642",Jupiter:"\u2643",Saturn:"\u2644",Uranus:"\u2645",Neptune:"\u2646",Pluto:"\u2647",Rahu:"\u260A",Ketu:"\u260B",Earth:"\u2295"},
  AZ="\u2648\u2649\u264A\u264B\u264C\u264D\u264E\u264F\u2650\u2651\u2652\u2653".split(""),AT="\uFE0E",
  AB={Mercury:"Me",Venus:"Ve",Mars:"Ma",Jupiter:"Ju",Saturn:"Sa",Uranus:"Ur",Neptune:"Ne",Pluto:"Pl",Sun:"Su",Rahu:"Ra",Earth:"Ea"},AOUT=new Set(["Jupiter","Saturn","Uranus","Neptune","Pluto"]),
  ASN=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"],
  /* Jan 2: every line turned on gets its own colour ("for everything there should be different color"), handed out in menu order */
  APAL=["#e53935","#1e88e5","#43a047","#fb8c00","#8e24aa","#00acc1","#d81b60","#6d4c41","#3949ab","#7cb342","#f4511e","#5e35b1","#00897b","#c0ca33","#546e7a","#ec407a","#039be5","#ffb300","#8d6e63","#26a69a"],
  ASPG={0:"\u260C",180:"\u260D",90:"\u25A1",120:"\u25B3",60:"\u26B9"},ASPN={0:"conjunct",180:"opposite",90:"square",120:"trine",60:"sextile"},
  ASPD={0:[],180:[6,4],90:[2,3],120:[8,3,2,3],60:[1,4]},A9=["Sun","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"];
const ag=n=>(AG[n]||n)+AT;
function astroLoad(){if(CH.astroD||CH.astroBusy)return;CH.astroBusy=fetch("astro.json?v=2").then(r=>r.json()).then(d=>{CH.astroD=d.ev||[];if(CH.ap&&CH.ap.req)CH.ap.req()}).catch(()=>{}).finally(()=>{CH.astroBusy=null})}
function astroPlanets(p){return A9.filter(n=>p["a"+AB[n]])}
function astroPair(p,a,b){const P=astroPlanets(p);if(!P.length)return false;if(P.length===1)return a===P[0]||b===P[0];return P.includes(a)&&P.includes(b)}
// the lines turned on, in menu order, each with its own colour; chips show the colour of their lines
function astroCols(p){const keys=[],dk=colors().dark,add=k=>{if(!keys.includes(k))keys.push(k)};
  if(p.sR||p.sD)for(const n of["Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"])if(p["s"+AB[n]])add("s"+n);
  if([0,180,90,120,60].some(a=>p["a"+a])){const P=astroPlanets(p);if(P.length===1)for(const n of A9){if(n!==P[0])add("a"+[P[0],n].sort().join("|"))}else for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++)add("a"+[P[i],P[j]].sort().join("|"))}
  if(p.iT||p.iS)for(const n of["Sun","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","Rahu"])if(p["i"+AB[n]])add("i"+n);
  if(p.oPh||p.oAh)for(const n of["Mercury","Venus","Earth","Mars","Jupiter","Saturn","Uranus"])if(p["o"+AB[n]])add("o"+n);
  if(p.mPg)add("mPg");if(p.mAg)add("mAg");if(p.eS)add("eS");if(p.eL)add("eL");
  const lite=c=>{if(!dk)return c;const n=parseInt(c.slice(1),16),f=v=>Math.round(v+(255-v)*.25);return`rgb(${f(n>>16)},${f(n>>8&255)},${f(n&255)})`},M={};keys.forEach((k,i)=>M[k]=lite(APAL[i%APAL.length]));
  const chip={};for(const k of keys){const m=/^([sio])(.+)$/.exec(k);if(m&&AB[m[2]])chip[m[1]+AB[m[2]]]=M[k]}if(M.mPg)chip.mPg=M.mPg;if(M.mAg)chip.mAg=M.mAg;if(M.eS)chip.eS=M.eS;if(M.eL)chip.eL=M.eL;
  return{M,chip}}
function astroEvents(p){const out=[],D=CH.astroD||[],day=((tf()||{}).sec||0)<=86400,{M}=astroCols(p);
  for(const e of D){const k=e[1],t=e[0];let key,dash=[],lab,full;
    if(k==="R"||k==="D"){if(!(k==="R"?p.sR:p.sD))continue;key="s"+e[2];dash=k==="D"?[4,3]:[];lab=ag(e[2])+(k==="R"?"R":"D");full=e[2]+(k==="R"?" retrograde":" direct")}
    else if(k==="A"){if(!p["a"+e[4]]||!astroPair(p,e[2],e[3]))continue;key="a"+e[2]+"|"+e[3];dash=ASPD[e[4]];lab=ag(e[2])+ASPG[e[4]]+AT+ag(e[3]);full=e[2]+" "+ASPN[e[4]]+" "+e[3]}
    else if(k==="It"||k==="Is"){if(!(k==="It"?p.iT:p.iS))continue;key="i"+e[2];const to=e[3];dash=k==="Is"?[4,3]:[];
      lab=ag(e[2])+AZ[to]+AT+(k==="Is"?"s":"");full=(e[2]==="Rahu"?"Rahu enters "+ASN[to]+" (Ketu "+ASN[(to+6)%12]+")":e[2]+" enters "+ASN[to])+(e[4]?", retrograde":"")+(k==="It"?" (tropical)":" (sidereal)")}
    else if(k==="Ph"||k==="Ah"){if(!(k==="Ph"?p.oPh:p.oAh))continue;key="o"+e[2];dash=k==="Ah"?[4,3]:[];lab=ag(e[2])+(k==="Ph"?"Peri":"Aph");full=e[2]+(k==="Ph"?" perihelion":" aphelion")}
    else if(k==="Pg"||k==="Ag"){if(!day)continue;key="m"+k;lab=ag("Moon")+(k==="Pg"?"Pg":"Ap");full="Moon "+(k==="Pg"?"perigee":"apogee")}
    else if(k==="Es"||k==="El"){key=k==="Es"?"eS":"eL";lab=(k==="Es"?ag("Sun"):ag("Moon"))+"Ecl";full=e[2]+(k==="Es"?" solar eclipse":" lunar eclipse")}
    else continue;const c=M[key];if(!c)continue;out.push({t,c,dash,lab,full})}
  return out}
const istTxt=t=>new Date(t*1000).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false})+" IST";
class AstroPrim{
  constructor(){const self=this;this.ev=[];this.hit=[];this.pv={zOrder:()=>"bottom",renderer:()=>({draw:t=>self.draw(t,0)})};this.pl={zOrder:()=>"top",renderer:()=>({draw:t=>self.draw(t,1)})}}/* lines behind the candles, labels in front so volume bars don't hide them */
  attached(x){this.series=x.series;this.req=x.requestUpdate}detached(){this.series=null;this.req=null;this.hit=[]}
  updateAllViews(){if(!this.inst){this.ev=[];return}const k=[CH.astroD&&CH.astroD.length,S.tf,JSON.stringify(this.inst.p||0)];
    if(!this.k||k.some((v,i)=>v!==this.k[i])){this.k=k;this.ev=CH.astroD?astroEvents(instP(this.inst)):[]}}
  paneViews(){return[this.pv,this.pl]}
  draw(target,top){const inst=this.inst;if(!top)this.hit=[];if(!inst||!this.ev.length||!CH.bars.length)return;const p=instP(inst),dk=colors().dark;
    target.useBitmapCoordinateSpace(({context:x,bitmapSize:m,horizontalPixelRatio:hr,verticalPixelRatio:vr})=>{
      x.font=`500 ${Math.round(10*vr)}px -apple-system,BlinkMacSystemFont,Roboto,sans-serif`;x.textBaseline="top";x.textAlign="left";
      const rows=[-1e9,-1e9,-1e9],W=m.width/hr;
      for(const e of this.ev){const l=tToL(e.t);if(l==null||l<-.5)continue;const X=lx(l);if(X==null||X<0||X>W)continue;
        const px=Math.round(X*hr)+.5;
        if(!top){x.globalAlpha=.6;x.strokeStyle=e.c;x.lineWidth=Math.max(1,Math.round(hr));x.setLineDash(e.dash.map(v=>v*vr));x.beginPath();x.moveTo(px,0);x.lineTo(px,m.height);x.stroke();this.hit.push({x:X,e});continue}
        if(p.lab){const w=x.measureText(e.lab).width/hr;const r=rows.findIndex(v=>X-v>4);if(r>=0){rows[r]=X+3+w;const ty=m.height-Math.round((16+r*13)*vr);x.globalAlpha=.85;x.fillStyle=colors().bg;x.fillRect(px+2*hr,ty-Math.round(1*vr),Math.ceil((w+2)*hr),Math.round(12*vr));x.globalAlpha=1;x.fillStyle=e.c;x.fillText(e.lab,px+3*hr,ty)/* at the bottom, clear of the legend at the top left */}}}
      x.setLineDash([]);x.globalAlpha=1})}
}
// Jan 2: on iPad the bottom row has room for Astro shortcuts ("there is too much screen space left at the bottom panel ... Astro
// button, you open the setting ... if I keep tapping ... it shows me the perihelion, aphelion data for all the different planets one by
// one ... the second button is ... the retrograde"): Astro opens the switches; Rx, Peri, Asp and Sign each show one planet at a time,
// the next planet on every tap, then off
const ACYC={s:["Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"],o:["Mercury","Venus","Earth","Mars","Jupiter","Saturn","Uranus"],a:A9,i:["Sun","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","Rahu"]},
  ALAB={s:"Rx",o:"Peri",a:"Asp",i:"Sign"};
function astroInst(){let x=S.inds.find(z=>z.id==="astro");if(!x){x={u:uid++,id:"astro"};S.inds.push(x)}x.hide=false;x.p=x.p||{};return x}
function astroCur(p,g){const on=ACYC[g].filter(n=>p[g+AB[n]]);return on.length===1?on[0]:on.length?"*":null}
function astroCycle(g){const x=astroInst(),p=instP(x),L=ACYC[g],cur=astroCur(p,g),i=cur&&cur!=="*"?L.indexOf(cur):-1,nx=L[i+1]||null;
  for(const n of L)x.p[g+AB[n]]=n===nx;
  if(nx){if(g==="s"&&!p.sR&&!p.sD)x.p.sR=x.p.sD=true;if(g==="o"&&!p.oPh&&!p.oAh)x.p.oPh=x.p.oAh=true;if(g==="i"&&!p.iT&&!p.iS)x.p.iT=true;if(g==="a"&&![0,180,90,120,60].some(a=>p["a"+a]))x.p.a0=x.p.a180=true}
  changed("astro");toast(nx?ALAB[g]+": "+nx:ALAB[g]+" off")}
function astroBtns(){const w=q("#cg-astro");if(!w)return;const x=S.inds.find(z=>z.id==="astro"&&!z.hide),p=x?instP(x):{};
  w.querySelectorAll("button[data-as]").forEach(b=>{const g=b.dataset.as;if(g==="set"){b.classList.toggle("on",!!x);return}const c=x?astroCur(p,g):null;
    b.classList.toggle("on",!!c);b.textContent=ALAB[g]+(c&&c!=="*"?" "+ag(c):c?" +":"")});
  w.onclick=e=>{const b=e.target.closest("button[data-as]");if(!b)return;if(b.dataset.as==="set"){const x2=astroInst();changed("astro");openSettings(x2.u);return}astroCycle(b.dataset.as)}}
function astroTap(p){const a=CH.ap;if(!a||!a.inst||a.inst.hide||!p||!p.point||!a.hit.length)return false;let b=null,bd=9;
  for(const h of a.hit){const d=Math.abs(h.x-p.point.x);if(d<bd){bd=d;b=h}}if(!b)return false;
  const same=a.hit.filter(h=>Math.abs(h.x-b.x)<2).map(h=>h.e.full);toast([...new Set(same)].join(" · ")+" · "+istTxt(b.e.t));return true}
class GannPrim{
  constructor(){this.lv=[];const self=this;
    this.pv={zOrder:()=>"bottom",renderer:()=>({draw:t=>self.draw(t)})};}
  attached(x){this.series=x.series;this.req=x.requestUpdate}
  detached(){this.series=null;this.req=null}
  range(){const s=this.series;if(!s||!CH.chart)return[null,null];const h=CH.chart.paneSize(0).height,a=s.coordinateToPrice(0),b=s.coordinateToPrice(h);
    if(a==null||b==null)return[null,null];return[Math.max(1e-9,Math.min(a,b)),Math.max(a,b)]}
  // the chart calls this on every frame of a drag: the levels and the price tags' text and colours are worked out again only when
  // the latest price, the settings, the theme or (for cubes across the whole chart) the visible prices change (Dec 20)
  updateAllViews(){if(!this.inst)return;const p=instP(this.inst),b=CH.bars,last=b.length?b[b.length-1].close:0,C=colors();
    let lo=null,hi=null;if(p.whole)[lo,hi]=this.range();
    const k=[last,JSON.stringify(p),JSON.stringify(this.inst.c||0),JSON.stringify(this.inst.cD||0),C.dark,C.bg,C.ink,gTier(),p.whole?lo+"|"+hi:""].join("§");
    if(k!==this.k){this.k=k;this.lv=gannLevels(this.inst,lo,hi);
      this.tags=this.lv.map(l=>{const col=gColI(this.inst,l.ci);return{t:axF(l.p),bc:mix30(col,C.bg)}});this.av=null}// tags at 30% ("i will only prefer cube price label of it is 30% opaque"), mixed into the background so the scale's numbers don't show through
    const s=this.series,show=p.lab&&!p.whole;if(!show){this.av=[];return}
    const y0=this.lv.map(l=>s.priceToCoordinate(l.p)),yk=y0.map(v=>v==null?"n":Math.round(v)).join(",")+"|"+(CH.chart?CH.chart.paneSize(0).height:0);
    if(yk!==this.yk||!this.ys){this.yk=yk;this.ys=stackY(y0,s)}// the same places as the last frame (a sideways pan): the label column is kept
    if(!this.av||this.av.length!==this.lv.length){const tc=C.ink;
      this.av=this.lv.map((l,i)=>({coordinate:()=>this.ys[i]??-100,text:()=>this.tags[i].t,textColor:()=>tc,backColor:()=>this.tags[i].bc,visible:()=>this.ys[i]!=null,tickVisible:()=>false}))}}
  paneViews(){return[this.pv]}
  priceAxisViews(){return this.av||[]}
  draw(target){const s=this.series,inst=this.inst;if(!s||!inst)return;const p=instP(inst);
    // thin solid lines for every level: one screen pixel, drawn on the device pixel grid so they stay crisp
    target.useBitmapCoordinateSpace(({context:x,bitmapSize:m,verticalPixelRatio:vr,horizontalPixelRatio:hr})=>{
      const w=Math.max(1,Math.round(vr*(p.lw||1)));x.font=`600 ${Math.round(10*vr)}px -apple-system,BlinkMacSystemFont,Roboto,sans-serif`;x.textBaseline="bottom";x.setLineDash([]);
      const labs=[];for(const l of this.lv){const y=s.priceToCoordinate(l.p);if(y==null)continue;const Y=Math.round(y*vr);if(Y<-2||Y>m.height+2)continue;
        const col=gColI(inst,l.ci),op=gOpI(p,l.ci);
        x.globalAlpha=op;x.fillStyle=col;x.fillRect(0,Y-Math.floor(w/2),m.width,w);
        if(p.lab)labs.push([Y,l.lab,Math.min(1,op*1.8),col])}
      // names at the left edge: levels close together used to print their names on top of each other ("S +2" over "T +4");
      // each name now steps down below the one above it
      labs.sort((a,b)=>a[0]-b[0]);let lastY=-1e9;const lh=Math.round(11*vr);
      for(const[Y,t,a,c]of labs){const ty=Math.max(Y-Math.round(2*vr),lastY+lh);lastY=ty;x.globalAlpha=a;x.fillStyle=c;x.fillText(t,Math.round(7*hr),ty)}
      x.globalAlpha=1})}
}

function drawAll(){if(!CH.chart)return;
  // Keep the space right of the latest candle when newer candles arrive (live refresh, coming back to the app, a remembered chart
  // catching up). The empty future bars stop the chart library from moving the view along by itself, so it is done here: if the
  // latest candle was in sight, it stays the same number of bars from the right edge. (Bug Dec 15: the 18-bar space shrank by one
  // bar with every new candle after the future dates went in.)
  const kk=String((S.sym&&S.sym.key)||S.sym)+"|"+S.tf,pv=CH.drawn,ts=CH.chart.timeScale();let lr=null;try{lr=ts.getVisibleLogicalRange()}catch(e){}
  CH.byTime=new Map(CH.bars.map((b,i)=>[b.time,i]));
  CH.main.setData(mainData());setFut();
  if(pv&&pv.k===kk&&lr&&CH.bars.length&&CH.bars.length!==pv.n){const g=lr.to-(pv.n-1),n=CH.bars.length-1;
    if(g>=-1&&g<FUT)try{ts.setVisibleLogicalRange({from:n+g-(lr.to-lr.from),to:n+g})}catch(e){}}
  CH.drawn={k:kk,n:CH.bars.length};fillInds();legend();redraw()}
/* ---------- future dates on the time axis: empty bars after the latest candle ---------- */
const FUT=500,FUT_END=Date.UTC(2100,0,1)/1000;
function addMo(t,n){const d=new Date(t*1000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes())/1000}
function futTimes(){const b=CH.bars;if(!b.length)return[];const t0=b[b.length-1].time,g=tf().g||{},s=tf().sec,out=[];
  if(CH.dly&&s<86400)return out;// daily-only file shown on a smaller timeframe
  for(let i=1,t=t0;i<=FUT;i++){t=g.mo?addMo(t0,g.mo*i):t0+s*i;if(t>FUT_END)break;out.push({time:t})}
  return out}
function setFut(){const f=futTimes();CH.ft=f.map(x=>x.time);if(!CH.fut)return;try{CH.fut.setData(f)}catch(e){}}
// latest candle 18 bars from the right edge, at the zoom in use (w = bars across the screen)
function toLatest(w){if(!CH.chart||!CH.bars.length)return;const ts=CH.chart.timeScale(),n=CH.bars.length-1;
  if(!w){const r=ts.getVisibleLogicalRange();w=r?r.to-r.from:ts.width()/ts.options().barSpacing}
  ts.setVisibleLogicalRange({from:n+18-w,to:n+18})}
function pushLive(b){// b: one bar from the live feed
  const a=CH.bars,l=a[a.length-1];if(!l||b.time<l.time)return;
  const isNew=b.time>l.time;let lr=null;if(isNew){lr=CH.chart.timeScale().getVisibleLogicalRange();a.push(b);CH.byTime.set(b.time,a.length-1)}else a[a.length-1]=b;
  if(S.type==="line"||S.type==="area")CH.main.update({time:b.time,value:b.close});
  else if(S.type==="ha"){const p=a.length>1?heikin(a.slice(-60)):[];CH.main.update(p[p.length-1])}
  else CH.main.update({time:b.time,open:b.open,high:b.high,low:b.low,close:b.close});
  const v=S.inds.find(x=>x.id==="vol"&&x._s);if(v)v._s[0].update(volData([b])[0]);
  if(isNew){if(CH.drawn)CH.drawn.n=a.length;setFut();// the view moves on with a new candle when the latest candle was in sight
    const g=lr?lr.to-(a.length-2):null;if(g!=null&&g>=-1&&g<FUT)try{CH.chart.timeScale().setVisibleLogicalRange({from:lr.from+1,to:lr.to+1})}catch(e){}}
  if(S.inds.some(x=>x._s&&x.id!=="vol"))tickInds(isNew);
  if(!CH.lf)CH.lf=requestAnimationFrame(()=>{CH.lf=0;if(fingerOn()){CH.lgDue=1;return}if(!CH.hover)legend();header()})}// once per frame, however many ticks arrive

/* ---------- live feed ---------- */
function stopLive(){if(CH.ws){CH.ws.onclose=null;try{CH.ws.close()}catch(e){}CH.ws=null}clearInterval(CH.poll);CH.poll=null;clearTimeout(CH.wsRetry);clearInterval(CH.wsDog)}
/* Dec 20, ideas from TerraCharts' live feed:
   - after the live feed drops and comes back, the candles that closed meanwhile are fetched first (before, a candle that closed
     during the gap kept the last price the feed had sent)
   - a feed that stays connected but sends nothing for 60 s is restarted (mobile networks often leave such a dead connection)
   - reconnects wait longer each time (1, 2, 4… up to 30 s, a little random), instead of every 3 s */
const WS_SILENT=60000;
async function refillLive(){// fetch candles that closed while the live feed was down, then carry on live
  if(CH.src!=="Binance"||CH.tx||!CH.bars.length)return true;
  const t=tf(),g=CH.gen,src=CH.raw||CH.bars,last=src[src.length-1];if(!last||last.ot==null)return true;
  const b0=t.b?(allTfs().find(x=>x.k===t.b)||t):t,ms=b0.sec*1000,missed=Math.ceil((Date.now()-last.ot)/ms)+2;
  if(missed>1000){reload();return false}
  for(let i=0;i<3;i++){try{const b=await bnKlines(t,"limit="+Math.max(5,missed));if(g!==CH.gen)return false;
      for(const x of b)if(x.ot>=last.ot)feed(x,t);return true}catch(e){await new Promise(r=>setTimeout(r,1000*3**i));if(g!==CH.gen)return false}}
  return true}
function startLive(i=0){if(RP.on)return;
  stopLive();const g=CH.gen,p=spec();
  if(p&&CH.tx&&!p.live){setLive(false);return}// IBIT: the file is the latest there is
  const t=CH.tx?TF1D():tf(),tt=CH.tx||t;
  if(CH.src!=="Binance"&&!CH.tx)return startPoll();
  if(i>=wsH().length)return startPoll();
  let opened=false,last=Date.now();const ws=new WebSocket(wsH()[i]+sym().toLowerCase()+"@kline_"+(t.b||t.k));CH.ws=ws;
  ws.onopen=()=>{opened=true;last=Date.now();clearInterval(CH.wsDog);
    CH.wsDog=setInterval(()=>{if(CH.ws!==ws){clearInterval(CH.wsDog);return}if(!document.hidden&&Date.now()-last>WS_SILENT)try{ws.close()}catch(e){}},10000)};
  ws.onmessage=e=>{if(g!==CH.gen)return;last=Date.now();CH.wsTry=0;try{const k=JSON.parse(e.data).k;if(!k)return;
    feed({ot:k.t,time:toT(k.t,t),open:+k.o,high:+k.h,low:+k.l,close:+k.c,volume:+k.v},tt);setLive(true)}catch(x){}};
  ws.onerror=()=>{};
  ws.onclose=()=>{if(g!==CH.gen||CH.ws!==ws)return;CH.ws=null;clearInterval(CH.wsDog);setLive(false);
    if(!opened)return startLive(i+1);
    const n=CH.wsTry=(CH.wsTry||0)+1,wait=Math.min(30000,1000*2**(n-1))*(.75+Math.random()*.5);
    CH.wsRetry=setTimeout(async()=>{if(!CH.on||g!==CH.gen||document.hidden)return;if(await refillLive()&&g===CH.gen&&!CH.ws)startLive(0)},wait)}}
function startPoll(){clearInterval(CH.poll);if(RP.on)return;const g=CH.gen;
  const run=async()=>{if(g!==CH.gen||document.hidden)return;const t=CH.tx?TF1D():tf(),tt=CH.tx||t;
    try{let b;if(CH.src==="Binance"||CH.tx)b=await bnKlines(t,"limit=2");else{b=await cbKlines(t);b=b.slice(-2)}
      if(g!==CH.gen)return;b.forEach(x=>feed(x,tt));setLive(true)}catch(e){setLive(false)}};
  CH.poll=setInterval(run,CH.src==="Binance"?5000:15000)}
function feed(b,t){// one live bar of the fetched interval
  if(!CH.raw||!t.n)return pushLive(b);const r=CH.raw,l=r[r.length-1];if(!l||b.ot<l.ot)return;
  if(b.ot===l.ot)r[r.length-1]=b;else r.push(b);
  const k=gKey(b.ot,t.g);let i=r.length;while(i>0&&gKey(r[i-1].ot,t.g)===k)i--;
  const a=aggregate(r.slice(i),t);if(a.length)pushLive(a[0])}
function setLive(ok){const d=q("#cg-live");if(d)d.classList.toggle("on",!!ok)}
/* ---------- funding: Binance's 1-year funding on the chart, every big futures exchange on a tap ----------
   "1 Year" is the current rate carried over a year, the way CoinGlass's Funding Rate page shows it (Current is the latest rate).
   Each exchange's public API is read straight from the browser; an exchange that doesn't answer is left out of the list.
   Colours follow CoinGlass: red when longs pay (positive), green when shorts pay (negative). */
const DAY=864e5,FP=[["cur","Current"],["d1","1 Day"],["d7","7 Day"],["d30","30 Day"],["y1","1 Year"]];
const FCUT={d1:DAY,d7:7*DAY,d30:30*DAY,y1:365*DAY};
const ms=t=>{t=+t;return t<1e12?t*1000:t},num=v=>{v=parseFloat(v);return isFinite(v)?v:null};
const XB=b=>b==="BTC"?"XBT":b;
async function pages(fn,max=30){let out=[];for(let i=0;i<max;i++){const r=await fn(i,out);if(!r||!r.length)break;out=out.concat(r);if(r.done)break}return out}
const post=(u,b)=>fetch(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()});
// each exchange: hist(base, from) → [[time ms, rate]], cur(base) → latest rate (optional); rows come in volume order
const FX=[
 {n:"Binance",hist:async(b,f)=>{let s=f,o=[];for(let i=0;i<4;i++){const j=await getJSON(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${b}USDT&startTime=${s}&limit=1000`);
   if(!j.length)break;o=o.concat(j.map(x=>[+x.fundingTime,+x.fundingRate]));if(j.length<1000)break;s=+j[j.length-1].fundingTime+1}return o},
  cur:async b=>num((await getJSON(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${b}USDT`)).lastFundingRate)},
 {n:"OKX",hist:async(b,f)=>{let a="",o=[];for(let i=0;i<12;i++){const j=(await getJSON(`https://www.okx.com/api/v5/public/funding-rate-history?instId=${b}-USDT-SWAP&limit=400${a}`)).data||[];
   if(!j.length)break;o=o.concat(j.map(x=>[+x.fundingTime,+(x.realizedRate||x.fundingRate)]));const t=+j[j.length-1].fundingTime;if(t<=f)break;a=`&after=${t}`}return o},
  cur:async b=>num((await getJSON(`https://www.okx.com/api/v5/public/funding-rate?instId=${b}-USDT-SWAP`)).data?.[0]?.fundingRate)},
 {n:"Bybit",hist:async(b,f)=>{let e=Date.now(),o=[];for(let i=0;i<10;i++){const l=(await getJSON(`https://api.bybit.com/v5/market/funding/history?category=linear&symbol=${b}USDT&startTime=${f}&endTime=${e}&limit=200`)).result?.list||[];
   if(!l.length)break;o=o.concat(l.map(x=>[+x.fundingRateTimestamp,+x.fundingRate]));if(l.length<200)break;e=Math.min(...l.map(x=>+x.fundingRateTimestamp))-1}return o},
  cur:async b=>num((await getJSON(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${b}USDT`)).result?.list?.[0]?.fundingRate)},
 {n:"Bitget",hist:async(b,f)=>{let o=[];for(let p=1;p<=13;p++){const l=(await getJSON(`https://api.bitget.com/api/v2/mix/market/history-fund-rate?symbol=${b}USDT&productType=usdt-futures&pageSize=100&pageNo=${p}`)).data||[];
   if(!l.length)break;o=o.concat(l.map(x=>[+x.fundingTime,+x.fundingRate]));if(l.length<100||+l[l.length-1].fundingTime<=f)break}return o},
  cur:async b=>num((await getJSON(`https://api.bitget.com/api/v2/mix/market/current-fund-rate?symbol=${b}USDT&productType=usdt-futures`)).data?.[0]?.fundingRate)},
 {n:"Gate",hist:async(b,f)=>{let t=Math.floor(Date.now()/1000),o=[];for(let i=0;i<10;i++){const l=await getJSON(`https://api.gateio.ws/api/v4/futures/usdt/funding_rate?contract=${b}_USDT&limit=1000&from=${Math.floor(f/1000)}&to=${t}`);
   if(!l.length)break;o=o.concat(l.map(x=>[ms(x.t),+x.r]));if(l.length<1000)break;t=Math.min(...l.map(x=>+x.t))-1}return o},
  cur:async b=>num((await getJSON(`https://api.gateio.ws/api/v4/futures/usdt/contracts/${b}_USDT`)).funding_rate)},
 {n:"MEXC",hist:async(b,f)=>{let o=[];for(let p=1;p<=13;p++){const l=(await getJSON(`https://contract.mexc.com/api/v1/contract/funding_rate/history?symbol=${b}_USDT&page_num=${p}&page_size=100`)).data?.resultList||[];
   if(!l.length)break;o=o.concat(l.map(x=>[+x.settleTime,+x.fundingRate]));if(l.length<100||+l[l.length-1].settleTime<=f)break}return o},
  cur:async b=>num((await getJSON(`https://contract.mexc.com/api/v1/contract/funding_rate/${b}_USDT`)).data?.fundingRate)},
 {n:"Hyperliquid",dex:1,hist:async(b,f)=>{let s=f,o=[];for(let i=0;i<20;i++){const l=await post("https://api.hyperliquid.xyz/info",{type:"fundingHistory",coin:b,startTime:s});
   if(!Array.isArray(l)||!l.length)break;o=o.concat(l.map(x=>[+x.time,+x.fundingRate]));if(l.length<500)break;s=+l[l.length-1].time+1}return o},
  cur:async b=>{const[m,c]=await post("https://api.hyperliquid.xyz/info",{type:"metaAndAssetCtxs"});const i=m.universe.findIndex(u=>u.name===b);return i<0?null:num(c[i].funding)}},
 {n:"HTX",hist:async(b,f)=>{let o=[];for(let p=1;p<=24;p++){const d=(await getJSON(`https://api.hbdm.com/linear-swap-api/v1/swap_historical_funding_rate?contract_code=${b}-USDT&page_index=${p}&page_size=50`)).data||{};const l=d.data||[];
   if(!l.length)break;o=o.concat(l.map(x=>[+x.funding_time,+(x.realized_rate??x.funding_rate)]));if(p>=(d.total_page||1)||+l[l.length-1].funding_time<=f)break}return o},
  cur:async b=>num((await getJSON(`https://api.hbdm.com/linear-swap-api/v1/swap_funding_rate?contract_code=${b}-USDT`)).data?.funding_rate)},
 {n:"BingX",hist:async(b,f)=>{let e=Date.now(),o=[];for(let i=0;i<4;i++){const l=(await getJSON(`https://open-api.bingx.com/openApi/swap/v2/quote/fundingRate?symbol=${b}-USDT&startTime=${f}&endTime=${e}&limit=1000`)).data||[];
   if(!l.length)break;o=o.concat(l.map(x=>[+x.fundingTime,+x.fundingRate]));if(l.length<1000)break;e=Math.min(...l.map(x=>+x.fundingTime))-1}return o},
  cur:async b=>num((await getJSON(`https://open-api.bingx.com/openApi/swap/v2/quote/premiumIndex?symbol=${b}-USDT`)).data?.lastFundingRate)},
 {n:"Aster",dex:1,hist:async(b,f)=>{let s=f,o=[];for(let i=0;i<4;i++){const j=await getJSON(`https://fapi.asterdex.com/fapi/v1/fundingRate?symbol=${b}USDT&startTime=${s}&limit=1000`);
   if(!j.length)break;o=o.concat(j.map(x=>[+x.fundingTime,+x.fundingRate]));if(j.length<1000)break;s=+j[j.length-1].fundingTime+1}return o},
  cur:async b=>num((await getJSON(`https://fapi.asterdex.com/fapi/v1/premiumIndex?symbol=${b}USDT`)).lastFundingRate)},
 {n:"KuCoin",hist:async(b,f)=>{let o=[],t=Date.now();for(let i=0;i<8;i++){const l=(await getJSON(`https://api-futures.kucoin.com/api/v1/contract/funding-rates?symbol=${XB(b)}USDTM&from=${Math.max(f,t-60*DAY)}&to=${t}`)).data||[];
   o=o.concat(l.map(x=>[+x.timepoint,+x.fundingRate]));t-=60*DAY;if(t<=f)break}return o},
  cur:async b=>num((await getJSON(`https://api-futures.kucoin.com/api/v1/funding-rate/${XB(b)}USDTM/current`)).data?.value)},
 {n:"dYdX",dex:1,hist:async(b,f)=>{let e="",o=[];for(let i=0;i<10;i++){const l=(await getJSON(`https://indexer.dydx.trade/v4/historicalFunding/${b}-USD?limit=1000${e}`)).historicalFunding||[];
   if(!l.length)break;o=o.concat(l.map(x=>[Date.parse(x.effectiveAt),+x.rate]));const t=Date.parse(l[l.length-1].effectiveAt);if(l.length<1000||t<=f)break;e=`&effectiveBeforeOrAt=${new Date(t-1).toISOString()}`}return o},
  cur:async b=>num((await getJSON(`https://indexer.dydx.trade/v4/perpetualMarkets?ticker=${b}-USD`)).markets?.[`${b}-USD`]?.nextFundingRate)},
 {n:"Deribit",ih:8,
  cur:async b=>{const i=b==="BTC"||b==="ETH"?`${b}-PERPETUAL`:`${b}_USDC-PERPETUAL`;return num((await getJSON(`https://www.deribit.com/api/v2/public/ticker?instrument_name=${i}`)).result?.funding_8h)}},
 {n:"BitMEX",hist:async(b,f)=>{let o=[];for(let p=0;p<4;p++){const l=await getJSON(`https://www.bitmex.com/api/v1/funding?symbol=${XB(b)}USD&count=500&start=${p*500}&startTime=${new Date(f).toISOString()}`);
   if(!l.length)break;o=o.concat(l.map(x=>[Date.parse(x.timestamp),+x.fundingRate]));if(l.length<500)break}return o},
  cur:async b=>num((await getJSON(`https://www.bitmex.com/api/v1/instrument?symbol=${XB(b)}USD`))?.[0]?.fundingRate)},
 {n:"Kraken",hist:async(b,f)=>{const l=(await getJSON(`https://futures.kraken.com/derivatives/api/v4/historicalfundingrates?symbol=PF_${XB(b)}USD`)).rates||[];
   return l.map(x=>[Date.parse(x.timestamp),+x.relativeFundingRate]).filter(x=>x[0]>=f)}},
];
const fbase=()=>base().replace(/^1000+/,"").toUpperCase();
// CoinGlass's 1 Day / 7 Day / 30 Day / 1 Year columns are the current rate carried over that time:
// rate × payments per day × days (Binance BTC pays every 8 hours, so 1 Year = rate × 3 × 365; Hyperliquid pays hourly).
// The payment interval is read from the exchange's last few payments.
function fiv(rows){const t=rows.map(a=>a[0]).slice(-12),g=[];for(let i=1;i<t.length;i++){const d=(t[i]-t[i-1])/36e5;if(d>.4&&d<25)g.push(d)}
  if(!g.length)return null;g.sort((a,b)=>a-b);return Math.max(1,Math.round(g[g.length>>1]))}
async function fxRow(x,b){const now=Date.now(),row={n:x.n,dex:!!x.dex};
  const to=p=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error("slow")),20000))]);
  const [h,c]=await Promise.allSettled([x.hist?to(x.hist(b,now-3*DAY)):Promise.resolve([]),x.cur?to(x.cur(b)):Promise.resolve(null)]);
  let rows=[];if(h.status==="fulfilled"&&Array.isArray(h.value)){const l=h.value.filter(a=>isFinite(a[0])&&isFinite(a[1])).sort((a,b)=>a[0]-b[0]);rows=[...new Map(l.map(a=>[a[0],a[1]]))]}
  row.cur=c.status==="fulfilled"&&c.value!=null?c.value:rows.length?rows[rows.length-1][1]:null;
  if(row.cur==null)return null;
  row.ih=x.ih||fiv(rows)||8;const perDay=24/row.ih;
  for(const[k,w]of Object.entries(FCUT))row[k]=row.cur*perDay*(w/DAY);
  return row}
const FC={};// coin → {at, rows}
const fkey=b=>"cgf2-"+b;// cgf2: values worked out the CoinGlass way (old cgf- values were history sums)
function fload(b){if(FC[b])return FC[b];try{const v=JSON.parse(localStorage.getItem(fkey(b))||"null");if(v)FC[b]=v}catch(e){}return FC[b]}
function fstore(b,v){FC[b]=v;try{localStorage.setItem(fkey(b),JSON.stringify(v))}catch(e){}}
// the chart's label: Binance's 1-year funding for this coin (Bybit if Binance doesn't answer), checked again every hour
async function fund(force){if(spec()&&!spec().live){CH.fund=null;fundUI();return}const b=fbase(),s=sym();const c=fload(b);
  if(!force&&c&&c.main&&Date.now()-c.main.at<36e5){CH.fund=c.main;fundUI();return}
  let f=null;for(const x of FX.slice(0,3).filter(x=>x.n==="Binance"||x.n==="Bybit")){try{const r=await fxRow(x,b);if(r&&r.y1!=null){f={at:Date.now(),y1:r.y1,cur:r.cur,src:x.n};break}}catch(e){}}
  if(s!==sym())return;if(f)fstore(b,{...(fload(b)||{}),main:f});CH.fund=f||c?.main||null;fundUI()}
const fpc=(v,d=4)=>v==null?"–":`${v>=0?"":"−"}${Math.abs(v*100).toFixed(d)}%`,fcls=v=>v==null?"":v>0?"fp":v<0?"fn":"";
// Dec 13 night: the top bar is gone (the user wanted the room for the chart), so funding sits on the legend's first line, after the
// price source ("BTCUSDT · 1D · Binance · Funding 1Y 10.95%"). Tapping it opens every exchange, as the old label did.
const frLeg=()=>{const f=CH.fund;return f?` · <span class="lg-fr" data-fr role="button" title="Funding rates on every exchange">Funding 1Y <b class="${fcls(f.y1)}">${fpc(f.y1)}</b>${f.src!=="Binance"?" "+esc(f.src):""}</span>`:""};
function fundUI(){const el=q("#cg-fr");if(el){const f=CH.fund;if(!f)el.hidden=true;else{el.hidden=false;el.innerHTML=`Funding 1Y <b class="${fcls(f.y1)}">${fpc(f.y1)}</b><span class="n"> · ${esc(f.src)}</span>`}}
  if(CH.bars&&CH.bars.length)legend()}
setInterval(()=>{if(!document.hidden&&CH.chart)fund()},10*60000);
// the list: every exchange that answers, the biggest first, with Current / 1 Day / 7 Day / 30 Day / 1 Year like CoinGlass
async function openFunding(){const b=fbase(),body=document.createElement("div");body.className="fr-s";let per=S.frP||"y1";
  const c=fload(b),fresh=c&&c.list&&Date.now()-c.list.at<36e5;let rows=fresh?c.list.rows:[],busy=!fresh,left=FX.length;
  const draw=()=>{const sh=FX.map(x=>rows.find(r=>r&&r.n===x.n)).filter(Boolean);
    body.innerHTML=`<div class="fr-tabs" role="tablist">${FP.map(([k,l])=>`<button role="tab" data-fp="${k}" class="${k===per?"on":""}" aria-selected="${k===per}">${l}</button>`).join("")}</div>
    <div class="fr-h"><span>Exchange</span><span>${FP.find(p=>p[0]===per)[1]}</span></div>
    ${sh.map(r=>{const v=r[per];return`<div class="fr-r"><span class="fr-n">${esc(r.n)}${r.dex?'<em>DEX</em>':""}${r.ih&&r.ih!==8?`<em>${r.ih}h</em>`:""}</span><b class="${fcls(v)}">${fpc(v)}</b></div>`}).join("")}
    ${busy?`<div class="fr-note">Loading ${left} more exchange${left===1?"":"s"}…</div>`:""}
    ${!busy&&sh.length<FX.length?`<div class="fr-note">${FX.length-sh.length} of ${FX.length} exchanges didn't answer from this browser${b!=="BTC"?" or don't list "+esc(b):""}.</div>`:""}
    <div class="fr-note">Current is the latest rate. 1 Day to 1 Year show what that rate adds up to over that time, the same way CoinGlass shows it (most pay every 8 hours; 1h or 4h marks the others). Red: longs pay. Green: shorts pay.</div>`};
  body.onclick=e=>{const t=e.target.closest("[data-fp]");if(t){per=t.dataset.fp;S.frP=per;quiet();draw()}};
  sheet(`Funding rates · ${b} perpetuals`,body);draw();if(fresh)return;
  await Promise.all(FX.map(async x=>{let r=null;try{r=await fxRow(x,b)}catch(e){}left--;if(r)rows.push(r);if(body.isConnected)draw()}));
  busy=false;fstore(b,{...(fload(b)||{}),list:{at:Date.now(),rows}});if(body.isConnected)draw()}
async function day(){// 24h change for the header
  const p=spec();if(p&&!p.live){CH.fund=null;fundUI();const r=CH.raw||[],a=r[r.length-1],b=r[r.length-2];CH.day=a&&b?{chg:a.close/b.close-1,abs:a.close-b.close}:null;header();return}
  fund();
  const s=sym();for(const h of isFut()?[FAPI]:BN_REST){try{const j=await getJSON(isFut()?`${h}/fapi/v1/ticker/24hr?symbol=${s}`:`${h}/api/v3/ticker/24hr?symbol=${s}`);if(s!==sym())return;CH.day={chg:+j.priceChangePercent/100,abs:+j.priceChange,hi:+j.highPrice,lo:+j.lowPrice};header();return}catch(e){}}}

/* ---------- legend & header ---------- */
function valAt(inst,k,i){const r=inst._r;if(!r||!r.plots[k])return null;const v=r.plots[k].d[i];return v==null||!isFinite(v)?null:v}
function fmtV(inst,v){if(v==null)return"–";if(inst._pane===0)return fp(v);const a=Math.abs(v);return a>=1e5?fv(v):v.toFixed(a>=1?2:a>=.01?4:6)}
function indRow(inst,i,top){const d=DEF(inst.id);if(!d)return"";
  const gear=top===2?"":`<button class="lg-b" data-set="${inst.u}" aria-label="Settings">⚙</button><button class="lg-b" data-del="${inst.u}" aria-label="Remove">✕</button>`;
  if(inst.id==="lvl"){const p=instP(inst);const dots=[["D","PD"],["W","PW"],["M","PM"],["Q","PQ"]].map((g,ci)=>p[g[0]]||p[g[1]]?`<i class="dot" style="background:${instC(inst,ci)}"></i>`:"").join("");
    return`<div class="lg-r" data-u="${inst.u}"><span class="nm">Key levels</span>${dots}${gear}</div>`}
  if(inst.id==="gann"){const p=instP(inst);const dots=GT.map(([k,n],ci)=>p[k]?`<i class="dot" style="background:${gColI(inst,ci)}"></i>`:"").join("");
    return`<div class="lg-r" data-u="${inst.u}"><span class="nm">Cubes &amp; Squares</span>${dots}${gear}</div>`}
  if(inst.id==="astro"){const M=astroCols(instP(inst)).M,on=Object.values(M).slice(0,8).map(c=>`<i class="dot" style="background:${c}"></i>`).join("");
    return`<div class="lg-r" data-u="${inst.u}"><span class="nm">Astro</span>${on}${gear}</div>`}
  if(inst.id==="vol")return`<div class="lg-r" data-u="${inst.u}"><span class="nm">Vol</span><i class="${CH.bars[i]&&CH.bars[i].close>=CH.bars[i].open?"u":"d"}">${CH.bars[i]?fv(CH.bars[i].volume):"–"}</i>${gear}</div>`;
  const vs=(inst._r?inst._r.plots:[]).map((pl,k)=>{const v=valAt(inst,k,i);let col=instCD(inst,pl.ci??k);if(pl.t==="hist")col=pl.cs&&pl.cs[i]||col;if(/^#[0-9a-f]{8}$/i.test(col))col=col.slice(0,7);return`<i style="color:${col}">${fmtV(inst,v)}</i>`}).join("");
  if(inst._pane&&!top){const up='<svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',dn='<svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    // each lower panel: ⌃ folds its row to the name (Invert is the chart's own button and flips every panel)
    if(inst.fold)return`<div class="lg-r" data-u="${inst.u}"><button class="lg-b lg-fold" data-pfold="${inst.u}" aria-label="Show ${esc(instName(inst))}">${dn}<span>${esc(instName(inst))}</span></button></div>`;
    return`<div class="lg-r${inst.hide?" off":""}" data-u="${inst.u}"><span class="nm">${esc(instName(inst))}</span>${inst.hide?"":vs}${gear}<button class="lg-b lg-fold" data-pfold="${inst.u}" aria-label="Fold ${esc(instName(inst))}">${up}</button></div>`}
  return`<div class="lg-r${inst.hide?" off":""}" data-u="${inst.u}"><span class="nm">${esc(instName(inst))}</span>${inst.hide?"":vs}${gear}</div>`}
// the live close rolls its changed digits (Animate UI's sliding number); hovering an older candle shows it plain
function cRoll(el,b,i,p){const t=fp(b.close),live=i===CH.bars.length-1&&!(p&&p.time!=null),k=S.sym+"|"+S.tf;
  if(!live||!window.cgMotion)return esc(t);const R=el._roll||(el._roll={});
  if(R.k!==k){Object.assign(R,{k,t,c:b.close,h:esc(t),at:0});return R.h}
  if(t===R.t)return Date.now()-R.at<450?R.h:esc(t);// keep a roll on screen until it has finished
  R.h=cgMotion.roll(R.t,t,b.close>=R.c);R.t=t;R.c=b.close;R.at=Date.now();return R.h}
// Dec 23 (speed): the legend and price texts change on every price tick. Rebuilding them with innerHTML made the phone restyle the
// whole legend each time (about a quarter of the work per tick in tests). morph() keeps the existing elements and changes only the
// text and attributes that differ; a part whose shape changed (a new indicator row, the rolling digits) is swapped on its own
const TPL=document.createElement("template");
function morph(el,h){if(el._h===h)return;el._h=h;TPL.innerHTML=h;mSync(el,TPL.content)}
function mSync(a,b){const A=a.childNodes,B=b.childNodes;
  if(A.length!==B.length){a.replaceChildren(...[...B].map(x=>x.cloneNode(true)));return}
  for(let i=0;i<A.length;i++){const x=A[i],y=B[i];
    if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName){a.replaceChild(y.cloneNode(true),x);continue}
    if(x.nodeType===3){if(x.data!==y.data)x.data=y.data;continue}
    if(x.nodeType!==1)continue;
    const ya=y.attributes,xa=x.attributes;
    for(let k=xa.length-1;k>=0;k--){const n=xa[k].name;if(!y.hasAttribute(n))x.removeAttribute(n)}
    for(let k=0;k<ya.length;k++){const t=ya[k];if(x.getAttribute(t.name)!==t.value)x.setAttribute(t.name,t.value)}
    mSync(x,y)}}
function legend(p){
  const el=q("#cg-legend");if(!el||!CH.bars.length)return;
  if(!p&&CH.hover&&CH.cmP)p=CH.cmP;/* Dec 28: after the finger lifts the crosshair stays, and so does its candle's O H L C ("only shows the latest candle") */
  let i=CH.bars.length-1;if(p&&p.time!=null&&CH.byTime.has(p.time))i=CH.byTime.get(p.time);
  const b=CH.bars[i];if(!b)return;// a stale index while another symbol loads
  const pr=CH.bars[i-1],ch=pr?b.close/pr.close-1:b.close/b.open-1,cls=b.close>=b.open?"u":"d";
  // Dec 24: with the phone sideways the first line ("6H · Binance") is hidden and funding and Inverted move onto the O H L C line
  // ("Remove that line entirely. Funding should be in the second line"); .lg-x shows only in that layout (style.css)
  const fx=frLeg().replace(/^ · /,""),ix=S.inv?'<span class="inv">Inverted</span>':"";
  let h=`<div class="lg1">${tf().l} · ${CH.src||""}${frLeg()}${S.inv?' · <span class="inv">Inverted</span>':""}</div><div class="lg2 ${cls}"><span>O<i>${fp(b.open)}</i></span><span>H<i>${fp(b.high)}</i></span><span>L<i>${fp(b.low)}</i></span><span>C<i>${cRoll(el,b,i,p)}</i></span><span><i>${ch>=0?"+":""}${(ch*100).toFixed(2)}%</i></span>${fx||ix?`<span class="lg-x">${fx}${fx&&ix?" · ":""}${ix}</span>`:""}</div>`;
  /* Dec 31: lower-panel indicators (RSI, MACD) are listed here too, under the chart's own, and no longer over their panel ("move it to
     the top left only on the main charts ... that RSI label on the RSI panel ... it is a little bit hiding the RSI graphs") */
  const main=S.inds.filter(x=>{const d=DEF(x.id);return d&&d.group!=="pane"}).concat(S.inds.filter(x=>{const d=DEF(x.id);return d&&d.group==="pane"}));
  if(main.length)h+=S.legFold?`<div class="lg-f"><button class="lg-b lg-fold" data-fold aria-label="Show indicators"><svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>${main.length}</button></div>`
    :`<div class="lg-ind">${main.map(x=>indRow(x,i,1)).join("")}<div class="lg-f"><button class="lg-b lg-fold" data-fold aria-label="Hide indicators"><svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></div>`;
  morph(el,h)// unchanged text is left alone
  // the small legends over the lower panels are gone (Dec 31, see above), except while the crosshair is on the chart: then each lower
  // panel shows its values at its top left, even with the list folded (Jan 2: "if I move in the crosshair on the line, I should see ...
  // the numbers of the levels in the left top in the RSI panel. Even if the ... RSI expand button is off")
  const plot=q(".cg-plot"),out=[];
  if(CH.hover&&CH.chart&&CH.panes){const ps=CH.chart.panes(),tops=paneTops();for(const inst of S.inds){if(!inst._pane||!ps[inst._pane]||inst.hide)continue;out.push([tops[inst._pane]+4,indRow(inst,i,2)])}}
  const old=[...plot.querySelectorAll(".cg-plg")];
  if(old.length!==out.length){old.forEach(x=>x.remove());out.forEach(([t,x])=>{const d=document.createElement("div");d.className="cg-legend cg-plg";d.style.top=t+"px";d.innerHTML=x;d._h=x;plot.appendChild(d)})}
  else out.forEach(([t,x],k)=>{const d=old[k];if(d.style.top!==t+"px")d.style.top=t+"px";morph(d,x)});
  grips()}
// Dec 20: the line above each lower panel no longer drags (a swipe meant for the chart kept resizing RSI). A small grip in the middle
// of that line is the only way to change a panel's height: drag it up for a taller panel, down for a shorter one.
/* each panel's top inside the chart area. Measuring the page on every frame made touch on the panels slow on phones (Dec 20), so the
   tops are measured once and again only when a panel's height or the chart's size changes */
let PT={k:"",t:[],x:0};
const psz=i=>{try{return CH.chart.paneSize(i)}catch(e){return null}};// a panel added a moment ago has no size until the chart lays it out
function paneTops(){const plot=q(".cg-plot"),ps=CH.chart.panes();let k=String(ps.length),fresh=false;
  for(let i=0;i<ps.length;i++){const z=psz(i);if(!z){fresh=true;break}k+=","+z.height+","+z.width}
  if(fresh||k!==PT.k){const top0=plot.getBoundingClientRect().top,t=[];let y=0;
    for(let i=0;i<ps.length;i++){const pe=ps[i].getHTMLElement&&ps[i].getHTMLElement();t.push(pe?pe.getBoundingClientRect().top-top0:y);y+=((psz(i)||{}).height||0)+1}
    PT={k:fresh?"":k,t,x:Math.round(plot.clientWidth/2)}}
  return PT.t}
function grips(){const plot=q(".cg-plot");if(!plot)return;const want=[];
  if(CH.chart&&CH.panes&&!D.tool&&!D.pend&&!q("#cg-card").classList.contains("drawing")){const ps=CH.chart.panes(),m=paneInsts(),tops=paneTops();
    for(let i=1;i<ps.length;i++){if(!m[i])continue;want.push({i,u:m[i].u,y:Math.round(tops[i]),x:PT.x})}}
  const old=[...plot.querySelectorAll(".cg-grip")];
  while(old.length>want.length)old.pop().remove();
  want.forEach((g,k)=>{let d=old[k];if(!d){d=document.createElement("div");d.className="cg-grip";d.setAttribute("role","separator");
      d.setAttribute("aria-orientation","horizontal");d.setAttribute("aria-label","Drag to change the panel height");d.innerHTML="<i></i>";plot.appendChild(d);gripDrag(d)}
    d._i=g.i;d._u=g.u;const t=g.y+"px",l=g.x+"px";if(d.style.top!==t)d.style.top=t;if(d.style.left!==l)d.style.left=l})}
function gripDrag(d){let st=null;
  d.addEventListener("pointerdown",e=>{if(e.button>0)return;e.preventDefault();e.stopPropagation();const inst=S.inds.find(x=>x.u===d._u);if(!inst)return;
    st={y:e.clientY,h:inst.ph||(CH.paneSet&&CH.paneSet[d._i])||PANE_DEF(),inst,raf:0};try{d.setPointerCapture(e.pointerId)}catch(x){}d.classList.add("on")});
  d.addEventListener("pointermove",e=>{if(!st)return;e.preventDefault();const H=q("#cg-chart").clientHeight;
    st.inst.ph=Math.round(Math.min(Math.max(40,st.h+(st.y-e.clientY)),Math.max(60,H*.7)));
    if(!st.raf)st.raf=requestAnimationFrame(()=>{if(st)st.raf=0;sizePanes()})});
  const end=()=>{if(!st)return;st=null;d.classList.remove("on");save();sizePanes()};
  d.addEventListener("pointerup",end);d.addEventListener("pointercancel",end);d.addEventListener("lostpointercapture",end)}
function symHead(){const n=q("#cg-nm"),nm=symName(S.sym);if(n&&n.textContent!==nm)n.textContent=nm;const b=lgB(S.sym);
  ["#cg-logo","#cg-wlb"].forEach(s=>{const l=q(s);if(l&&l.dataset.b!==b){l.textContent=b==="BTC"?"₿":b.replace(/^1000+/,"").slice(0,1);l.dataset.b=b}})}
function header(){symHead();const el=q("#cg-px");if(!el)return;if(!CH.bars.length){el.innerHTML="";return}const b=CH.bars[CH.bars.length-1];
  const c=CH.day?.chg,a=CH.day?.abs,cls=c==null?"":c>=0?"u":"d",sg=c>=0?"+":"";
  morph(el,`<span class="p ${cls}">${fp(b.close)}</span>${c!=null?`<span class="c ${cls}">${a!=null&&isFinite(a)?`<span class="a">${sg}${fp(a)} </span>`:""}(${sg}${(c*100).toFixed(2)}%)</span>`:""}`);
  document.title=CH.on?`${fp(b.close)} ${symLab(S.sym)} · Crypto Gann`:"Crypto Gann"}
function foldLegend(){// the arrow under the indicator list folds it up to "⌄ N", like TradingView
  const box=q("#cg-legend .lg-ind"),done=()=>{S.legFold=!S.legFold;quiet();legend()};
  if(box&&!S.legFold&&box.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
    const a=box.animate([{height:box.offsetHeight+"px",opacity:1},{height:"18px",opacity:.2}],{duration:180,easing:"ease-in"});box.style.overflow="hidden";a.onfinish=done}
  else{done();const b=q("#cg-legend .lg-ind");if(b&&b.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){b.style.overflow="hidden";b.animate([{height:"18px",opacity:.2},{height:b.offsetHeight+"px",opacity:1}],{duration:180,easing:"ease-out"}).onfinish=()=>b.style.overflow=""}}}
q("#cg-card")&&q("#cg-card").addEventListener("click",e=>{const s=e.target.closest("[data-set]"),d=e.target.closest("[data-del]");
  if(e.target.closest("[data-fold]")){e.stopPropagation();foldLegend();return}
  if(e.target.closest("[data-fr]")){e.stopPropagation();openFunding();return}
  const pf=e.target.closest("[data-pfold]");
  if(pf){e.stopPropagation();const x=S.inds.find(z=>z.u===+pf.dataset.pfold);if(x){x.fold=!x.fold;quiet();legend()}return}
  if(s){e.stopPropagation();openSettings(+s.dataset.set)}else if(d){e.stopPropagation();removeInd(+d.dataset.del)}});

/* ---------- indicator list & settings (sheet) ---------- */
// Dec 22: double-tap empty space on the price chart hides every indicator; a second double-tap brings the same ones back
// ("If I double tap there, the indicator just hides it, and then double tap again, bring back the indicators")
// Dec 22 (later): only the indicators in their own panel below (RSI, MACD ...); drawings, Cubes, Key levels and lines on the price
// chart stay ("only bring back and hide the indicators like rsi and macd which have different panel below")
function indsToggle(){const on=S.inds.filter(x=>!x.hide&&(DEF(x.id)||{}).group==="pane");if(on.length){S.indsOff=on.map(x=>x.u);on.forEach(x=>{x.hide=true})}
  else{const u=S.indsOff||[];if(!u.length)return;S.inds.forEach(x=>{if(u.includes(x.u))x.hide=false});S.indsOff=null}
  save();toolbar();buildInds();gannAttach();legend()}
function changed(id){save();toolbar();if(id==="gann")gannAttach();else buildInds();legend()}
function gannAttach(){// Cubes & Squares only draws on top of the candles, so turning it on or off leaves the chart as it is
  if(!CH.chart||!CH.main)return;if(CH.gp&&CH.gpOn){try{CH.gpOn.detachPrimitive(CH.gp)}catch(e){}CH.gpOn=null}
  const inst=S.inds.find(x=>x.id==="gann"&&!x.hide);
  if(inst){if(!CH.gp)CH.gp=new GannPrim();CH.gp.inst=inst;inst._pane=0;CH.main.attachPrimitive(CH.gp);CH.gpOn=CH.main;CH.gp.req&&CH.gp.req()}}
function addInd(id){const d=DEF(id);if(!d)return;if(id==="gann"&&!CH.ac)S.gannAuto=0;
  if(id==="gann"||id==="vol"||id==="lvl"||id==="astro"){const ex=S.inds.find(x=>x.id===id);if(ex){ex.hide=false;changed(id);if(id==="astro")setTimeout(()=>openSettings(ex.u),60);return ex}}
  const inst={u:uid++,id};if(id==="gann"&&S.gannP){inst.p={...S.gannP.p};inst.c=S.gannP.c&&[...S.gannP.c];if(S.gannP.cD)inst.cD=[...S.gannP.cD]}
  S.inds.push(inst);changed(id);if(id==="astro")setTimeout(()=>openSettings(inst.u),60);/* nothing shows until picked, so its switches open straight away */return inst}
function removeInd(u){const i=S.inds.findIndex(x=>x.u===u);if(i<0)return;const x=S.inds[i];
  if(x.id==="gann"){if(!CH.ac)S.gannAuto=0;S.gannP={p:x.p,c:x.c,cD:x.cD}}S.inds.splice(i,1);changed(x.id);if(q(".cg-sheet"))renderPicker()}
function sheet(title,body,wide){const re=!!q(".cg-sheet");closeSheet(true);const w=document.createElement("div");w.className="cg-sheet"+(re?" re":"");
  w.innerHTML=`<div class="cg-sh${wide?" wide":""}" role="dialog" aria-label="${esc(title)}"><i class="cg-grab" aria-hidden="true"></i><div class="cg-sh-h"><b>${esc(title)}</b><button class="cg-ib cg-x" aria-label="Close">✕</button></div><div class="cg-sh-b"></div></div>`;
  w.querySelector(".cg-sh-b").append(...[body].flat());let downOut=false;w.addEventListener("pointerdown",e=>{downOut=e.target===w});
  // close on a tap outside only when the finger also went down outside: a sheet that moves under the finger (keyboard opening) must not close
  w.onclick=e=>{if((e.target===w&&downOut)||e.target.closest(".cg-x"))closeSheet()};
  sheetSwipe(w.querySelector(".cg-sh"));
  document.body.appendChild(w);document.body.classList.add("cg-sheet-on");vvFit();return w}
// swipe a card down to close it (Dec 21: "want swipe down ... to close that card", the watchlist, •••, indicator and price alert cards and
// every other card). The card follows the finger; let go past 90 px, or flick, and it closes, otherwise it springs back. A drag starts only
// on a downward move while the list under the finger is scrolled to its top, so scrolling, sliders and sideways swipes work as before
function sheetSwipe(sh){if(!sh)return;let st=null;
  sh.addEventListener("touchstart",e=>{st=null;if(e.touches.length!==1)return;const t=e.target;
    if(t.closest&&t.closest('input[type=range],textarea,select,canvas,.cp-pop'))return;
    for(let n=t;n&&n!==sh;n=n.parentElement)if(n.scrollTop>0)return;
    st={y:e.touches[0].clientY,x:e.touches[0].clientX,t:Date.now(),on:false,dy:0}},{passive:true});
  sh.addEventListener("touchmove",e=>{if(!st)return;const dy=e.touches[0].clientY-st.y,dx=e.touches[0].clientX-st.x;
    if(!st.on){if(Math.abs(dy)<8&&Math.abs(dx)<8)return;if(dy<=0||Math.abs(dx)>dy){st=null;return}st.on=true;st.t=Date.now();st.y0=dy;sh.style.transition="none";closePal()}
    if(e.cancelable)e.preventDefault();const d=Math.max(0,dy-st.y0);st.v=(d-st.dy)/Math.max(1,Date.now()-(st.lt||st.t));st.lt=Date.now();st.dy=d;sh.style.transform=`translateY(${d}px)`},{passive:false});
  const end=()=>{const s=st;st=null;if(!s||!s.on)return;sh.style.transition="transform .2s ease";
    if(s.dy>90||(s.v||0)>.5&&s.dy>20){sh.style.transform=`translateY(${sh.offsetHeight+20}px)`;setTimeout(()=>{if(sh.isConnected)closeSheet(true)},190)}
    else{sh.style.transform="";setTimeout(()=>{sh.style.transition=""},220)}};
  sh.addEventListener("touchend",end);sh.addEventListener("touchcancel",end)}
// keep sheets inside the part of the screen the on-screen keyboard leaves free
function vvFit(){const w=q(".cg-sheet"),v=window.visualViewport;if(!w)return;
  if(!v){w.style.removeProperty("--vvh");w.style.removeProperty("--vvt");return}
  w.style.setProperty("--vvt",Math.max(0,v.offsetTop)+"px");w.style.setProperty("--vvh",v.height+"px");
  const a=document.activeElement;if(a&&w.contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName)&&v.height<innerHeight*.85)requestAnimationFrame(()=>a.scrollIntoView({block:"nearest"}))}
if(window.visualViewport){visualViewport.addEventListener("resize",vvFit);visualViewport.addEventListener("scroll",vvFit)}
// Typing on a touch screen: lift the sheet to the top half, whatever the browser reports about the keyboard.
// Some Android browsers and app wrappers (WebView) never report the keyboard, so measuring it alone is not enough.
const isTyping=e=>e&&/^(INPUT|TEXTAREA)$/.test(e.tagName)&&!/^(checkbox|radio|color|range|button|submit)$/.test(e.type);
const MQC=matchMedia("(pointer:coarse)"),coarse=()=>MQC.matches;
document.addEventListener("focusin",e=>{const w=e.target.closest&&e.target.closest(".cg-sheet");if(!w||!isTyping(e.target)||!coarse())return;
  w.classList.add("kb");const f=e.target;setTimeout(()=>{f.scrollIntoView({block:"nearest"});vvFit()},60);setTimeout(()=>f.scrollIntoView({block:"nearest"}),400)});
document.addEventListener("focusout",e=>{const w=e.target.closest&&e.target.closest(".cg-sheet");if(!w)return;
  setTimeout(()=>{if(!isTyping(document.activeElement)||!w.contains(document.activeElement))w.classList.remove("kb")},400)});
// a sheet that closes slides away as a copy that no code finds any more (class cg-sgh); one sheet replacing another swaps at once
function dropSheet(now){document.querySelectorAll(".cg-sgh").forEach(g=>g.remove());const w=q(".cg-sheet");if(!w)return;
  if(now||!window.cgMotion||cgMotion.still()){w.remove();return}
  w.classList.replace("cg-sheet","cg-sgh");w.classList.remove("re");w.setAttribute("aria-hidden","true");w.inert=true;
  const done=()=>w.remove();w.addEventListener("animationend",e=>{if(e.target===w.firstElementChild)done()});setTimeout(done,320)}
function closeSheet(now){closePal();if(typeof D!=="undefined"&&D.cfg)dSetEnd();dropSheet(now===true);document.body.classList.remove("cg-sheet-on");try{if(WV.on){wvDraw();wvLoad()}}catch(e){}}
const h2el=html=>{const t=document.createElement("template");t.innerHTML=html.trim();return t.content.firstElementChild};
const GROUPS=[["gann","Gann"],["over","On the price"],["pane","In their own panel"]];
let pickQ="";
function renderPicker(){
  const w=q(".cg-sheet .cg-pick");if(!w)return;const L=(window.IND||[]),qq=pickQ.trim().toLowerCase();
  const act=S.inds.map(x=>`<div class="pk-a"><span class="nm${x.hide?" off":""}">${esc(x.id==="gann"?"Gann Cubes & Squares":x.id==="vol"?"Volume":instName(x))}</span>
    <button class="pk-b" data-eye="${x.u}">${x.hide?"Show":"Hide"}</button>${x.id==="vol"?"":`<button class="pk-b" data-set="${x.u}">Settings</button>`}<button class="pk-b" data-del="${x.u}" aria-label="Remove">✕</button></div>`).join("");
  let list="";for(const[g,gn]of GROUPS){const it=L.filter(d=>d.group===g&&(!qq||(d.name+" "+(d.short||"")).toLowerCase().includes(qq)));if(!it.length)continue;
    list+=`<div class="pk-g">${gn}</div>`+it.map(d=>{const n=S.inds.filter(x=>x.id===d.id).length;return`<button class="pk-i" data-add="${d.id}"><span>${esc(d.name)}</span>${n?`<em>${n>1?n+" on":"On"}</em>`:"<em class=add>+ Add</em>"}</button>`}).join("")}
  w.querySelector(".pk-act").innerHTML=act?`<div class="pk-g">On your chart</div>${act}`:"";
  w.querySelector(".pk-list").innerHTML=list||`<div class="pk-none">Nothing matches “${esc(pickQ)}”.</div>`}
function openPicker(){
  const body=h2el(`<div class="cg-pick"><input class="pk-q" type="search" placeholder="Search, for example RSI or MACD" autocomplete="off"><div class="pk-act"></div><div class="pk-list"></div></div>`);
  sheet("Indicators",body,true);const inp=body.querySelector(".pk-q");inp.value=pickQ;inp.oninput=()=>{pickQ=inp.value;renderPicker()};
  body.onclick=e=>{const a=e.target.closest("[data-add]"),y=e.target.closest("[data-eye]"),s=e.target.closest("[data-set]"),dl=e.target.closest("[data-del]");
    if(a){const id=a.dataset.add,inst=addInd(id);if(id==="gann"&&inst){openSettings(inst.u);return}renderPicker();toast(`${DEF(id).short||DEF(id).name} added`)}
    else if(y){const x=S.inds.find(z=>z.u===+y.dataset.eye);if(x){x.hide=!x.hide;changed(x.id);renderPicker()}}
    else if(s){e.stopPropagation();openSettings(+s.dataset.set)}
    else if(dl){e.stopPropagation();removeInd(+dl.dataset.del)}};
  renderPicker();if(innerWidth>=700)inp.focus()}
function toast(t){let el=q(".cg-toast");if(!el){el=document.createElement("div");el.className="cg-toast";document.body.appendChild(el)}
  el.textContent=t;el.classList.add("on");clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove("on"),1400)}
/* ---------- colour palette with opacity, like TradingView (80 colours, a + for your own, an opacity bar) ---------- */
const PAL=[["#ffffff","#d1d4dc","#b2b5be","#9598a1","#787b86","#5d606b","#434651","#2a2e39","#131722","#000000"],
  ["#f23645","#ff9800","#ffeb3b","#4caf50","#089981","#00bcd4","#2962ff","#673ab7","#9c27b0","#e91e63"],
  ["#fccbcd","#ffe0b2","#fff9c4","#c8e6c9","#ace5dc","#b2ebf2","#bbd9fb","#d1c4e9","#e1bee7","#f8bbd0"],
  ["#faa1a4","#ffcc80","#fff59d","#a5d6a7","#70ccbd","#80deea","#90bff9","#b39ddb","#ce93d8","#f48fb1"],
  ["#f77c80","#ffb74d","#fff176","#81c784","#42bda8","#4dd0e1","#5b9cf6","#9575cd","#ba68c8","#f06292"],
  ["#f7525f","#ffa726","#ffee58","#66bb6a","#22ab94","#26c6da","#3179f5","#7e57c2","#ab47bc","#ec407a"],
  ["#b22833","#f57c00","#fbc02d","#388e3c","#056656","#0097a7","#1848cc","#512da8","#7b1fa2","#c2185b"],
  ["#801922","#e65100","#f57f17","#1b5e20","#00332a","#006064","#0c3299","#311b92","#4a148c","#880e4f"]];
function cParse(c){c=String(c||"").trim();let m8=/^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(c);if(m8)return{h:"#"+m8[1].toLowerCase(),a:parseInt(m8[2],16)/255};let m=/^#([0-9a-f]{6})$/i.exec(c);if(m)return{h:"#"+m[1].toLowerCase(),a:1};
  m=/^#([0-9a-f]{3})$/i.exec(c);if(m)return{h:"#"+m[1].split("").map(x=>x+x).join("").toLowerCase(),a:1};
  m=/rgba?\(([^)]+)\)/i.exec(c);if(m){const v=m[1].split(",").map(x=>parseFloat(x));return{h:"#"+v.slice(0,3).map(x=>Math.round(x).toString(16).padStart(2,"0")).join(""),a:v[3]==null?1:v[3]}}
  return{h:"#2962ff",a:1}}
const cJoin=(h,a)=>a>=.995?h:hexA(h,+a.toFixed(2));
const swatch=(ci,col,lab)=>`<button type="button" class="cp-sw" data-cp="${ci}" aria-label="${esc(lab||"Colour")}" style="--c:${col}"></button>`;
function openPal(btn,cur,op,done){// op: the opacity to show (0 to 1); done(hex, opacity)
  closePal();const host=btn.closest(".cg-sheet")||document.body;let{h}=cParse(cur);let a=op;
  const mine=(()=>{try{return JSON.parse(localStorage.getItem("cg-mycol")||"[]")}catch(e){return[]}})();
  const el=document.createElement("div");el.className="cp-pop";el.setAttribute("role","dialog");el.setAttribute("aria-label","Colour");
  const draw=()=>{el.innerHTML=`<div class="cp-g">${PAL.map((r,ri)=>r.map(c=>`<button type="button" class="cp-c${c===h?" on":""}${ri===1?" cp-gap":""}" data-col="${c}" style="--c:${c}" aria-label="${c}"></button>`).join("")).join("")}</div>
    <div class="cp-mine">${mine.map(c=>`<button type="button" class="cp-c${c===h?" on":""}" data-col="${c}" style="--c:${c}" aria-label="${c}"></button>`).join("")}<label class="cp-add" aria-label="Add your own colour">+<input type="color" value="${h}"></label></div>
    <div class="cp-ol">Opacity</div><div class="cp-op"><input type="range" min="0" max="100" step="1" value="${Math.round(a*100)}" style="--c:${h}" aria-label="Opacity"><input type="number" min="0" max="100" step="1" inputmode="numeric" value="${Math.round(a*100)}" aria-label="Opacity percent"><i>%</i></div>`};
  draw();host.appendChild(el);
  const place=()=>{const r=btn.getBoundingClientRect(),w=el.offsetWidth,H=el.offsetHeight,vh=window.visualViewport?.height||innerHeight;
    let x=Math.min(Math.max(8,r.right-w),innerWidth-w-8),y=r.bottom+6;if(y+H>vh-8)y=Math.max(8,r.top-H-6);el.style.left=x+"px";el.style.top=y+"px"};place();
  const send=()=>{btn.style.setProperty("--c",cJoin(h,a));done(h,a)};
  el.addEventListener("click",e=>{const c=e.target.closest("[data-col]");if(!c)return;e.preventDefault();h=c.dataset.col;send();el.querySelectorAll(".cp-c").forEach(x=>x.classList.toggle("on",x.dataset.col===h));el.querySelector("input[type=range]").style.setProperty("--c",h)});
  el.addEventListener("input",e=>{const t=e.target;
    if(t.type==="color"){h=t.value.toLowerCase();send()}
    else if(t.type==="range"||t.type==="number"){let v=parseFloat(t.value);if(isNaN(v))return;v=Math.max(0,Math.min(100,v));a=v/100;el.querySelectorAll(".cp-op input").forEach(x=>{if(x!==t)x.value=Math.round(v)});send()}});
  el.addEventListener("change",e=>{if(e.target.type==="color"){const c=e.target.value.toLowerCase();if(!PAL.flat().includes(c)&&!mine.includes(c)){mine.unshift(c);mine.length=Math.min(mine.length,9);try{localStorage.setItem("cg-mycol",JSON.stringify(mine))}catch(_){}draw();place()}}});
  setTimeout(()=>{PALX.off=e=>{if(!el.contains(e.target)&&e.target!==btn)closePal()};document.addEventListener("pointerdown",PALX.off,true)},0);PALX.el=el}
const PALX={el:null,off:null};
function closePal(){if(PALX.el){PALX.el.remove();PALX.el=null}if(PALX.off){document.removeEventListener("pointerdown",PALX.off,true);PALX.off=null}}
const wSel=(ci,cur)=>`<select class="st-w" data-w="${ci}" aria-label="Line thickness">${[1,1.5,2,3,4].map(v=>`<option value="${v}" ${v==cur?"selected":""}>${v} px</option>`).join("")}</select>`;
function openSettings(u){const inst=S.inds.find(x=>x.u===u),d=inst&&DEF(inst.id);if(!d)return;
  inst.p=inst.p||{};inst.c=inst.c||[];const p=instP(inst);let h="";
  if(d.id==="lvl"){
    h+=`<div class="st-g">Levels</div>`+d.params.filter(x=>x.b&&x.k!=="lab").map(x=>`<label class="st-r"><input type="checkbox" data-k="${x.k}" ${p[x.k]?"checked":""}><span>${esc(x.l)}</span></label>`).join("");
    h+=`<div class="st-g">Colour and thickness</div>`+d.cnames.map((n,ci)=>`<label class="st-r"><span>${esc(n)}</span>${swatch(ci,instC(inst,ci),n+" colour")}${wSel(ci,instW(inst,ci,1))}</label>`+opRow(inst,ci,n)).join("");
    h+=d.params.filter(x=>!x.b).map(nx=>`<label class="st-r"><span>${esc(nx.l)}</span><input type="number" inputmode="decimal" data-k="${nx.k}" value="${p[nx.k]}" min="${nx.min}" max="${nx.max}" step="${nx.step}"></label>`).join("");
    h+=`<div class="st-g">Display</div><label class="st-r"><input type="checkbox" data-k="lab" ${p.lab?"checked":""}><span>Show labels</span></label>`;
  }else if(d.id==="astro"){
    const ch=(k,t)=>`<label class="as-c"><input type="checkbox" data-k="${k}" ${p[k]?"checked":""}><span>${t}</span></label>`,row=a=>`<div class="as-g">${a.map(([k,t])=>ch(k,t)).join("")}</div>`,
      pl=(pre,ns)=>row(ns.map(n=>[pre+AB[n],ag(n)+" "+(n==="Rahu"?"Rahu / Ketu":n)]));
    h+=`<div class="st-g">Retrograde and direct</div>`+row([["sR","Retrograde"],["sD","Direct"]])+pl("s",["Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"]);
    h+=`<div class="st-g">Aspects</div>`+row([0,180,90,120,60].map(a=>["a"+a,ASPG[a]+AT+" "+{0:"Conjunction",180:"Opposition",90:"Square",120:"Trine",60:"Sextile"}[a]]))+pl("a",A9)+`<div class="as-n">One planet: all its aspects with the others. Two or more: only the aspects between them.</div>`;
    h+=`<div class="st-g">Sign changes</div>`+row([["iT","Tropical"],["iS","Sidereal (Lahiri)"]])+pl("i",["Sun","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","Rahu"]);
    h+=`<div class="st-g">Perihelion and aphelion</div>`+row([["oPh","Perihelion"],["oAh","Aphelion"]])+pl("o",["Mercury","Venus","Earth","Mars","Jupiter","Saturn","Uranus"]);
    h+=`<div class="st-g">Moon (1D and below)</div>`+row([["mPg","Perigee"],["mAg","Apogee"]]);
    h+=`<div class="st-g">Eclipses</div>`+row([["eS","Solar"],["eL","Lunar"]]);
    h+=`<div class="st-g">Display</div><label class="st-r"><input type="checkbox" data-k="lab" ${p.lab?"checked":""}><span>Show labels</span></label><div class="as-n">Each thing you turn on gets its own colour, shown on its chip. Tap near a line to see its name and time (IST). Solid: retrograde, conjunction, tropical, perihelion. Dashed: direct, sidereal, aphelion; opposition long dashes, square short, trine dash-dot, sextile dotted.</div>`;
  }else if(d.id==="gann"){
    const dkm=colors().dark;// colours and cube opacities shown and changed are the ones for the mode in use
    h+=`<div class="st-g">Levels${dkm?" (dark mode colours)":""}</div>`+GT.map(([k,n],ci)=>`<label class="st-r"><input type="checkbox" data-k="${k}" ${p[k]?"checked":""}><span>${d.cnames[ci]}${ci<3?" cube":""}</span>${swatch(ci,cJoin(cParse(gColI(inst,ci)).h,gOpI(p,Math.min(ci,3))),d.cnames[ci]+" colour")}</label>`).join("");
    h+=`<div class="st-g">Display</div>`+d.params.filter(x=>!GT.some(g=>g[0]===x.k)&&(dkm?!["opP","opS","opT"].includes(x.k):!x.dk)).map(x=>x.b?`<label class="st-r"><input type="checkbox" data-k="${x.k}" ${p[x.k]?"checked":""}><span>${esc(x.l)}</span></label>`:`<label class="st-r"><span>${esc(x.l)}</span><input type="number" inputmode="decimal" data-k="${x.k}" value="${p[x.k]}" min="${x.min}" max="${x.max}" step="${x.step}"></label>`).join("");
  }else{
    if(d.multi){const p2=instP(inst);h+=`<div class="st-g">Lines</div>`+Array.from({length:d.multi},(_,i)=>`<div class="st-r ma-r"><input type="checkbox" data-k="o${i+1}" ${p2["o"+(i+1)]?"checked":""} aria-label="Show line ${i+1}"><span>${d.short}</span><input type="number" inputmode="numeric" data-k="l${i+1}" value="${p2["l"+(i+1)]}" min="1" max="2000" step="1" aria-label="Line ${i+1} length">${swatch(i,instC(inst,i),"Line "+(i+1)+" colour")}${wSel(i,instW(inst,i,1.5))}</div>`).join("")}
    const ps0=d.multi?d.params.filter(x=>x.ma==null):d.params;
    if(ps0.length)h+=`<div class="st-g">Inputs</div>`+ps0.map(x=>x.b?`<label class="st-r"><input type="checkbox" data-k="${x.k}" ${p[x.k]?"checked":""}><span>${esc(x.l)}</span></label>`
      :x.opts?`<label class="st-r"><span>${esc(x.l)}</span><select data-k="${x.k}">${x.opts.map(o=>`<option ${o===p[x.k]?"selected":""}>${o}</option>`).join("")}</select></label>`
      :`<label class="st-r"><span>${esc(x.l)}</span><input type="number" inputmode="decimal" data-k="${x.k}" value="${p[x.k]}" min="${x.min}" max="${x.max}" step="${x.step}"></label>`).join("");
    const pl=(inst._r?inst._r.plots:[]).map((x,k)=>({n:x.n,ci:x.ci??k,t:x.t,w:x.w})).filter(x=>x.t!=="hist");const seen=new Set();
    const cs=d.multi?[]:pl.filter(x=>!seen.has(x.ci)&&seen.add(x.ci));
    if(cs.length)h+=`<div class="st-g">Colour and thickness</div>`+cs.map(x=>`<label class="st-r"><span>${esc(x.n)}</span>${swatch(x.ci,instC(inst,x.ci),x.n+" colour")}${wSel(x.ci,instW(inst,x.ci,x.w))}</label>`).join("");
  }
  h+=`<div class="st-btns"><button class="pk-b" data-act="reset">Reset</button><button class="pk-b" data-act="hide">${inst.hide?"Show":"Hide"}</button><button class="pk-b" data-act="del">Remove</button><button class="pk-b pri" data-act="done">Done</button></div>`;
  const body=h2el(`<div class="cg-set">${h}</div>`);
  if(d.id==="astro"){const sync=()=>{const C=astroCols(instP(inst)).chip;body.querySelectorAll(".as-c input").forEach(i=>{const c=C[i.dataset.k];if(c)i.nextElementSibling.style.setProperty("--cc",c);else i.nextElementSibling.style.removeProperty("--cc")})};sync();body.addEventListener("change",()=>setTimeout(sync,0))}sheet(d.id==="gann"?"Gann Cubes & Squares":instName(inst),body);
  let t=0;const apply=()=>{clearTimeout(t);t=setTimeout(()=>{save();if(d.id==="gann")gannAttach();else buildInds();legend();toolbar();const hd=q(".cg-sh-h b");if(hd&&d.id!=="gann")hd.textContent=instName(inst)},120)};
  const opSync=ci=>{const r=body.querySelector('[data-op="'+ci+'"]');if(r){const a=Math.round(lvlCol(instC(inst,ci)).a*100);r.value=a;const pc=r.parentNode.querySelector(".lv-pc");if(pc)pc.textContent=a+"%"}};
  body.oninput=body.onchange=e=>{const el=e.target;
    if(el.dataset.op!=null){const ci=+el.dataset.op,v=+el.value;let hx=lvlCol(instC(inst,ci)).h;if(hx[0]!=="#"){const m=/rgb\((\d+),(\d+),(\d+)\)/.exec(hx);hx="#"+[1,2,3].map(i=>(+m[i]).toString(16).padStart(2,"0")).join("")}
      inst.c=inst.c||[];inst.c[ci]=v>=100?hx:hx+Math.round(v/100*255).toString(16).padStart(2,"0");const pc=el.parentNode.querySelector(".lv-pc");if(pc)pc.textContent=v+"%";
      const sw=body.querySelector('[data-cp="'+ci+'"]');if(sw)sw.style.setProperty("--c",inst.c[ci]);apply();return}
    if(el.dataset.k){const x=d.params.find(z=>z.k===el.dataset.k);let v=el.type==="checkbox"?el.checked:el.tagName==="SELECT"?el.value:parseFloat(el.value);
      if(typeof v==="number"){if(isNaN(v))return;v=Math.min(x.max,Math.max(x.min,v))}inst.p[el.dataset.k]=v;apply()}
    if(el.dataset.inv!=null){inst.inv=el.checked;apply();return}
    if(el.dataset.c){inst.c[+el.dataset.c]=el.value;apply()}
    if(el.dataset.w){inst.w=inst.w||[];inst.w[+el.dataset.w]=parseFloat(el.value);apply()}};
  body.onclick=e=>{const sw=e.target.closest(".cp-sw");
    if(sw){e.preventDefault();const ci=+sw.dataset.cp;
      if(d.id==="gann"){const dkm=colors().dark&&ci<3,ok=(dkm?["opPD","opSD","opTD"]:["opP","opS","opT","op"])[Math.min(ci,3)];openPal(sw,cParse(gColI(inst,ci)).h,gOpI(instP(inst),Math.min(ci,3)),(hx,al)=>{if(dkm){inst.cD=inst.cD||[];inst.cD[ci]=hx}else inst.c[ci]=hx;inst.p[ok]=Math.max(5,Math.round(al*100));const n=body.querySelector(`[data-k="${ok}"]`);if(n)n.value=inst.p[ok];apply()})}
      else{const c0=cParse(instC(inst,ci));openPal(sw,c0.h,c0.a,(hx,al)=>{inst.c[ci]=cJoin(hx,al);if(d.id==="lvl")opSync(ci);apply()})}
      return}
    const a=e.target.closest("[data-act]");if(!a)return;const k=a.dataset.act;
    if(k==="reset"){inst.p={};inst.c=[];inst.w=[];delete inst.cD;changed(inst.id);openSettings(u)}
    else if(k==="hide"){inst.hide=!inst.hide;changed(inst.id);closeSheet()}
    else if(k==="del"){removeInd(u);closeSheet()}else closeSheet()}}

/* ---------- toolbar ---------- */
function setTf(k){if(S.tf===k||!allTfs().some(t=>t.k===k))return;CH.keep=RP.on?null:CH.fillKeep||snapView();S.tf=k;if(inLo(k))S.tfLo=k;if(inHi(k))S.tfHi=k;
  if(!inLo(k))S.tfW=2;else if(!inHi(k))S.tfW=1;save();toolbar();reload()}
const TGR=Object.entries(UNITS).map(([u,U])=>[U[0],t=>unitOf(t)===u]);
function openIntervals(){const body=h2el(`<div class="cg-iv"></div>`);sheet("Timeframes",body);
  let fresh=null,un="m",nv="";
  const draw=()=>{const all=allTfs();
    body.innerHTML=`<div class="iv-add"><div class="iv-at">Add custom interval</div><div class="iv-f"><input id="cg-ivn" type="number" inputmode="numeric" min="1" max="${UNITS[un][3]}" step="1" placeholder="Number" value="${esc(nv)}" aria-label="Number">
      <select id="cg-ivu" aria-label="Unit">${Object.entries(UNITS).map(([u,U])=>`<option value="${u}"${u===un?" selected":""}>${U[0].toLowerCase()}</option>`).join("")}</select><button class="iv-ab" data-addiv="1">Add</button></div><div class="iv-err" id="cg-iverr"></div></div>
      <div class="iv-tip">Tap an interval to use it. Tap the star to keep it on the timeframe wheel.</div>`
    +TGR.map(([g,f])=>{const ts=all.filter(f);return`<div class="st-g">${g}</div>`+ts.map(t=>{const fav=S.fav.includes(t.k);
    return`<div class="iv-r${t.k===S.tf?" on":""}${t.k===fresh?" new":""}"><button class="iv-n" data-go="${t.k}">${t.l}<span>${ivName(t)}${t.c?" · custom":""}</span></button>${t.c?`<button class="iv-x" data-delk="${t.k}" aria-label="Delete ${ivName(t)}">✕</button>`:""}<button class="iv-s${fav?" on":""}" data-star="${t.k}" aria-label="${fav?"Remove from":"Add to"} the timeframe wheel" aria-pressed="${fav}">${fav?"★":"☆"}</button></div>`}).join("")}).join("");
    const ni=q("#cg-ivn"),us=q("#cg-ivu");ni.oninput=()=>nv=ni.value;us.onchange=()=>{un=us.value;ni.max=UNITS[un][3]};
    ni.onkeydown=e=>{if(e.key==="Enter")add()};
    if(fresh){const r=body.querySelector(".iv-r.new");if(r)r.scrollIntoView({block:"nearest"})}};
  const add=()=>{const n=Math.floor(+q("#cg-ivn").value),u=q("#cg-ivu").value,U=UNITS[u],err=q("#cg-iverr");
    if(!n||n<1||n>U[3]){err.textContent=`Type a whole number from 1 to ${U[3]}.`;return}
    const k=n+u,have=allTfs().find(t=>t.k===k);
    if(have){fresh=k;nv="";draw();q("#cg-iverr").textContent=`${have.l} is already in the list.`;return}
    S.cust.push(k);if(!S.fav.includes(k))S.fav.push(k);save();toolbar();fresh=k;nv="";draw();q("#cg-iverr").textContent=`${mkTf(k).l} added to the timeframe wheel. Tap it to use it now.`};
  draw();
  body.onclick=e=>{const a=e.target.closest("[data-go]"),b=e.target.closest("[data-star]"),x=e.target.closest("[data-delk]");
    if(e.target.closest("[data-addiv]"))add();
    else if(x){const k=x.dataset.delk;S.cust=S.cust.filter(c=>c!==k);const i=S.fav.indexOf(k);if(i>=0)S.fav.splice(i,1);if(!S.fav.length)S.fav=FAV0.slice();
      save();if(S.tf===k){S.tf="1d";CH.keep=null;toolbar();reload()}else toolbar();draw()}
    else if(a){closeSheet();setTf(a.dataset.go)}
    else if(b){const k=b.dataset.star,i=S.fav.indexOf(k);if(i>=0){if(S.fav.length>1)S.fav.splice(i,1)}else S.fav.push(k);save();toolbar();draw()}}}
/* sideways timeframe wheel (Dec 20): above the coin and timeframe wheels. The timeframe in use sits in the middle; swipe left or right and
   the one that stops in the middle is picked (no pop-up list). Tap one to bring it to the middle. ✎ picks which ones, as many as you like */
const TW={pos:0,keys:[],anim:0};const TWW=45;// spacing at the middle (Dec 20: 20% closer than 56)
const TWS=1.25,TWA=.33,TWK=16;// swipe speed (25% faster), angle per step on the curve (radians): items bend away and close up toward the edges
function twKeys(){const A=allTfs(),ks=S.tfBar.filter(k=>A.some(t=>t.k===k));if(!ks.includes(S.tf)&&A.some(t=>t.k===S.tf))ks.push(S.tf);
  const sec=k=>A.find(t=>t.k===k).sec;return ks.sort((a,b)=>sec(a)-sec(b))}
function tfBar(){const el=q("#cg-tfb");if(!el)return;const A=allTfs(),ks=twKeys();
  if(!el.querySelector(".tfw")||ks.join()!==TW.keys.join()){TW.keys=ks;
    TW.lab=ks.map(k=>A.find(x=>x.k===k));// slots, not items: a short list repeats around the loop so both sides stay full
    el.innerHTML=`<div class="tfw" role="listbox" aria-label="Timeframe: swipe left or right, or tap one"><div class="tfw-in">${Array.from({length:2*TWK+1},()=>`<button type="button" class="tfw-i" role="option"></button>`).join("")}</div></div>`
      +`<button type="button" class="tfb-e" data-tfbe="1" aria-label="Choose the timeframes on this wheel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1L18 9a2.1 2.1 0 0 0-3-3L5 16z"/></svg></button>`;
    el.querySelector(".tfb-e").onclick=()=>tfBarEdit();twWire(el.querySelector(".tfw"));TW.pos=Math.max(0,ks.indexOf(S.tf));twDraw();return}
  const i=ks.indexOf(S.tf);if(i>=0&&!TW.drag&&!TW.anim&&twMod(Math.round(TW.pos))!==i)twTo(twNear(i,TW.pos),false);else twDraw()}
// the wheel loops (Dec 20): after the longest timeframe comes the shortest again, both ways. TW.pos runs freely; the item shown at the
// middle is keys[pos mod n], and each item is drawn at its nearest turn of the loop
const twN=()=>TW.keys.length||1,twMod=x=>((x%twN())+twN())%twN(),twNear=(i,p)=>{const n=twN();let d=twMod(i-p);if(d>n/2)d-=n;return p+d};
function twDraw(){const w=q("#cg-tfb .tfw");if(!w)return;const inn=w.firstElementChild,cw=w.clientWidth||300,Rr=Math.max(120,cw/2-14),A=TWW/Rr;// the curve fills the whole width (Dec 20: "Stretch it up to the end of the screen, both sides")
  const base=Math.round(TW.pos);
  inn.querySelectorAll(".tfw-i").forEach((b,j)=>{const abs=base+j-TWK,i=twMod(abs),dd=abs-TW.pos,a=dd*A,aa=Math.abs(a),vis=aa<A*.6||(aa<1.45&&Rr*(Math.sin(aa)-Math.sin(aa-A))>=22);// stop where the curve would crowd them// on a drum seen from the front: x = R·sin(angle)
    const t=TW.lab&&TW.lab[i];if(t&&b.dataset.tfb!==t.k){b.dataset.tfb=t.k;b.textContent=t.l;b.setAttribute("aria-label",ivName(t))}b.dataset.i=abs;
    b.style.visibility=vis?"":"hidden";if(vis){const x=Rr*Math.sin(a),sc=.62+.38*Math.cos(a);b.style.transform=`translateX(${(cw/2+x).toFixed(1)}px) translateX(-50%) scale(${sc.toFixed(3)})`}
    const d=Math.abs(dd),on=d<.5&&TW.keys[i]===S.tf;b.style.opacity=(d<.5?1:Math.max(.25,.62-(Math.abs(a)-A)*.35)).toFixed(2);
    b.classList.toggle("mid",d<.5);b.classList.toggle("on",on);b.setAttribute("aria-selected",on)})}
function twTo(i,pick){i=Math.round(i);const from=TW.pos,t0=performance.now(),dur=Math.min(380,140+Math.abs(i-from)*60);cancelAnimationFrame(TW.anim);
  let last=Math.round(from);
  const step=now=>{const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);TW.pos=from+(i-from)*e;if(Math.round(TW.pos)!==last){last=Math.round(TW.pos);if(pick)buzz()}twDraw();
    if(k<1)TW.anim=requestAnimationFrame(step);else{TW.anim=0;TW.pos=twMod(i);twDraw();const key=TW.keys[twMod(i)];if(pick&&key!==S.tf)setTf(key)}};
  TW.anim=requestAnimationFrame(step)}
function twWire(w){let g=null;
  w.addEventListener("pointerdown",e=>{if(e.button>0)return;cancelAnimationFrame(TW.anim);TW.anim=0;g={id:e.pointerId,x:e.clientX,p:TW.pos,moved:false,last:Math.round(TW.pos),hist:[[e.clientX,performance.now()]]};
    try{w.setPointerCapture(e.pointerId)}catch(x){}});
  w.addEventListener("pointermove",e=>{if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x;if(!g.moved&&Math.abs(dx)<6)return;g.moved=true;TW.drag=true;
    TW.pos=g.p-dx*TWS/TWW;
    const r=Math.round(TW.pos);if(r!==g.last){g.last=r;buzz()}
    g.hist.push([e.clientX,performance.now()]);if(g.hist.length>6)g.hist.shift();twDraw()});
  const up=e=>{if(!g||g.id!==e.pointerId)return;const G=g;g=null;TW.drag=false;try{w.releasePointerCapture(e.pointerId)}catch(x){}
    if(!G.moved){if(e.type!=="pointerup")return;const b=document.elementFromPoint(e.clientX,e.clientY)?.closest(".tfw-i");if(b)twTo(+b.dataset.i,true);return}
    const h=G.hist,a=h[0],z=h[h.length-1],dt=Math.max(1,z[1]-a[1]),v=(z[0]-a[0])/dt;// px per ms
    const fling=Math.abs(v)>.3?-v*TWS*180/TWW:0;twTo(Math.round(TW.pos+fling),true)};
  w.addEventListener("pointerup",up);w.addEventListener("pointercancel",up);
  w.addEventListener("touchmove",e=>{if(TW.drag&&e.cancelable)e.preventDefault()},{passive:false});
  // a mouse wheel or trackpad: one step per notch
  w.addEventListener("wheel",e=>{const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(Math.abs(d)<4)return;e.preventDefault();clearTimeout(TW.wt);
    TW.wt=setTimeout(()=>twTo(Math.round(TW.pos)+(d>0?1:-1),true),40)},{passive:false});
  new ResizeObserver(()=>twDraw()).observe(w)}
function tfBarEdit(){const body=h2el(`<div class="cg-set tfb-set"></div>`);sheet("Quick timeframes",body);
  const draw=()=>{const A=allTfs();body.innerHTML=`<p class="ds-note">Tick the timeframes for the sideways wheel above the coin wheel, as many as you like.</p>`
    +TGR.map(([g,f])=>{const ts=A.filter(f);return ts.length?`<div class="st-g">${g}</div>`+ts.map(t=>`<label class="st-r"><input type="checkbox" data-k="${t.k}"${S.tfBar.includes(t.k)?" checked":""}><span>${t.l}</span><span class="tfb-d">${ivName(t)}${t.c?" · custom":""}</span></label>`).join(""):""}).join("")
    +`<div class="st-btns"><button type="button" class="pk-b" data-cust="1">Add a custom interval</button><button type="button" class="pk-b" data-def="1">Reset</button><button type="button" class="pk-b pri" data-ok="1">Done</button></div>`};
  draw();
  body.onchange=e=>{const c=e.target.closest("[data-k]");if(!c)return;const k=c.dataset.k,A=allTfs();
    if(c.checked)S.tfBar.push(k);else S.tfBar=S.tfBar.filter(x=>x!==k);
    const sec=k=>(A.find(t=>t.k===k)||{sec:1e12}).sec;S.tfBar.sort((a,b)=>sec(a)-sec(b));save();tfBar()};
  body.onclick=e=>{if(e.target.closest("[data-ok]"))closeSheet();else if(e.target.closest("[data-cust]"))openIntervals();
    else if(e.target.closest("[data-def]")){S.tfBar=TFB0.slice();if(!S.cust.includes("10m"))S.cust.push("10m");save();toolbar();draw()}}}
function ivName(t){const n=parseInt(t.k),u=t.k.replace(/\d+/,"");
  const w={m:"minute",h:"hour",d:"day",w:"week",M:"month"}[u]||"";return`${n} ${w}${n>1?"s":""}`}
function fitAll(){if(!CH.chart)return;
  CH.chart.panes().forEach((p,i)=>{try{CH.chart.priceScale("right",i).applyOptions({autoScale:true})}catch(e){}
    try{p.getSeries().forEach(se=>{try{se.priceScale().applyOptions({autoScale:true})}catch(e){}})}catch(e){}});
  S.inds.forEach(i=>delete i.sc);quiet();syncAuto()}
function syncAuto(){if(!CH.chart)return;
  keepPaneScales();
  if(CH.main&&CH.bars.length){const h=CH.chart.paneSize(0).height,p=CH.main.coordinateToPrice(h/2);// safety net: never leave the candles off the scale
    if(p==null||!isFinite(p))CH.chart.priceScale("right",0).applyOptions({autoScale:true})}const a=CH.chart.priceScale("right",0).options().autoScale;
  document.querySelectorAll('[data-sc="auto"]').forEach(b=>b.classList.toggle("on",!!a));
  document.querySelectorAll('[data-sc="log"]').forEach(b=>b.classList.toggle("on",!!S.log));
  document.querySelectorAll('[data-sc="inv"]').forEach(b=>b.classList.toggle("on",!!S.inv))}
/* ---------- wheels: swipe up or down (or mouse wheel / arrow keys) to step, like TradingView's phone app ----------
   Two of them sit at the left of the bottom bar: coins of the selected watchlist, and the starred timeframes.
   Both loop, tick on each step, and show a large rolling list over the chart while you swipe. A plain tap opens the full list. */
// the timeframe wheel turns slower under the finger: 40% slower on iPhone and iPad, 20% slower on Android (the user found it too fast)
// the Android app (its WebView adds "CryptoGannApp/x" to the user agent) hides the phone's bars in full screen, and its swipe-up
// gesture strip then sits over the bottom of the page, so the bottom bar gets more room there (raised Dec 14: wheels hard to swipe)
if(/CryptoGannApp/.test(navigator.userAgent))document.documentElement.classList.add("cg-app");
const IOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1),ANDR=/Android/i.test(navigator.userAgent);
const TF_SLOW=IOS?1/0.6:ANDR?1/0.8:1;
// Two timeframe wheels (the user's split, Dec 13 night): the first runs up to 1M, the second 3D and longer, so 3D to 1M are on both.
// The wheel not in use is dimmed and keeps showing the last timeframe you used from its range; when both hold the timeframe,
// the one you turned last is the one in use (S.tfW).
const D3=259200,MO=2592000,tfSec=k=>{const t=allTfs().find(z=>z.k===k);return t?t.sec:0},inLo=k=>tfSec(k)<=MO,inHi=k=>tfSec(k)>=D3,
  isHi=k=>!inLo(k)||(inHi(k)&&S.tfW===2);
const tfLab=k=>{const t=allTfs().find(z=>z.k===k);return t?t.l:""};
// "15 minutes", "1 hour", "3 months": the words TradingView's wheel card uses
const tfLong=k=>{const m=/^(\d+)([smhdwM])$/.exec(k);if(!m)return tfLab(k);const n=+m[1],u={s:"second",m:"minute",h:"hour",d:"day",w:"week",M:"month"}[m[2]];return n+" "+u+(n===1?"":"s")};
const tfGo=(w,k)=>{const ch=S.tfW!==w;S.tfW=w;if(S.tf===k){if(ch){save();toolbar()}}else setTf(k)};
const WT={slow:TF_SLOW,id:"cg-wheel",list:[],i:0,off:0,row:20,lab:tfLab,now:()=>S.tf,cur:()=>inLo(S.tf)?S.tf:(S.tfLo&&inLo(S.tfLo)?S.tfLo:"1d"),go:k=>tfGo(1,k),pre:k=>bcPre(k),open:()=>openIntervals()};
const WT2={slow:TF_SLOW,id:"cg-wheel2",list:[],i:0,off:0,row:20,lab:tfLab,now:()=>S.tf,cur:()=>inHi(S.tf)?S.tf:(S.tfHi&&inHi(S.tfHi)?S.tfHi:"1w"),go:k=>tfGo(2,k),pre:k=>bcPre(k),open:()=>openIntervals()};
// the coin wheel: 30% slower on iPhone and iPad (Dec 14: "the ticker wheel is moving so fast ... make it 30% more slower")
const WS={slow:IOS?1/0.7:1,id:"cg-symw",list:[],i:0,off:0,row:20,sym:1,dead:14,lab:symShort,cur:()=>S.sym,go:k=>setSym(k),open:()=>openWatch()};
// swipe the coin wheel left or right to change the watchlist (Dec 17): the same card lists the watchlists, and the first coin of the new list opens
const WLC={id:"cg-wlc",list:[],i:0,i0:0,off:0,row:20,sym:1,lab:x=>x};
WS.side={keys:()=>S.wls.map(x=>x.n),cur:()=>S.wi,set:i=>{S.wi=i;save();const L=wl().s;if(L.length&&L[0]!==S.sym)setSym(L[0]);toolbar();if(!L.length)toast(wl().n+" is empty")}};
const WH=WT;// older name, kept for tests
const whMod=(W,n)=>{const L=W.list.length;return L?((n%L)+L)%L:0};
// a soft tick sound on each wheel step, at 7.5% volume (Dec 13: 20% was too loud, made a quarter of it, then 10% of that; Dec 14: too quiet to hear on iPhone, tried 10% and 70%, user heard 70% and chose "make it at 25%", then "make it even 70% lower") (Web Audio; browsers only allow it after a first tap on the page)
const SND={ctx:null,buf:null,vol:.06};// Dec 21: "Decrease timeframe wheel click sound by 60%" (was .075); Dec 23: "Double th volume of timeframe wheel sound tick" (.03 to .06)
/* Dec 31: YouTube stopped when the site opened on iPhone and iPad ("the YouTube video stays like it stops playing"): iOS gives the page
   its own sound session as soon as audio starts, so the "mix with other sound" setting is made before any audio, the tick sound wakes
   only when a wheel is touched, and it sleeps again 1.5 s after the last tick or when the app is hidden */
try{if(navigator.audioSession)navigator.audioSession.type="ambient"}catch(e){}
let sndT=0;const sndSleep=()=>{clearTimeout(sndT);try{if(SND.ctx&&SND.ctx.state==="running")SND.ctx.suspend().catch(()=>{})}catch(e){}};
document.addEventListener("visibilitychange",()=>{if(document.hidden)sndSleep()});
function sndInit(){try{if(!SND.ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;try{if(navigator.audioSession)navigator.audioSession.type="ambient"}catch(e){}const c=SND.ctx=new A(),n=Math.floor(c.sampleRate*.022),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);
    /* same sound as India Gann: 22 ms, 2.2 kHz, respects the silent switch */
    for(let i=0;i<n;i++){const t=i/c.sampleRate;d[i]=(Math.sin(2*Math.PI*2200*t)*.7+(Math.random()*2-1)*.3)*Math.exp(-t*320)}SND.buf=b}
  if(SND.ctx.state!=="running")SND.ctx.resume().catch(()=>{})}catch(e){}}
["pointerdown","touchend","click","keydown"].forEach(k=>document.addEventListener(k,e=>{if(k==="keydown"||(e.target.closest&&e.target.closest(".cg-wheel")))sndInit()},{capture:true,passive:true}));
function tickSnd(){const c=SND.ctx;if(!c||!SND.buf)return;if(c.state!=="running")c.resume().catch(()=>{});clearTimeout(sndT);sndT=setTimeout(sndSleep,1500);if(c.state!=="running")return;try{const s=c.createBufferSource(),g=c.createGain();g.gain.value=SND.vol;s.buffer=SND.buf;s.connect(g);g.connect(c.destination);s.start()}catch(e){}}
function hap(){try{if(navigator.vibrate&&navigator.vibrate(8))return;const l=q(".wh-hap");if(l)l.click()}catch(e){}}
function buzz(){tickSnd();// a light tick on each step: vibration on Android; on iPhone (iOS 18+) Safari ticks when a switch control is toggled, so we toggle a hidden one
  hap()}

// Dec 25: every button gives the same short haptic tick as the wheels (Android vibration; iPhone via the hidden switch), without the wheel sound
document.addEventListener("pointerdown",e=>{const b=e.target.closest&&e.target.closest("button,[role=button],.mo-c,.tvb-b");if(b&&!b.disabled&&!b.closest(".cg-wheel"))hap()},true);
function wheel(W,keys){const w=q("#"+W.id);if(!w)return;W.list=keys.slice();W.i=Math.max(0,W.list.indexOf(W.cur()));W.off=0;whDraw(W);
  if(w._on)return;w._on=1;let y0=null,i0=0,moved=0,t=0,x0=0,mode=0;
  const step=(d,pop)=>{if(W.list.length<2)return false;if(pop)whShow(W,1);W.i=whMod(W,W.i+d);W.off=0;whDraw(W);buzz();if(pop)whShow(W,0);return true};
  const now=()=>W.now?W.now():W.cur(),commit=()=>{const k=W.list[W.i];if(k&&k!==now())W.go(k)};
  w.addEventListener("pointerdown",e=>{if(e.target.closest(".wh-hap"))return;y0=e.clientY;x0=e.clientX;mode=0;w._hd=0;i0=W.i;moved=0;w._d=0;w.setPointerCapture(e.pointerId);w.classList.add("drag")});
  w.addEventListener("pointermove",e=>{if(y0==null)return;const dy=e.clientY-y0,dx=e.clientX-x0;
    if(W.side&&!mode&&!moved&&Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)*1.3&&W.side.keys().length>1){mode="h";moved=1;WLC.list=W.side.keys();WLC.i0=WLC.i=Math.min(W.side.cur(),WLC.list.length-1);whShow(WLC,1)}
    if(mode==="h"){const S1=19,d=-Math.round(dx/S1);if(d!==w._hd){w._hd=d;buzz()}WLC.i=whMod(WLC,WLC.i0+d);WLC.off=Math.max(-WLC.row,Math.min(WLC.row,(dx+d*S1)*WLC.row/S1));whDraw(WLC);return}
    if(W.list.length<2)return;if(!moved&&Math.abs(dy)>(W.dead||4)&&(!W.side||Math.abs(dy)>12||Math.abs(dy)>=Math.abs(dx)*.8)){moved=1;whShow(W,1);if(W.dead){y0+=Math.sign(dy)*W.dead;return}}if(!moved)return;
    /* W.dead (Dec 29, coin wheel, as India PR 137; user: "Even if my finger is moving little bit while touching it to search ... it just goes to the new ticker"):
       the finger has to move this far before the wheel turns, and the turn starts from there, so a shaky tap stays a tap */
    // finger up = the next item slides into the middle
    // W.slow: more finger travel per step, so the list turns slower
    const P=W.row*(W.slow||1),d=-Math.round(dy/P),n=whMod(W,i0+d);if(d!==w._d){w._d=d;buzz();clearTimeout(w._pf);if(W.pre)w._pf=setTimeout(()=>W.pre(W.list[n]),120)}W.i=n;W.off=Math.max(-W.row,Math.min(W.row,(dy+d*P)/(W.slow||1)));whDraw(W)});
  const end=e=>{if(y0==null)return;w.classList.remove("drag");y0=null;
    if(mode==="h"){mode=0;w._tap=false;WLC.off=0;whShow(WLC,0);if(WLC.i!==WLC.i0)W.side.set(WLC.i);return}
    w._tap=!moved&&e.type==="pointerup";if(!moved)return;// no redraw on a tap: the click needs the same element under the finger
    clearTimeout(w._pf);W.off=0;whDraw(W);whShow(W,0);if(W.list[W.i]!==now())buzz(1);commit()};
  w.addEventListener("pointerup",end);w.addEventListener("pointercancel",end);
  // a plain tap opens the full list; on the click (not on pointerup), so the same tap can't land on the sheet that opens
  w.addEventListener("click",()=>{if(w._tap){w._tap=false;W.open()}});
  w.addEventListener("wheel",e=>{e.preventDefault();if(Math.abs(e.deltaY)<2)return;const now=Date.now();if(now-(w._wt||0)<120)return;w._wt=now;
    if(step(e.deltaY>0?1:-1,1)){clearTimeout(t);t=setTimeout(commit,260)}},{passive:false});
  w.addEventListener("keydown",e=>{if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();if(step(e.key==="ArrowDown"?1:-1,1)){clearTimeout(t);t=setTimeout(commit,260)}}
    else if(e.key==="Enter"||e.key===" "){e.preventDefault();W.open()}})}
function whDraw(W){W=W||WT;const w=q("#"+W.id),L=W.list;if(w)w.querySelector(".wh-in").innerHTML=[-2,-1,0,1,2].map(d=>{const k=L.length<2&&d?null:L[whMod(W,W.i+d)];return`<div class="wh-r${d?"":" on"}" style="transform:translateY(${d*W.row+W.off}px)">${k?esc(W.lab(k)):""}</div>`}).join("");
  // the same list, large, over the middle of the chart while you swipe
  // TradingView-style card: full names, left aligned, the one in use bold, the others fading with distance
  const o=q("#cg-whov");if(o&&o.classList.contains("on")&&o._w===W){const R=22,f=R/W.row,lab=W.sym?W.lab:tfLong;
    o.querySelector(".whov-in").innerHTML=[-4,-3,-2,-1,0,1,2,3,4].map(d=>{const k=L.length<2&&d?null:L[whMod(W,W.i+d)];const y=d*R+W.off*f,x=Math.abs(y)/R,a=Math.max(0,1-.27*x),sc=1-Math.min(1,x)*.12;
      return`<div class="whov-r${d?"":" on"}" style="transform:translateY(${y.toFixed(1)}px) scale(${sc.toFixed(3)});opacity:${a.toFixed(2)}">${k?esc(lab(k)):""}</div>`}).join("")}}
function whShow(W,on){if(typeof W!=="object"){on=W;W=WT}let o=q("#cg-whov");const plot=q(".cg-plot");if(!plot)return;
  if(!o){o=document.createElement("div");o.id="cg-whov";o.className="cg-whov";o.setAttribute("aria-hidden","true");o.innerHTML='<div class="whov-band"></div><div class="whov-in"></div>';plot.appendChild(o)}
  clearTimeout(o._t);if(on){// a small card in the middle, its foot just inside the top of the lowest panel (RSI), like TradingView
    if(!o.classList.contains("on")){let h=28;try{const ps=CH.chart.panes();h=CH.chart.timeScale().height()+(ps.length>1?ps[ps.length-1].getHeight()-40:12)}catch(e){}
      o.style.setProperty("--whb",Math.round(Math.max(36,Math.min(plot.clientHeight-200,h)))+"px")}
    o._w=W;o.classList.toggle("sym",!!W.sym);o.classList.add("on");whDraw(W)}else o._t=setTimeout(()=>o.classList.remove("on"),120)}

/* ---------- coins and watchlists ---------- */
const wl=()=>S.wls[S.wi]||S.wls[0];
function setSym(k){if(!k||k===S.sym)return;stopLive();S.sym=k;save();CH.keep=null;CH.fund=null;fundUI();CH.day=null;CH.bars=[];
  D.sel=null;D.pend=null;D.tool=null;dload();histReset();header();toolbar();drawUI();if(CH.chart)reload()}
window.chartSym=setSym;
let ALL=null;// every Binance coin traded against USDT, for the search
async function allSyms(){if(ALL)return ALL;let err;
  for(const h of BN_REST){try{const j=await getJSON(`${h}/api/v3/ticker/price`);
    ALL=j.map(x=>x.symbol).filter(s=>/USDT$/.test(s)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(s)&&!/^(USDC|FDUSD|TUSD|BUSD|DAI|USDP|EUR|AEUR)USDT$/.test(s));return ALL}catch(e){err=e}}throw err}
async function tickers(list0){const o0={};
  for(const k of list0){const p=spec(k);if(!p||p.live)continue;try{const r=(await hfile(p)).rows,a=r[r.length-1],b=r[r.length-2];o0[k]={p:a[4],c:b?a[4]/b[4]-1:0}}catch(e){}}
  for(const k of list0){if(!isFut(k))continue;try{const j=await getJSON(`${FAPI}/fapi/v1/ticker/24hr?symbol=${spec(k).live}`);o0[k]={p:+j.lastPrice,c:+j.priceChangePercent/100}}catch(e){}}
  const o1=await tickersBn(list0.filter(k=>(!spec(k)||spec(k).live)&&!isFut(k)));return{...o1,...o0}}
async function tickersBn(list0){const real=k=>spec(k)?spec(k).live:api(k),list=[...new Set(list0.map(real))];if(!list.length)return{};
  for(const h of BN_REST){try{const j=await getJSON(`${h}/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(list))}`);
    const o={};j.forEach(x=>o[x.symbol]={p:+x.lastPrice,c:+x.priceChangePercent/100});list0.forEach(k=>{if(o[real(k)])o[k]=o[real(k)]});return o}catch(e){}}return{}}
function searchSyms(qy,all){const Q=qy.trim().toUpperCase().replace(/[^A-Z0-9]/g,"");if(!Q)return[];
  const byName=Object.entries(NAMES).filter(([,n])=>n.toUpperCase().includes(qy.trim().toUpperCase())).map(([b])=>b+"USDT");
  const a=all.filter(s=>s.startsWith(Q)),b=all.filter(s=>!s.startsWith(Q)&&s.includes(Q));
  const sp=Object.keys(SPEC).filter(k=>(k+" "+SPEC[k].lab+" "+SPEC[k].nm+(k==="BTCHIST"?" BTC bitcoin":SPEC[k].kw?" "+SPEC[k].kw:" ETF blackrock")).toUpperCase().includes(qy.trim().toUpperCase()));
  return[...new Set([...sp,...byName.filter(s=>all.includes(s)),...a.sort((x,y)=>x.length-y.length),...b])].slice(0,30)}
function openWatch(){const body=h2el(`<div class="cg-wl"></div>`);sheet("Watchlists",body);
  let mode=null,qy="",px={},found=[],delAsk=false;
  const coin=s=>{const b=lgB(s);return`<span class="wl-lg" data-b="${esc(b)}">${b==="BTC"?"₿":esc(b.replace(/^1000+/,"").slice(0,1))}</span>`};
  const draw=()=>{const L=wl(),inL=s=>L.s.includes(s);
    body.innerHTML=`<div class="wl-lists">${S.wls.map((x,i)=>`<button class="wl-ch${i===S.wi?" on":""}" data-wi="${i}">${esc(x.n)}<span>${x.s.length}</span></button>`).join("")}<button class="wl-ch add" data-wact="new">+ New list</button></div>
      ${mode?`<div class="wl-name"><input class="pk-q" id="cg-wln" type="text" maxlength="30" placeholder="List name" value="${mode==="ren"?esc(L.n):""}" aria-label="List name"><button class="pk-b pri" data-wact="save">${mode==="ren"?"Rename":"Create"}</button><button class="pk-b" data-wact="cancel">Cancel</button></div>`
        :`<div class="wl-acts"><button class="pk-b" data-wact="ren">Rename</button><button class="pk-b" data-wact="copy">+ Another ${esc(symLab(api(S.sym)))} chart</button>${Object.keys(SPEC).filter(k=>!inL(k)).map(k=>`<button class="pk-b" data-sp="${k}">+ ${esc(SPEC[k].lab)} chart</button>`).join("")}${S.wls.length>1?`<button class="pk-b" data-wact="del">${delAsk?"Delete this list?":"Delete list"}</button>`:""}</div>`}
      <input class="pk-q" id="cg-wlq" type="search" placeholder="Add a coin: search BTC, ETH, Solana…" value="${esc(qy)}" aria-label="Search coins" autocomplete="off">
      ${qy?`<div class="wl-res">${found.length?found.map(s=>`<button class="pk-i" data-tog="${s}">${coin(s)}<span class="wl-sy"><b>${esc(symLab(s))}</b><span>${esc(symName(s))}</span></span><em class="${inL(s)?"":"add"}">${inL(s)?"✓ In list":"+ Add"}</em></button>`).join(""):`<div class="pk-none">${ALL?"No coin matches.":"Loading the coin list…"}</div>`}</div>`:""}
      <div class="wl-rows">${L.s.length?L.s.map((s,i)=>{const t=px[s];return`<div class="wl-r${s===S.sym?" on":""}"><button class="wl-go" data-go="${s}">${coin(s)}<span class="wl-sy"><b>${esc(symLab(s))}</b><span>${esc(symName(s))}</span></span>
        <span class="wl-p">${t?fp(t.p):""}<i class="${t&&t.c>=0?"u":"d"}">${t?(t.c>=0?"+":"")+(t.c*100).toFixed(2)+"%":""}</i></span></button>
        <button class="wl-mv" data-up="${i}" aria-label="Move ${esc(s)} up"${i?"":" disabled"}>▲</button><button class="wl-x" data-rm="${s}" aria-label="Remove ${esc(symLab(s))}">✕</button></div>`}).join("")
        :`<div class="pk-none">This list is empty. Search above to add coins.</div>`}</div>
      <div class="iv-tip">Swipe the coin wheel at the bottom left to step through the selected list.</div>`;
    const sq=q("#cg-wlq");sq.oninput=()=>{qy=sq.value;find()};
    const n=q("#cg-wln");if(n){n.onkeydown=e=>{if(e.key==="Enter")act("save")};setTimeout(()=>n.focus(),30)}};
  const keep=()=>{const a=document.activeElement,id=a&&a.id,pos=a&&a.selectionStart;draw();if(id){const b=q("#"+id);if(b){b.focus();try{b.setSelectionRange(pos,pos)}catch(e){}}}};
  const find=async()=>{if(!qy.trim()){found=[];keep();return}try{const all=await allSyms();found=searchSyms(qy,all)}catch(e){found=[]}keep()};
  const prices=async()=>{const o=await tickers(wl().s);Object.assign(px,o);if(q(".cg-wl")===body)keep()};
  const act=k=>{const L=wl();
    if(k==="copy"){// a new chart of the coin in use, with its own drawings
      const a=api(S.sym),used=new Set(S.wls.flatMap(x=>x.s).concat(S.sym));let n=2;while(used.has(a+"."+n)&&n<99)n++;const k2=a+"."+n;
      if(!L.s.includes(S.sym))L.s.push(S.sym);L.s.splice(L.s.indexOf(S.sym)+1,0,k2);save();closeSheet();setSym(k2);toast(`${symLab(k2)} added to ${L.n}: draw on it separately`);return}
    if(k==="new"){mode="new"}else if(k==="ren"){mode="ren"}else if(k==="cancel"){mode=null}
    else if(k==="save"){const v=(q("#cg-wln").value||"").trim().slice(0,30);if(!v)return;if(mode==="new"){S.wls.push({n:v,s:[]});S.wi=S.wls.length-1}else L.n=v;mode=null;save();toolbar()}
    draw()};
  body.onclick=e=>{const sp=e.target.closest("[data-sp]");if(sp){const k=sp.dataset.sp,L=wl();if(!L.s.includes(k))L.s.push(k);save();toolbar();closeSheet();setSym(k);toast(`${symLab(k)} added to ${L.n}`);return}
    const a=e.target.closest("[data-wact]"),c=e.target.closest("[data-wi]"),g=e.target.closest("[data-go]"),t=e.target.closest("[data-tog]"),r=e.target.closest("[data-rm]"),u=e.target.closest("[data-up]");
    if(a){const k=a.dataset.wact;if(k==="del"){if(!delAsk){delAsk=true;draw();setTimeout(()=>{if(delAsk){delAsk=false;if(q(".cg-wl")===body)draw()}},3000);return}
      delAsk=false;const gone=wl().n;S.wls.splice(S.wi,1);S.wi=0;save();toolbar();draw();prices();toast(`${gone} deleted`);return}act(k)}
    else if(c){S.wi=+c.dataset.wi;mode=null;save();toolbar();draw();prices()}
    else if(g){closeSheet();setSym(g.dataset.go)}
    else if(t){const s=t.dataset.tog,L=wl().s,i=L.indexOf(s);if(i>=0)L.splice(i,1);else{L.push(s);toast(`${symLab(s)} added to ${wl().n}`)}save();toolbar();keep();prices()}
    else if(r){const L=wl().s,i=L.indexOf(r.dataset.rm);if(i>=0)L.splice(i,1);save();toolbar();draw()}
    else if(u){const L=wl().s,i=+u.dataset.up;if(i>0){[L[i-1],L[i]]=[L[i],L[i-1]];save();toolbar();draw()}}};
  draw();prices();allSyms().catch(()=>{})}

/* ---------- Watchlist tab: the selected list with prices; tap a coin to chart it ---------- */
const WV={on:false,px:{},tm:null};
const wvCoin=s=>{const b=lgB(s);return`<span class="wl-lg" data-b="${esc(b)}">${b==="BTC"?"₿":esc(b.replace(/^1000+/,"").slice(0,1))}</span>`};
function wvDraw(){const el=q("#wv");if(!el)return;const W=wl();
  el.innerHTML=`<div class="wv-h"><h2>Watchlist</h2><button class="chip wv-edit">Edit lists</button></div>
<div class="wv-tabs">${S.wls.map((w,i)=>`<button class="chip wv-t${i===S.wi?" on":""}" data-i="${i}">${esc(w.n)} <span class="wv-c">${w.s.length}</span></button>`).join("")}<button class="chip wv-new" aria-label="New watchlist">＋ New</button></div>
<div class="wv-l">${W.s.length?W.s.map(s=>{const t=WV.px[s];return`<button class="stock wv-r${s===S.sym?" cur":""}" data-s="${esc(s)}">${wvCoin(s)}<div class="grow"><div class="sy">${esc(symLab(s))}</div><div class="nmx">${esc(symName(s))}</div></div><div class="px">${t?`<span class="wv-p">${fp(t.p)}</span><br><span class="chg ${t.c>=0?"up":"dn"}">${t.c>=0?"+":""}${(t.c*100).toFixed(2)}%</span>`:`<span class="wv-p sub">…</span>`}</div></button>`}).join("")
  :`<div class="empty">${esc(W.n)} is empty. Add coins below, or tap ☆ on the Chart tab.</div>`}</div>
<div class="wv-ft"><button class="chip wv-add">＋ Add coins</button>${W.s.length?`<button class="chip wv-ref" aria-label="Refresh prices">↻ Refresh</button>`:""}</div>
<div class="sub wv-tip">Tap a coin to open its chart. On the Chart tab, swipe the coin name at the bottom left to step through this list.</div>`;
  const t=el.querySelector(".wv-t.on");if(t)t.scrollIntoView({block:"nearest",inline:"nearest"})}
async function wvLoad(){const o=await tickers(wl().s);Object.assign(WV.px,o);if(WV.on)wvDraw()}
function wvOpen(){WV.on=true;wvDraw();wvLoad();clearInterval(WV.tm);WV.tm=setInterval(()=>{if(WV.on&&!document.hidden)wvLoad()},3e4)}
function wvStop(){WV.on=false;clearInterval(WV.tm);WV.tm=null}
document.addEventListener("click",e=>{const el=q("#wv");if(!el||!el.contains(e.target))return;
  const t=e.target.closest(".wv-t");if(t){S.wi=+t.dataset.i;save();toolbar();wvDraw();wvLoad();return}
  if(e.target.closest(".wv-new")){S.wls.push({n:`Watchlist ${S.wls.length+1}`,s:[]});S.wi=S.wls.length-1;save();toolbar();wvDraw();toast("New list added. Tap Edit lists to rename it.");return}
  if(e.target.closest(".wv-edit")||e.target.closest(".wv-add")){openWatch();if(e.target.closest(".wv-add")){const f=q("#cg-wlq");if(f)f.focus();else setTimeout(()=>{const g=q("#cg-wlq");if(g)g.focus()},60)}return}// focus in the same tap, or a phone won't open the keyboard (Dec 21)
  if(e.target.closest(".wv-ref")){wvLoad();return}
  const r=e.target.closest(".wv-r");if(r){setSym(r.dataset.s);const b=q('nav button[data-v="chart"]');if(b)b.click()}});

/* ---------- undo / redo: indicators, drawings and chart settings ---------- */
function snapState(){return JSON.stringify({inds:S.inds,draw:CH.draw?CH.draw.list:[],type:S.type,log:!!S.log,inv:!!S.inv},(k,v)=>k[0]==="_"?undefined:v)}
function rec(){if(HI.mute||!HI.st.length)return;clearTimeout(HI.t);HI.t=setTimeout(recNow,300)}
function recNow(){clearTimeout(HI.t);HI.t=0;if(HI.mute||!HI.st.length)return;const s=snapState();if(HI.st[HI.i]===s)return;
  HI.st=HI.st.slice(0,HI.i+1);HI.st.push(s);if(HI.st.length>51)HI.st.shift()/* Jan 2: the last 50 changes can be undone ("that undo can go up to 40-50") */;HI.i=HI.st.length-1;undoUI()}
function histReset(){clearTimeout(HI.t);HI.st=[snapState()];HI.i=0;undoUI()}
function undoUI(){const u=q("#cg-undo"),r=q("#cg-redo");if(u)u.disabled=HI.i<=0;if(r){r.disabled=HI.i>=HI.st.length-1;r.hidden=r.disabled}}
function undo(d){if(HI.t)recNow();const j=HI.i+d;if(j<0||j>=HI.st.length)return;HI.i=j;const o=JSON.parse(HI.st[j]);
  HI.mute=1;try{const v=snapView(),ty=o.type!==S.type;if(CH.chart)clearInds();
    S.inds=o.inds||[];S.type=o.type;S.log=o.log;S.inv=o.inv;uid=Math.max(uid,...S.inds.map(x=>x.u||0))+1;save();
    D.list=o.draw||[];D.sel=null;D.pend=null;dsave();
    if(CH.chart&&CH.main){if(ty){mainSeries();drawAll()}buildInds(false);CH.chart.priceScale("right",0).applyOptions(scaleOpts());restoreView(v,true)}
    toolbar();drawUI();redraw();legend()}finally{HI.mute=0}
  undoUI();toast(d<0?"Undone":"Redone")}

/* ---------- more: chart type, price column, Cubes, timeframes ---------- */
// Dec 20: ••• › Theme › Dark puts the whole site on the black Noir theme (the chart, its panels and sheets go dark); Light goes back to the
// light theme used before. The site's own theme picker (header) still has every theme.
function setDark(on){const cur=document.documentElement.getAttribute("data-theme")||"pista",isD=["night","noir"].includes(cur);if(on===isD)return;
  try{if(on)localStorage.setItem("cg-theme-light",cur)}catch(e){}
  let back="pista";try{back=localStorage.getItem("cg-theme-light")||"pista"}catch(e){}
  if(window.applyTheme)applyTheme(on?"noir":back);COL=null;chartTheme();redraw()}
// Dec 22: a light/dark button at the chart's top right, beside the Nostr sync button ("one button at the very top right beside the
// nostr sync button ... I can turn off the dark and light mode")
(function(){const pl=q("#cg-card .cg-plot");if(!pl||q("#cg-thm"))return;const b=document.createElement("button");b.id="cg-thm";b.type="button";
  const SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
    MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/></svg>';
  const ic=()=>{const d=["night","noir"].includes(document.documentElement.getAttribute("data-theme"));b.title=d?"Light mode":"Dark mode";b.setAttribute("aria-label",b.title);b.innerHTML=d?SUN:MOON};
  b.onclick=()=>{buzz();setDark(!["night","noir"].includes(document.documentElement.getAttribute("data-theme")));ic()};/* Dec 23: tick on tap ("Add ticking sound to dark light mode button amd candle line button"); Dec 24: buzz() adds a light vibration, as Apple pairs sounds with haptics */pl.appendChild(b);ic();
  try{new MutationObserver(ic).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]})}catch(e){}})();
// Dec 22: the light/dark button and a candle/line button sit in the price column at the top right ("Need a option to convert chart
// into candle and line with a button here ... put that light and dark button here on the price column")
(function(){const pl=q("#cg-card .cg-plot");if(!pl||q("#cg-cty"))return;const b=document.createElement("button");b.id="cg-cty";b.type="button";
  // Dec 23: the same button again at the top right of the first indicator panel, just left of its number column ("exactly same as our top right line candle button, i just want it somewhere else too")
  const b2=document.createElement("button");b2.id="cg-cty2";b2.type="button";b2.hidden=true;
  const LN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5-6 4 4 8-9"/></svg>',
    CN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 3v4M7 15v6M17 3v3M17 13v8"/><rect x="5" y="7" width="4" height="8" rx=".6"/><rect x="15" y="6" width="4" height="7" rx=".6" fill="currentColor"/></svg>';
  const ln=()=>S.type==="line"||S.type==="area",ic=()=>{for(const x of[b,b2]){x.title=ln()?"Candles":"Line chart";x.setAttribute("aria-label",x.title);x.innerHTML=ln()?CN:LN}};
  b.onclick=b2.onclick=()=>{buzz();if(ln())setType(S.typeBar&&S.typeBar!=="line"&&S.typeBar!=="area"?S.typeBar:"candles");else{S.typeBar=S.type;setType("line")}ic()};pl.appendChild(b);pl.appendChild(b2);ic();CH.ctyIc=ic;
  // both buttons centred in the price column, 32 px with 10 px between (Dec 22: "make them little bit bigger with little bit more spacing"), whatever its width; the Nostr sync chip just left of the column
  const fit=()=>{let w=0;try{w=CH.chart?CH.chart.priceScale("right",0).width():0}catch(e){}if(!w)return;const r=Math.max(2,Math.round((w-32)/2))+"px",t=q("#cg-thm"),c=document.querySelector("#cg-card .ns-chip");
    if(t&&t.style.right!==r)t.style.right=r;if(b.style.right!==r)b.style.right=r;if(c){const cr=(w+6)+"px";if(c.style.right!==cr)c.style.right=cr}
    let P=[];try{P=CH.chart.panes()}catch(e){}const e2=P.length>1&&P[1].getHTMLElement&&P[1].getHTMLElement(),er=e2&&e2.getBoundingClientRect();
    if(er&&er.height>=46){const top=Math.round(er.top-pl.getBoundingClientRect().top+7)+"px",rr=(w+7)+"px";if(b2.style.top!==top)b2.style.top=top;if(b2.style.right!==rr)b2.style.right=rr;if(b2.hidden)b2.hidden=false}else if(!b2.hidden)b2.hidden=true};
  setInterval(fit,400);setTimeout(fit,300)})();
function openMore(){const body=h2el(`<div class="cg-more"></div>`);sheet("Chart",body);
  const draw=()=>{const g=S.inds.find(x=>x.id==="gann"&&!x.hide),a=CH.chart&&CH.chart.priceScale("right",0).options().autoScale;
    const dk=colors().dark;
    body.innerHTML=`<div class="st-g">Theme</div><div class="mo-row"><button class="mo-c${dk?"":" on"}" data-mo="light">Light</button><button class="mo-c${dk?" on":""}" data-mo="dark">Dark</button></div>
      <div class="st-g">Candle colours (${dk?"dark":"light"} mode)</div><div class="mo-row">${(dk?DSETS:CSETS).map(([k,n,u,d])=>`<button class="mo-c${k===candleSet()[0]?" on":""}" data-cs="${k}"><span class="cs-sw"><i style="background:${u}"></i><i style="background:${d}"></i></span>${n}</button>`).join("")}</div>
      <div class="st-g">Chart type</div><div class="mo-row">${TYPES.map(([k,n])=>`<button class="mo-c${k===S.type?" on":""}" data-ty="${k}">${n}</button>`).join("")}</div>
      <div class="st-g">Line colour</div><div class="mo-row">${[["black","Black"],["blue","Blue"]].map(([k,n])=>`<button class="mo-c${(S.lineCol||"black")===k?" on":""}" data-lc="${k}">${n}</button>`).join("")}</div>
      <div class="st-g">Price column</div><div class="mo-row"><button class="mo-c${a?" on":""}" data-mo="auto">Auto</button><button class="mo-c${S.log?" on":""}" data-mo="log">Log</button><button class="mo-c${S.inv?" on":""}" data-mo="inv">Invert</button><button class="mo-c" data-mo="reset">Reset chart</button></div>
      <div class="st-g">Gann</div><div class="mo-row"><button class="mo-c${g?" on":""}" data-mo="gann">◆ Cubes &amp; Squares ${g?"on":"off"}</button>${g?`<button class="mo-c" data-mo="gset">Cubes settings</button>`:""}</div>
      <div class="st-g">Replay</div><div class="mo-row"><button class="mo-c${RP.on?" on":""}" data-mo="replay">Bar replay${RP.on?" on":""}</button></div>
      <div class="st-g">Undo</div><div class="mo-row"><button class="mo-c" data-mo="undo"${HI.i<=0?" disabled":""}>Undo</button><button class="mo-c" data-mo="redo"${HI.i>=HI.st.length-1?" disabled":""}>Redo</button></div>
      <div class="st-g">Lists</div><div class="mo-row"><button class="mo-c" data-mo="iv">All timeframes and favourites</button><button class="mo-c" data-mo="wl">Watchlists</button></div>
      <div class="st-g">Account</div><div class="mo-row"><button class="mo-c" data-mo="nostr">${window.cgSync?esc(cgSync.label()):"Nostr sign-in"}</button></div>`};
  draw();
  body.onclick=e=>{const lc=e.target.closest("[data-lc]");if(lc){S.lineCol=lc.dataset.lc;save();if(S.type==="line"&&CH.main){try{CH.main.applyOptions(lineCols())}catch(x){}}body.querySelectorAll("[data-lc]").forEach(x=>x.classList.toggle("on",x===lc));return}
    const t=e.target.closest("[data-ty]"),m=e.target.closest("[data-mo]"),cs=e.target.closest("[data-cs]");
    if(cs){if(colors().dark)S.cuD=cs.dataset.cs;else S.cuL=cs.dataset.cs;save();chartTheme();legend();draw();return}
    if(t){setType(t.dataset.ty);draw()}
    else if(m){const k=m.dataset.mo;
      if(k==="auto"){fitAll()}
      else if(k==="log"||k==="inv"){S[k]=!S[k];save();toolbar();scaleApply(k)}
      else if(k==="dark"||k==="light"){setDark(k==="dark");draw()}
      else if(k==="reset"){closeSheet();resetView();return}
      else if(k==="gann"){const x=S.inds.find(z=>z.id==="gann");if(x&&!x.hide)removeInd(x.u);else addInd("gann")}
      else if(k==="gset"){const x=S.inds.find(z=>z.id==="gann"&&!z.hide);if(x)openSettings(x.u);return}
      else if(k==="undo"||k==="redo"){undo(k==="undo"?-1:1)}
      else if(k==="iv"){openIntervals();return}else if(k==="wl"){openWatch();return}
      else if(k==="nostr"){if(window.cgSync)cgSync.open();return}
      else if(k==="replay"){closeSheet();if(RP.on)rpExit();else rpPick();return}
      draw()}}}
// switching Log or Invert refits the price column (a stretched column can't carry over into log)
// Dec 20: Invert keeps the price column as it was (Auto stays off if you had set the range yourself: "inverting the candle
// automatically puts the chart on the auto mode ... I don't want it"); Log still turns Auto on, since the old range doesn't fit a log scale
function scaleApply(k){if(!CH.chart)return;const ps=CH.chart.priceScale("right",0),o=scaleOpts();let keep=null;
  if(k==="inv"&&!ps.options().autoScale)try{keep=ps.getVisibleRange()}catch(e){}
  if(k!=="inv")o.autoScale=true;ps.applyOptions(o);
  // same prices, upside down. On a Log scale the library reads prices back but takes its own log units when setting them, so convert
  // (Dec 20 bug: with Log on, the range came back wrong, the candles left the scale and the safety net turned Auto on)
  if(keep){const L=x=>Math.log10(Math.abs(x)+1e-4)+4;try{ps.setVisibleRange(S.log?{from:L(keep.from),to:L(keep.to)}:keep)}catch(e){}}
  (S.inds||[]).forEach(x=>{if(x._pane)try{CH.chart.priceScale("right",x._pane).applyOptions({invertScale:!!S.inv})}catch(_){}});// Invert flips every indicator panel with the price
  syncAuto();legend()}
function setType(k){if(k===S.type)return;const v=snapView();S.type=k;save();if(CH.ctyIc)CH.ctyIc();if(!CH.chart)return;mainSeries();buildInds(false);drawAll();restoreView(v,true);requestAnimationFrame(()=>restoreView(v,true))}

const lvlVis=()=>S.inds.some(z=>z.id==="lvl"&&!z.hide),lvl12=()=>((tf()||{}).sec||0)<=43200,lvlStep=()=>S.lvlS===1&&!lvl12()?2:(S.lvlS||0);
function lvlApply(){const es=S.inds.filter(z=>z.id==="lvl"),want=!!S.lvlS||(S.lvlC||[]).length>0;if(want&&!es.length){save();addInd("lvl");return}es.forEach(z=>{z.hide=!want});changed("lvl")}
function lvlMenuSync(){const m=q("#cg-lvlm");if(!m)return;const on=lvlVis(),st=on?lvlStep():0;
  m.querySelectorAll("[data-lv]").forEach(b=>{const n=+b.dataset.lv,x=n>0&&st===n;b.classList.toggle("on",x);b.setAttribute("aria-checked",x);if(n===1){b.disabled=!lvl12();b.title=lvl12()?"This week's daily opens":"Lvl1 shows on 12h and below"}});
  m.querySelectorAll("[data-lk]").forEach(b=>{const x=on&&S.lvlC.includes(b.dataset.lk);b.classList.toggle("on",x);b.setAttribute("aria-checked",x)})}
function lvlMenu(eb){let m=q("#cg-lvlm");if(m){m.remove();return}
  m=document.createElement("div");m.id="cg-lvlm";m.className="cg-lvlm";m.setAttribute("role","menu");m.setAttribute("aria-label","Key levels");
  const T={D:"Daily levels",W:"Weekly levels",M:"Monthly levels",Q:"Quarterly levels",H:"Half-year levels",Y:"Yearly levels"};
  m.innerHTML=`<div class="lm-r">${[1,2,3].map(n=>`<button role="menuitemcheckbox" data-lv="${n}">Lvl${n}</button>`).join("")}<button class="lm-off" data-lv="0">Off</button></div><div class="lm-r">${["D","W","M","Q","H","Y"].map(c=>`<button role="menuitemcheckbox" data-lk="${c}" title="${T[c]}" aria-label="${T[c]}">${c}</button>`).join("")}</div>`;
  document.body.appendChild(m);lvlMenuSync();
  const r=eb.getBoundingClientRect(),w=m.offsetWidth,h=m.offsetHeight;m.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+"px";
  if(r.top-h-8>8)m.style.top=(r.top-h-8)+"px";else m.style.top=(r.bottom+8)+"px";
  m.onclick=e=>{const b=e.target.closest("button");if(!b||b.disabled)return;e.stopPropagation();const vis=lvlVis();if(!vis){S.lvlS=0;S.lvlC=[]}
    if(b.dataset.lv!=null){const n=+b.dataset.lv;if(!n){S.lvlS=0;S.lvlC=[];lvlApply();m.remove();return}S.lvlS=vis&&lvlStep()===n?0:n}
    else{const c=b.dataset.lk,a=new Set(S.lvlC);a.has(c)?a.delete(c):a.add(c);S.lvlC=["D","W","M","Q","H","Y"].filter(x=>a.has(x))}
    lvlApply();lvlMenuSync()};
  const off=e=>{if(!q("#cg-lvlm")){document.removeEventListener("pointerdown",off,true);return}if(e.target.closest("#cg-lvlm,#cg-lvl"))return;m.remove();document.removeEventListener("pointerdown",off,true)};
  document.addEventListener("pointerdown",off,true)}
function toolbar(){
  tfBar();
  // timeframe wheel: your starred timeframes (and the one in use); coin wheel: the selected watchlist (and the coin in use)
  const A=allTfs(),shown=A.filter(t=>S.fav.includes(t.k)||t.k===S.tf);
  let lo=shown.filter(t=>t.sec<=MO),hi=shown.filter(t=>t.sec>=D3);
  if(lo.length<2)lo=A.filter(t=>t.sec<=MO&&(FAV0.includes(t.k)||t.k===WT.cur()));// nothing starred up to a month: the usual ones
  if(hi.length<2)hi=A.filter(t=>t.sec>=D3&&(!t.c||t.k===S.tf||S.fav.includes(t.k)));// fewer than two starred: every built-in 3D and longer
  if(!lo.some(t=>t.k===WT.cur()))lo.push(A.find(t=>t.k===WT.cur())||A[0]);if(!hi.some(t=>t.k===WT2.cur()))hi.push(A.find(t=>t.k===WT2.cur())||A[A.length-1]);
  const so=(a,b)=>a.sec-b.sec;wheel(WT,lo.sort(so).map(t=>t.k));wheel(WT2,hi.sort(so).map(t=>t.k));
  // desktop: the starred timeframes as buttons at the top left (no wheels), like TradingView on a computer
  const dt=q("#cg-dtf");if(dt){dt.innerHTML=shown.map(t=>`<button data-tf="${t.k}" class="${t.k===S.tf?"on":""}">${esc(t.l)}</button>`).join("")+`<button class="dtf-m" data-tf="+" aria-label="All timeframes" title="All timeframes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>`;
    dt.onclick=e=>{const b=e.target.closest("[data-tf]");if(!b)return;if(b.dataset.tf==="+")openIntervals();else setTf(b.dataset.tf)}}
  const H=isHi(S.tf),w1=q("#cg-wheel"),w2=q("#cg-wheel2");if(w1)w1.classList.toggle("idle",H);if(w2)w2.classList.toggle("idle",!H);
  const L=wl().s.slice();if(!L.includes(S.sym))L.unshift(S.sym);wheel(WS,L);
  const n=S.inds.filter(x=>x.id!=="vol"&&x.id!=="gann").length;q("#cg-n").textContent=n?n:"";
  q("#cg-fx").onclick=openPicker;q("#cg-more").onclick=openMore;{const b=q("#cg-alerts");if(b)b.onclick=()=>{if(window.cgAlerts)cgAlerts.open()}}
  q("#cg-undo").onclick=()=>undo(-1);q("#cg-redo").onclick=()=>undo(1);undoUI();
  const g=S.inds.find(x=>x.id==="gann"&&!x.hide),gb=q("#cg-gann");if(gb){gb.classList.toggle("on",!!g);gb.setAttribute("aria-pressed",!!g);
    gb.onclick=()=>{const x=S.inds.find(z=>z.id==="gann");if(x&&!x.hide)removeInd(x.u);else addInd("gann")}}
  // RSI and Key levels quick buttons (Dec 20: "Remove MACD and EMA shortcut ... and instead as RSI shortcut"; EMA and MACD stay in the indicator list): each hides or shows every instance of its indicator, keeping its settings; adds one if there is none
  // the RSI button steps through RSI only, MACD only, both, then neither (Dec 21: "rotate between showing rsi only, then ... MACD only,
  // then ... both, and then ... turns off both"). Each step shows or hides the indicators already there, keeping their settings, and adds
  // one when there is none; the button names what is showing: RSI, MACD or R+M (unlit RSI when off)
  {const rb=q("#cg-rsi");if(rb){const E=id=>S.inds.filter(z=>z.id===id),vis=id=>E(id).some(z=>!z.hide),r=vis("rsi"),m=vis("macd");
    rb.textContent=r&&m?"R+M":m?"MACD":"RSI";rb.classList.toggle("lng",m);rb.classList.toggle("on",r||m);rb.setAttribute("aria-pressed",r||m);
    rb.setAttribute("aria-label",r&&m?"RSI and MACD showing: tap to hide both":m?"MACD showing: tap for both":r?"RSI showing: tap for MACD":"Show RSI");
    const set=(id,on)=>{const es=E(id);if(on&&!es.length){addInd(id);return}let ch=false;es.forEach(z=>{if(!!z.hide===on){z.hide=!on;ch=true}});if(ch)changed(id)};
    rb.onclick=()=>{const r=vis("rsi"),m=vis("macd");
      if(!r&&!m)set("rsi",true);else if(r&&!m){set("rsi",false);set("macd",true)}else if(!r&&m)set("rsi",true);else{set("rsi",false);set("macd",false)}}}}
  // Dec 28 (Crypto Gann): the Lvl button opens a small menu above it, the chart stays in view ("when I press level button, the pop-up
  // menu opens, and it doesn't hide out the ... screen behind"). Top row Lvl1 Lvl2 Lvl3 (as the four taps were; user chose "One menu
  // with both"), Off; second row D W M Q Y chips, each its own switch, on any timeframe (lvlLevels). The button reads Lvl, Lvl2, or the
  // chips ("L2·WM"). Old saved two-step choice: day/week/month becomes Lvl2, all becomes Lvl3
  {const eb=q("#cg-lvl");if(eb){const on=lvlVis();if(S.lvlS==null)S.lvlS=S.lvlM===1?2:3;if(!Array.isArray(S.lvlC))S.lvlC=[];
    const pre=on?lvlStep():0,ch=on?S.lvlC:[];eb.classList.toggle("on",on);eb.setAttribute("aria-pressed",on);eb.setAttribute("aria-haspopup","menu");
    eb.textContent=!on?"Lvl":ch.length?(pre?"L"+pre+"·":"")+ch.join(""):"Lvl"+(pre||"");eb.setAttribute("aria-label","Key levels menu");
    eb.onclick=e=>{e.stopPropagation();lvlMenu(eb)};lvlMenuSync()}}
  astroBtns();
  const rs=q("#cg-reset");if(rs)rs.onclick=resetView;const tk=q("#cg-tick");if(tk)tk.onclick=e=>{if(e.target.closest("#cg-fr")){e.stopPropagation();openFunding()}else openWatch()};
  // Auto, Log and Invert on the chart itself, bottom right, like TradingView (also in •••)
  const sc=q("#cg-sc");if(sc)sc.onclick=e=>{const b=e.target.closest("[data-sc]");if(!b||!CH.chart)return;const k=b.dataset.sc;
    if(k==="auto"){fitAll()}// no message (user, Dec 16)
    else{S[k]=!S[k];save();toolbar();scaleApply(k)}};
  // ☆ adds the coin in use to the selected watchlist (★ when it's in it; tap again to take it out)
  const st=q("#cg-star");if(st){const L=wl(),inL=L.s.includes(S.sym);st.textContent=inL?"★":"☆";st.classList.toggle("on",inL);
    st.setAttribute("aria-label",(inL?"Remove from ":"Add to ")+"watchlist "+L.n);st.title=(inL?"In ":"Add to ")+L.n;
    st.onclick=()=>{const L=wl(),i=L.s.indexOf(S.sym);if(i>=0)L.s.splice(i,1);else L.s.push(S.sym);save();toolbar();toast(i>=0?`Removed from ${L.n}`:`Added to ${L.n}`)}}const wr=q("#cg-wlr");if(wr)wr.onclick=openWatch;const wb=q("#cg-wlb");if(wb)wb.onclick=openWatch;symHead();
  syncAuto()}

/* ---------- full screen ---------- */
// Dec 14: on phones and tablets in full screen, Auto/Log/Invert/Cubes/full screen sit in their own row at the very bottom and the
// wheels sit above it, so swiping a wheel stays clear of the phone's home swipe ("put the auto login invert button below and wheel thing ... above")
/* Dec 24: after the phone turns from sideways back upright, iOS can leave the page shifted by the old orientation, so taps land beside
   the buttons until the app is restarted ("when I come from the landscape mode to the vertical mode, the cubes button, auto button,
   all the buttons are not working"). On each turn the page goes back to the top, the full-screen card is laid out again and the
   chart's panels are sized for the new shape. */
(function(){let land=innerWidth>innerHeight,t=0;
  const turned=()=>{const now=innerWidth>innerHeight;if(now===land)return;land=now;clearTimeout(t);
    t=setTimeout(()=>{try{window.scrollTo(0,0);document.documentElement.scrollTop=0;document.body.scrollTop=0;
      const c=q("#cg-card");if(c){placeSc();c.style.transform="translateZ(0)";void c.offsetHeight;requestAnimationFrame(()=>{c.style.transform=""})}
      if(CH.chart)sizePanes();if(typeof legend==="function")legend()}catch(e){}},300)};
  addEventListener("resize",turned);addEventListener("orientationchange",turned);
  try{if(window.visualViewport)visualViewport.addEventListener("resize",turned)}catch(e){}})();
function placeSc(){const card=q("#cg-card"),sc=q("#cg-sc"),plot=card&&card.querySelector(".cg-plot");if(!sc||!plot)return;
  const low=card.classList.contains("full")&&(coarse()||document.documentElement.classList.contains("cg-app"));
  if(low){if(sc.parentNode!==card)card.appendChild(sc)}else if(sc.parentNode!==plot)plot.insertBefore(sc,q("#cg-ur"))}
function setFull(on,fromPop){const card=q("#cg-card");if(!card)return;const was=card.classList.contains("full");if(was===on)return;
  card.classList.toggle("full",on);document.body.classList.toggle("chart-full",on);placeSc();
  q("#cg-full").innerHTML=on?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  q("#cg-full").setAttribute("aria-label",on?"Exit full screen":"Full screen");
  if(CH.chart){CH.chart.applyOptions({handleScroll:{vertTouchDrag:on}});sizePanes()}
  if(on)history.pushState({cgFull:1},"");else if(!fromPop&&history.state&&history.state.cgFull)history.back()}
window.addEventListener("popstate",()=>setFull(false,true));
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(q(".cg-sheet"))closeSheet();else if(D.tool||D.sel||D.pend)return;else setFull(false)}});
/* ---------- keyboard: type a timeframe, then Enter (like TradingView, Dec 15) ----------
   Starts with a number: 5 → 5 minutes, 60 or 1h → 1 hour, 240 or 4h → 4 hours, 1D → 1 day, 1W → 1 week, 1M (capital) → 1 month, 3M → 3 months.
   Lowercase m is minutes. Backspace removes a character, Esc cancels. A timeframe that isn't in the list yet is added as a custom one.
   Starts with a letter: symbol search opens with that letter typed (NIFTY, RELIANCE, BTC…); Enter opens the top result's chart. */
const KB={b:"",el:null,t:0};
function kbKey(b){const m=/^(\d*)([smhdwDWHM]?)$/.exec(b);if(!m||(!m[1]&&!m[2]))return null;let n=m[1]?+m[1]:1,u=m[2];
  if(!n)return null;if(u==="")u="m";else if(u==="D")u="d";else if(u==="W")u="w";else if(u==="H")u="h";else if(u==="s")return null;
  if(u==="m"&&n>=60&&n%1440===0){n/=1440;u="d"}else if(u==="m"&&n>=60&&n%60===0){n/=60;u="h"}
  return n+u}
function kbDraw(){const k=kbKey(KB.b),t=k&&(allTfs().find(z=>z.k===k)||mkTf(k));
  if(!KB.el){KB.el=document.createElement("div");KB.el.className="cg-kbtf";KB.el.setAttribute("role","status");(q(".cg-plot")||document.body).appendChild(KB.el)}
  KB.el.innerHTML=`<div class="kb-l">Interval</div><div class="kb-v">${esc(KB.b)}</div><div class="kb-h">${t?esc(t.l)+" · Enter":"Not a timeframe"}</div>`;
  KB.el.classList.toggle("bad",!t);clearTimeout(KB.t);KB.t=setTimeout(kbClose,4000)}
// symbol search from the keyboard: results as you type, Enter or a tap opens the chart
function kbSearch(c){const body=h2el(`<div class="cg-wl"><input class="pk-q" id="cg-kbq" type="search" placeholder="Search a coin: BTC, ETH, Solana…" aria-label="Search coins" autocomplete="off" autocapitalize="characters" spellcheck="false"><div class="wl-res" id="cg-kbr"></div></div>`);
  sheet("Symbol search",body);const inp=body.querySelector("#cg-kbq"),out=body.querySelector("#cg-kbr");let found=[],n=0;
  const coin=s=>{const b=lgB(s);return`<span class="wl-lg" data-b="${esc(b)}">${b==="BTC"?"₿":esc(b.replace(/^1000+/,"").slice(0,1))}</span>`};
  const draw=async()=>{const my=++n,v=inp.value;if(!v.trim()){found=[];out.innerHTML="";return}let all=[];try{all=await allSyms()}catch(e){}
    if(my!==n)return;const sp=Object.keys(SPEC).filter(k=>(SPEC[k].lab+" "+SPEC[k].nm).toUpperCase().includes(v.trim().toUpperCase()));
    found=[...sp,...searchSyms(v,all).filter(s=>!sp.includes(s))].slice(0,30);
    out.innerHTML=found.length?found.map((s,i)=>`<button class="pk-i${i?"":" kb-first"}" data-go="${esc(s)}">${coin(s)}<span class="wl-sy"><b>${esc(symLab(s))}</b><span>${esc(symName(s))}</span></span>${i?"":`<em>Enter ↵</em>`}</button>`).join(""):`<div class="pk-none">No coin matches “${esc(v.trim())}”.</div>`};
  inp.value=c||"";inp.oninput=draw;draw();inp.focus();
  inp.onkeydown=e=>{if(e.key==="Enter"&&found.length){e.preventDefault();closeSheet();setSym(found[0])}};
  out.onclick=e=>{const b=e.target.closest("[data-go]");if(!b)return;closeSheet();setSym(b.dataset.go)}}
function kbClose(){KB.b="";clearTimeout(KB.t);if(KB.el){KB.el.remove();KB.el=null}}
function kbGo(){const k=kbKey(KB.b);kbClose();if(!k)return;let t=allTfs().find(z=>z.k===k);
  if(!t){t=mkTf(k);if(!t){toast("That timeframe isn't available");return}S.cust.push(k);save()}
  if(S.tf===k)return;setTf(k);toolbar();toast(t.l)}
document.addEventListener("keydown",e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;const a=document.activeElement;
  if(a&&(/INPUT|TEXTAREA|SELECT/.test(a.tagName)||a.isContentEditable))return;if(q(".cg-sheet"))return;
  const card=q("#cg-card");if(!card||!card.offsetParent&&!card.classList.contains("full"))return;const k=e.key;
  if(KB.b){if(k==="Escape"){kbClose()}else if(k==="Enter"){kbGo()}else if(k==="Backspace"){KB.b=KB.b.slice(0,-1);KB.b?kbDraw():kbClose()}
    else if(/^[0-9]$/.test(k)&&!/[a-zA-Z]$/.test(KB.b)&&KB.b.length<4){KB.b+=k;kbDraw()}
    else if(/^[mhdwHDWM]$/.test(k)&&!/[a-zA-Z]$/.test(KB.b)){KB.b+=k;kbDraw()}else return;
    e.preventDefault();e.stopImmediatePropagation();return}
  if(/^[1-9]$/.test(k)){KB.b=k;kbDraw();e.preventDefault();e.stopImmediatePropagation()}
  else if(/^[a-zA-Z]$/.test(k)&&!e.shiftKey||/^[A-Z]$/.test(k)){e.preventDefault();e.stopImmediatePropagation();kbSearch(k.toUpperCase())}},true);


/* ---------- drawing tools ----------
   Drawings are kept in absolute time (UTC seconds) and price, so they stay put
   across timeframes. Saved per browser in localStorage "cg-draw". */
const DTOOLS=[
  ["trend","Trend line",2,'<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="5" r="1.6"/>'],
  ["ray","Ray",2,'<path d="M4 18L21 6"/><circle cx="4" cy="18" r="1.6"/><circle cx="11" cy="13" r="1.6"/>'],
  ["hline","Horizontal line",1,'<path d="M3 12h18"/><circle cx="12" cy="12" r="1.6"/>'],
  ["vline","Vertical line",1,'<path d="M12 3v18"/><circle cx="12" cy="12" r="1.6"/>'],
  ["rect","Rectangle",2,'<rect x="4" y="6" width="16" height="12" rx="1"/>'],
  ["fib","Fib retracement",2,'<path d="M3 5h18M3 9.5h18M3 13h18M3 19h18" /><path d="M5 19L19 5" stroke-dasharray="2 2"/>'],
  /* Dec 31: the two tools apart ("date tool only shows me the number of bars and days and weeks and months ... the second tool, which only measures the percentage, just gives me the percentage, whether up or down") */
  ["measure","Price range",2,'<path d="M5 19V5M5 5h4M5 19h4M15 9l3-3 3 3M18 6v12M15 15l3 3 3-3"/>'],
  // Dec 21: "just like percentage check tool ... give one tool to measure time ... between candles in minutes hours days weeks and all"
  ["tmeasure","Date range",2,'<circle cx="12" cy="13" r="6.5"/><path d="M12 9.5V13l2.4 1.6M9.5 3.5h5M3 13h2M19 13h2"/>'],
  ["text","Text",1,'<path d="M5 6V4h14v2M12 4v16M9 20h6"/>']];
const DCOL=["#2962ff","#f23645","#089981","#ff9800","#9c27b0","#111111","#ffffff"];
const FIB=[0,.236,.382,.5,.618,.786,1];
const LSD=[[],[6,4],[1.5,3.5]];// line styles: solid, dashed, dotted
// new lines start 1 px wide at 50% opacity (Dec 20, user's ask); Fib and Measure keep their labels readable at full opacity
const LINES=/^(trend|ray|hline|vline|rect)$/,LW=t=>LINES.test(t)?1:2,LO=t=>LINES.test(t)?{o:.5}:{};
const D={list:[],tool:null,pend:null,sel:null,hide:false,magnet:false,drag:null};CH.draw=D;
// drawings are kept per coin: "cg-draw" for BTCUSDT (as before), "cg-draw:SYMBOL" for the others
const dkey=()=>S.sym==="BTCUSDT"?"cg-draw":"cg-draw:"+S.sym;
function dload(){D.list=[];try{D.list=JSON.parse(localStorage.getItem(dkey())||"[]")}catch(e){}if(!Array.isArray(D.list))D.list=[]}
dload();
try{Object.assign(D,{hide:!!S.dHide,magnet:S.dMag!==false,keep:!!S.dKeep})}catch(e){}
/* Jan 2: Undo and Redo also show while a drawing is selected and for 15 s after any drawing change, not only with the drawing tools
   open ("sometimes accidentally I move the line or delete the line, then I need an undo button to take it back") */
const UR={t:0};function urFlash(){const c=q("#cg-card");if(!c)return;c.classList.add("ur-on");clearTimeout(UR.t);UR.t=setTimeout(()=>{UR.t=0;if(!D.sel)c.classList.remove("ur-on")},15000)}
const dsave=()=>{try{localStorage.setItem(dkey(),JSON.stringify(D.list))}catch(e){}keepAll();rec();urFlash();if(window.cgSync)cgSync.touchD(dkey())};
const shift=()=>tf().sec<86400?tzOff():0;
/* Dec 30: a timeframe longer than a day that isn't whole days (36H) has candles starting at different hours, so the crosshair and drawing labels show
   the time too, in local time ("the 36-hour time frame does not show when did the candle start") */
function offDay(){const s=(tf()||{}).sec||86400;return s>86400&&s<604800&&s%86400!==0}
function tToL(at){// absolute time -> fractional bar index on the current chart
  const b=CH.bars,n=b.length;if(!n)return null;const t=at+shift(),s=tf().sec;
  if(t<=b[0].time)return(t-b[0].time)/s;
  if(t>=b[n-1].time){const f=CH.ft||[];let p=b[n-1].time;for(let k=0;k<f.length;k++){if(t<=f[k])return n-1+k+(t-p)/(f[k]-p);p=f[k]}return n-1+f.length+(t-p)/s}
  let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(b[m].time<=t)lo=m;else hi=m}
  return lo+(t-b[lo].time)/(b[hi].time-b[lo].time)}
function lToT(l){const b=CH.bars,n=b.length,s=tf().sec;let t;
  if(l<=0)t=b[0].time+l*s;else if(l>=n-1)t=ftAt(l-n+1);else{const i=Math.floor(l);t=b[i].time+(l-i)*(b[i+1].time-b[i].time)}
  return Math.round(t-shift())}
// bar number -> x on screen. The chart's own conversion takes whole bar numbers only: a point between two bars (a 1h drawing seen on
// 2h, 3h or 4h falls inside a bar) came back as 0, the left edge, so the drawing vanished there (Dec 20). Between bars, go part way.
function lx(l){const ts=CH.chart.timeScale(),i=Math.floor(l),f=l-i,a=ts.logicalToCoordinate(i);if(a==null)return null;if(!f)return a;
  const b=ts.logicalToCoordinate(i+1);return b==null?a+f*ts.options().barSpacing:a+f*(b-a)}
const xOf=pt=>{const l=tToL(pt.t);return l==null?null:lx(l)};
/* drawings on the lower panels too (Dec 21: "I also want to draw on indicator too, not able to draw lines on rsi"). A drawing keeps the
   panel it was drawn in: pn is that indicator's number and pid its kind (none for the price chart), so RSI drawings come back when RSI
   is shown again. DS is the series whose prices the helpers below use: the price chart's, or the panel's */
let DS=null;const dS=()=>DS||CH.main;
function withS(s,f){const o=DS;DS=s;try{return f()}finally{DS=o}}
const pInst=i=>S.inds.find(x=>!x.hide&&x._pane===i&&x._s&&x._s[0]);
function serOf(d){if(!d||!d.pn)return CH.main;const ok=x=>!x.hide&&x._pane&&x._s&&x._s[0];
  const i=S.inds.find(x=>x.u===d.pn&&ok(x))||(d.pid&&S.inds.find(x=>x.id===d.pid&&ok(x)));return i?i._s[0]:null}
// the panel under a point on the screen: {i, ser, pn, pid, r} (r: its box). clamp: the nearest panel when the point is between them
function paneAt(cy,clamp){if(!CH.chart)return null;let best=null;
  for(const p of CH.chart.panes()){const i=p.paneIndex(),el=p.getHTMLElement();if(!el)continue;const r=el.getBoundingClientRect(),inst=i?pInst(i):null;
    const ser=i===0?CH.main:inst&&inst._s[0];if(!ser)continue;const o={i,ser,pn:inst?inst.u:null,pid:inst?inst.id:null,r};
    if(cy>=r.top&&cy<=r.bottom)return o;if(clamp){const dd=cy<r.top?r.top-cy:cy-r.bottom;if(!best||dd<best.dd)best={...o,dd}}}return best}
function paneOfSer(ser){if(!CH.chart||!ser)return null;for(const p of CH.chart.panes()){const i=p.paneIndex(),inst=i?pInst(i):null;
  if((i===0&&ser===CH.main)||(inst&&inst._s[0]===ser)){const el=p.getHTMLElement();return el?{i,ser,pn:inst?inst.u:null,pid:inst?inst.id:null,r:el.getBoundingClientRect()}:null}}return null}
const yOf=pt=>dS().priceToCoordinate(pt.p);
// snap: a weak magnet, like TradingView's (Dec 21: "keep the weak magnet turned on by default"; with the old 16 px pull "the line just
// doesn't move, it just sticks there"). It pulls a point onto the candle's open, high, low or close only when the finger brings it within
// 6 px of one, both when placing a point and when dragging one; anywhere else the point stays exactly under the cursor
function ptAt(x,y,snap){const l=CH.chart.timeScale().coordinateToLogical(x);let p=dS().coordinateToPrice(y);if(l==null||p==null)return null;
  const lim=6;
  if(snap&&D.magnet&&dS()===CH.main){const i=Math.round(l),b=CH.bars[i];/* the magnet pulls to candles, so only on the price chart */if(b){let best=null;for(const v of[b.open,b.high,b.low,b.close]){const yy=CH.main.priceToCoordinate(v);if(yy!=null&&Math.abs(yy-y)<lim&&(best==null||Math.abs(yy-y)<Math.abs(CH.main.priceToCoordinate(best)-y)))best=v}
    if(best!=null)return{t:lToT(i),p:best}}}
  return{t:lToT(l),p}}
function segDist(px,py,x1,y1,x2,y2,ray){const dx=x2-x1,dy=y2-y1,L=dx*dx+dy*dy;let u=L?((px-x1)*dx+(py-y1)*dy)/L:0;u=ray==="both"?u:ray?Math.max(0,u):Math.max(0,Math.min(1,u));
  return Math.hypot(px-(x1+u*dx),py-(y1+u*dy))}
function hit(d,x,y){const s=serOf(d);return s?withS(s,()=>hit0(d,x,y)):Infinity}
function hit0(d,x,y){if(!dVis(d))return Infinity;const P=d.pts.map(p=>[xOf(p),yOf(p)]);if(P.some(q=>q[0]==null||q[1]==null))return Infinity;const[a,b]=P;
  switch(d.type){case"hline":return Math.abs(y-a[1]);case"vline":return Math.abs(x-a[0]);
    case"trend":return d.xl&&d.xr?segDist(x,y,a[0],a[1],b[0],b[1],"both"):d.xl?segDist(x,y,b[0],b[1],a[0],a[1],true):segDist(x,y,a[0],a[1],b[0],b[1],!!d.xr);case"ray":return segDist(x,y,a[0],a[1],b[0],b[1],true);
    case"text":{const w=(d.text||"").length*7.5+12;return x>=a[0]-4&&x<=a[0]+w&&y>=a[1]-20&&y<=a[1]+6?0:Infinity}
    default:{const l=Math.min(a[0],b[0]),r=Math.max(a[0],b[0]),t=Math.min(a[1],b[1]),bt=Math.max(a[1],b[1]);
      if(d.type==="fib"&&x>=l-6&&x<=r+6){let m=Infinity;for(const f of FIB)m=Math.min(m,Math.abs(y-(b[1]+(a[1]-b[1])*f)));if(m<10)return m}
      return x>=l-6&&x<=r+6&&y>=t-6&&y<=bt+6?(d.type==="rect"?Math.min(Math.abs(x-l),Math.abs(x-r),Math.abs(y-t),Math.abs(y-bt),9):9):Infinity}}}
function alpha(c,a){const m=/^#([0-9a-f]{6})$/i.exec(c);if(!m)return c;const n=parseInt(m[1],16);return`rgba(${n>>16},${(n>>8)&255},${n&255},${a})`}
class DrawPrim{
  constructor(ser){const self=this;this.ser=ser;this.pv={zOrder:()=>"top",renderer:()=>({draw:t=>withS(self.ser,()=>self.draw(t))})}}
  attached(x){this.req=x.requestUpdate}detached(){this.req=null}
  updateAllViews(){}paneViews(){return[this.pv]}
  priceAxisViews(){const s=dSelForTags();if(!s||s.type==="vline"||serOf(s)!==this.ser)return[];const ser=this.ser,yOf=p=>withS(ser,()=>dS().priceToCoordinate(p.p));const hc=colors().dark?"#6e95ff":"#2962ff";
    return s.pts.slice(0,s.type==="hline"?1:2).map(p=>({coordinate:()=>yOf(p)??-100,text:()=>axF(p.p),textColor:()=>"#fff",backColor:()=>hc,visible:()=>yOf(p)!=null,tickVisible:()=>false}))}
  timeAxisViews(){const s=dSelForTags();if(!s||s.type==="hline"||s.type==="text"||serOf(s)!==this.ser)return[];const hc=colors().dark?"#6e95ff":"#2962ff";
    return s.pts.slice(0,s.type==="vline"?1:2).map(p=>({coordinate:()=>xOf(p)??-100,text:()=>fmtDT(p.t),textColor:()=>"#fff",backColor:()=>hc,visible:()=>xOf(p)!=null,tickVisible:()=>false}))}
  draw(target){if(!CH.main||!CH.bars.length)return;const items=D.hide?[]:D.list.filter(d=>serOf(d)===this.ser);
    if(D.pend&&serOf(D.pend)===this.ser)items.push({...D.pend,pts:[D.pend.pts[0],D.hover||D.pend.pts[0]],_pre:1});
    const fg=colors().ink,bg=colors().bg;
    target.useMediaCoordinateSpace(({context:x,mediaSize:m})=>{x.lineCap="round";x.font="600 11px -apple-system,BlinkMacSystemFont,Roboto,sans-serif";
      for(const d of items){if(!d._pre&&!dVis(d))continue;const P=d.pts.map(p=>[xOf(p),yOf(p)]);if(P.some(q=>q[0]==null||q[1]==null))continue;
        const c=d.c==="#111111"?fg:cx(d.c),w=d.w||2,sel=D.sel===d.id;x.strokeStyle=c;x.fillStyle=c;x.lineWidth=w;x.setLineDash(d._pre?[5,4]:LSD[d.ls||0]);x.globalAlpha=d.o??1;const[a,b]=P;
        x.beginPath();
        if(d.type==="hline"){x.moveTo(0,a[1]);x.lineTo(m.width,a[1]);x.stroke();x.globalAlpha=1;tag(x,fp(d.pts[0].p),m.width-6,a[1]-4,c,"right")}
        else if(d.type==="vline"){x.moveTo(a[0],0);x.lineTo(a[0],m.height);x.stroke()}
        else if(d.type==="trend"){const dx=b[0]-a[0],dy=b[1]-a[1],k=dx||dy?(m.width+m.height)*4/Math.hypot(dx,dy):0;
          x.moveTo(d.xl?a[0]-dx*k:a[0],d.xl?a[1]-dy*k:a[1]);x.lineTo(d.xr?b[0]+dx*k:b[0],d.xr?b[1]+dy*k:b[1]);x.stroke()}
        else if(d.type==="ray"){const dx=b[0]-a[0],dy=b[1]-a[1],k=dx||dy?(m.width+m.height)*4/Math.hypot(dx,dy):0;x.moveTo(a[0],a[1]);x.lineTo(a[0]+dx*k,a[1]+dy*k);x.stroke()}
        else if(d.type==="rect"){x.fillStyle=alpha(c,.14);x.fillRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);x.strokeRect(a[0],a[1],b[0]-a[0],b[1]-a[1])}
        else if(d.type==="fib"){const l=Math.min(a[0],b[0]),r=Math.max(a[0],b[0]),p0=d.pts[0].p,p1=d.pts[1].p;x.lineWidth=1;
          const ys=FIB.map(f=>b[1]+(a[1]-b[1])*f);for(let i=0;i<FIB.length-1;i++){x.fillStyle=alpha(c,i%2?.06:.12);x.fillRect(l,ys[i],r-l,ys[i+1]-ys[i])}
          FIB.forEach((f,i)=>{x.beginPath();x.moveTo(l,ys[i]);x.lineTo(r,ys[i]);x.stroke();x.fillStyle=c;x.textAlign="left";x.textBaseline="bottom";x.fillText(`${f} (${fp(p1+(p0-p1)*f)})`,l+4,ys[i]-2)});
          x.setLineDash([3,3]);x.beginPath();x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.stroke();x.textAlign="left"}
        // Dec 27: like TradingView's measuring tools ("a date drawing tool to measure the date, days and weeks and months in between the
        // candle, just like TradingView has"): a rounded label box under or over the shape with the bars and the time between the two
        // points ("-17 bars, 2 weeks 3 days (17 days)"), both dates, and the volume traded in the range. Measure = TradingView's
        // "Date and price range" (the price change on top); Time measure = its "Date range"
        else if(d.type==="measure"){const p0=d.pts[0].p,p1=d.pts[1].p,ch=p1-p0,up=ch>=0,col=up?"#089981":"#f23645",R=rngInfo(d),mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;
          x.fillStyle=alpha(col,.16);x.fillRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);x.strokeStyle=col;x.lineWidth=1;x.beginPath();x.moveTo(mx,a[1]);x.lineTo(mx,b[1]);x.moveTo(a[0],my);x.lineTo(b[0],my);
          const dy=b[1]>=a[1]?1:-1,dx=b[0]>=a[0]?1:-1;if(Math.abs(b[1]-a[1])>12){x.moveTo(mx-4,b[1]-dy*6);x.lineTo(mx,b[1]);x.lineTo(mx+4,b[1]-dy*6)}if(Math.abs(b[0]-a[0])>12){x.moveTo(b[0]-dx*6,my-4);x.lineTo(b[0],my);x.lineTo(b[0]-dx*6,my+4)}x.stroke();
          rngBox(x,[`${up?"+":""}${(ch/p0*100).toFixed(2)}%`],mx,up?Math.min(a[1],b[1]):Math.max(a[1],b[1]),!up,col,m)}
        else if(d.type==="tmeasure"){// TradingView's Date range: a blue band between two edge lines, an arrow across, the label under it
          const col="#2962ff",R=rngInfo(d),my=(a[1]+b[1])/2,dir=b[0]>=a[0]?1:-1;
          x.fillStyle=alpha(col,.12);x.fillRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);x.strokeStyle=col;x.lineWidth=1;x.beginPath();
          x.moveTo(a[0],a[1]);x.lineTo(a[0],b[1]);x.moveTo(b[0],a[1]);x.lineTo(b[0],b[1]);x.moveTo(a[0],my);x.lineTo(b[0],my);
          if(Math.abs(b[0]-a[0])>12){x.moveTo(b[0]-dir*6,my-4);x.lineTo(b[0],my);x.lineTo(b[0]-dir*6,my+4)}x.stroke();
          rngBox(x,[R.span],(a[0]+b[0])/2,Math.max(a[1],b[1]),true,col,m)}
        else if(d.type==="text"){const fs=d.fs||13;x.textBaseline="bottom";x.font=dFont(d,fs);const tw=x.measureText(d.text||"").width;
          x.globalAlpha=1;x.fillStyle=alpha(bg.startsWith("#")?bg:"#ffffff",.8);x.fillRect(a[0]-3,a[1]-fs-5,tw+6,fs+7);x.globalAlpha=d.o??1;x.fillStyle=c;x.fillText(d.text||"",a[0],a[1]);x.font="600 11px -apple-system,BlinkMacSystemFont,Roboto,sans-serif"}
        if(d.text&&d.type!=="text"&&!d._pre)dText(x,d,P,m,c);
        x.globalAlpha=1;if(sel||d._pre){x.setLineDash([]);const hc=colors().dark?"#6e95ff":"#2962ff",R=sel?(coarse()?9:7):4.5;
          for(const q of(d.type==="text"?[]:P)){x.beginPath();x.arc(q[0]==null?0:q[0],d.type==="vline"?m.height/2:q[1],R,0,7);x.fillStyle=bg;x.fill();x.lineWidth=2;x.strokeStyle=sel?hc:c;x.stroke()}}}
      x.setLineDash([])})}}
const dFont=(d,fs)=>`${d.fi?"italic ":""}${d.fb?"700":"500"} ${fs}px -apple-system,BlinkMacSystemFont,Roboto,sans-serif`;
// a line's own text (Text tab): above, on or below the line, at its start, middle or end, turned with the line
function dText(x,d,P,m,lc){const fs=d.fs||14,tv=d.tv||"top",th=d.th||"center",[a,b]=P;x.save();x.setLineDash([]);
  x.font=dFont(d,fs);x.fillStyle=d.tc?d.tc:lc;x.globalAlpha=d.tc?(d.to??1):Math.max(d.to??1,.85);
  const off=tv==="top"?-4:tv==="bottom"?4:0;x.textBaseline=tv==="top"?"bottom":tv==="bottom"?"top":"middle";
  if(d.type==="hline"){x.textAlign=th;x.fillText(d.text,th==="left"?8:th==="right"?m.width-86:m.width/2,a[1]+off)}
  else if(d.type==="vline"){x.translate(a[0],th==="left"?m.height-8:th==="right"?8:m.height/2);x.rotate(-Math.PI/2);x.textAlign=th==="left"?"left":th==="right"?"right":"center";x.fillText(d.text,0,off)}
  else if(d.type==="rect"){const l=Math.min(a[0],b[0]),r=Math.max(a[0],b[0]),t=Math.min(a[1],b[1]),bt=Math.max(a[1],b[1]);x.textAlign=th;
    x.textBaseline=tv==="top"?"top":tv==="bottom"?"bottom":"middle";x.fillText(d.text,th==="left"?l+6:th==="right"?r-6:(l+r)/2,tv==="top"?t+5:tv==="bottom"?bt-5:(t+bt)/2)}
  else{let p=a,q2=b;if(b[0]<a[0]){p=b;q2=a}const ang=Math.atan2(q2[1]-p[1],q2[0]-p[0]);
    const at=th==="left"?p:th==="right"?q2:[(p[0]+q2[0])/2,(p[1]+q2[1])/2];x.translate(at[0],at[1]);x.rotate(ang);
    x.textAlign=th==="left"?"left":th==="right"?"right":"center";x.fillText(d.text,th==="left"?4:th==="right"?-4:0,off)}
  x.restore()}
function dSelForTags(){if(D.hide)return null;if(D.drag&&D.drag.moved)return D.drag.s;return D.tool?null:D.list.find(d=>d.id===D.sel)||null}
// a date as the time axis shows it on the crosshair: "Sun 13 Dec '26 13:30" (no time on daily and longer timeframes)
function fmtDT(t){const od=offDay(),d=new Date((t+shift()+(od?tzOff():0))*1000),W=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],M=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],z=n=>String(n).padStart(2,"0");
  const s=`${W[d.getUTCDay()]} ${z(d.getUTCDate())} ${M[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;return tf().sec<86400||od?`${s} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`:s}
// a length of time in words: "45 min", "5 h 30 min", "3 days 4 h", "2 weeks 3 days (17 days)", "5 months 2 weeks (161 days)", "2.4 years (877 days)"
function durTxt(sec){const m=Math.round(Math.abs(sec)/60),pl=(n,w)=>n+" "+w+(n===1?"":"s");if(m<60)return m+" min";
  const h=Math.floor(m/60),mm=m%60;if(h<24)return h+" h"+(mm?" "+mm+" min":"");
  const d=Math.floor(h/24),hh=h%24;if(d<7)return pl(d,"day")+(hh?" "+hh+" h":"");const all=` (${d} days)`;
  if(d<61){const w=Math.floor(d/7),r=d%7;return pl(w,"week")+(r?" "+pl(r,"day"):"")+all}
  if(d<730){const mo=Math.floor(d/30.44),r=Math.floor((d-mo*30.44)/7);return pl(mo,"month")+(r?" "+pl(r,"week"):"")+all}
  return(d/365.25).toFixed(1)+" years"+all}
// Dec 27: what the measuring tools show between their two points: bars (minus when drawn right to left, as on TradingView), the time
// in words, both dates and the volume of the candles in the range
function rngInfo(d){const t0=Math.min(d.pts[0].t,d.pts[1].t),t1=Math.max(d.pts[0].t,d.pts[1].t),bk=d.pts[1].t<d.pts[0].t,l0=tToL(t0),l1=tToL(t1),bars=Math.abs(Math.round((l1??0)-(l0??0)));
  let v=0;const B=CH.bars;if(B.length&&l0!=null&&l1!=null){const i0=Math.max(0,Math.ceil(l0-1e-6)),i1=Math.min(B.length-1,Math.floor(l1+1e-6));for(let i=i0;i<=i1;i++)v+=+B[i].volume||0}
  const vf=new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:2});
  return{span:`${bk&&bars?"-":""}${bars} bar${bars===1?"":"s"}, ${durTxt(t1-t0)}`,dates:`${fmtDT(t0)} → ${fmtDT(t1)}`,vol:v>0?"Vol "+vf.format(v):""}}
// a TradingView-style label: a rounded box, white text, one line each, under (below=true) or over the point y, kept inside the chart
// and clear of the drawing tools column
function rngBox(x,lines,cx,y,below,col,m){const ga=x.globalAlpha;x.globalAlpha=1;x.font="600 11px -apple-system,BlinkMacSystemFont,Roboto,sans-serif";
  const lh=15,w=Math.ceil(Math.max(...lines.map(t=>x.measureText(t).width)))+16,h=lines.length*lh+8,L0=q("#cg-card").classList.contains("drawing")?52:0;
  const l=Math.max(L0+2,Math.min(m.width-w-2,cx-w/2));let t=below?y+8:y-8-h;t=Math.max(2,Math.min(m.height-h-2,t));
  x.fillStyle=col;x.beginPath();if(x.roundRect)x.roundRect(l,t,w,h,4);else x.rect(l,t,w,h);x.fill();
  x.fillStyle="#fff";x.textAlign="center";x.textBaseline="middle";lines.forEach((s,i)=>x.fillText(s,l+w/2,t+4+lh*i+lh/2+.5));
  x.textAlign="left";x.textBaseline="bottom";x.globalAlpha=ga}
function tag(x,t,px,py,col,al,box){x.textAlign=al;x.textBaseline="bottom";if(box){const w=x.measureText(t).width+10,l=al==="center"?px-w/2:al==="right"?px-w:px;x.fillStyle=col;x.fillRect(l,py-16,w,18);x.fillStyle="#fff";x.fillText(t,px,py-2)}
  else{x.fillStyle=col;x.fillText(t,px,py)}x.textAlign="left"}
// one drawing layer on the price chart and one on each lower panel
function attachDraw(){if(!CH.main)return;const M=CH.dps||(CH.dps=new Map()),want=[CH.main,...S.inds.filter(x=>!x.hide&&x._pane&&x._s&&x._s[0]).map(x=>x._s[0])];
  for(const[ser,pr]of[...M]){if(!want.includes(ser)){try{ser.detachPrimitive(pr)}catch(e){}M.delete(ser)}}
  for(const ser of want)if(!M.has(ser)){const pr=new DrawPrim(ser);try{ser.attachPrimitive(pr);M.set(ser,pr)}catch(e){}}
  CH.dp=M.get(CH.main)}
const redraw=()=>{if(CH.dps)for(const pr of CH.dps.values())pr.req&&pr.req();const c=q("#cg-chart");if(c)c.classList.toggle("dsel",!!(D.sel||D.tool))};
function hint(t){const h=q("#cg-hint");h.textContent=t||"";h.classList.toggle("on",!!t)}
function setTool(t){D.tool=t;D.pend=null;D.hover=null;D.mv=false;if(t)D.sel=null;drawUI();hint("");
  if(t&&coarse()&&CH.chart)curStart();else if(D.cm||!t){if(D.cm)curStop();else if(!t)chartNav(true)}
  stepUI();redraw()}
function drawUI(){const open=q("#cg-card").classList.contains("drawing");q("#cg-card").classList.toggle("ur-on",!!D.sel||!!UR.t);{const c=q("#cg-chart");if(c)c.classList.toggle("dsel",!!(D.sel||D.tool))}
  q("#cg-dtools").innerHTML=`<button class="dt" data-dt="close" aria-label="Close drawing tools">✕</button>`+DTOOLS.map(([k,n,,ic])=>`<button class="dt${D.tool===k?" on":""}" data-dt="${k}" title="${n}" aria-label="${n}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ic}</svg></button>`).join("")
    +`<span class="dt-sep"></span><button class="dt${D.magnet?" on":""}" data-dt="magnet" title="Magnet: snap to open, high, low or close" aria-label="Magnet"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 4v7a6 6 0 0 0 12 0V4M6 8h4M14 8h4"/></svg></button>`
    +`<button class="dt${D.hide?" on":""}" data-dt="hide" title="${D.hide?"Show":"Hide"} drawings" aria-label="Hide drawings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${D.hide?'<path d="M4 4l16 16"/>':""}</svg></button>`
    +`<button class="dt${D.keep?" on":""}" data-dt="keep" title="Keep drawing: the tool stays on after each drawing" aria-label="Keep drawing" aria-pressed="${!!D.keep}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1L18 9a2.1 2.1 0 0 0-3-3L5 16z"/><rect x="14" y="15" width="7" height="6" rx="1"/><path d="M15.5 15v-1.5a2 2 0 0 1 4 0V15"/></svg></button>`
    +`<button class="dt${D.clr?" warn":""}" data-dt="clear" title="Delete all drawings" aria-label="Delete all drawings">${D.clr?"Delete all?":'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>'}</button>`;
  // the selected drawing's floating bar, like TradingView's (Dec 20): grip to move it, line colour, text colour, width, style, 45°, delete, •••
  const s=D.list.find(d=>d.id===D.sel),e=q("#cg-dsel");e.classList.toggle("on",!!s&&!D.tool);
  const ic=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  if(s){const col=s.c==="#111111"?"var(--ink)":alpha(s.c,s.o??1),lines=s.type!=="text",tcol=alpha(s.tc||(s.c==="#111111"?"#787b86":s.c),s.to??1);
    e.innerHTML=`<button class="dt ds-grip" data-de="grip" aria-label="Move this bar">${ic('<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>')}</button>`
      +(s.lock?`<button class="dt on" data-de="lock" aria-label="Unlock drawing" title="Locked: tap to unlock">${ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>')}</button>`:"")
      +`<button class="dt ds-col" data-de="col" aria-label="Line colour">${ic('<path d="M4 20l4-1L18 9a2.1 2.1 0 0 0-3-3L5 16z"/>')}<i style="background:${col}"></i></button>`
      +(lines?`<button class="dt ds-col" data-de="tcol" aria-label="Text colour">${ic('<path d="M6 5h12M12 5v13"/>')}<i style="background:${tcol}"></i></button>`:`<button class="dt ds-txt" data-de="edit">Edit</button>`)
      +(lines?`<button class="dt ds-w" data-de="w" aria-label="Line width">${s.w||2}px</button><button class="dt ds-ls" data-de="ls" aria-label="Line style"><i class="ls${s.ls||0}"></i></button>`:"")
      +(/^(trend|ray)$/.test(s.type)?`<button class="dt${S.d45?" on":""}" data-de="a45" aria-label="Keep to 45°" aria-pressed="${!!S.d45}" title="Keep to 45° steps">${ic('<path d="M4 20h16M4 20L16 8"/><path d="M10 20a6 6 0 0 0-1.8-4.2"/>')}</button>`:"")
      +`<button class="dt" data-de="del" aria-label="Delete drawing">${ic('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>')}</button><button class="dt" data-de="more" aria-label="More">${ic('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>')}</button>`;
    dselPlace()}
  dmode();
  q("#cg-draw").classList.toggle("on",open);grips()}// the panel grips hide while drawing (Dec 20)
function dselPlace(){const e=q("#cg-dsel"),pl=q("#cg-card .cg-plot");if(!e||!pl)return;const P=S.dsPos;
  // a drawing on RSI or another lower panel: the bar sits just above that panel, so it never covers the drawing it belongs to
  if(!P){e.style.left=e.style.top=e.style.transform=e.style.bottom="";const sd=D.list.find(d=>d.id===D.sel),po=sd&&sd.pn?paneOfSer(serOf(sd)):null;
    if(po){const pr=pl.getBoundingClientRect();e.style.bottom=Math.max(8,pr.bottom-po.r.top+8)+"px"}return}
  const W=pl.clientWidth,H=pl.clientHeight,w=e.offsetWidth||240,h=e.offsetHeight||40;
  e.style.transform="none";e.style.bottom="auto";e.style.left=Math.max(4,Math.min(W-w-4,P.x*W))+"px";e.style.top=Math.max(4,Math.min(H-h-4,P.y*H))+"px"}
// the bottom pills and buttons stay as they are while drawing or with a drawing selected (Dec 21: "do not remove any other else while that
// magnet button option is there"); the magnet shows in the bottom row beside them. The legend steps aside only while a tool places points
function dmode(){const c=q("#cg-card");if(!c)return;c.classList.toggle("dtool",!!D.tool);dbar()}
function drawMore(s){const body=h2el(`<div class="cg-set dm-list"><button class="dm-r" data-m="set">Settings</button>${s.type==="text"?"":`<button class="dm-r" data-m="coord">Coordinates</button>`}<button class="dm-r" data-m="lock">${s.lock?"Unlock":"Lock"}</button><button class="dm-r" data-m="clone">Clone</button><button class="dm-r dm-del" data-m="del">Remove</button></div>`);
  body.onclick=e=>{const b=e.target.closest("[data-m]");if(!b)return;closeSheet();
    if(b.dataset.m==="coord"||b.dataset.m==="set"){setTimeout(()=>dSet(s,b.dataset.m==="coord"?"coord":"style"),0);return}
    if(b.dataset.m==="lock"){s.lock=!s.lock;if(!s.lock)delete s.lock;toast(s.lock?"Drawing locked":"Drawing unlocked")}else
    if(b.dataset.m==="clone"){const ts=CH.chart.timeScale(),n={...s,lock:undefined,id:Date.now().toString(36),pts:withS(serOf(s)||CH.main,()=>s.pts.map(p=>{const y=yOf(p),l=tToL(p.t);const pp=y==null?p.p:dS().coordinateToPrice(y+18);return{t:l==null?p.t:lToT(l+3),p:pp??p.p}}))};void ts;D.list.push(n);D.sel=n.id}
    else{D.list=D.list.filter(d=>d!==s);D.sel=null}
    dsave();drawUI();redraw()};
  sheet(DTOOLS.find(z=>z[0]===s.type)?.[1]||"Drawing",body)}
/* Drawing settings (Dec 20, like TradingView's): double tap a drawing, or ••• › Settings. Tabs Style, Text, Coordinates and Visibility;
   changes show at once, Cancel puts the drawing back as it was, Ok keeps them */
function pStep(p){const v=Math.abs(p)*.001||.01,e=10**Math.floor(Math.log10(v)),f=v/e;return(f<1.5?1:f<3.5?2:f<7.5?5:10)*e}
const VIS=[["m","Minutes",3600],["h","Hours",86400],["d","Days",604800],["w","Weeks",2592000],["M","Months",Infinity]];
const visKey=()=>{const sec=tf().sec;return VIS.find(v=>sec<v[2])[0]};
const dVis=d=>!d.vis||!d.vis.includes(visKey());
const FS=[10,11,12,14,16,20,24,28,32,40];
function dSet(s,tab){const snap=JSON.stringify(s),isT=s.type==="text",n=/^(hline|vline|text)$/.test(s.type)?1:2,noP=s.type==="vline",noT=s.type==="hline";
  let cur=tab||"style";const TABS=[["style","Style"],["text","Text"],...(isT?[]:[["coord","Coordinates"]]),["vis","Visibility"]];if(isT&&cur==="coord")cur="text";
  const sw=(k,c,a)=>`<button type="button" class="cp-sw" data-sc="${k}" aria-label="Colour" style="--c:${cJoin(cParse(c).h,a)}"></button>`;
  const lc=()=>s.c==="#111111"?colors().ink:s.c,tc=()=>s.tc||(s.c==="#111111"?colors().ink:s.c);
  const pane=()=>{if(cur==="style")return isT?`<div class="st-r"><span>Colour</span><span class="sp"></span>${sw("c",lc(),s.o??1)}</div>`
      :`<div class="st-r"><span>Line</span><span class="sp"></span>${sw("c",lc(),s.o??1)}<select data-sf="w" aria-label="Width">${[1,2,3,4].map(v=>`<option value="${v}"${(s.w||2)==v?" selected":""}>${v}px</option>`).join("")}</select><select data-sf="ls" aria-label="Line style">${["Solid","Dashed","Dotted"].map((v,i)=>`<option value="${i}"${(s.ls||0)==i?" selected":""}>${v}</option>`).join("")}</select></div>`
        +(s.type==="trend"?`<label class="st-r"><input type="checkbox" data-sf="xl"${s.xl?" checked":""}><span>Extend left</span></label><label class="st-r"><input type="checkbox" data-sf="xr"${s.xr?" checked":""}><span>Extend right</span></label>`:"")
        +`<label class="st-r"><input type="checkbox" data-sf="lock"${s.lock?" checked":""}><span>Lock (can't be moved until unlocked)</span></label>`;
    if(cur==="text")return`<div class="ds-trow">${sw("t",isT?lc():tc(),isT?(s.o??1):(s.to??1))}<select data-sf="fs" aria-label="Font size">${FS.map(v=>`<option${(s.fs||(isT?13:14))==v?" selected":""}>${v}</option>`).join("")}</select><button type="button" class="ds-b${s.fb?" on":""}" data-sf="fb" aria-label="Bold" aria-pressed="${!!s.fb}"><b>B</b></button><button type="button" class="ds-b${s.fi?" on":""}" data-sf="fi" aria-label="Italic" aria-pressed="${!!s.fi}"><i>I</i></button></div>
      <textarea class="pk-q ds-ta" data-sf="text" rows="4" maxlength="200" placeholder="Add text">${esc(s.text||"")}</textarea>`
      +(isT?"":`<div class="st-r ds-al"><span>Text alignment</span><span class="sp"></span><select data-sf="tv" aria-label="Vertical">${[["top","Top"],["middle","Middle"],["bottom","Bottom"]].map(([k,l])=>`<option value="${k}"${(s.tv||"top")===k?" selected":""}>${l}</option>`).join("")}</select><select data-sf="th" aria-label="Horizontal">${[["left","Left"],["center","Center"],["right","Right"]].map(([k,l])=>`<option value="${k}"${(s.th||"center")===k?" selected":""}>${l}</option>`).join("")}</select></div>`);
    if(cur==="coord"){let h="";for(let i=0;i<n;i++){h+=`<div class="dc-pt">#${i+1} (${[noP?"":"price",noT?"":"bar"].filter(Boolean).join(", ")})</div>`
        +(noP?"":`<div class="dc-r"><span>Price</span><button class="dc-s" data-dc="p-${i}" aria-label="Lower price">−</button><input class="pk-q" type="text" inputmode="decimal" data-pi="${i}" aria-label="Point ${i+1} price"><button class="dc-s" data-dc="p+${i}" aria-label="Raise price">+</button></div>`)
        +(noT?"":`<div class="dc-r"><span>Bar</span><button class="dc-s" data-dc="t-${i}" aria-label="One bar left">−</button><input class="pk-q" type="text" inputmode="numeric" data-ti="${i}" aria-label="Point ${i+1} bar"><button class="dc-s" data-dc="t+${i}" aria-label="One bar right">+</button></div><div class="dc-dt" data-td="${i}"></div>`)}
      if(n>1)h+=`<div class="dc-pt">Length</div><div class="dc-r"><span>Bars</span><button class="dc-s" data-dc="l-" aria-label="Shorter">−</button><input class="pk-q" type="text" inputmode="numeric" data-len aria-label="Length in bars"><button class="dc-s" data-dc="l+" aria-label="Longer">+</button></div>`;
      return h}
    return`<p class="ds-note">Show this drawing on</p>`+VIS.map(([k,l])=>`<label class="st-r"><input type="checkbox" data-vis="${k}"${(s.vis||[]).includes(k)?"":" checked"}><span>${l}</span></label>`).join("")};
  const body=h2el(`<div class="cg-set ds-set"><div class="ds-tabs" role="tablist"></div><div class="ds-pane"></div><div class="ds-foot"><button type="button" class="pk-b" data-x="more" aria-label="More">•••</button><span class="sp"></span><button type="button" class="pk-b" data-x="cancel">Cancel</button><button type="button" class="pk-b pri" data-x="ok">Ok</button></div></div>`);
  const bar=i=>Math.round(tToL(s.pts[i].t)),bars=()=>bar(1)-bar(0);
  const fill=()=>{body.querySelectorAll("[data-pi]").forEach(e=>{if(e!==document.activeElement)e.value=fp(s.pts[+e.dataset.pi].p).replace(/,/g,"")});
    body.querySelectorAll("[data-ti]").forEach(e=>{if(e!==document.activeElement)e.value=bar(+e.dataset.ti)});
    body.querySelectorAll("[data-td]").forEach(e=>{e.textContent=fmtDT(s.pts[+e.dataset.td].t)});
    const L=body.querySelector("[data-len]");if(L&&L!==document.activeElement)L.value=bars()};
  const show=()=>{body.querySelector(".ds-tabs").innerHTML=TABS.map(([k,l])=>`<button role="tab" type="button" data-tab="${k}" class="${k===cur?"on":""}" aria-selected="${k===cur}">${l}</button>`).join("");
    body.querySelector(".ds-pane").innerHTML=pane();fill()};
  const live=()=>{fill();redraw();drawUI()};
  const atBar=(i,l)=>{s.pts[i]={...s.pts[i],t:lToT(l)}};
  body.addEventListener("click",e=>{const t=e.target.closest("[data-tab]");if(t){cur=t.dataset.tab;show();return}
    const sc=e.target.closest("[data-sc]");if(sc){const k=sc.dataset.sc,txt=k==="t"&&!isT;
      openPal(sc,txt?tc():lc(),txt?(s.to??1):(s.o??1),(h,a)=>{if(txt){s.tc=h;s.to=a}else{s.c=h;s.o=a}live()});return}
    const b=e.target.closest("[data-sf=fb],[data-sf=fi]");if(b){const k=b.dataset.sf;s[k]=!s[k];if(!s[k])delete s[k];b.classList.toggle("on",!!s[k]);live();return}
    const d=e.target.closest("[data-dc]");if(d){const k=d.dataset.dc,i=+k.slice(2)||0;
      if(k[0]==="p"){const p=s.pts[i].p;s.pts[i]={...s.pts[i],p:+(p+(k[1]==="+"?1:-1)*pStep(p)).toPrecision(12)}}
      else if(k[0]==="t")atBar(i,bar(i)+(k[1]==="+"?1:-1));
      else{const b2=bars()+(k[1]==="+"?1:-1);if(b2===0)return;atBar(1,bar(0)+b2)}
      live();return}
    const x=e.target.closest("[data-x]");if(!x)return;const k=x.dataset.x;
    if(k==="ok"){D.cfg=null;closeSheet();dsave();drawUI();redraw()}
    else if(k==="cancel")closeSheet();
    else if(k==="more"){D.cfg=null;closeSheet(true);if(D.list.includes(s)){dsave();drawMore(s)}}});
  body.addEventListener("input",e=>{const t=e.target,k=t.dataset.sf;if(k==="text"){s.text=t.value;redraw()}});
  body.addEventListener("change",e=>{const t=e.target,k=t.dataset.sf;
    if(k==="w"||k==="ls"||k==="fs")s[k]=+t.value;else if(k==="tv"||k==="th")s[k]=t.value;
    else if(k==="xl"||k==="xr"||k==="lock"){if(t.checked)s[k]=true;else delete s[k]}
    else if(t.dataset.vis){const v=new Set(s.vis||[]);t.checked?v.delete(t.dataset.vis):v.add(t.dataset.vis);s.vis=[...v];if(!s.vis.length)delete s.vis}
    else if(t.dataset.pi!=null){const v=parseFloat(t.value.replace(/[^0-9.\-]/g,""));if(isFinite(v)&&v>0)s.pts[+t.dataset.pi]={...s.pts[+t.dataset.pi],p:v};t.blur()}
    else if(t.dataset.ti!=null){const v=parseInt(t.value,10);if(isFinite(v))atBar(+t.dataset.ti,v);t.blur()}
    else if(t.dataset.len!=null){const v=parseInt(t.value,10);if(isFinite(v)&&v!==0)atBar(1,bar(0)+v);t.blur()}
    live()});
  body.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("input"))e.target.dispatchEvent(new Event("change",{bubbles:true}))});
  sheet(DTOOLS.find(z=>z[0]===s.type)?.[1]||"Drawing",body);show();
  D.cfg={s,snap}}// closing any other way than Ok (✕, Cancel, a tap outside) puts the drawing back
function dSetEnd(){const c=D.cfg;if(!c)return;D.cfg=null;const o=JSON.parse(c.snap);Object.keys(c.s).forEach(k=>delete c.s[k]);Object.assign(c.s,o);redraw();drawUI()}
function askText(cur,done){const body=h2el(`<div class="cg-set"><label class="st-r"><input class="pk-q" type="text" maxlength="80" placeholder="Your note" value="${esc(cur||"")}"></label><div class="st-btns"><button class="pk-b pri" data-ok>Add</button></div></div>`);
  sheet("Text",body);const i=body.querySelector("input");setTimeout(()=>i.focus(),50);
  const ok=()=>{const v=i.value.trim();closeSheet();done(v)};body.querySelector("[data-ok]").onclick=ok;i.onkeydown=e=>{if(e.key==="Enter")ok()}}
function onChartClick(p){if(!p||!p.point||!CH.main)return;if(D.dragged){D.dragged=false;return}
  const{x,y}=p.point,pi=p.paneIndex||0,inst=pi?pInst(pi):null,ser=pi===0?CH.main:inst&&inst._s[0];if(!ser)return;const pn=inst?inst.u:null,pid=inst?inst.id:null;
  if(D.tool){if(D.cm)return;if(D.pend&&serOf(D.pend)!==ser)return;withS(ser,()=>{const pt=ptAt(x,y,true);if(pt)placePt(D.pend?ang45(pt):pt,pn,pid)});return}
  if(D.hide)return;let best=null,bd=coarse()?16:10;for(const d of D.list){if(serOf(d)!==ser)continue;const h=hit(d,x,y);if(h<bd){bd=h;best=d}}
  const now=Date.now(),dbl=best&&D.lt&&D.lt.id===best.id&&now-D.lt.t<450;D.lt=best?{id:best.id,t:now}:null;
  D.sel=best?best.id:null;if(best)q("#cg-card").classList.add("drawing");drawUI();redraw();
  if(dbl){D.lt=null;dSet(best,best.type==="text"?"text":"style")}}
// place the next point of the drawing being made (a mouse click, or a tap that sets the point under the touch cursor)
// Dec 27: the date range tools sit on candles, as on TradingView, so the bar count and the dates name real candles
const RNG={measure:1,tmeasure:1},onBar=pt=>{if(!pt)return pt;const l=tToL(pt.t);return l==null?pt:{...pt,t:lToT(Math.round(l))}};
// Dec 27: while an end of a drawing is dragged, the chart's crosshair stands on the candle under it, with its date on the time axis and
// its price on the price column ("the vertical crosshair should be visible on the candle, so that I know which date and on which candle I am")
function dragCross(pt,ser){try{const ts=CH.chart.timeScale(),tm=ts.coordinateToTime(ts.logicalToCoordinate(Math.round(tToL(pt.t))));if(tm!=null)CH.chart.setCrosshairPosition(pt.p,tm,ser);else CH.chart.clearCrosshairPosition()}catch(e){}}
function placePt(pt,pn,pid){const def=DTOOLS.find(z=>z[0]===D.tool);if(!def||!pt)return;if(RNG[D.tool])pt=onBar(pt);const at=pn?{pn,pid}:{};
  if(def[2]===2&&!D.pend){D.pend={id:Date.now().toString(36),type:D.tool,pts:[pt],c:D.tool==="fib"?"#ff9800":DCOL[0],w:LW(D.tool),...LO(D.tool),...at};D.mv=false;D.hover=pt;stepUI();redraw();return}
  const d=D.pend?{...D.pend,pts:[D.pend.pts[0],pt]}:{id:Date.now().toString(36),type:D.tool,pts:[pt],c:D.tool==="hline"?"#ff9800":DCOL[0],w:LW(D.tool),...LO(D.tool),...at};
  const tool=D.tool;
  const fin=()=>{D.list.push(d);dsave();if(D.keep){setTool(tool);D.sel=null}else{setTool(null);D.sel=d.id;q("#cg-card").classList.add("drawing")}drawUI();redraw()};
  if(d.type==="text"){askText("",v=>{if(!v){setTool(null);return}d.text=v;d.c="#111111";fin()});return}
  fin()}
// 45°: the second point (or a dragged point) of a trend line or ray keeps to steps of 45° on screen (button on the drawing's toolbar)
function ang45(pt,anchor,type){anchor=anchor||(D.pend&&D.pend.pts[0]);type=type||(D.pend&&D.pend.type);
  if(!S.d45||!anchor||!pt||!/^(trend|ray)$/.test(type||""))return pt;
  const ax=xOf(anchor),ay=yOf(anchor),bx=xOf(pt),by=yOf(pt);if([ax,ay,bx,by].some(v=>v==null))return pt;
  const dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy);if(L<1)return pt;const a=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4);
  const x=ax+Math.cos(a)*L,y=ay+Math.sin(a)*L,l=CH.chart.timeScale().coordinateToLogical(x),p=dS().coordinateToPrice(y);
  return l==null||p==null?pt:{t:lToT(l),p}}
/* ---------- touch cursor (Dec 20, like TradingView's phone app): with a drawing tool on, a drag anywhere moves a crosshair from where
   it is (the finger never covers the spot), a tap anywhere sets the point under the crosshair, and the chart doesn't move ---------- */
function curTop(){const el=CH.chart.panes()[0].getHTMLElement();return el?el.getBoundingClientRect().top:0}
function curH(){let b=0;for(const p of CH.chart.panes()){const el=p.getHTMLElement();if(el)b=Math.max(b,el.getBoundingClientRect().bottom)}return Math.max(10,b-curTop())}
// the panel the cursor is in (a drawing that has its first point stays in that point's panel); D.cpo keeps it for the tap that follows
function curPo(){const cy=curTop()+D.cur.y;let po=D.pend?paneOfSer(serOf(D.pend)):paneAt(cy,true);if(!po)return null;D.cpo=po;return po}
function curPt(){if(!D.cur||!CH.main)return null;const po=curPo();if(!po)return null;const ly=Math.max(0,Math.min(po.r.height-1,curTop()+D.cur.y-po.r.top));
  return withS(po.ser,()=>ptAt(D.cur.x,ly,true))}
function curShow(){const pt=curPt();if(!pt||!CH.chart)return;const po=D.cpo;let l=Math.round(tToL(pt.t));const tm=CH.chart.timeScale().coordinateToTime(CH.chart.timeScale().logicalToCoordinate(l));
  D.hover=D.pend?withS(po.ser,()=>ang45(pt)):pt;try{if(tm!=null)CH.chart.setCrosshairPosition(D.hover.p,tm,po.ser)}catch(e){}redraw()}
function curStart(){const w=CH.chart.paneSize(0).width,h=CH.chart.paneSize(0).height;if(!D.cur)D.cur={x:w*.55,y:h*.45};
  D.cur.x=Math.max(4,Math.min(w-4,D.cur.x));D.cur.y=Math.max(4,Math.min(curH()-4,D.cur.y));D.cm=true;D.mv=false;chartNav(false);curShow()}
function curStop(){D.cm=false;D.cur=null;try{CH.chart.clearCrosshairPosition()}catch(e){}chartNav(true)}
function chartNav(on){if(!CH.chart)return;if(!on){CH.chart.applyOptions({handleScroll:false,handleScale:false});return}
  CH.chart.applyOptions({handleScroll:{mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:q("#cg-card").classList.contains("full")},handleScale:{axisPressedMouseMove:{time:true,price:true},axisDoubleClickReset:{time:true,price:true},mouseWheel:true,pinch:true}})}
// the step strip at the top of the chart: "1 of 4  Move cursor to start point", with a bin that cancels
function stepUI(){const el=q("#cg-dstep");if(!el)return;const def=D.tool&&DTOOLS.find(z=>z[0]===D.tool);dmode();
  if(!def){el.classList.remove("on");dbar();return}
  const n=def[2],i=D.pend?1:0,mv=!!D.mv||!D.cm,tap=coarse()?"Tap":"Click",last=i===n-1;
  const t=!mv?(i===0?(n===1?"Move cursor to the point":"Move cursor to start point"):"Move cursor to next point"):(last?`${tap} to finish up`:`${tap} to set first point`);
  const num=D.cm?`${i*2+(mv?2:1)} of ${n*2}`:`${i+1} of ${n}`;// a mouse has no separate "move" steps
  el.innerHTML=`<span class="ds-n">${num}</span><span class="ds-t">${t}</span><button class="ds-x" aria-label="Cancel drawing"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>`;
  el.classList.add("on");el.querySelector(".ds-x").onclick=()=>setTool(null);dbar()}
// the bottom row's magnet (only while the drawing tools are open or a drawing is selected) and the button that shows or hides every drawing
function dbar(){const b=q("#cg-dbar");if(b)b.innerHTML="";if(D.tool){D.last=D.tool;if(S.dLast!==D.tool){S.dLast=D.tool;quiet()}}
  const c=q("#cg-card"),m=q("#cg-mag"),v=q("#cg-dv");
  if(m){m.hidden=!(c&&c.classList.contains("drawing"));m.classList.toggle("on",!!D.magnet);m.setAttribute("aria-pressed",!!D.magnet)}
  if(v){v.classList.toggle("on",!D.hide);v.setAttribute("aria-pressed",!D.hide);v.title=D.hide?"Show drawings":"Hide drawings"}}
function initDraw(){
  // touch cursor: these listeners run before the chart's own, and keep every touch away from it while a tool is on
  {const el=q("#cg-chart");let tp=null;
    const inMain=e=>{const pe=CH.chart.panes()[0].getHTMLElement(),r=pe.getBoundingClientRect();return e.clientY<=r.bottom};
    const own=e=>D.cm&&D.tool&&e.pointerType!=="mouse";
    el.addEventListener("pointerdown",e=>{if(!own(e))return;e.stopImmediatePropagation();e.preventDefault();if(tp&&!tp.pc)return;
      tp={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now(),cx:D.cur.x,cy:D.cur.y,moved:false};try{el.setPointerCapture(e.pointerId)}catch(x){}},{capture:true});
    const mvTo=(cx,cy)=>{const dx=cx-tp.x,dy=cy-tp.y;if(!tp.moved&&Math.hypot(dx,dy)<6)return;tp.moved=true;
      const w=CH.chart.paneSize(0).width,h=curH();D.cur.x=Math.max(0,Math.min(w-1,tp.cx+dx));D.cur.y=Math.max(0,Math.min(h-1,tp.cy+dy));
      if(!D.mv){D.mv=true;stepUI()}curShow()};
    el.addEventListener("pointermove",e=>{if(!own(e)||!tp||tp.id!==e.pointerId)return;e.stopImmediatePropagation();e.preventDefault();mvTo(e.clientX,e.clientY)},{capture:true});
    // Dec 21 ("it just draws a little bit, and then stops"): a phone's browser can take a moving finger over and cancel its pointer
    // half way. The touch then goes on as touch events only, so the cursor keeps following those until the finger lifts.
    const up=e=>{if(!own(e)||!tp||tp.id!==e.pointerId)return;e.stopImmediatePropagation();if(e.type==="pointercancel"){tp.pc=true;return}const t=tp;tp=null;try{el.releasePointerCapture(e.pointerId)}catch(x){}
      if(e.type==="pointerup"&&!t.moved&&Date.now()-t.t<600){const pt=curPt(),po=D.cpo;if(pt&&po){D.mv=false;withS(po.ser,()=>placePt(D.pend?ang45(pt):pt,po.pn,po.pid));if(D.cm){curShow();stepUI()}}}};
    el.addEventListener("pointerup",up,{capture:true});el.addEventListener("pointercancel",up,{capture:true});
    // the chart listens to touch events too: keep them from it while the cursor is in charge
    ["touchstart","touchmove","touchend","touchcancel"].forEach(k=>el.addEventListener(k,e=>{const ct=e.changedTouches&&e.changedTouches[0];
      if(ct&&tp&&tp.pc){if(k==="touchmove")mvTo(ct.clientX,ct.clientY);else if(k!=="touchstart")tp=null}
      if(ct&&D.drag&&D.drag.pc){if(k==="touchmove")D.dragTo(ct.clientX,ct.clientY);else if(k!=="touchstart")D.dragEnd()}
      if((D.cm&&D.tool)||D.drag){e.stopImmediatePropagation();if(e.cancelable)e.preventDefault()}},{capture:true,passive:false}));
    // (also while a finger drags a drawing or one of its points: otherwise the browser takes the touch over as a page swipe half way)
    void inMain}
  {const m=q("#cg-mag");if(m)m.onclick=()=>{D.magnet=S.dMag=!D.magnet;save();drawUI();if(D.cm)curShow()}}
  // show or hide every drawing, like the RSI and Cubes buttons (Dec 21: "with that button I can just turn off ... hide that drawing")
  {const v=q("#cg-dv");if(v)v.onclick=()=>{D.hide=S.dHide=!D.hide;if(D.hide){D.sel=null;if(D.tool)setTool(null)}save();drawUI();redraw()}}
  dbar();
  q("#cg-dbar").onclick=e=>{const b=e.target.closest("[data-db]");if(!b)return;const k=b.dataset.db;
    if(k==="back"&&!D.tool){q("#cg-card").classList.remove("drawing");D.sel=null;drawUI();redraw()}
    else if(k==="tool"&&!D.tool){setTool(b.dataset.t||D.last||S.dLast||"trend")}
    else if(k==="back"||k==="tool"){setTool(null);q("#cg-card").classList.add("drawing");drawUI()}
    else if(k==="magnet"){D.magnet=S.dMag=!D.magnet;save();drawUI();if(D.cm)curShow()}
    else if(k==="hide"){D.hide=S.dHide=!D.hide;save();drawUI();redraw()}
    else if(k==="keep"){D.keep=S.dKeep=!D.keep;save()}
    dbar()};
  const tapAt=e=>{const po=paneAt(e.clientY);if(!po)return;const r=po.r,x=e.clientX-r.left,y=e.clientY-r.top;
    if(x<0||y<0||y>r.height||x>CH.chart.paneSize(0).width)return;onChartClick({point:{x,y},paneIndex:po.i})};
  CH.chart.subscribeCrosshairMove(p=>{if(!D.tool||D.cm)return;const pi=p&&p.point?(p.paneIndex||0):-1,inst=pi>0?pInst(pi):null,ser=pi===0?CH.main:inst&&inst._s[0];
    if(ser&&(!D.pend||serOf(D.pend)===ser)){const pt=withS(ser,()=>{const q=ptAt(p.point.x,p.point.y,true);return D.pend&&q?ang45(q):q});if(!pt)return;D.hover=pt;if(!D.mv){D.mv=true;stepUI()}redraw()}});
  q("#cg-draw").onclick=()=>{const c=q("#cg-card"),on=!c.classList.contains("drawing");c.classList.toggle("drawing",on);if(!on){setTool(null);D.sel=null}
    else if(!D.magnet){D.magnet=S.dMag=true;save()}// the weak magnet is on each time the drawing tools open (Dec 21)
    drawUI();redraw()};
  q("#cg-dtools").onclick=e=>{const b=e.target.closest("[data-dt]");if(!b)return;const k=b.dataset.dt;if(k!=="clear")D.clr=false;
    if(k==="close"){q("#cg-card").classList.remove("drawing");D.sel=null;setTool(null)}
    else if(k==="magnet"){D.magnet=S.dMag=!D.magnet;save();drawUI();if(D.cm)curShow()}
    else if(k==="keep"){D.keep=S.dKeep=!D.keep;save();drawUI()}
    else if(k==="hide"){D.hide=S.dHide=!D.hide;save();D.sel=null;drawUI();redraw()}
    else if(k==="clear"){if(!D.list.length)return;if(D.clr){D.list=[];D.sel=null;D.clr=false;dsave();toast("Drawings deleted")}else{D.clr=true;setTimeout(()=>{if(D.clr){D.clr=false;drawUI()}},3000)}drawUI();redraw()}
    else setTool(D.tool===k?null:k)};
  q("#cg-dsel").onclick=e=>{const s=D.list.find(d=>d.id===D.sel);if(!s)return;const a=e.target.closest("[data-de]"),k=a&&a.dataset.de;
    if(k==="grip")return;
    if(k==="col"||k==="tcol"){const txt=k==="tcol";openPal(a,txt?(s.tc||(s.c==="#111111"?colors().ink:s.c)):(s.c==="#111111"?colors().ink:s.c),txt?(s.to??1):(s.o??1),(h,al)=>{if(txt){s.tc=h;s.to=al}else{s.c=h;s.o=al}
        const i=a.querySelector("i");if(i)i.style.background=alpha(h,al);redraw();clearTimeout(D.pt);D.pt=setTimeout(dsave,400)});return}
    if(k==="w")s.w=(s.w||2)%4+1;
    else if(k==="ls")s.ls=((s.ls||0)+1)%3;
    else if(k==="lock"){delete s.lock;toast("Drawing unlocked")}
    else if(k==="a45"){S.d45=!S.d45;save();if(S.d45&&s.pts.length===2){s.pts[1]=withS(serOf(s)||CH.main,()=>ang45(s.pts[1],s.pts[0],s.type))}}
    else if(k==="del"){D.list=D.list.filter(d=>d!==s);D.sel=null}
    else if(k==="edit"){dSet(s,"text");return}
    else if(k==="more"){drawMore(s);return}
    else return;dsave();drawUI();redraw()};
  // the six dots move the bar anywhere on the chart; the place is kept
  {const bar=q("#cg-dsel");let g=null;
    bar.addEventListener("pointerdown",e=>{if(!e.target.closest('[data-de="grip"]'))return;e.preventDefault();e.stopPropagation();closePal();
      const pl=q("#cg-card .cg-plot").getBoundingClientRect(),r=bar.getBoundingClientRect();g={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top,pl};try{bar.setPointerCapture(e.pointerId)}catch(x){}});
    bar.addEventListener("pointermove",e=>{if(!g||g.id!==e.pointerId)return;e.preventDefault();S.dsPos={x:(e.clientX-g.dx-g.pl.left)/g.pl.width,y:(e.clientY-g.dy-g.pl.top)/g.pl.height};dselPlace()});
    const up=e=>{if(!g||g.id!==e.pointerId)return;g=null;try{bar.releasePointerCapture(e.pointerId)}catch(x){}save()};
    bar.addEventListener("pointerup",up);bar.addEventListener("pointercancel",up);
    bar.addEventListener("touchmove",e=>{if(g&&e.cancelable)e.preventDefault()},{passive:false})}
  // drag a selected drawing (or one of its points) to move it
  const el=q("#cg-chart");
  el.addEventListener("pointerdown",e=>{if(D.drag&&D.drag.pc)D.dragEnd();D.tap={x:e.clientX,y:e.clientY,t:Date.now(),id:e.pointerId};const s=D.list.find(d=>d.id===D.sel);if(!s||D.tool||D.hide)return;
    const po=paneOfSer(serOf(s));if(!po)return;const r=po.r,x=e.clientX-r.left,y=e.clientY-r.top;if(y<0||y>r.height||x>CH.chart.paneSize(0).width)return;
    const hr=e.pointerType==="mouse"?14:26;let k=-1;withS(po.ser,()=>s.pts.forEach((p,i)=>{const px=xOf(p),py=s.type==="vline"?y:yOf(p);if(px!=null&&py!=null&&Math.hypot(px-x,py-y)<hr)k=i}));
    if(k<0&&hit(s,x,y)>12)return;if(s.lock)return;// a locked drawing stays where it is
    D.drag={s,k,x0:x,y0:y,orig:s.pts.map(p=>({...p})),l0:s.pts.map(p=>tToL(p.t)),moved:false,r,ser:po.ser};
    CH.chart.applyOptions({handleScroll:false,handleScale:false});el.setPointerCapture(e.pointerId);e.preventDefault();e.stopPropagation()},{capture:true});
  D.dragTo=(cx,cy)=>{const g=D.drag;if(!g)return;const x=cx-g.r.left,y=cy-g.r.top;if(Math.hypot(x-g.x0,y-g.y0)>3)g.moved=true;if(!g.moved)return;
    withS(g.ser,()=>{if(g.k>=0){const o=g.orig[g.k],ox=xOf(o),oy=yOf(o);let pt=ox==null||oy==null?ptAt(x,y,"weak"):ptAt(ox+(x-g.x0),oy+(y-g.y0),"weak");
      if(pt&&g.s.pts.length===2)pt=ang45(pt,g.s.pts[1-g.k],g.s.type);if(pt&&RNG[g.s.type])pt=onBar(pt);if(pt){g.s.pts[g.k]=pt;dragCross(pt,g.ser)}}
    else{const ts=CH.chart.timeScale(),dl0=ts.coordinateToLogical(x)-ts.coordinateToLogical(g.x0),dl=RNG[g.s.type]?Math.round(dl0):dl0;
      g.s.pts=g.orig.map((p,i)=>{const y0=yOf(p),pp=dS().coordinateToPrice((y0??0)+(y-g.y0));return{t:lToT(g.l0[i]+dl),p:pp??p.p}})}});
    redraw()};
  el.addEventListener("pointermove",e=>{if(D.drag)D.dragTo(e.clientX,e.clientY)},{capture:true});
  el.addEventListener("pointerup",e=>{const t=D.tap;D.tap=null;if(!t||t.id!==e.pointerId||Date.now()-t.t>700||Math.hypot(e.clientX-t.x,e.clientY-t.y)>8)return;
    if(D.tool||D.list.length)setTimeout(()=>tapAt(e),0)});
  // a pointercancel half way leaves the drag running on touch events (see the touch cursor above)
  const end=e=>{const g=D.drag;if(!g)return;if(e.type==="pointercancel"&&e.pointerType==="touch"){g.pc=true;return}D.dragEnd(e)};
  D.dragEnd=e=>{const g=D.drag;if(!g)return;D.drag=null;try{if(e)el.releasePointerCapture(e.pointerId)}catch(x){}if(g.moved&&g.k>=0&&!D.cm)try{CH.chart.clearCrosshairPosition()}catch(x){}
    chartNav(true);
    if(g.moved){D.dragged=true;setTimeout(()=>D.dragged=false,350);dsave()}};
  el.addEventListener("pointerup",end,{capture:true});el.addEventListener("pointercancel",end,{capture:true});
  // mouse wheel or trackpad over the price column: stretch or squeeze the prices (the chart with it), like TradingView.
  // Done as a short drag on the column, so it works the same in Log mode. Wheel up stretches, wheel down squeezes.
  el.addEventListener("wheel",e=>{if(!CH.chart||D.drag)return;const x=e.clientX,y=e.clientY;
    // which panel's price column is under the pointer (the main chart, RSI or any other panel)
    const hit=CH.chart.panes().some(p=>{const pe=p.getHTMLElement();if(!pe)return false;const r=pe.getBoundingClientRect(),pw=CH.chart.priceScale("right",p.paneIndex()).width();
      return pw>0&&x>=r.right-pw&&x<=r.right&&y>=r.top&&y<=r.bottom});if(!hit)return;
    e.preventDefault();e.stopPropagation();const t=document.elementFromPoint(x,y);if(!t)return;
    let dy=e.deltaMode===1?e.deltaY*16:e.deltaY;dy=Math.max(-60,Math.min(60,dy*.5));if(Math.abs(dy)<.5)return;
    const doc=document.documentElement,mk=(k,yy,on)=>new MouseEvent(k,{bubbles:true,cancelable:true,clientX:x,clientY:yy,screenX:x,screenY:yy,button:0,buttons:on?1:0,view:window});
    t.dispatchEvent(mk("mousedown",y,1));doc.dispatchEvent(mk("mousemove",y+dy,1));doc.dispatchEvent(mk("mouseup",y+dy,0));
    clearTimeout(el._ws);el._ws=setTimeout(syncAuto,120)},{capture:true,passive:false});
  document.addEventListener("keydown",e=>{if((e.key==="Delete"||e.key==="Backspace")&&D.sel&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)){D.list=D.list.filter(d=>d.id!==D.sel);D.sel=null;dsave();drawUI();redraw()}
    if(e.key==="Escape"&&(D.tool||D.sel)){setTool(null);D.sel=null;drawUI()}});
  drawUI()}


/* ---------- keep the view steady ---------- */
function snapView(){if(!CH.chart||!CH.main||!CH.bars.length)return null;const ts=CH.chart.timeScale(),ps=CH.chart.priceScale("right",0),lr=ts.getVisibleLogicalRange();if(!lr)return null;
  let pr=null;try{pr=ps.getVisibleRange()}catch(e){}
  const gap=lr.to-(CH.bars.length-1);// bars between the last candle and the right edge
  return{auto:ps.options().autoScale!==false,pr,lr:{from:lr.from,to:lr.to},end:gap>=-1,gap,rt:lToT(lr.to),mt:lToT((lr.from+lr.to)/2)}}
function restoreView(v,time){if(!v||!CH.chart)return;const ps=CH.chart.priceScale("right",0);
  if(time)try{CH.chart.timeScale().setVisibleLogicalRange(v.lr)}catch(e){}
  if(!v.auto&&S.log&&!time&&!v.lg)ps.applyOptions({autoScale:true});
  if(!v.auto&&v.pr&&(!S.log||v.lg)&&isFinite(v.pr.from)&&isFinite(v.pr.to)){ps.applyOptions({autoScale:false});
    // the library reads prices back on a Log scale but takes its own log units when setting them, so convert (log10(p+0.0001)+4)
    const L=x=>Math.log10(Math.abs(x)+1e-4)+4;try{ps.setVisibleRange(S.log?{from:L(v.pr.from),to:L(v.pr.to)}:v.pr)}catch(e){}
    const h=CH.chart.paneSize(0).height;if(CH.main.coordinateToPrice(0)==null||!isFinite(CH.main.coordinateToPrice(h/2)))ps.applyOptions({autoScale:true})}
  syncAuto()}
function resetView(){if(!CH.chart)return;const ts=CH.chart.timeScale();if(S.inds.some(x=>x.ph)){S.inds.forEach(x=>delete x.ph);save();sizePanes()}
  CH.chart.priceScale("right",0).applyOptions({autoScale:true});
  CH.chart.panes().forEach((p,i)=>{if(i)try{CH.chart.priceScale("right",i).applyOptions({autoScale:true})}catch(e){}});
  S.inds.forEach(i=>delete i.sc);quiet();
  ts.applyOptions({barSpacing:7});toLatest(ts.width()/7);sizePanes();syncAuto();toast("Chart reset")}
/* ---------- lifecycle ---------- */
const addScript=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error(src));document.head.appendChild(s)});
function loadLib(){if(window.LightweightCharts&&window.IND)return Promise.resolve();
  return CH.libP||(CH.libP=Promise.all([window.LightweightCharts?0:addScript(LIB),window.IND?0:addScript(INDJS)]).catch(e=>{CH.libP=null;throw e}))}
/* Dec 20: the weekday with the date ("need day with the dates too in horizontal row"): day ticks read "Mon 15", the crosshair's
   date "Mon 15 Dec '26" (with the time on intraday charts). Month and year ticks stay as they were. */
const WD=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function tickFmt(t,type){if(type!==2||typeof t!=="number")return null;const d=new Date(t*1000);return WD[d.getUTCDay()]+" "+d.getUTCDate()}
function crossFmt(t){if(typeof t!=="number")return"";const od=offDay(),d=new Date((t+(od?tzOff():0))*1000),p=n=>String(n).padStart(2,"0");
  let s=`${WD[d.getUTCDay()]} ${p(d.getUTCDate())} ${MON[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
  if((tf().sec<86400&&!CH.dly)||od)s+=` ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;return s}
function create(){
  const L=LightweightCharts,el=q("#cg-chart");
  CH.chart=L.createChart(el,{autoSize:true,
    layout:{fontFamily:"-apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,Ubuntu,sans-serif",fontSize:11,attributionLogo:false,panes:{enableResize:false}},
    crosshair:{mode:L.CrosshairMode.Normal},
    rightPriceScale:{scaleMargins:{top:.18,bottom:.26},...scaleOpts()},
    timeScale:{timeVisible:true,secondsVisible:false,rightOffset:0,barSpacing:7,tickMarkFormatter:tickFmt},
    localization:{timeFormatter:crossFmt},
    handleScroll:{vertTouchDrag:q("#cg-card").classList.contains("full")},kineticScroll:{touch:true,mouse:false},
    handleScale:{axisPressedMouseMove:{time:true,price:true},axisDoubleClickReset:{time:true,price:true}}});
  CH.fut=CH.chart.addSeries(L.LineSeries,{color:"rgba(0,0,0,0)",lineVisible:false,pointMarkersVisible:false,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false,priceFormat:pxFmt()});// holds only empty future bars, so the time axis shows dates to the right
  mainSeries();chartTheme();
  // the legend follows the crosshair once per frame: a finger scrolling the chart moves the crosshair many times a frame, and
  // rebuilding the legend each time made dragging slow on phones (Dec 20)
  if(CH.chart.subscribeDblClick)CH.chart.subscribeDblClick(p=>{if(!p||!p.point||(p.paneIndex||0)!==0||D.tool||D.drag)return;
    if(D.list.some(d=>serOf(d)===CH.main&&hit(d,p.point.x,p.point.y)<14))return;indsToggle()});
  let cmP=null,cmF=0;
  // the legend is built again only when the candle it shows changes: a pan with no crosshair keeps showing the latest candle
  let lgK="";CH.chart.subscribeCrosshairMove(p=>{CH.hover=!!(p&&p.time);cmP=p;CH.cmP=p;if(!cmF)cmF=requestAnimationFrame(()=>{cmF=0;const p=cmP,b=CH.bars[CH.bars.length-1];
    const k=(p&&p.time!=null?p.time:"L")+"|"+CH.bars.length+"|"+(b&&b.close)+"|"+S.tf+"|"+S.inds.length;
    // while the chart is being moved, the legend waits until it stops (rebuilding it on every frame cost more than drawing the chart)
    if(performance.now()-(CH.panAt||0)<160){clearTimeout(CH.lgT);CH.lgT=setTimeout(()=>{lgK="";legend(cmP)},180)}
    else if(k!==lgK){lgK=k;legend(p)}if(window.cgAlerts)cgAlerts.cross(p)})});
  CH.chart.subscribeClick(p=>{if(RP.pick&&p&&p.time!=null&&CH.byTime.has(p.time)){const b=CH.bars[CH.byTime.get(p.time)];RP.pick=false;rpStart(b.ot);return}if(!(D&&D.tool)&&astroTap(p))return;if(window.cgAlerts)cgAlerts.tap(p)});
  CH.chart.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(!r)return;CH.panAt=performance.now();
    q("#cg-latest").classList.toggle("on",r.to<CH.bars.length-3);
    if(r.from<60)loadOlder()});
  // after a drag on the price column (or a panel divider) the Auto button and panel legends follow
  const after=()=>setTimeout(()=>{syncAuto();legend()},60);
  ["wheel","dblclick"].forEach(ev=>el.addEventListener(ev,after,{passive:true,capture:true}));
  // a drag that starts on the chart can end over anything (a legend, a button): listen for its end on the whole page
  ["pointerdown","touchstart"].forEach(ev=>el.addEventListener(ev,()=>{CH.pd=Date.now()},{passive:true,capture:true}));
  ["pointerup","mouseup","touchend","pointercancel","touchcancel"].forEach(ev=>document.addEventListener(ev,()=>{if(CH.pd){CH.pd=0;after();if(CH.lgDue){CH.lgDue=0;requestAnimationFrame(()=>header())}}},{passive:true,capture:true}));
  new ResizeObserver(()=>requestAnimationFrame(()=>{fitPanes();legend()})).observe(el);// any size change keeps each panel at its own height (Dec 20)
  q("#cg-latest").onclick=()=>toLatest();
  q("#cg-full").onclick=()=>setFull(!q("#cg-card").classList.contains("full"));
  toolbar();initDraw();histReset()}
function status(t){const s=q("#cg-status");if(!s)return;s.textContent=t||"";s.style.display=t?"flex":"none"}
/* recent candles kept in memory, so going back to a timeframe or coin draws at once */
const BC=new Map(),BCP=new Map(),bcKey=(k=S.tf)=>api(S.sym)+"|"+k;
function bcSet(key,e){e.at=e.at||Date.now();BC.delete(key);BC.set(key,e);while(BC.size>10)BC.delete(BC.keys().next().value)}
function bcSave(){if(CH.key&&!CH.busy&&CH.bars.length&&CH.src!=="Replay")bcSet(CH.key,{bars:CH.bars,raw:CH.raw,tx:CH.tx,src:CH.src,done:CH.done,dly:CH.dly,at:(BC.get(CH.key)||{}).at})}
function bcPre(k){// fetch a timeframe before it's picked (plain Binance timeframes only)
  const t=allTfs().find(x=>x.k===k),key=bcKey(k);if(!t||t.n||spec()||(CH.src&&CH.src!=="Binance")||BC.has(key)||BCP.has(key))return;
  BCP.set(key,bnKlines(t,"limit=1000").then(b=>{if(b.length&&!BC.has(key))bcSet(key,{bars:b,raw:null,tx:null,src:"Binance",done:false})}).catch(()=>{}).finally(()=>BCP.delete(key)))}
async function bcFresh(g){// cached candles are on screen: add what's newer
  const t=tf();if(CH.src!=="Binance")return;
  try{const a=CH.raw||CH.bars,l=a[a.length-1],b=await bnKlines(t,"limit=1000&startTime="+l.ot);if(g!==CH.gen||!b.length)return;
    if(b.length>=1000){CH.keep=snapView();return reload(true)}
    const v=snapView();
    if(CH.raw){CH.raw=CH.raw.filter(x=>x.ot<b[0].ot).concat(b);CH.bars=built(t)}else CH.bars=CH.bars.filter(x=>x.time<b[0].time).concat(b);
    drawAll();if(v&&v.end){const e=CH.bars.length-1+v.gap;CH.chart.timeScale().setVisibleLogicalRange({from:e-(v.lr.to-v.lr.from),to:e})}header();bcSave()}catch(e){}}
async function fillTo(ms,g){// load older candles until the chart reaches ms (a date you were looking at on another timeframe)
  const t=tf(),bs=(t.n?t.sec/t.n:t.sec)*1000,first=()=>(CH.raw||CH.bars)[0].ot;
  while(!CH.done&&first()>ms&&CH.bars.length<JUMP_MAX){
    const f=first(),pages=Math.min(8,Math.ceil((f-ms)/(1000*bs))+1);
    const rs=await Promise.all(Array.from({length:pages},(_,i)=>bnKlines(t,"limit=1000&endTime="+(f-1-i*1000*bs)).catch(()=>null)));
    if(g!==CH.gen||rs.some(x=>!x))return;
    const m=new Map();rs.forEach(x=>x.forEach(y=>{if(y.ot<f)m.set(y.ot,y)}));if(rs.some(x=>x.length<1000))CH.done=true;if(!m.size){CH.done=true;break}
    const older=[...m.values()].sort((a,b)=>a.ot-b.ot);if(CH.raw){CH.raw=older.concat(CH.raw);CH.bars=built(t)}else CH.bars=older.concat(CH.bars)}}
// Dec 25, moved to above 1W on Dec 28: above 1W (2W, 1M...) the Gann cubes switch off by themselves and come back on 1W or lower; a manual toggle cancels the return
function cubeAuto(){const t=allTfs().find(z=>z.k===S.tf);if(!t)return;const hi=t.sec>604800,g=S.inds.find(x=>x.id==="gann"&&!x.hide);CH.ac=1;try{if(hi&&g){removeInd(g.u);S.gannAuto=1}else if(!hi&&S.gannAuto&&!g){addInd("gann");S.gannAuto=0}}finally{CH.ac=0}}
/* ---------- bar replay (Dec 30; user: "bar replay ... select any time frame, so then I can play it, pause it, go one by one, forward and
   before, and increase and decrease the speed ... and go all the way to the end"; "For the key level, only keep the primary cube";
   "for 1 hour time frame or 5 minute time frame ... 1 year or 2 year back"). Tap a candle or pick a date: later candles hide. The live
   feed stops; candles come only from the replay. Binance timeframes load a window around the date and more as the replay plays, so a
   date years back starts at once; history files (BTC ALL, XAU ALL, BTC/XAU) are already whole. Switching timeframe keeps the replay's
   time. While on: the primary cube only, from the replay price, and no Key levels. Jump to now or close goes back to the live chart. */
const RP={on:false,pick:false,t:0,all:null,raw:null,n:0,end:false,play:null,sp:1,busy:false};
const RP_SP=[.5,1,2,3,5,10];
async function rpBars(){const t=tf(),p=spec();RP.end=false;
  if(p&&p.file&&(!p.live||t.sec>=86400)){RP.all=await specBars(p,t);RP.raw=null;RP.end=true}
  else{const bs=(t.n?t.sec/t.n:t.sec)*1000,back=Math.min(300*t.sec*1000,700*bs);
    const rows=await bnKlines(t,"limit=1000&startTime="+Math.max(0,Math.floor(RP.t-back)));RP.raw=rows;RP.all=t.n?aggregate(rows,t):rows;CH.raw=null;CH.tx=null}
  CH.src="Replay";CH.done=true;let n=0;for(const b of RP.all){if(b.ot<=RP.t)n++;else break}
  RP.n=Math.max(1,Math.min(n,RP.all.length));return RP.all.slice(0,RP.n)}
async function rpMore(){// the next page of candles after the window (Binance timeframes)
  if(RP.end||!RP.raw||!RP.raw.length||RP.busy)return false;RP.busy=true;const g=CH.gen,t=tf();
  try{const last=RP.raw[RP.raw.length-1].ot,b=await bnKlines(t,"limit=1000&startTime="+(last+1));if(g!==CH.gen||!RP.on)return false;
    const nw=b.filter(x=>x.ot>last);if(!nw.length){RP.end=true;return false}RP.raw=RP.raw.concat(nw);
    if(t.n){RP.all=aggregate(RP.raw,t);CH.bars=RP.all.slice(0,RP.n);drawAll()}else RP.all=RP.all.concat(nw);return true}
  catch(e){return false}finally{RP.busy=false}}
async function rpStep(d){if(!RP.on||!CH.bars.length)return;
  if(d>0){if(RP.n>=RP.all.length&&!(await rpMore())){rpPause();if(RP.all&&RP.n>=RP.all.length)toast("The replay is at the latest candle");return}
    if(RP.n>=RP.all.length)return;if(RP.n>=RP.all.length-50)rpMore();const b=RP.all[RP.n];RP.n++;RP.t=b.ot;pushLive({...b,time:b.time});}
  else{if(RP.n<=1)return;RP.n--;CH.bars=RP.all.slice(0,RP.n);RP.t=CH.bars[CH.bars.length-1].ot;drawAll();header()}
  rpUI()}
function rpPause(){clearInterval(RP.play);RP.play=null;rpUI()}
function rpPlay(){if(RP.play){rpPause();return}RP.play=setInterval(()=>{if(!RP.busy)rpStep(1)},1000/RP.sp);rpUI()}
function rpSpeed(){const i=RP_SP.indexOf(RP.sp);RP.sp=RP_SP[(i+1)%RP_SP.length];if(RP.play){rpPause();rpPlay()}rpUI()}
function rpPick(){// the crosshair already on a candle: start there; otherwise the next tap on a candle picks it
  const p=CH.hover&&CH.cmP;if(p&&p.time!=null&&CH.byTime&&CH.byTime.has(p.time)){rpStart(CH.bars[CH.byTime.get(p.time)].ot);return}
  RP.pick=true;rpUI();toast("Tap the candle to start the replay from, or pick a date")}
function rpStart(ms){if(!ms||!isFinite(ms))return;rpPause();RP.pick=false;RP.on=true;RP.t=Math.min(ms,Date.now());stopLive();CH.keep=null;rpUI();reload()}
function rpExit(){rpPause();const was=RP.on;RP.on=false;RP.pick=false;RP.all=null;RP.raw=null;rpUI();if(was){CH.keep=null;CH.src="Replay";reload()}}
/* Dec 30: the replay bar moves ("it is hiding the RSI ... can we move it by holding it"): hold the grip at its left end and drag it
   anywhere on the chart; the spot is kept (as a share of the chart's width and height, so it fits a turned phone too); a double
   tap on the grip puts it back in the middle */
const RPK="cg-rp-pos";
function rpPlace(el){const pl=el.parentElement;if(!pl)return;let v=null;try{v=JSON.parse(localStorage.getItem(RPK)||"null")}catch(e){}
  if(!v){el.style.left="";el.style.top="";el.style.bottom="";el.style.transform="";el.classList.remove("moved");return}
  const W=pl.clientWidth,H=pl.clientHeight,w=el.offsetWidth||300,h=el.offsetHeight||50;
  el.classList.add("moved");el.style.transform="none";el.style.bottom="auto";
  el.style.left=Math.max(2,Math.min(W-w-2,v.x*W))+"px";el.style.top=Math.max(2,Math.min(H-h-2,v.y*H))+"px"}
function rpGrip(el,pl){const g=el.querySelector(".rp-g");let d=null,tap=0;
  g.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();const r=el.getBoundingClientRect(),P=pl.getBoundingClientRect();
    d={dx:e.clientX-r.left,dy:e.clientY-r.top,P,id:e.pointerId,moved:false};try{g.setPointerCapture(e.pointerId)}catch(x){}});
  g.addEventListener("pointermove",e=>{if(!d)return;e.preventDefault();const P=d.P,W=pl.clientWidth,H=pl.clientHeight,w=el.offsetWidth,h=el.offsetHeight;
    const x=Math.max(2,Math.min(W-w-2,e.clientX-P.left-d.dx)),y=Math.max(2,Math.min(H-h-2,e.clientY-P.top-d.dy));d.moved=true;
    el.classList.add("moved");el.style.transform="none";el.style.bottom="auto";el.style.left=x+"px";el.style.top=y+"px";d.x=x/W;d.y=y/H});
  const up=()=>{if(!d)return;const m=d.moved;if(m&&d.x!=null)try{localStorage.setItem(RPK,JSON.stringify({x:d.x,y:d.y}))}catch(x){}d=null;
    if(!m){const n=Date.now();if(n-tap<350){try{localStorage.removeItem(RPK)}catch(x){}rpPlace(el);tap=0}else tap=n}};
  g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up);g.addEventListener("touchmove",e=>{if(d)e.preventDefault()},{passive:false})}
function rpUI(){let el=q("#cg-rp");const show=RP.on||RP.pick;
  if(!el){const pl=q(".cg-plot");if(!pl)return;el=document.createElement("div");el.className="cg-rp";el.id="cg-rp";el.setAttribute("role","group");el.setAttribute("aria-label","Bar replay");
    const I=d=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">${d}</svg>`;
    el.innerHTML=`<button data-rp="grip" class="rp-g" aria-label="Move the replay bar: hold and drag, double tap to put it back">${I('<circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/>')}</button>`+
      `<button data-rp="date" aria-label="Start from a date">${I('<path d="M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zM5 9h14v10H5V9z"/>')}</button>`+
      `<button data-rp="back" aria-label="One candle back">${I('<path d="M6 5h2v14H6zM20 5v14L9 12z"/>')}</button>`+
      `<button data-rp="play" class="rp-p" aria-label="Play">${I('<path d="M7 4v16l13-8z"/>')}</button>`+
      `<button data-rp="fwd" aria-label="One candle forward">${I('<path d="M16 5h2v14h-2zM4 5v14l11-7z"/>')}</button>`+
      `<button data-rp="sp" class="rp-sp" aria-label="Replay speed">1x</button>`+
      `<button data-rp="end" aria-label="Jump to now">${I('<path d="M4 5v14l8-7zM12 5v14l8-7zM20 5h2v14h-2z"/>')}</button>`+
      `<button data-rp="x" aria-label="Close replay">${I('<path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z"/>')}</button>`+
      `<input type="datetime-local" class="rp-dt" aria-label="Replay start date and time">`;
    pl.appendChild(el);rpGrip(el,pl);
    el.addEventListener("click",e=>{const b=e.target.closest("[data-rp]");if(!b)return;e.stopPropagation();const k=b.dataset.rp;if(k==="grip")return;
      if(k==="play")rpPlay();else if(k==="back"){rpPause();rpStep(-1)}else if(k==="fwd"){rpPause();rpStep(1)}else if(k==="sp")rpSpeed();
      else if(k==="end"||k==="x")rpExit();
      else if(k==="date"){const i=el.querySelector(".rp-dt"),d=new Date((RP.on?RP.t:Date.now()-30*864e5)-new Date().getTimezoneOffset()*6e4);i.value=d.toISOString().slice(0,16);
        try{i.showPicker()}catch(x){i.focus();i.click()}}});
    el.querySelector(".rp-dt").addEventListener("change",e=>{const v=e.target.value;if(v)rpStart(new Date(v).getTime())})}
  el.hidden=!show;el.classList.toggle("pick",RP.pick&&!RP.on);if(show)rpPlace(el);
  const pb=el.querySelector("[data-rp=play]");pb.innerHTML=`<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">${RP.play?'<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>':'<path d="M7 4v16l13-8z"/>'}</svg>`;
  pb.setAttribute("aria-label",RP.play?"Pause":"Play");el.querySelector("[data-rp=sp]").textContent=RP.sp+"x";
  ["back","play","fwd","sp","end"].forEach(k=>{el.querySelector(`[data-rp=${k}]`).disabled=!RP.on})}
async function reload(force){cubeAuto();
  bcSave();CH.fillKeep=null;const g=++CH.gen;stopLive();CH.done=false;CH.loading=false;const key=bcKey();
  CH.chart.applyOptions({timeScale:{timeVisible:tf().sec<86400}});
  if(force){BC.delete(key)}else if(!RP.on&&!BC.has(key)&&BCP.has(key)){status(`Loading ${base()} candles…`);await BCP.get(key);if(g!==CH.gen)return}
  let c=force||RP.on?null:BC.get(key);if(c&&c.src!=="Binance"&&Date.now()-c.at>(c.tx?3e5:12e4))c=null;
  if(!c)status(`Loading ${base()} candles…`);
  try{let b;CH.busy=true;
    if(c){CH.raw=c.raw;CH.tx=c.tx;CH.src=c.src;b=c.bars;CH.dly=c.dly;if(c.dly)CH.chart.applyOptions({timeScale:{timeVisible:false}})}
    else{CH.dly=false;b=await loadBars();if(g!==CH.gen)return;CH.dly=!!(CH.tx&&tf().sec<86400)}
    CH.key=key;CH.bars=b;if(c)CH.done=c.done;const k=CH.keep;CH.keep=null;const w=k?Math.max(10,k.lr.to-k.lr.from):0;
    // looking back in history: fetch older candles until the same date is on this timeframe too
    if(k&&!k.end&&k.mt!=null&&CH.src==="Binance"){const ms=(k.mt-w/2*tf().sec)*1000;
      const t=tf(),need=((CH.raw||CH.bars)[0].ot-ms)/((t.n?t.sec/t.n:t.sec)*1000);
      if(need>0&&(CH.raw||CH.bars).length+need>JUMP_MAX)k.mt=null;// this timeframe can't reach that far back: show the latest candles
      else if(need>0){CH.fillKeep=k;status(`Loading ${base()} candles from ${new Date(k.mt*1000).toLocaleDateString("en-IN",{month:"short",year:"numeric"})}…`);
        await fillTo(ms,g);if(g!==CH.gen)return;CH.fillKeep=null}}
    CH.busy=false;status("");CH.main.applyOptions({priceFormat:pxFmt()});try{CH.fut.applyOptions({priceFormat:pxFmt()})}catch(e){}drawAll();buildInds(false);
    const mid=k&&!k.end&&k.mt!=null?tToL(k.mt):null;
    // last candle on screen: it stays at the same spot, with the same zoom; looking back in history: the same dates stay in view
    if(k&&k.end){const e=CH.bars.length-1+k.gap;CH.chart.timeScale().setVisibleLogicalRange({from:e-w,to:e})}
    else if(mid!=null&&mid>=0&&mid<CH.bars.length-2){const m=Math.max(mid,w/2-1);CH.chart.timeScale().setVisibleLogicalRange({from:m-w/2,to:m+w/2})}// same date in the middle; if this timeframe doesn't go back that far, the latest candles (below)
    else toLatest();
    // the price column keeps the same top and bottom prices on a timeframe change, Auto or not (Dec 14: "I don't want it to scale
    // vertically. I want it to stay as it was before I changed the time frame"); tap Auto to fit the new candles
    const same=k&&k.pr&&isFinite(k.pr.from)&&isFinite(k.pr.to)&&(k.end||(mid!=null&&mid>=0&&mid<CH.bars.length-2));
    if(same){const v={...k,auto:false,lg:true};restoreView(v,false);requestAnimationFrame(()=>{restoreView(v,false);syncAuto()})}
    else{CH.chart.priceScale("right",0).applyOptions({autoScale:true});syncAuto()}header();
    if(c&&c.src==="Binance"&&Date.now()-c.at>5000)bcFresh(g).then(()=>{if(g===CH.gen){startLive();day()}});else{startLive();day()}
    if(!c&&!RP.on)bcSet(key,{bars:CH.bars,raw:CH.raw,tx:CH.tx,src:CH.src,done:CH.done,dly:CH.dly});
    if(RP.on)rpUI();
    setTimeout(()=>{if(g!==CH.gen||document.hidden)return;const W=S.tfW===2?WT2:WT,L=W.list||[],i=L.indexOf(S.tf);if(i>=0&&L.length>1){bcPre(L[(i+1)%L.length]);bcPre(L[(i-1+L.length)%L.length])}},1200)}
  catch(e){CH.busy=false;if(g!==CH.gen)return;const p=spec();status(p&&!p.live?`The ${p.lab} daily file isn't ready yet. It appears after the site's next daily update.`:"Prices didn't load. Tap refresh to try again.")}}
async function open(){
  CH.on=true;document.body.classList.add("wide");
  if(!CH.chart){status("Loading chart…");bcPre(S.tf);// candles download while the chart library loads
    try{await loadLib()}catch(e){status("The chart didn't load. Tap refresh to try again.");return}
    if(!CH.chart){create();reload()}return}
  if(CH.bars.length)catchUp();else reload()}
async function catchUp(){// back on the tab: fill in bars missed while away, keep the view
  if(RP.on)return;// replay: the chart stays where the replay is
  const t=tf(),l=CH.bars[CH.bars.length-1];
  if(!l||Date.now()-l.ot<2*t.sec*1000){const g=CH.gen;refillLive().then(ok=>{if(ok&&g===CH.gen)startLive()});day();header();return}// the last candle may have closed while away
  if(CH.src!=="Binance"||t.n)return reload();
  const g=CH.gen;try{const b=await bnKlines(t,"limit=1000");if(g!==CH.gen)return;
    const f=b[0].time;CH.bars=CH.bars.filter(x=>x.time<f).concat(b);drawAll();header()}catch(e){}
  if(g===CH.gen){startLive();day()}}
function close(){CH.on=false;try{q("#cg-card").classList.remove("drawing");setTool(null);D.sel=null}catch(e){}document.body.classList.remove("wide");setFull(false);closeSheet();stopLive();document.title="Crypto Gann"}
// for nostr-sync.js: shared helpers, and applying settings or drawings that arrived from the relays
window.CG={S,setTf,addInd:id=>addInd(id),astro:()=>CH.ap&&{n:CH.ap.ev.length,hit:CH.ap.hit.length,labs:CH.ap.ev.slice(0,3).map(e=>e.lab)},closeSheet,rp:{RP,start:t=>rpStart(t),pick:()=>rpPick(),step:d=>rpStep(d),play:()=>rpPlay(),speed:()=>rpSpeed(),exit:()=>rpExit()},kpLabs:()=>(CH.kp&&CH.kp.inst&&!CH.kp.inst.hide&&CH.kp.lv||[]).map(l=>l.lab),gTier,gLv:()=>{const g=S.inds.find(x=>x.id==="gann"&&!x.hide);return g?[...new Set(gannLevels(g).map(x=>x.ci))].sort():null},quiet,toast,sheet,h2el,esc,
  ref:()=>({chart:CH.chart,main:CH.main,sym:S.sym,last:CH.bars.length?CH.bars[CH.bars.length-1].close:null,drawing:!!(D.tool||D.pend)}),
  apply(w,key){if(w==="d"){if(key===dkey()){dload();D.sel=null;D.pend=null;histReset();if(CH.chart){drawUI();redraw()}}return}
    const tf1=S.tf,tf0=window.CG._tf;norm();uid=Math.max(uid,...S.inds.map(x=>x.u||0))+1;
    if(CH.chart&&CH.main){const v=snapView();HI.mute=1;try{clearInds();mainSeries();drawAll();buildInds(false);
      CH.chart.priceScale("right",0).applyOptions(scaleOpts());restoreView(v,true)}finally{HI.mute=0}
      if(tf0&&tf1!==tf0&&allTfs().some(t=>t.k===tf1)){S.tf=tf0;setTf(tf1)}}
    toolbar();histReset();try{legend();header()}catch(e){}if(WV.on){wvDraw();wvLoad()}}};
window.chartView=v=>{if(v==="watch")wvOpen();else wvStop();if(v==="chart")open();else if(CH.on)close()};
window.__cgSetTf=k=>setTf(k);window.__cgRedraw=()=>drawAll();window.__cgPush=b=>pushLive(b);// for tests
window.__cgSeries=()=>CH.chart.panes().map(p=>p.getSeries().length);// for tests
window.__cgKey=()=>CH.key+":"+CH.bars.length;
window.__cgLast=(g,w)=>{const ts=CH.chart.timeScale(),n=CH.bars.length-1;if(g!=null){ts.setVisibleLogicalRange({from:n+g-w,to:n+g})}const r=ts.getVisibleLogicalRange();return{x:Math.round(ts.logicalToCoordinate(n)),bs:+ts.options().barSpacing.toFixed(2),mid:new Date(lToT((r.from+r.to)/2)*1000).toISOString().slice(0,10),n:CH.bars.length}};
window.__cgPr=()=>{const h=CH.chart.paneSize(0).height,ps=CH.chart.priceScale("right",0);let vr=null;try{vr=ps.getVisibleRange()}catch(e){}return{top:Math.round(CH.main.coordinateToPrice(0)),bot:Math.round(CH.main.coordinateToPrice(h)),auto:ps.options().autoScale!==false,vr:vr&&[Math.round(vr.from*1000)/1000,Math.round(vr.to*1000)/1000]}};
window.__cgInfo=()=>({n:CH.bars.length,first:CH.bars[0]?new Date(CH.bars[0].ot).toISOString().slice(0,10):null,lastT:CH.bars.length?new Date(CH.bars[CH.bars.length-1].ot).toISOString().slice(0,10):null,last:CH.bars.length?CH.bars[CH.bars.length-1].close:null,src:CH.src,sym:S.sym,tf:S.tf,fund:!!CH.fund,day:CH.day});// for tests
window.__cgRange=(p=0)=>{try{const r=CH.chart.priceScale("right",p).getVisibleRange();return{from:+r.from.toFixed(1),to:+r.to.toFixed(1)}}catch(e){return null}};// for tests
window.chartRefresh=()=>{if(!CH.on)return;if(!CH.chart)open();else reload(true)};
document.addEventListener("visibilitychange",()=>{if(!CH.on||!CH.chart)return;if(document.hidden)stopLive();else catchUp()});
// the network came back: don't wait for the next retry
window.addEventListener("online",()=>{if(!CH.on||!CH.chart||CH.ws||document.hidden)return;clearTimeout(CH.wsRetry);CH.wsTry=0;const g=CH.gen;refillLive().then(ok=>{if(ok&&g===CH.gen&&!CH.ws)startLive(0)})});
// the site opens straight on the chart, in full screen (the user's ask). Leaving full screen shows the menu and the other tabs.
// A link ending in #site opens the old start page instead, and #desk the Desk tab.
(()=>{if(/^#(site|desk)$/.test(location.hash))return;const b=q('nav button[data-v="chart"]');if(!b)return;b.click();setFull(true)})();
})();
