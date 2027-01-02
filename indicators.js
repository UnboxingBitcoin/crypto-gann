/* ---------- Indicator library for the Chart tab ----------
   Each entry: id, name, group ("gann" | "over" = on the price | "pane" = own panel),
   params [{k,l,v,min,max,step}] or bool params {k,l,v,b:true}, colors [...],
   calc(B,p) -> {plots:[{n,t:'line'|'hist'|'dots',d:[],cs?:[],w?,ls?,ci}], hl?:[levels], range?:[lo,hi]}
   B = {o,h,l,c,v,t} arrays of the loaded bars. Values are numbers or null. */
(()=>{
const N=a=>a.length,nil=n=>new Array(n).fill(null);
const first=a=>{for(let i=0;i<a.length;i++)if(a[i]!=null&&!isNaN(a[i]))return i;return a.length};
function sma(a,n){const o=nil(N(a)),s0=first(a);let s=0;for(let i=s0;i<a.length;i++){s+=a[i];if(i-s0>=n)s-=a[i-n];if(i-s0>=n-1)o[i]=s/n}return o}
function ema(a,n,k){const o=nil(N(a)),s0=first(a);k=k??2/(n+1);let p=null,s=0;
  for(let i=s0;i<a.length;i++){const x=a[i]??p;if(i-s0<n-1){s+=x;continue}if(i-s0===n-1){s+=x;p=s/n}else p=x*k+p*(1-k);o[i]=p}return o}
const rma=(a,n)=>ema(a,n,1/n);
function wma(a,n){const o=nil(N(a)),s0=first(a),d=n*(n+1)/2;for(let i=s0+n-1;i<a.length;i++){let s=0;for(let j=0;j<n;j++)s+=a[i-j]*(n-j);o[i]=s/d}return o}
function stdev(a,n){const o=nil(N(a)),m=sma(a,n);for(let i=0;i<a.length;i++){if(m[i]==null)continue;let s=0;for(let j=0;j<n;j++){const d=a[i-j]-m[i];s+=d*d}o[i]=Math.sqrt(s/n)}return o}
function hh(a,n){const o=nil(N(a));for(let i=n-1;i<a.length;i++){let m=-Infinity;for(let j=0;j<n;j++)if(a[i-j]>m)m=a[i-j];o[i]=m}return o}
function ll(a,n){const o=nil(N(a));for(let i=n-1;i<a.length;i++){let m=Infinity;for(let j=0;j<n;j++)if(a[i-j]<m)m=a[i-j];o[i]=m}return o}
function sum(a,n){const o=nil(N(a)),s0=first(a);let s=0;for(let i=s0;i<a.length;i++){s+=a[i];if(i-s0>=n)s-=a[i-n];if(i-s0>=n-1)o[i]=s}return o}
const op=(a,b,f)=>a.map((x,i)=>{const y=Array.isArray(b)?b[i]:b;return x==null||y==null?null:f(x,y)});
const sub=(a,b)=>op(a,b,(x,y)=>x-y),add=(a,b)=>op(a,b,(x,y)=>x+y),mul=(a,b)=>op(a,b,(x,y)=>x*y),div=(a,b)=>op(a,b,(x,y)=>y===0?null:x/y);
const chg=(a,n=1)=>a.map((x,i)=>i<n||x==null||a[i-n]==null?null:x-a[i-n]);
const tr=B=>B.c.map((_,i)=>i?Math.max(B.h[i]-B.l[i],Math.abs(B.h[i]-B.c[i-1]),Math.abs(B.l[i]-B.c[i-1])):B.h[i]-B.l[i]);
const hl2=B=>B.h.map((x,i)=>(x+B.l[i])/2),hlc3=B=>B.h.map((x,i)=>(x+B.l[i]+B.c[i])/3);
function rsi(a,n){const u=a.map((x,i)=>i?Math.max(x-a[i-1],0):null),d=a.map((x,i)=>i?Math.max(a[i-1]-x,0):null);
  const ru=rma(u,n),rd=rma(d,n);return ru.map((x,i)=>x==null?null:rd[i]===0?100:100-100/(1+x/rd[i]))}
function stoch(c,h,l,n){const H=hh(h,n),L=ll(l,n);return c.map((x,i)=>H[i]==null?null:H[i]===L[i]?50:100*(x-L[i])/(H[i]-L[i]))}
function hull(a,n){return wma(sub(mul(wma(a,Math.round(n/2)),2),wma(a,n)),Math.round(Math.sqrt(n)))}
function linreg(a,n,off=0){const o=nil(N(a));for(let i=n-1;i<a.length;i++){let sx=0,sy=0,sxy=0,sxx=0;for(let j=0;j<n;j++){const x=j,y=a[i-n+1+j];if(y==null){sx=null;break}sx+=x;sy+=y;sxy+=x*y;sxx+=x*x}
  if(sx==null)continue;const m=(n*sxy-sx*sy)/(n*sxx-sx*sx),b=(sy-m*sx)/n;o[i]=b+m*(n-1-off)}return o}
function dmi(B,n){const up=B.h.map((x,i)=>i?x-B.h[i-1]:null),dn=B.l.map((x,i)=>i?B.l[i-1]-x:null);
  const pdm=up.map((u,i)=>i&&u>dn[i]&&u>0?u:i?0:null),mdm=dn.map((d,i)=>i&&d>up[i]&&d>0?d:i?0:null);
  const atr=rma(tr(B),n),p=mul(div(rma(pdm,n),atr),100),m=mul(div(rma(mdm,n),atr),100);
  const dx=p.map((x,i)=>x==null||m[i]==null?null:x+m[i]===0?0:100*Math.abs(x-m[i])/(x+m[i]));return{p,m,adx:rma(dx,n)}}
const histCol=(d,up="#00875a",dn="#d32f2f",up2="#80c3ad",dn2="#e99797")=>d.map((x,i)=>x==null?null:x>=0?(i&&d[i-1]!=null&&x<d[i-1]?up2:up):(i&&d[i-1]!=null&&x>d[i-1]?dn2:dn));
const L=(n,d,ci=0,x={})=>({n,t:"line",d,ci,...x}),H=(n,d,cs,x={})=>({n,t:"hist",d,cs,...x});
const len=(v=14,l="Length")=>({k:"n",l,v,min:1,max:500,step:1});
const SRC={close:B=>B.c,open:B=>B.o,high:B=>B.h,low:B=>B.l,hl2,hlc3,ohlc4:B=>B.c.map((x,i)=>(B.o[i]+B.h[i]+B.l[i]+x)/4)};
const src={k:"src",l:"Source",v:"close",opts:Object.keys(SRC)};
const S=(B,p)=>(SRC[p.src]||SRC.close)(B);

// several moving averages in one indicator: 8 lines, each with its own length and on/off switch
const MAL=[21,34,55,100,200,300,9,50],MAON=[1,1,1,1,1,0,0,0];
const maP=()=>[src,...MAL.flatMap((n,i)=>[{k:"o"+(i+1),l:"Line "+(i+1),v:!!MAON[i],b:1,ma:i},{k:"l"+(i+1),l:"Line "+(i+1)+" length",v:n,min:1,max:2000,step:1,ma:i}])];
const maCalc=(f,nm)=>(B,p)=>{const s=S(B,p),plots=[];MAL.forEach((_,i)=>{if(p["o"+(i+1)])plots.push(L(nm+" "+p["l"+(i+1)],f(s,p["l"+(i+1)]),i))});return{plots}};
const IND=[
/* ---- Gann ---- */
{id:"lvl",name:"Key levels: half-year, quarter, month, week and day open, high, low, close, and old highs and lows near the price",short:"Key levels",group:"gann",special:true,
  params:[{k:"tfOnly",l:"Only lines from periods bigger than the chart timeframe",v:true,b:1},{k:"wdHL",l:"This week's days: high and low too (Lvl1 and Lvl2, 12h and below)",v:false,b:1},{k:"bGap",l:"W M Q H Y lines: within this % the newer and bigger line stays (0 keeps all)",v:1,min:0,max:5,step:.1},{k:"cGap",l:"D lines: leave out a day high, low or close within this % of another line (0 keeps all)",v:.33,min:0,max:5,step:.05},{k:"H",l:"This half-year: open, high, low",v:true,b:1},{k:"PH",l:"Last half-year: open, high, low, close",v:true,b:1},{k:"Q",l:"This quarter: open, high, low",v:true,b:1},{k:"PQ",l:"Last quarter: open, high, low, close",v:true,b:1},{k:"M",l:"This month: open, high, low",v:true,b:1},{k:"PM",l:"Last month: open, high, low, close",v:true,b:1},{k:"W",l:"This week: open, high, low",v:true,b:1},{k:"PW",l:"Last week: open, high, low, close",v:true,b:1},{k:"D",l:"Today: open, high, low",v:true,b:1},{k:"PD",l:"Yesterday: open, high, low, close",v:true,b:1},{k:"near",l:"Day and week lines show within this % of the price",v:3,min:.5,max:50,step:.5},{k:"hl",l:"High and low lines",v:true,b:1},{k:"oc",l:"Open and close lines",v:true,b:1},{k:"pAll",l:"Yesterday and last week: always show",v:true,b:1},{k:"old",l:"Old weeks, months and years: highs and lows near the price",v:true,b:1},{k:"oQ",l:"Old quarters too",v:false,b:1},{k:"yAll",l:"Nearest old year high above and low below: always show",v:true,b:1},{k:"yOC",l:"Old years: open and close too",v:false,b:1},{k:"nOW",l:"Old week lines show within this % of the price",v:5,min:.5,max:50,step:.5},{k:"nOM",l:"Old month, quarter and year lines show within this % of the price",v:10,min:.5,max:50,step:.5},{k:"oN",l:"Old lines of each kind above and below the price",v:3,min:1,max:10,step:1},{k:"oGap",l:"Old lines: leave out one within this % of another",v:7,min:0,max:30,step:.5},{k:"oMn",l:"Old months: how many months back",v:12,min:1,max:120,step:1},{k:"lab",l:"Show labels",v:true,b:1}],
  colors:["#00000080","#4caf5080","#f2364580","#9c27b080","#ff980080","#e91e6380"],cnames:["Day","Week","Month","Quarter","Year","Half-year"]},
/* Jan 2 (Crypto Gann only): Astro events as thin vertical lines, everything off until picked ("Mars retrograde ... retrograde and direct ...
   conjunctions and oppositions ... outer planets ... different color ... perihelion, aphelion ... ingress ... sidereal and tropical ... moon
   perigee, moon apogee, the eclipses ... I can turn off individually ... The chart should not look clutter"); dates in astro.json */
{id:"astro",name:"Astro events: retrograde and direct, aspects (conjunction, opposition, square, trine, sextile), sign changes, perihelion and aphelion, Moon perigee and apogee, eclipses",short:"Astro",group:"gann",special:true,
  params:[{k:"sR",l:"Retrograde",v:true,b:1},{k:"sD",l:"Direct",v:true,b:1},{k:"sMe",l:"Mercury",v:false,b:1},{k:"sVe",l:"Venus",v:false,b:1},{k:"sMa",l:"Mars",v:false,b:1},{k:"sJu",l:"Jupiter",v:false,b:1},{k:"sSa",l:"Saturn",v:false,b:1},{k:"sUr",l:"Uranus",v:false,b:1},{k:"sNe",l:"Neptune",v:false,b:1},{k:"sPl",l:"Pluto",v:false,b:1},{k:"a0",l:"Conjunction",v:true,b:1},{k:"a180",l:"Opposition",v:true,b:1},{k:"a90",l:"Square",v:false,b:1},{k:"a120",l:"Trine",v:false,b:1},{k:"a60",l:"Sextile",v:false,b:1},{k:"aSu",l:"Sun",v:false,b:1},{k:"aMe",l:"Mercury",v:false,b:1},{k:"aVe",l:"Venus",v:false,b:1},{k:"aMa",l:"Mars",v:false,b:1},{k:"aJu",l:"Jupiter",v:false,b:1},{k:"aSa",l:"Saturn",v:false,b:1},{k:"aUr",l:"Uranus",v:false,b:1},{k:"aNe",l:"Neptune",v:false,b:1},{k:"aPl",l:"Pluto",v:false,b:1},{k:"iT",l:"Tropical",v:true,b:1},{k:"iS",l:"Sidereal (Lahiri)",v:false,b:1},{k:"iSu",l:"Sun",v:false,b:1},{k:"iMe",l:"Mercury",v:false,b:1},{k:"iVe",l:"Venus",v:false,b:1},{k:"iMa",l:"Mars",v:false,b:1},{k:"iJu",l:"Jupiter",v:false,b:1},{k:"iSa",l:"Saturn",v:false,b:1},{k:"iUr",l:"Uranus",v:false,b:1},{k:"iNe",l:"Neptune",v:false,b:1},{k:"iPl",l:"Pluto",v:false,b:1},{k:"iRa",l:"Rahu and Ketu",v:false,b:1},{k:"oPh",l:"Perihelion",v:true,b:1},{k:"oAh",l:"Aphelion",v:true,b:1},{k:"oMe",l:"Mercury",v:false,b:1},{k:"oVe",l:"Venus",v:false,b:1},{k:"oEa",l:"Earth",v:false,b:1},{k:"oMa",l:"Mars",v:false,b:1},{k:"oJu",l:"Jupiter",v:false,b:1},{k:"oSa",l:"Saturn",v:false,b:1},{k:"oUr",l:"Uranus",v:false,b:1},{k:"mPg",l:"Moon perigee",v:false,b:1},{k:"mAg",l:"Moon apogee",v:false,b:1},{k:"eS",l:"Solar eclipse",v:false,b:1},{k:"eL",l:"Lunar eclipse",v:false,b:1},{k:"lab",l:"Show labels",v:true,b:1}],colors:[],cnames:[]},
{id:"gann",name:"Gann Cubes & Squares",group:"gann",special:true,
  params:[{k:"P",l:"Primary cube",v:true,b:1},{k:"S",l:"Secondary cube",v:true,b:1},{k:"T",l:"Tertiary cube",v:true,b:1},
    {k:"SQ",l:"Square (n²)",v:false,b:1},{k:"S9",l:"Square of 9",v:false,b:1},{k:"S12",l:"Square of 12",v:false,b:1},
    {k:"whole",l:"Cubes across the whole chart (off = near price, like the Bitcoin tab)",v:false,b:1},{k:"lab",l:"Show labels",v:true,b:1},{k:"nP",l:"Primary cube lines above and below price",v:2,min:1,max:12,step:1},{k:"nS",l:"Secondary cube lines above and below price",v:2,min:1,max:12,step:1},{k:"nT",l:"Tertiary cube lines above and below price",v:4,min:1,max:12,step:1},{k:"opP",l:"Primary cube opacity (%)",v:55,min:5,max:100,step:1},{k:"opS",l:"Secondary cube opacity (%)",v:34,min:5,max:100,step:1},{k:"opT",l:"Tertiary cube opacity (%)",v:21,min:5,max:100,step:1},{k:"opPD",l:"Primary cube opacity (%)",v:70,min:5,max:100,step:1,dk:1},{k:"opSD",l:"Secondary cube opacity (%)",v:50,min:5,max:100,step:1,dk:1},{k:"opTD",l:"Tertiary cube opacity (%)",v:30,min:5,max:100,step:1,dk:1},{k:"op",l:"Squares opacity (%)",v:50,min:5,max:100,step:5},{k:"lw",l:"Line thickness (1 to 4)",v:1,min:1,max:4,step:1}],
  colors:["#1565c0","#26c6da","#f23645","#6d4c41","#ef6c00","#8e24aa"],cnames:["Primary","Secondary","Tertiary","Square","Square of 9","Square of 12"]},
/* ---- on the price ---- */
{id:"vol",name:"Volume",group:"over",params:[],colors:["#00875a","#d32f2f"],special:true},
{id:"sma",lw:1,name:"Moving Averages SMA (several lengths in one)",short:"SMA",group:"over",multi:8,params:maP(),colors:["#2962ff80","#00bcd480","#43a04780","#ff980080","#f2364580","#8e24aa80","#79554880","#e91e6380"],calc:maCalc(sma,"SMA")},
{id:"ema",lw:1,name:"Exponential Moving Averages EMA (several lengths in one)",short:"EMA",group:"over",multi:8,params:maP(),colors:["#ff980080","#2962ff80","#43a04780","#e91e6380","#f2364580","#8e24aa80","#00bcd480","#79554880"],calc:maCalc(ema,"EMA")},
{id:"wma",name:"Weighted Moving Average (WMA)",short:"WMA",group:"over",params:[len(20),src],colors:["#00bcd4"],calc:(B,p)=>({plots:[L("WMA",wma(S(B,p),p.n))]})},
{id:"hma",name:"Hull Moving Average",short:"HMA",group:"over",params:[len(9),src],colors:["#e91e63"],calc:(B,p)=>({plots:[L("HMA",hull(S(B,p),p.n))]})},
{id:"dema",name:"Double EMA (DEMA)",short:"DEMA",group:"over",params:[len(20),src],colors:["#43a047"],calc:(B,p)=>{const e=ema(S(B,p),p.n),e2=ema(e,p.n);return{plots:[L("DEMA",sub(mul(e,2),e2))]}}},
{id:"tema",name:"Triple EMA (TEMA)",short:"TEMA",group:"over",params:[len(20),src],colors:["#8e24aa"],calc:(B,p)=>{const e=ema(S(B,p),p.n),e2=ema(e,p.n),e3=ema(e2,p.n);return{plots:[L("TEMA",add(sub(mul(e,3),mul(e2,3)),e3))]}}},
{id:"vwma",name:"Volume Weighted MA (VWMA)",short:"VWMA",group:"over",params:[len(20)],colors:["#795548"],calc:(B,p)=>({plots:[L("VWMA",div(sum(mul(B.c,B.v),p.n),sum(B.v,p.n)))]})},
{id:"alma",name:"Arnaud Legoux MA (ALMA)",short:"ALMA",group:"over",params:[len(9),{k:"off",l:"Offset",v:.85,min:0,max:1,step:.01},{k:"sig",l:"Sigma",v:6,min:.5,max:20,step:.5}],colors:["#3f51b5"],
  calc:(B,p)=>{const n=p.n,m=p.off*(n-1),s=n/p.sig,w=[...Array(n)].map((_,j)=>Math.exp(-((j-m)**2)/(2*s*s))),ws=w.reduce((a,b)=>a+b,0);
    return{plots:[L("ALMA",B.c.map((_,i)=>{if(i<n-1)return null;let t=0;for(let j=0;j<n;j++)t+=w[j]*B.c[i-n+1+j];return t/ws}))]}}},
{id:"lsma",name:"Linear Regression Curve",short:"LinReg",group:"over",params:[len(25)],colors:["#009688"],calc:(B,p)=>({plots:[L("LinReg",linreg(B.c,p.n))]})},
{id:"bb",name:"Bollinger Bands",short:"BB",group:"over",params:[len(20),{k:"m",l:"StdDev",v:2,min:.1,max:10,step:.1},src],colors:["#2962ff","#f23645","#089981"],
  calc:(B,p)=>{const a=S(B,p),m=sma(a,p.n),d=stdev(a,p.n);return{plots:[L("Basis",m,0),L("Upper",add(m,mul(d,p.m)),1),L("Lower",sub(m,mul(d,p.m)),2)]}}},
{id:"kc",name:"Keltner Channels",short:"KC",group:"over",params:[len(20),{k:"m",l:"Multiplier",v:2,min:.1,max:10,step:.1},{k:"a",l:"ATR length",v:10,min:1,max:200,step:1}],colors:["#2962ff","#7e57c2","#7e57c2"],
  calc:(B,p)=>{const m=ema(B.c,p.n),r=rma(tr(B),p.a);return{plots:[L("Basis",m,0),L("Upper",add(m,mul(r,p.m)),1),L("Lower",sub(m,mul(r,p.m)),2)]}}},
{id:"dc",name:"Donchian Channels",short:"DC",group:"over",params:[len(20)],colors:["#2962ff","#ff6d00","#ff6d00"],
  calc:(B,p)=>{const u=hh(B.h,p.n),d=ll(B.l,p.n);return{plots:[L("Basis",op(u,d,(a,b)=>(a+b)/2),0),L("Upper",u,1),L("Lower",d,2)]}}},
{id:"env",name:"Envelopes",short:"Env",group:"over",params:[len(20),{k:"pc",l:"Percent",v:2.5,min:.1,max:50,step:.1}],colors:["#ff6d00","#2962ff","#2962ff"],
  calc:(B,p)=>{const m=sma(B.c,p.n);return{plots:[L("Basis",m,0),L("Upper",mul(m,1+p.pc/100),1),L("Lower",mul(m,1-p.pc/100),2)]}}},
{id:"sar",name:"Parabolic SAR",short:"SAR",group:"over",params:[{k:"s",l:"Start",v:.02,min:.001,max:1,step:.001},{k:"i",l:"Increment",v:.02,min:.001,max:1,step:.001},{k:"m",l:"Max",v:.2,min:.01,max:1,step:.01}],colors:["#2962ff"],
  calc:(B,p)=>{const o=nil(N(B.c));if(B.c.length<2)return{plots:[]};let up=B.c[1]>=B.c[0],af=p.s,ep=up?B.h[0]:B.l[0],sar=up?B.l[0]:B.h[0];
    for(let i=1;i<B.c.length;i++){sar=sar+af*(ep-sar);
      if(up){sar=Math.min(sar,B.l[i-1],i>1?B.l[i-2]:B.l[i-1]);if(B.l[i]<sar){up=false;sar=ep;ep=B.l[i];af=p.s}else if(B.h[i]>ep){ep=B.h[i];af=Math.min(af+p.i,p.m)}}
      else{sar=Math.max(sar,B.h[i-1],i>1?B.h[i-2]:B.h[i-1]);if(B.h[i]>sar){up=true;sar=ep;ep=B.h[i];af=p.s}else if(B.l[i]<ep){ep=B.l[i];af=Math.min(af+p.i,p.m)}}
      o[i]=sar}return{plots:[{n:"SAR",t:"dots",d:o,ci:0}]}}},
{id:"st",name:"Supertrend",short:"ST",group:"over",params:[len(10,"ATR length"),{k:"m",l:"Factor",v:3,min:.1,max:20,step:.1}],colors:["#089981","#f23645"],
  calc:(B,p)=>{const a=rma(tr(B),p.n),m=hl2(B),U=nil(N(B.c)),D=nil(N(B.c));let fu=null,fl=null,dir=1;
    for(let i=0;i<B.c.length;i++){if(a[i]==null)continue;let u=m[i]+p.m*a[i],l=m[i]-p.m*a[i];
      if(fu!=null){u=u<fu||B.c[i-1]>fu?u:fu;l=l>fl||B.c[i-1]<fl?l:fl;dir=dir===1?(B.c[i]<fl?-1:1):(B.c[i]>fu?1:-1)}
      fu=u;fl=l;if(dir===1)U[i]=l;else D[i]=u}
    return{plots:[L("Up",U,0,{w:2}),L("Down",D,1,{w:2})]}}},
{id:"ichi",name:"Ichimoku Cloud",short:"Ichimoku",group:"over",params:[{k:"a",l:"Conversion",v:9,min:1,max:200,step:1},{k:"b",l:"Base",v:26,min:1,max:200,step:1},{k:"c",l:"Span B",v:52,min:1,max:400,step:1},{k:"d",l:"Displacement",v:26,min:1,max:200,step:1}],colors:["#2962ff","#b71c1c","#43a047","#f23645","#a5d6a7"],
  calc:(B,p)=>{const mid=n=>op(hh(B.h,n),ll(B.l,n),(a,b)=>(a+b)/2),cv=mid(p.a),bs=mid(p.b),sa=op(cv,bs,(a,b)=>(a+b)/2),sb=mid(p.c),sh=p.d-1;
    const fwd=a=>nil(sh).concat(a),lag=B.c.slice(sh).concat(nil(sh));
    return{plots:[L("Conversion",cv,0),L("Base",bs,1),L("Lagging",lag,4),L("Span A",fwd(sa),2),L("Span B",fwd(sb),3)],ext:sh}}},
{id:"vwap",name:"VWAP (resets each day; monthly on 1D and up)",short:"VWAP",group:"over",params:[],colors:["#2962ff"],
  calc:(B)=>{const o=nil(N(B.c)),daily=B.sec<86400;let pv=0,vv=0,k=null;
    for(let i=0;i<B.c.length;i++){const d=new Date(B.ot[i]),kk=daily?d.toISOString().slice(0,10):d.toISOString().slice(0,7);if(kk!==k){k=kk;pv=0;vv=0}
      const tp=(B.h[i]+B.l[i]+B.c[i])/3;pv+=tp*B.v[i];vv+=B.v[i];o[i]=vv?pv/vv:tp}return{plots:[L("VWAP",o)]}}},
/* ---- own panel ---- */
{id:"rsi",name:"Relative Strength Index (RSI)",short:"RSI",view:[10,90],group:"pane",params:[len(14),src,{k:"m",l:"Moving average length",v:14,min:1,max:500,step:1,h:1},{k:"ma",l:"Show moving average",v:true,b:1}],colors:["#7e57c2","#f7c600"],range:[0,100],hl:[70,50,30],band:[30,70],
  calc:(B,p)=>{const r=rsi(S(B,p),p.n);return{plots:[L("RSI",r),L("RSI MA",p.ma?sma(r,p.m):nil(N(r)),1,{w:1})]}}},
{id:"macd",name:"MACD",short:"MACD",group:"pane",params:[{k:"f",l:"Fast",v:12,min:1,max:200,step:1},{k:"s",l:"Slow",v:26,min:1,max:400,step:1},{k:"g",l:"Signal",v:9,min:1,max:200,step:1},src],colors:["#2962ff","#ff6d00"],hl:[0],
  calc:(B,p)=>{const a=S(B,p),m=sub(ema(a,p.f),ema(a,p.s)),sg=ema(m,p.g),h=sub(m,sg);return{plots:[H("Histogram",h,histCol(h)),L("MACD",m,0),L("Signal",sg,1)]}}},
{id:"stoch",name:"Stochastic",short:"Stoch",group:"pane",params:[len(14,"%K length"),{k:"k",l:"%K smoothing",v:1,min:1,max:50,step:1},{k:"d",l:"%D smoothing",v:3,min:1,max:50,step:1}],colors:["#2962ff","#ff6d00"],range:[0,100],hl:[80,20],band:[20,80],
  calc:(B,p)=>{const k=sma(stoch(B.c,B.h,B.l,p.n),p.k);return{plots:[L("%K",k,0),L("%D",sma(k,p.d),1)]}}},
{id:"srsi",name:"Stochastic RSI",short:"Stoch RSI",group:"pane",params:[{k:"r",l:"RSI length",v:14,min:1,max:200,step:1},len(14,"Stoch length"),{k:"k",l:"K",v:3,min:1,max:50,step:1},{k:"d",l:"D",v:3,min:1,max:50,step:1}],colors:["#2962ff","#ff6d00"],range:[0,100],hl:[80,20],band:[20,80],
  calc:(B,p)=>{const r=rsi(B.c,p.r),s0=first(r),rr=r.slice(s0),st=nil(s0).concat(stoch(rr,rr,rr,p.n)),k=sma(st,p.k);return{plots:[L("K",k,0),L("D",sma(k,p.d),1)]}}},
{id:"cci",name:"Commodity Channel Index (CCI)",short:"CCI",group:"pane",params:[len(20)],colors:["#2962ff"],hl:[100,0,-100],band:[-100,100],
  calc:(B,p)=>{const t=hlc3(B),m=sma(t,p.n);return{plots:[L("CCI",t.map((x,i)=>{if(m[i]==null)return null;let d=0;for(let j=0;j<p.n;j++)d+=Math.abs(t[i-j]-m[i]);d/=p.n;return d?(x-m[i])/(.015*d):0}))]}}},
{id:"wpr",name:"Williams %R",short:"%R",group:"pane",params:[len(14)],colors:["#7e57c2"],range:[-100,0],hl:[-20,-50,-80],band:[-80,-20],calc:(B,p)=>({plots:[L("%R",stoch(B.c,B.h,B.l,p.n).map(x=>x==null?null:x-100))]})},
{id:"atr",name:"Average True Range (ATR)",short:"ATR",group:"pane",params:[len(14)],colors:["#f23645"],calc:(B,p)=>({plots:[L("ATR",rma(tr(B),p.n))]})},
{id:"adx",name:"ADX / DMI",short:"DMI",group:"pane",params:[len(14)],colors:["#ff6d00","#2962ff","#f23645"],hl:[25],
  calc:(B,p)=>{const r=dmi(B,p.n);return{plots:[L("ADX",r.adx,0,{w:2}),L("+DI",r.p,1),L("−DI",r.m,2)]}}},
{id:"mfi",name:"Money Flow Index (MFI)",short:"MFI",group:"pane",params:[len(14)],colors:["#7e57c2"],range:[0,100],hl:[80,20],band:[20,80],
  calc:(B,p)=>{const t=hlc3(B),mf=t.map((x,i)=>x*B.v[i]),pos=t.map((x,i)=>i&&x>t[i-1]?mf[i]:0),neg=t.map((x,i)=>i&&x<t[i-1]?mf[i]:0),ps=sum(pos,p.n),ns=sum(neg,p.n);
    return{plots:[L("MFI",ps.map((x,i)=>x==null?null:ns[i]===0?100:100-100/(1+x/ns[i])))]}}},
{id:"obv",name:"On Balance Volume (OBV)",short:"OBV",group:"pane",params:[],colors:["#2962ff"],
  calc:B=>{let s=0;return{plots:[L("OBV",B.c.map((x,i)=>{if(i)s+=x>B.c[i-1]?B.v[i]:x<B.c[i-1]?-B.v[i]:0;return s}))]}}},
{id:"roc",name:"Rate of Change (ROC)",short:"ROC",group:"pane",params:[len(9),src],colors:["#2962ff"],hl:[0],calc:(B,p)=>{const a=S(B,p);return{plots:[L("ROC",a.map((x,i)=>i<p.n?null:100*(x/a[i-p.n]-1)))]}}},
{id:"mom",name:"Momentum",short:"Mom",group:"pane",params:[len(10),src],colors:["#2962ff"],hl:[0],calc:(B,p)=>({plots:[L("Mom",chg(S(B,p),p.n))]})},
{id:"ao",name:"Awesome Oscillator",short:"AO",group:"pane",params:[],colors:[],hl:[0],calc:B=>{const m=hl2(B),a=sub(sma(m,5),sma(m,34));return{plots:[H("AO",a,a.map((x,i)=>x==null?null:i&&a[i-1]!=null&&x<a[i-1]?"#f23645":"#089981"))]}}},
{id:"cmf",name:"Chaikin Money Flow (CMF)",short:"CMF",group:"pane",params:[len(20)],colors:["#43a047"],hl:[0],
  calc:(B,p)=>{const mfv=B.c.map((c,i)=>B.h[i]===B.l[i]?0:((c-B.l[i])-(B.h[i]-c))/(B.h[i]-B.l[i])*B.v[i]);return{plots:[L("CMF",div(sum(mfv,p.n),sum(B.v,p.n)))]}}},
{id:"ad",name:"Accumulation / Distribution",short:"A/D",group:"pane",params:[],colors:["#999999"],
  calc:B=>{let s=0;return{plots:[L("A/D",B.c.map((c,i)=>{s+=B.h[i]===B.l[i]?0:((c-B.l[i])-(B.h[i]-c))/(B.h[i]-B.l[i])*B.v[i];return s}))]}}},
{id:"cho",name:"Chaikin Oscillator",short:"ChOsc",group:"pane",params:[{k:"f",l:"Fast",v:3,min:1,max:100,step:1},{k:"s",l:"Slow",v:10,min:1,max:200,step:1}],colors:["#e91e63"],hl:[0],
  calc:(B,p)=>{let s=0;const ad=B.c.map((c,i)=>{s+=B.h[i]===B.l[i]?0:((c-B.l[i])-(B.h[i]-c))/(B.h[i]-B.l[i])*B.v[i];return s});return{plots:[L("Chaikin",sub(ema(ad,p.f),ema(ad,p.s)))]}}},
{id:"trix",name:"TRIX",short:"TRIX",group:"pane",params:[len(18)],colors:["#f23645"],hl:[0],
  calc:(B,p)=>{const e=ema(ema(ema(B.c.map(Math.log),p.n),p.n),p.n);return{plots:[L("TRIX",e.map((x,i)=>x==null||e[i-1]==null?null:1e4*(x-e[i-1])))]}}},
{id:"uo",name:"Ultimate Oscillator",short:"UO",group:"pane",params:[{k:"a",l:"Fast",v:7,min:1,max:100,step:1},{k:"b",l:"Middle",v:14,min:1,max:200,step:1},{k:"c",l:"Slow",v:28,min:1,max:400,step:1}],colors:["#f23645"],range:[0,100],hl:[70,30],band:[30,70],
  calc:(B,p)=>{const bp=B.c.map((c,i)=>c-Math.min(B.l[i],i?B.c[i-1]:B.l[i])),t=tr(B),av=n=>div(sum(bp,n),sum(t,n)),A=av(p.a),Bb=av(p.b),C=av(p.c);
    return{plots:[L("UO",A.map((x,i)=>x==null||Bb[i]==null||C[i]==null?null:100*(4*x+2*Bb[i]+C[i])/7))]}}},
{id:"aroon",name:"Aroon",short:"Aroon",group:"pane",params:[len(14)],colors:["#ff6d00","#2962ff"],range:[0,100],
  calc:(B,p)=>{const n=p.n,u=nil(N(B.c)),d=nil(N(B.c));for(let i=n;i<B.c.length;i++){let hi=i,lo=i;for(let j=i-n;j<=i;j++){if(B.h[j]>=B.h[hi])hi=j;if(B.l[j]<=B.l[lo])lo=j}u[i]=100*(n-(i-hi))/n;d[i]=100*(n-(i-lo))/n}
    return{plots:[L("Up",u,0),L("Down",d,1)]}}},
{id:"vortex",name:"Vortex Indicator",short:"VI",group:"pane",params:[len(14)],colors:["#2962ff","#e91e63"],
  calc:(B,p)=>{const vp=B.h.map((h,i)=>i?Math.abs(h-B.l[i-1]):null),vm=B.l.map((l,i)=>i?Math.abs(l-B.h[i-1]):null),t=sum(tr(B),p.n);
    return{plots:[L("VI+",div(sum(vp,p.n),t),0),L("VI−",div(sum(vm,p.n),t),1)]}}},
{id:"efi",name:"Elder Force Index",short:"EFI",group:"pane",params:[len(13)],colors:["#f23645"],hl:[0],calc:(B,p)=>({plots:[L("EFI",ema(mul(chg(B.c),B.v),p.n))]})},
{id:"eom",name:"Ease of Movement",short:"EOM",group:"pane",params:[len(14),{k:"d",l:"Divisor",v:10000,min:1,max:1e9,step:1}],colors:["#43a047"],hl:[0],
  calc:(B,p)=>{const m=hl2(B),e=m.map((x,i)=>i&&B.v[i]?p.d*(x-m[i-1])*(B.h[i]-B.l[i])/B.v[i]:null);return{plots:[L("EOM",sma(e,p.n))]}}},
{id:"bbp",name:"Bull Bear Power",short:"BBP",group:"pane",params:[len(13)],colors:[],hl:[0],
  calc:(B,p)=>{const e=ema(B.c,p.n),x=B.h.map((h,i)=>e[i]==null?null:h+B.l[i]-2*e[i]);return{plots:[H("BBP",x,histCol(x))]}}},
{id:"chop",name:"Choppiness Index",short:"CHOP",group:"pane",params:[len(14)],colors:["#2962ff"],range:[0,100],hl:[61.8,38.2],band:[38.2,61.8],
  calc:(B,p)=>{const s=sum(tr(B),p.n),H2=hh(B.h,p.n),L2=ll(B.l,p.n);return{plots:[L("CHOP",s.map((x,i)=>x==null||H2[i]===L2[i]?null:100*Math.log10(x/(H2[i]-L2[i]))/Math.log10(p.n)))]}}},
{id:"hv",name:"Historical Volatility",short:"HV",group:"pane",params:[len(10)],colors:["#2962ff"],
  calc:(B,p)=>{const r=B.c.map((x,i)=>i?Math.log(x/B.c[i-1]):null),per=B.sec>=86400?(B.sec>=604800?52:365):365*86400/B.sec;return{plots:[L("HV",mul(stdev(r,p.n),100*Math.sqrt(per)))]}}},
{id:"bbpct",name:"Bollinger Bands %B",short:"%B",group:"pane",params:[len(20),{k:"m",l:"StdDev",v:2,min:.1,max:10,step:.1}],colors:["#26a69a"],hl:[1,.5,0],
  calc:(B,p)=>{const m=sma(B.c,p.n),d=stdev(B.c,p.n);return{plots:[L("%B",B.c.map((x,i)=>m[i]==null||!d[i]?null:(x-(m[i]-p.m*d[i]))/(2*p.m*d[i])))]}}},
{id:"bbw",name:"Bollinger BandWidth",short:"BBW",group:"pane",params:[len(20),{k:"m",l:"StdDev",v:2,min:.1,max:10,step:.1}],colors:["#2962ff"],
  calc:(B,p)=>{const m=sma(B.c,p.n),d=stdev(B.c,p.n);return{plots:[L("BBW",m.map((x,i)=>x==null?null:2*p.m*d[i]/x))]}}},
{id:"cop",name:"Coppock Curve",short:"Coppock",group:"pane",params:[{k:"w",l:"WMA length",v:10,min:1,max:100,step:1},{k:"l",l:"Long ROC",v:14,min:1,max:100,step:1},{k:"s",l:"Short ROC",v:11,min:1,max:100,step:1}],colors:["#2962ff"],hl:[0],
  calc:(B,p)=>{const roc=n=>B.c.map((x,i)=>i<n?null:100*(x/B.c[i-n]-1));return{plots:[L("Coppock",wma(add(roc(p.l),roc(p.s)),p.w))]}}},
{id:"kst",name:"Know Sure Thing (KST)",short:"KST",group:"pane",params:[{k:"g",l:"Signal",v:9,min:1,max:50,step:1}],colors:["#089981","#f23645"],hl:[0],
  calc:(B,p)=>{const roc=n=>B.c.map((x,i)=>i<n?null:100*(x/B.c[i-n]-1)),k=add(add(add(sma(roc(10),10),mul(sma(roc(15),10),2)),mul(sma(roc(20),10),3)),mul(sma(roc(30),15),4));
    return{plots:[L("KST",k,0),L("Signal",sma(k,p.g),1)]}}},
{id:"dpo",name:"Detrended Price Oscillator",short:"DPO",group:"pane",params:[len(21)],colors:["#43a047"],hl:[0],
  calc:(B,p)=>{const m=sma(B.c,p.n),b=Math.floor(p.n/2)+1;return{plots:[L("DPO",B.c.map((x,i)=>i<b||m[i-b]==null?null:x-m[i-b]))]}}},
{id:"cmo",name:"Chande Momentum Oscillator",short:"CMO",group:"pane",params:[len(9)],colors:["#2962ff"],hl:[50,0,-50],band:[-50,50],
  calc:(B,p)=>{const u=B.c.map((x,i)=>i?Math.max(x-B.c[i-1],0):0),d=B.c.map((x,i)=>i?Math.max(B.c[i-1]-x,0):0),su=sum(u,p.n),sd=sum(d,p.n);return{plots:[L("CMO",su.map((x,i)=>x==null||x+sd[i]===0?null:100*(x-sd[i])/(x+sd[i])))]}}},
{id:"fish",name:"Fisher Transform",short:"Fisher",group:"pane",params:[len(9)],colors:["#2962ff","#ff6d00"],hl:[1.5,0,-1.5],
  calc:(B,p)=>{const m=hl2(B),H2=hh(m,p.n),L2=ll(m,p.n),f=nil(N(m));let v=0,fp=0;for(let i=0;i<m.length;i++){if(H2[i]==null)continue;const r=H2[i]===L2[i]?0:(m[i]-L2[i])/(H2[i]-L2[i])-.5;
      v=Math.max(-.999,Math.min(.999,.66*r+.67*v));fp=.5*Math.log((1+v)/(1-v))+.5*fp;f[i]=fp}
    return{plots:[L("Fisher",f,0),L("Trigger",f.map((x,i)=>i?f[i-1]:null),1)]}}},
{id:"mass",name:"Mass Index",short:"Mass",group:"pane",params:[len(10)],colors:["#2962ff"],hl:[27,26.5],
  calc:(B,p)=>{const r=B.h.map((h,i)=>h-B.l[i]),e1=ema(r,9),e2=ema(e1,9);return{plots:[L("Mass",sum(div(e1,e2),p.n))]}}},
{id:"vo",name:"Volume Oscillator",short:"VolOsc",group:"pane",params:[{k:"f",l:"Short",v:5,min:1,max:100,step:1},{k:"s",l:"Long",v:10,min:1,max:200,step:1}],colors:["#2962ff"],hl:[0],
  calc:(B,p)=>{const a=ema(B.v,p.f),b=ema(B.v,p.s);return{plots:[L("VolOsc",op(a,b,(x,y)=>y?100*(x-y)/y:null))]}}},
{id:"pvt",name:"Price Volume Trend",short:"PVT",group:"pane",params:[],colors:["#2962ff"],calc:B=>{let s=0;return{plots:[L("PVT",B.c.map((x,i)=>{if(i)s+=(x/B.c[i-1]-1)*B.v[i];return s}))]}}},
{id:"rvi",name:"Relative Vigor Index",short:"RVGI",group:"pane",params:[len(10)],colors:["#089981","#f23645"],hl:[0],
  calc:(B,p)=>{const sw=a=>a.map((x,i)=>i<3?null:(x+2*a[i-1]+2*a[i-2]+a[i-3])/6),num=sw(B.c.map((c,i)=>c-B.o[i])),den=sw(B.h.map((h,i)=>h-B.l[i])),r=div(sum(num,p.n),sum(den,p.n));
    return{plots:[L("RVGI",r,0),L("Signal",sw(r),1)]}}},
{id:"crsi",name:"Connors RSI",short:"CRSI",group:"pane",params:[{k:"r",l:"RSI length",v:3,min:1,max:50,step:1},{k:"s",l:"Streak length",v:2,min:1,max:50,step:1},{k:"p",l:"Rank length",v:100,min:2,max:500,step:1}],colors:["#2962ff"],range:[0,100],hl:[90,10],band:[10,90],
  calc:(B,p)=>{let st=0;const streak=B.c.map((x,i)=>{if(!i)return 0;st=x>B.c[i-1]?(st>0?st+1:1):x<B.c[i-1]?(st<0?st-1:-1):0;return st});
    const r1=rsi(B.c,p.r),r2=rsi(streak,p.s),roc=B.c.map((x,i)=>i?x/B.c[i-1]-1:null),rank=roc.map((x,i)=>{if(i<p.p)return null;let c=0;for(let j=i-p.p;j<i;j++)if(roc[j]<x)c++;return 100*c/p.p});
    return{plots:[L("CRSI",r1.map((x,i)=>x==null||r2[i]==null||rank[i]==null?null:(x+r2[i]+rank[i])/3))]}}},
{id:"netvol",name:"Net Volume",short:"NetVol",group:"pane",params:[],colors:[],hl:[0],calc:B=>{const x=B.v.map((v,i)=>i?(B.c[i]>B.c[i-1]?v:B.c[i]<B.c[i-1]?-v:0):0);return{plots:[H("Net",x,x.map(v=>v>=0?"#26a69a":"#ef5350"))]}}},
{id:"smi",name:"SMI Ergodic Oscillator",short:"SMIO",group:"pane",params:[{k:"l",l:"Long",v:20,min:1,max:100,step:1},{k:"s",l:"Short",v:5,min:1,max:100,step:1},{k:"g",l:"Signal",v:5,min:1,max:100,step:1}],colors:[],hl:[0],
  calc:(B,p)=>{const d=chg(B.c),t=div(ema(ema(d,p.l),p.s),ema(ema(d.map(x=>x==null?null:Math.abs(x)),p.l),p.s)),o=sub(t,ema(t,p.g));return{plots:[H("SMIO",o,histCol(o))]}}},
{id:"tsi",name:"True Strength Index",short:"TSI",group:"pane",params:[{k:"l",l:"Long",v:25,min:1,max:100,step:1},{k:"s",l:"Short",v:13,min:1,max:100,step:1},{k:"g",l:"Signal",v:13,min:1,max:100,step:1}],colors:["#2962ff","#f23645"],hl:[0],
  calc:(B,p)=>{const d=chg(B.c),t=mul(div(ema(ema(d,p.l),p.s),ema(ema(d.map(x=>x==null?null:Math.abs(x)),p.l),p.s)),100);return{plots:[L("TSI",t,0),L("Signal",ema(t,p.g),1)]}}},
{id:"ppo",name:"Percentage Price Oscillator",short:"PPO",group:"pane",params:[{k:"f",l:"Fast",v:12,min:1,max:200,step:1},{k:"s",l:"Slow",v:26,min:1,max:400,step:1},{k:"g",l:"Signal",v:9,min:1,max:200,step:1}],colors:["#2962ff","#ff6d00"],hl:[0],
  calc:(B,p)=>{const s=ema(B.c,p.s),m=mul(div(sub(ema(B.c,p.f),s),s),100),sg=ema(m,p.g),h=sub(m,sg);return{plots:[H("Histogram",h,histCol(h)),L("PPO",m,0),L("Signal",sg,1)]}}},
{id:"bop",name:"Balance of Power",short:"BOP",group:"pane",params:[len(14,"Smoothing")],colors:["#f23645"],hl:[0],calc:(B,p)=>({plots:[L("BOP",sma(B.c.map((c,i)=>B.h[i]===B.l[i]?0:(c-B.o[i])/(B.h[i]-B.l[i])),p.n))]})},
{id:"stdv",name:"Standard Deviation",short:"StdDev",group:"pane",params:[len(20)],colors:["#2962ff"],calc:(B,p)=>({plots:[L("StdDev",stdev(B.c,p.n))]})},
{id:"zscore",name:"Z-Score",short:"Z",group:"pane",params:[len(20)],colors:["#7e57c2"],hl:[2,0,-2],calc:(B,p)=>{const m=sma(B.c,p.n),d=stdev(B.c,p.n);return{plots:[L("Z",B.c.map((x,i)=>m[i]==null||!d[i]?null:(x-m[i])/d[i]))]}}},
{id:"mayer",name:"Mayer Multiple (price ÷ 200 SMA)",short:"Mayer",group:"pane",params:[len(200)],colors:["#ff9800"],hl:[2.4,1],calc:(B,p)=>({plots:[L("Mayer",div(B.c,sma(B.c,p.n)))]})},
];
window.IND=IND;window.INDF={sma,ema,rma,wma,stdev,hh,ll,sum,rsi,tr};
})();
