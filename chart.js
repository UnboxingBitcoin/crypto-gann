/* ---------- Chart tab: TradingView-style BTC chart ----------
   Engine: TradingView Lightweight Charts (Apache 2.0, vendor/), loaded the first
   time the tab opens, with indicators.js (the indicator maths). Prices: Binance
   BTCUSDT spot candles (no key), Coinbase BTC-USD as backup. */
(()=>{
const LIB="vendor/lightweight-charts.standalone.production.js",INDJS="indicators.js?v=2";
const BN_REST=["https://data-api.binance.vision","https://api.binance.com"];
const BN_WS=["wss://data-stream.binance.vision/ws/","wss://stream.binance.com:9443/ws/"];
const CB="https://api.exchange.coinbase.com/products/BTC-USD/candles";
const UP="#26a69a",DN="#ef5350",BLUE="#2962ff";
const TFS=[
  {k:"1m",l:"1m",sec:60,cb:60},{k:"5m",l:"5m",sec:300,cb:300},{k:"15m",l:"15m",sec:900,cb:900},
  {k:"1h",l:"1H",sec:3600,cb:3600},{k:"4h",l:"4H",sec:14400,cb:3600,agg:"4h"},
  {k:"1d",l:"1D",sec:86400,cb:86400},{k:"1w",l:"1W",sec:604800,cb:86400,agg:"w"},{k:"1M",l:"1M",sec:2592000,cb:86400,agg:"M"}];
const TYPES=[["candles","Candles"],["hollow","Hollow candles"],["bars","Bars"],["ha","Heikin Ashi"],["line","Line"],["area","Area"]];
const MAX_BARS=20000;

const S={tf:"1d",type:"candles",log:false,inv:false,inds:null,gannP:null};
let saved={};try{saved=JSON.parse(localStorage.getItem("cg-chart")||"{}")}catch(e){}
Object.assign(S,saved);
if(!Array.isArray(S.inds)){// first visit, or settings from the first version of the tab
  const o=saved.ind||{vol:true},a=[];let u=1;
  if(o.vol)a.push({u:u++,id:"vol"});
  if(o.e20)a.push({u:u++,id:"ema",p:{n:20},c:["#ff9800"]});
  if(o.e50)a.push({u:u++,id:"ema",p:{n:50},c:["#2962ff"]});
  if(o.s200)a.push({u:u++,id:"sma",p:{n:200},c:["#e040fb"]});
  S.inds=a;delete S.ind}
const save=()=>{try{localStorage.setItem("cg-chart",JSON.stringify(S,(k,v)=>k[0]==="_"?undefined:v))}catch(e){}};

const CH={chart:null,main:null,bars:[],src:"",ws:null,poll:null,loading:false,done:false,gen:0,day:null};
window.CH=CH;
const q=s=>document.querySelector(s);
const tf=()=>TFS.find(t=>t.k===S.tf)||TFS[5];
const tzOff=()=>-new Date().getTimezoneOffset()*60;
// Intraday bars are shown in local time (like TradingView); daily and longer stay on UTC dates.
const toT=(ms,t)=>Math.floor(ms/1000)+(t.sec<86400?tzOff():0);
const fp=v=>v==null||isNaN(v)?"–":v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const fv=v=>{const a=Math.abs(v),s=v<0?"-":"";return a>=1e9?s+(a/1e9).toFixed(2)+"B":a>=1e6?s+(a/1e6).toFixed(2)+"M":a>=1e3?s+(a/1e3).toFixed(2)+"K":v.toFixed(2)};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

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

/* ---------- chart ---------- */
function heikin(b){const o=[];b.forEach((x,i)=>{const c=(x.open+x.high+x.low+x.close)/4,p=o[i-1],op=p?(p.open+p.close)/2:(x.open+x.close)/2;
  o.push({time:x.time,open:op,high:Math.max(x.high,op,c),low:Math.min(x.low,op,c),close:c})});return o}
function colors(){const cs=getComputedStyle(document.documentElement),v=k=>cs.getPropertyValue(k).trim();
  const dark=cs.colorScheme==="dark"||["night","noir"].includes(document.documentElement.getAttribute("data-theme"));
  return{dark,bg:v("--card")||"#fff",text:v("--muted")||"#555",ink:v("--ink")||"#111",grid:dark?"rgba(255,255,255,.07)":"rgba(0,0,0,.06)",
    border:dark?"rgba(255,255,255,.18)":"rgba(0,0,0,.15)",cross:dark?"rgba(255,255,255,.45)":"rgba(0,0,0,.4)",label:dark?"#363a45":"#131722",
    lvl:dark?"rgba(255,255,255,.28)":"rgba(0,0,0,.25)"}}
function chartTheme(){if(!CH.chart)return;const c=colors();
  CH.chart.applyOptions({layout:{background:{type:"solid",color:c.bg},textColor:c.text,panes:{separatorColor:c.border,separatorHoverColor:c.dark?"rgba(110,149,255,.25)":"rgba(41,98,255,.15)"}},
    grid:{vertLines:{color:c.grid},horzLines:{color:c.grid}},
    rightPriceScale:{borderColor:c.border},timeScale:{borderColor:c.border},
    crosshair:{vertLine:{color:c.cross,labelBackgroundColor:c.label},horzLine:{color:c.cross,labelBackgroundColor:c.label}}});
  if(CH.chart&&CH.main)buildInds()}
window.chartTheme=chartTheme;
const PX={type:"custom",minMove:.01,formatter:v=>fp(v)};
function mainSeries(){
  const L=LightweightCharts,pf=PX;
  if(CH.main){if(CH.gp){try{CH.main.detachPrimitive(CH.gp)}catch(e){}}CH.chart.removeSeries(CH.main);CH.main=null}
  const t=S.type;let s;
  if(t==="line")s=CH.chart.addSeries(L.LineSeries,{color:BLUE,lineWidth:2,priceFormat:pf});
  else if(t==="area")s=CH.chart.addSeries(L.AreaSeries,{lineColor:BLUE,topColor:"rgba(41,98,255,.28)",bottomColor:"rgba(41,98,255,.02)",lineWidth:2,priceFormat:pf});
  else if(t==="bars")s=CH.chart.addSeries(L.BarSeries,{upColor:UP,downColor:DN,thinBars:false,priceFormat:pf});
  else if(t==="hollow")s=CH.chart.addSeries(L.CandlestickSeries,{upColor:"rgba(0,0,0,0)",downColor:DN,borderUpColor:UP,borderDownColor:DN,wickUpColor:UP,wickDownColor:DN,priceFormat:pf});
  else s=CH.chart.addSeries(L.CandlestickSeries,{upColor:UP,downColor:DN,borderVisible:false,wickUpColor:UP,wickDownColor:DN,priceFormat:pf});
  CH.main=s;CH.gpOn=null}
function mainData(){const b=CH.bars;
  if(S.type==="line"||S.type==="area")return b.map(x=>({time:x.time,value:x.close}));
  if(S.type==="ha")return heikin(b);
  return b.map(x=>({time:x.time,open:x.open,high:x.high,low:x.low,close:x.close}))}
function volData(b){return b.map(x=>({time:x.time,value:x.volume,color:x.close>=x.open?"rgba(38,166,154,.45)":"rgba(239,83,80,.45)"}))}
function scaleOpts(){const L=LightweightCharts;return{mode:S.log?L.PriceScaleMode.Logarithmic:L.PriceScaleMode.Normal,invertScale:!!S.inv}}

/* ---------- indicators ---------- */
const DEF=id=>(window.IND||[]).find(d=>d.id===id);
let uid=Math.max(0,...S.inds.map(x=>x.u||0))+1;
function instP(inst){const d=DEF(inst.id),p={};(d?.params||[]).forEach(x=>p[x.k]=inst.p&&inst.p[x.k]!=null?inst.p[x.k]:x.v);return p}
function instC(inst,i){const d=DEF(inst.id);return(inst.c&&inst.c[i])||(d?.colors||[])[i]||BLUE}
function instName(inst,full){const d=DEF(inst.id);if(!d)return inst.id;if(full)return d.name;
  const p=instP(inst),v=(d.params||[]).filter(x=>!x.b&&!x.opts).map(x=>p[x.k]);
  if(p.src&&p.src!=="close")v.push(p.src);return(d.short||d.name)+(v.length?" "+v.join(" "):"")}
function bArr(){const b=CH.bars;return{o:b.map(x=>x.open),h:b.map(x=>x.high),l:b.map(x=>x.low),c:b.map(x=>x.close),v:b.map(x=>x.volume),ot:b.map(x=>x.ot),t:b.map(x=>x.time),sec:tf().sec}}
const tAt=i=>{const b=CH.bars;return i<b.length?b[i].time:b[b.length-1].time+(i-b.length+1)*tf().sec};
function fmtFor(m){// series price format for a lower panel, by the size of its values
  if(m>=1e5)return{type:"custom",minMove:1,formatter:fv};
  const d=m>=1?2:m>=.01?4:6;return{type:"custom",minMove:10**-d,formatter:v=>v.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d})}}
function compute(inst,B){const d=DEF(inst.id);inst._r=null;if(!d||!d.calc)return;try{inst._r=d.calc(B,instP(inst))}catch(e){console.warn("indicator",inst.id,e)}}
function plotData(pl,from=0){const o=[];for(let i=from;i<pl.d.length;i++){const v=pl.d[i],t=tAt(i);
  if(v==null||!isFinite(v))o.push({time:t});else if(pl.t==="hist")o.push({time:t,value:v,color:pl.cs&&pl.cs[i]||"#26a69a"});else o.push({time:t,value:v})}return o}
function clearInds(){
  for(const inst of S.inds){(inst._s||[]).forEach(s=>{try{CH.chart.removeSeries(s)}catch(e){}});inst._s=null;inst._pane=null}
  if(CH.gp&&CH.gpOn){try{CH.gpOn.detachPrimitive(CH.gp)}catch(e){}CH.gpOn=null}
  try{while(CH.chart.panes().length>1)CH.chart.removePane(CH.chart.panes().length-1)}catch(e){}}
function buildInds(){// (re)create every indicator's series and panels
  if(!CH.chart||!CH.main||!window.IND)return;const L=LightweightCharts,c=colors();
  clearInds();let pane=0;const B=CH.bars.length?bArr():null;
  for(const inst of S.inds){const d=DEF(inst.id);if(!d||inst.hide)continue;
    if(d.id==="vol"){const s=CH.chart.addSeries(L.HistogramSeries,{priceScaleId:"vol",priceFormat:{type:"custom",minMove:.01,formatter:fv},lastValueVisible:false,priceLineVisible:false},0);
      CH.chart.priceScale("vol",0).applyOptions({scaleMargins:{top:.82,bottom:0}});inst._s=[s];inst._pane=0;continue}
    if(d.id==="gann"){if(!CH.gp)CH.gp=new GannPrim();CH.gp.inst=inst;CH.main.attachPrimitive(CH.gp);CH.gpOn=CH.main;inst._pane=0;continue}
    if(B)compute(inst,B);const r=inst._r,pi=d.group==="pane"?++pane:0;inst._pane=pi;
    let m=0;if(pi&&r)for(const pl of r.plots)for(const v of pl.d)if(v!=null&&isFinite(v)&&Math.abs(v)>m)m=Math.abs(v);
    const pf=pi?fmtFor(m):PX,ser=[];
    (r?r.plots:[]).forEach((pl,k)=>{const col=instC(inst,pl.ci??k),base={priceFormat:pf,priceLineVisible:false,lastValueVisible:!!pi,title:"",crosshairMarkerVisible:pl.t!=="dots"};
      if(d.range&&k===0)base.autoscaleInfoProvider=()=>({priceRange:{minValue:d.range[0],maxValue:d.range[1]}});
      let s;
      if(pl.t==="hist")s=CH.chart.addSeries(L.HistogramSeries,{...base,color:col},pi);
      else if(pl.t==="dots")s=CH.chart.addSeries(L.LineSeries,{...base,color:col,lineVisible:false,pointMarkersVisible:true,pointMarkersRadius:1.6,lastValueVisible:false},pi);
      else s=CH.chart.addSeries(L.LineSeries,{...base,color:col,lineWidth:pl.w||(pi?1.5:1.5),lineStyle:pl.ls||0},pi);
      ser.push(s)});
    if(ser.length&&d.hl)d.hl.forEach(v=>ser[ser.length-1].createPriceLine({price:v,color:c.lvl,lineWidth:1,lineStyle:2,axisLabelVisible:false}));
    inst._s=ser}
  CH.panes=pane;CH.chart.priceScale("right",0).applyOptions(scaleOpts());
  sizePanes();fillInds(false)}
function sizePanes(){const el=q("#cg-chart"),full=q("#cg-card").classList.contains("full"),n=CH.panes||0;
  const each=innerWidth<700?112:120;el.style.setProperty("--cgx",full?"0px":Math.min(n,3)*each+"px");
  requestAnimationFrame(()=>{if(!CH.chart)return;const ps=CH.chart.panes(),H=el.clientHeight;if(ps.length<2)return legend();
    const h=Math.max(70,Math.min(each,Math.floor(H*.55/(ps.length-1))));
    for(let i=1;i<ps.length;i++)ps[i].setHeight(h);
    requestAnimationFrame(()=>legend())})}
function fillInds(recompute=true){if(!CH.chart||!CH.bars.length)return;const B=bArr();
  for(const inst of S.inds){if(!inst._s)continue;
    if(inst.id==="vol"){inst._s[0].setData(volData(CH.bars));continue}
    if(recompute)compute(inst,B);const r=inst._r;if(!r)continue;
    r.plots.forEach((pl,k)=>inst._s[k]&&inst._s[k].setData(plotData(pl)))}
  CH.gp&&CH.gp.req&&CH.gp.req()}
let tickT=0,tickNew=false;
function tickInds(isNew){tickNew=tickNew||isNew;if(tickT)return;
  tickT=setTimeout(()=>{tickT=0;const nw=tickNew;tickNew=false;if(!CH.chart||!CH.bars.length)return;const B=bArr(),n=CH.bars.length;
    for(const inst of S.inds){if(!inst._s||inst.id==="vol")continue;compute(inst,B);const r=inst._r;if(!r)continue;
      r.plots.forEach((pl,k)=>{const s=inst._s[k];if(!s)return;
        if(pl.d.length>n){s.setData(plotData(pl));return}// shifted forward (Ichimoku cloud)
        try{s.update(plotData(pl,n-(nw?2:1))[0]);if(nw)s.update(plotData(pl,n-1)[0])}catch(e){s.setData(plotData(pl))}})}
    if(!CH.hover)legend()},700)}

/* ---------- Gann Cubes & Squares (drawn straight onto the price pane) ---------- */
const GT=[["P","Primary cube"],["S","Secondary cube"],["T","Tertiary cube"],["SQ","Square"],["S9","Sq9"],["S12","Sq12"]];
const GSTY=[{w:2,d:[]},{w:1.5,d:[]},{w:1.2,d:[6,4]},{w:1.2,d:[2,3]},{w:1,d:[8,3,2,3]},{w:1,d:[8,3,2,3]}];
function gannLevels(inst,lo,hi){
  const p=instP(inst),out=[],b=CH.bars;if(!b.length)return out;const last=b[b.length-1].close;
  const r=calcLevelsSafe(last),short={Primary:"P",Secondary:"S",Tertiary:"T"};
  const near=(ci,pre,lab)=>{for(const k in r){if(!k.startsWith(pre))continue;const v=+r[k];if(isFinite(v))out.push({p:v,ci,lab:lab(k)})}};
  [["P","Primary",0,10**0],["S","Secondary",1,10],["T","Tertiary",2,100]].forEach(([k,nm,ci,m])=>{if(!p[k])return;
    if(p.whole&&lo!=null){const D=(last<100?10:1)*m,a=Math.max(1,Math.ceil(Math.cbrt(lo*D)-1e-9)),z=Math.floor(Math.cbrt(hi*D)+1e-9);
      if(z-a<=70){for(let n=a;n<=z;n++)out.push({p:n**3/D,ci,lab:`${short[nm]} ${n}³`});return}}
    near(ci,nm+" cube",x=>short[nm]+" "+x.split(" ").pop())});
  if(p.SQ)near(3,"Square",x=>"Sq "+x.split(" ").pop());
  if(p.S9)near(4,"Sq9 ",x=>"Sq9 "+x.split(" ").pop());
  if(p.S12)near(5,"Sq12 ",x=>"Sq12 "+x.split(" ").pop());
  return out}
function calcLevelsSafe(P){if(typeof calcLevels==="function")return calcLevels(P);// same maths as the Bitcoin tab
  const cb=n=>n**3,e=Math.floor(Math.cbrt(P)+1e-6),f=Math.floor(Math.cbrt(P*10)+1e-6),g=Math.floor(Math.cbrt(P*100)+1e-6),h=Math.sqrt(P),r={};
  r["Primary cube −1"]=cb(e);r["Primary cube +1"]=cb(e+1);
  [[f,"Secondary",10],[g,"Tertiary",100]].forEach(([n,nm,d])=>{[-3,-2,-1].forEach(k=>r[`${nm} cube −${-k}`]=cb(n+k+1)/d);[1,2,3].forEach(k=>r[`${nm} cube +${k}`]=cb(n+k)/d)});
  r["Square −1"]=Math.floor(h)**2;r["Square +1"]=(Math.floor(h)+1)**2;return r}
const gOp=p=>Math.max(.05,Math.min(1,(+p.op||25)/100));
function hexA(c,a){const m=/^#([0-9a-f]{6})$/i.exec(c);if(!m)return c;const n=parseInt(m[1],16);return`rgba(${n>>16},${(n>>8)&255},${n&255},${a})`}
class GannPrim{
  constructor(){this.lv=[];const self=this;
    this.pv={zOrder:()=>"bottom",renderer:()=>({draw:t=>self.draw(t)})};}
  attached(x){this.series=x.series;this.req=x.requestUpdate}
  detached(){this.series=null;this.req=null}
  range(){const s=this.series;if(!s||!CH.chart)return[null,null];const h=CH.chart.paneSize(0).height,a=s.coordinateToPrice(0),b=s.coordinateToPrice(h);
    if(a==null||b==null)return[null,null];return[Math.max(1e-9,Math.min(a,b)),Math.max(a,b)]}
  updateAllViews(){if(!this.inst)return;const[lo,hi]=this.range();this.lv=gannLevels(this.inst,lo,hi);
    const p=instP(this.inst),s=this.series,show=p.lab&&!p.whole;
    const op=gOp(p),ink=colors().ink;this.av=show?this.lv.map(l=>{const col=instC(this.inst,l.ci);return{coordinate:()=>s.priceToCoordinate(l.p)??-100,text:()=>fp(l.p),textColor:()=>ink,backColor:()=>hexA(col,op),visible:()=>true,tickVisible:()=>false}}):[]}
  paneViews(){return[this.pv]}
  priceAxisViews(){return this.av||[]}
  draw(target){const s=this.series,inst=this.inst;if(!s||!inst)return;const p=instP(inst),op=gOp(p);
    target.useMediaCoordinateSpace(({context:x,mediaSize:m})=>{
      x.font="600 10px -apple-system,BlinkMacSystemFont,Roboto,sans-serif";x.textBaseline="bottom";
      for(const l of this.lv){const y=s.priceToCoordinate(l.p);if(y==null||y<-2||y>m.height+2)continue;const col=instC(inst,l.ci),st=GSTY[l.ci];
        x.strokeStyle=col;x.lineWidth=st.w;x.setLineDash(st.d);x.globalAlpha=op;x.beginPath();const Y=Math.round(y)+(st.w%2?.5:0);x.moveTo(0,Y);x.lineTo(m.width,Y);x.stroke();
        if(p.lab){x.setLineDash([]);x.globalAlpha=Math.min(1,op*1.6);x.fillStyle=col;x.fillText(l.lab,7,Y-2)}}
      x.setLineDash([]);x.globalAlpha=1})}
}

function drawAll(){if(!CH.chart)return;
  CH.byTime=new Map(CH.bars.map((b,i)=>[b.time,i]));
  CH.main.setData(mainData());fillInds();legend()}
function pushLive(b){// b: one bar from the live feed
  const a=CH.bars,l=a[a.length-1];if(!l||b.time<l.time)return;
  const isNew=b.time>l.time;if(isNew){a.push(b);CH.byTime.set(b.time,a.length-1)}else a[a.length-1]=b;
  if(S.type==="line"||S.type==="area")CH.main.update({time:b.time,value:b.close});
  else if(S.type==="ha"){const p=a.length>1?heikin(a.slice(-60)):[];CH.main.update(p[p.length-1])}
  else CH.main.update({time:b.time,open:b.open,high:b.high,low:b.low,close:b.close});
  const v=S.inds.find(x=>x.id==="vol"&&x._s);if(v)v._s[0].update(volData([b])[0]);
  if(S.inds.some(x=>x._s&&x.id!=="vol"))tickInds(isNew);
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
function valAt(inst,k,i){const r=inst._r;if(!r||!r.plots[k])return null;const v=r.plots[k].d[i];return v==null||!isFinite(v)?null:v}
function fmtV(inst,v){if(v==null)return"–";if(inst._pane===0)return fp(v);const a=Math.abs(v);return a>=1e5?fv(v):v.toFixed(a>=1?2:a>=.01?4:6)}
function indRow(inst,i){const d=DEF(inst.id);if(!d)return"";
  const gear=`<button class="lg-b" data-set="${inst.u}" aria-label="Settings">⚙</button><button class="lg-b" data-del="${inst.u}" aria-label="Remove">✕</button>`;
  if(inst.id==="gann"){const p=instP(inst);const dots=GT.map(([k,n],ci)=>p[k]?`<i class="dot" style="background:${instC(inst,ci)}"></i>`:"").join("");
    return`<div class="lg-r" data-u="${inst.u}"><span class="nm">Cubes &amp; Squares</span>${dots}${gear}</div>`}
  if(inst.id==="vol")return`<div class="lg-r" data-u="${inst.u}"><span class="nm">Vol</span><i class="${CH.bars[i]&&CH.bars[i].close>=CH.bars[i].open?"u":"d"}">${CH.bars[i]?fv(CH.bars[i].volume):"–"}</i>${gear}</div>`;
  const vs=(inst._r?inst._r.plots:[]).map((pl,k)=>{const v=valAt(inst,k,i);let col=instC(inst,pl.ci??k);if(pl.t==="hist")col=pl.cs&&pl.cs[i]||col;return`<i style="color:${col}">${fmtV(inst,v)}</i>`}).join("");
  return`<div class="lg-r${inst.hide?" off":""}" data-u="${inst.u}"><span class="nm">${esc(instName(inst))}</span>${inst.hide?"":vs}${gear}</div>`}
function legend(p){
  const el=q("#cg-legend");if(!el||!CH.bars.length)return;
  let i=CH.bars.length-1;if(p&&p.time!=null&&CH.byTime.has(p.time))i=CH.byTime.get(p.time);
  const b=CH.bars[i],pr=CH.bars[i-1],ch=pr?b.close/pr.close-1:b.close/b.open-1,cls=b.close>=b.open?"u":"d";
  let h=`<div class="lg1"><b>BTCUSDT</b> · ${tf().l} · ${CH.src||""}${S.inv?' · <span class="inv">Inverted</span>':""}</div><div class="lg2 ${cls}"><span>O<i>${fp(b.open)}</i></span><span>H<i>${fp(b.high)}</i></span><span>L<i>${fp(b.low)}</i></span><span>C<i>${fp(b.close)}</i></span><span><i>${ch>=0?"+":""}${(ch*100).toFixed(2)}%</i></span></div>`;
  h+=S.inds.filter(x=>{const d=DEF(x.id);return d&&d.group!=="pane"}).map(x=>indRow(x,i)).join("");
  el.innerHTML=h;
  // one small legend at the top of each lower panel
  const plot=q(".cg-plot");plot.querySelectorAll(".cg-plg").forEach(x=>x.remove());
  if(!CH.chart||!CH.panes)return;const ps=CH.chart.panes(),top0=plot.getBoundingClientRect().top;
  for(const inst of S.inds){if(!inst._pane||!ps[inst._pane])continue;const pe=ps[inst._pane].getHTMLElement&&ps[inst._pane].getHTMLElement();
    let top;if(pe)top=pe.getBoundingClientRect().top-top0;else{top=0;for(let k=0;k<inst._pane;k++)top+=CH.chart.paneSize(k).height+1}
    const d=document.createElement("div");d.className="cg-legend cg-plg";d.style.top=(top+4)+"px";d.innerHTML=indRow(inst,i);plot.appendChild(d)}}
function header(){const el=q("#cg-px");if(!el||!CH.bars.length)return;const b=CH.bars[CH.bars.length-1];
  const c=CH.day?.chg;el.innerHTML=`<span class="p">${fp(b.close)}</span>${c!=null?`<span class="c ${c>=0?"u":"d"}">${c>=0?"+":""}${(c*100).toFixed(2)}% 24h</span>`:""}`;
  document.title=CH.on?`${fp(b.close)} BTCUSDT · Crypto Gann`:"Crypto Gann"}
q("#cg-card")&&q("#cg-card").addEventListener("click",e=>{const s=e.target.closest("[data-set]"),d=e.target.closest("[data-del]");
  if(s){e.stopPropagation();openSettings(+s.dataset.set)}else if(d){e.stopPropagation();removeInd(+d.dataset.del)}});

/* ---------- indicator list & settings (sheet) ---------- */
function changed(){save();toolbar();buildInds();legend()}
function addInd(id){const d=DEF(id);if(!d)return;
  if(id==="gann"||id==="vol"){const ex=S.inds.find(x=>x.id===id);if(ex){ex.hide=false;changed();return ex}}
  const inst={u:uid++,id};if(id==="gann"&&S.gannP){inst.p={...S.gannP.p};inst.c=S.gannP.c&&[...S.gannP.c]}
  S.inds.push(inst);changed();return inst}
function removeInd(u){const i=S.inds.findIndex(x=>x.u===u);if(i<0)return;const x=S.inds[i];
  if(x.id==="gann")S.gannP={p:x.p,c:x.c};S.inds.splice(i,1);changed();if(q(".cg-sheet"))renderPicker()}
function sheet(title,body,wide){closeSheet();const w=document.createElement("div");w.className="cg-sheet";
  w.innerHTML=`<div class="cg-sh${wide?" wide":""}" role="dialog" aria-label="${esc(title)}"><div class="cg-sh-h"><b>${esc(title)}</b><button class="cg-ib cg-x" aria-label="Close">✕</button></div><div class="cg-sh-b"></div></div>`;
  w.querySelector(".cg-sh-b").append(...[body].flat());w.onclick=e=>{if(e.target===w||e.target.closest(".cg-x"))closeSheet()};
  document.body.appendChild(w);document.body.classList.add("cg-sheet-on");return w}
function closeSheet(){const w=q(".cg-sheet");if(w)w.remove();document.body.classList.remove("cg-sheet-on")}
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
    else if(y){const x=S.inds.find(z=>z.u===+y.dataset.eye);if(x){x.hide=!x.hide;changed();renderPicker()}}
    else if(s){e.stopPropagation();openSettings(+s.dataset.set)}
    else if(dl){e.stopPropagation();removeInd(+dl.dataset.del)}};
  renderPicker();if(innerWidth>=700)inp.focus()}
function toast(t){let el=q(".cg-toast");if(!el){el=document.createElement("div");el.className="cg-toast";document.body.appendChild(el)}
  el.textContent=t;el.classList.add("on");clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove("on"),1400)}
function openSettings(u){const inst=S.inds.find(x=>x.u===u),d=inst&&DEF(inst.id);if(!d)return;
  inst.p=inst.p||{};inst.c=inst.c||[];const p=instP(inst);let h="";
  if(d.id==="gann"){
    h+=`<div class="st-g">Levels</div>`+GT.map(([k,n],ci)=>`<label class="st-r"><input type="checkbox" data-k="${k}" ${p[k]?"checked":""}><span>${d.cnames[ci]}${ci<3?" cube":""}</span><input type="color" data-c="${ci}" value="${instC(inst,ci)}" aria-label="${d.cnames[ci]} colour"></label>`).join("");
    h+=`<div class="st-g">Display</div>`+d.params.filter(x=>!GT.some(g=>g[0]===x.k)).map(x=>x.b?`<label class="st-r"><input type="checkbox" data-k="${x.k}" ${p[x.k]?"checked":""}><span>${esc(x.l)}</span></label>`:`<label class="st-r"><span>${esc(x.l)}</span><input type="number" inputmode="decimal" data-k="${x.k}" value="${p[x.k]}" min="${x.min}" max="${x.max}" step="${x.step}"></label>`).join("");
  }else{
    if(d.params.length)h+=`<div class="st-g">Inputs</div>`+d.params.map(x=>x.b?`<label class="st-r"><input type="checkbox" data-k="${x.k}" ${p[x.k]?"checked":""}><span>${esc(x.l)}</span></label>`
      :x.opts?`<label class="st-r"><span>${esc(x.l)}</span><select data-k="${x.k}">${x.opts.map(o=>`<option ${o===p[x.k]?"selected":""}>${o}</option>`).join("")}</select></label>`
      :`<label class="st-r"><span>${esc(x.l)}</span><input type="number" inputmode="decimal" data-k="${x.k}" value="${p[x.k]}" min="${x.min}" max="${x.max}" step="${x.step}"></label>`).join("");
    const pl=(inst._r?inst._r.plots:[]).map((x,k)=>({n:x.n,ci:x.ci??k,t:x.t})).filter(x=>x.t!=="hist");const seen=new Set();
    const cs=pl.filter(x=>!seen.has(x.ci)&&seen.add(x.ci));
    if(cs.length)h+=`<div class="st-g">Colours</div>`+cs.map(x=>`<label class="st-r"><span>${esc(x.n)}</span><input type="color" data-c="${x.ci}" value="${instC(inst,x.ci)}"></label>`).join("");
  }
  h+=`<div class="st-btns"><button class="pk-b" data-act="reset">Reset</button><button class="pk-b" data-act="hide">${inst.hide?"Show":"Hide"}</button><button class="pk-b" data-act="del">Remove</button><button class="pk-b pri" data-act="done">Done</button></div>`;
  const body=h2el(`<div class="cg-set">${h}</div>`);sheet(d.id==="gann"?"Gann Cubes & Squares":instName(inst),body);
  let t=0;const apply=()=>{clearTimeout(t);t=setTimeout(()=>{save();buildInds();legend();toolbar();const hd=q(".cg-sh-h b");if(hd&&d.id!=="gann")hd.textContent=instName(inst)},120)};
  body.oninput=body.onchange=e=>{const el=e.target;
    if(el.dataset.k){const x=d.params.find(z=>z.k===el.dataset.k);let v=el.type==="checkbox"?el.checked:el.tagName==="SELECT"?el.value:parseFloat(el.value);
      if(typeof v==="number"){if(isNaN(v))return;v=Math.min(x.max,Math.max(x.min,v))}inst.p[el.dataset.k]=v;apply()}
    if(el.dataset.c){inst.c[+el.dataset.c]=el.value;apply()}};
  body.onclick=e=>{const a=e.target.closest("[data-act]");if(!a)return;const k=a.dataset.act;
    if(k==="reset"){inst.p={};inst.c=[];changed();openSettings(u)}
    else if(k==="hide"){inst.hide=!inst.hide;changed();closeSheet()}
    else if(k==="del"){removeInd(u);closeSheet()}else closeSheet()}}

/* ---------- toolbar ---------- */
function syncAuto(){if(!CH.chart)return;const a=CH.chart.priceScale("right",0).options().autoScale;q("#cg-auto").classList.toggle("on",!!a)}
function toolbar(){
  q("#cg-tf").innerHTML=TFS.map(t=>`<button data-k="${t.k}" class="${t.k===S.tf?"on":""}">${t.l}</button>`).join("");
  q("#cg-tf").querySelectorAll("button").forEach(b=>b.onclick=()=>{if(S.tf===b.dataset.k)return;S.tf=b.dataset.k;save();toolbar();reload()});
  const ty=q("#cg-type");ty.innerHTML=TYPES.map(([k,n])=>`<option value="${k}" ${k===S.type?"selected":""}>${n}</option>`).join("");
  ty.onchange=()=>{S.type=ty.value;save();mainSeries();buildInds();drawAll()};
  const n=S.inds.filter(x=>x.id!=="vol"&&x.id!=="gann").length;q("#cg-n").textContent=n?n:"";
  q("#cg-fx").onclick=openPicker;
  const g=S.inds.find(x=>x.id==="gann"&&!x.hide);q("#cg-gann").classList.toggle("on",!!g);
  q("#cg-gann").onclick=()=>{const x=S.inds.find(z=>z.id==="gann");if(x&&!x.hide)removeInd(x.u);else addInd("gann")};
  const sc=()=>{CH.chart.priceScale("right",0).applyOptions(scaleOpts());legend()};
  q("#cg-log").classList.toggle("on",!!S.log);q("#cg-log").onclick=()=>{S.log=!S.log;save();toolbar();sc()};
  q("#cg-inv").classList.toggle("on",!!S.inv);q("#cg-inv").onclick=()=>{S.inv=!S.inv;save();toolbar();sc()};
  q("#cg-auto").onclick=()=>{CH.chart.priceScale("right",0).applyOptions({autoScale:true});syncAuto()};
  syncAuto()}

/* ---------- full screen ---------- */
function setFull(on,fromPop){const card=q("#cg-card");if(!card)return;const was=card.classList.contains("full");if(was===on)return;
  card.classList.toggle("full",on);document.body.classList.toggle("chart-full",on);
  q("#cg-full").innerHTML=on?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  q("#cg-full").setAttribute("aria-label",on?"Exit full screen":"Full screen");
  if(CH.chart){CH.chart.applyOptions({handleScroll:{vertTouchDrag:on}});sizePanes()}
  if(on)history.pushState({cgFull:1},"");else if(!fromPop&&history.state&&history.state.cgFull)history.back()}
window.addEventListener("popstate",()=>setFull(false,true));
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(q(".cg-sheet"))closeSheet();else setFull(false)}});

/* ---------- lifecycle ---------- */
const addScript=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error(src));document.head.appendChild(s)});
function loadLib(){if(window.LightweightCharts&&window.IND)return Promise.resolve();
  return CH.libP||(CH.libP=Promise.all([window.LightweightCharts?0:addScript(LIB),window.IND?0:addScript(INDJS)]).catch(e=>{CH.libP=null;throw e}))}
function create(){
  const L=LightweightCharts,el=q("#cg-chart");
  CH.chart=L.createChart(el,{autoSize:true,
    layout:{fontFamily:"-apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,Ubuntu,sans-serif",fontSize:12,attributionLogo:true,panes:{enableResize:true}},
    crosshair:{mode:L.CrosshairMode.Normal},
    rightPriceScale:{scaleMargins:{top:.12,bottom:.2},...scaleOpts()},
    timeScale:{timeVisible:true,secondsVisible:false,rightOffset:6,barSpacing:7},
    handleScroll:{vertTouchDrag:false},kineticScroll:{touch:true,mouse:false},
    handleScale:{axisPressedMouseMove:{time:true,price:true},axisDoubleClickReset:{time:true,price:true}}});
  mainSeries();chartTheme();
  CH.chart.subscribeCrosshairMove(p=>{CH.hover=!!(p&&p.time);legend(p)});
  CH.chart.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(!r)return;
    q("#cg-latest").classList.toggle("on",r.to<CH.bars.length-3);
    if(r.from<60)loadOlder()});
  // after a drag on the price column (or a panel divider) the Auto button and panel legends follow
  const after=()=>setTimeout(()=>{syncAuto();legend()},60);
  ["pointerup","touchend","wheel","dblclick"].forEach(ev=>el.addEventListener(ev,after,{passive:true}));
  new ResizeObserver(()=>requestAnimationFrame(()=>legend())).observe(el);
  q("#cg-latest").onclick=()=>CH.chart.timeScale().scrollToRealTime();
  q("#cg-full").onclick=()=>setFull(!q("#cg-card").classList.contains("full"));
  toolbar()}
function status(t){const s=q("#cg-status");if(!s)return;s.textContent=t||"";s.style.display=t?"flex":"none"}
async function reload(){
  const g=++CH.gen;stopLive();CH.done=false;CH.loading=false;status("Loading BTC candles…");
  CH.chart.applyOptions({timeScale:{timeVisible:tf().sec<86400}});
  try{const b=await loadBars();if(g!==CH.gen)return;CH.bars=b;status("");drawAll();buildInds();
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
function close(){CH.on=false;document.body.classList.remove("wide");setFull(false);closeSheet();stopLive();document.title="Crypto Gann"}
window.chartView=v=>v==="chart"?open():CH.on&&close();
window.chartRefresh=()=>{if(!CH.on)return;if(!CH.chart)open();else reload()};
document.addEventListener("visibilitychange",()=>{if(!CH.on||!CH.chart)return;if(document.hidden)stopLive();else catchUp()});
})();
