/* Desk tab: which trading ideas beat luck. Verdicts come from scripts/desk (GitHub branch "desk"); the random-market
   test, the backtest check and the size check run here in the browser. Nothing on this tab can place an order. */
(()=>{
const URL_="https://raw.githubusercontent.com/UnboxingBitcoin/crypto-gann/desk/desk.json";
const $d=id=>document.getElementById(id),p0=v=>(v*100).toFixed(0)+"%";
const money=v=>"$"+Math.round(v).toLocaleString("en-US");
const V={luck:["Rejected","t","It did not beat what luck alone would give."],faded:["Faded","s","It beat luck in the build years, then lost its edge in the sealed years."],paper:["On paper","p","It passed both tests. Now it is followed on paper, with no money."]};
let D=null,loaded=0;

/* ---------- maths, same as scripts/desk/judge.py ---------- */
function inv(p){// inverse normal (Acklam)
  const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],
    c=[-.007784894002430293,-.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],e=[.007784695709041462,.3224671290700398,2.445134137142996,3.754408661907416];
  if(p<.02425||p>.97575){const s=p<.5?1:-1,q=Math.sqrt(-2*Math.log(p<.5?p:1-p));return s*(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((e[0]*q+e[1])*q+e[2])*q+e[3])*q+1)}
  const q=p-.5,r=q*q;return(((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1)}
function cdf(x){const t=1/(1+.2316419*Math.abs(x)),y=.3989422804014327*Math.exp(-x*x/2)*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>0?1-y:y}
function luckBar(n,days){if(n<2)return 0;const g=.5772156649;return((1-g)*inv(1-1/n)+g*inv(1-1/(n*Math.E)))/Math.sqrt(days)}
function conf(s,days,bar){return cdf((s-bar)*Math.sqrt(days-1)/Math.sqrt(1+s*s/2))}
const LIM={risk:.005,cap:.1};// same as gate.py
function maxSize(acc,entry,stop){return acc>0&&stop>0&&stop<entry?Math.min(acc*LIM.risk/(entry-stop),acc*LIM.cap/entry):0}

/* ---------- charts ---------- */
function path(ys,x,y){return ys.map((v,i)=>(i?"L":"M")+x(i).toFixed(1)+" "+y(v).toFixed(1)).join("")}

/* ---------- 1. verdicts ---------- */
async function load(){
  try{const r=await fetch(URL_+"?t="+Math.floor(Date.now()/6e5));if(!r.ok)throw 0;D=await r.json();loaded=Date.now()}catch(e){if(!D){$d("dk-top").innerHTML='<div class="empty">The referee\'s results didn\'t load. Tap refresh to try again.</div>';$d("dk-ideas").innerHTML=""}return}
  const pass=D.ideas.filter(i=>i.verdict==="paper").length,n=D.ideas.length;
  $d("dk-asof").textContent="checked "+dshort(D.asof);
  $d("dk-top").innerHTML=`<div class="row"><span class="big">${pass} of ${n}</span><b class="grow">${pass?"passed both tests and "+(pass>1?"are":"is")+" now followed on paper":"ideas passed. Nothing to trade."}</b></div>
   <div class="dk-p">Each idea is tested on Bitcoin from 2015 to mid-2023. It must be ${p0(D.need)} sure to beat the best result that luck alone gives after ${D.tries} tries. Just holding BTC scores zero, so only good timing counts.</div>`;
  $d("dk-ideas").innerHTML=D.ideas.slice().sort((a,b)=>b.conf-a.conf).map(i=>`<button class="stock" data-i="${esc(i.id)}"><div class="grow"><div class="sy">${esc(i.name)}</div><span class="tag ${V[i.verdict][1]}">${V[i.verdict][0]}</span> <span class="sub">${esc(i.group)}</span>
    <div class="dk-m" aria-hidden="true"><i style="width:${Math.max(1,i.conf*100)}%"></i><u style="left:${D.need*100}%"></u></div></div><div class="px">${p0(i.conf)}<br><span class="sub">sure</span></div></button>`).join("");
  $d("dk-ideas").querySelectorAll(".stock").forEach(b=>b.onclick=()=>open_(b.dataset.i));
  const s=D.selfcheck;
  $d("dk-self").innerHTML=s?`The referee was tested on ${s.empty.markets} scrambled Bitcoin histories with nothing to find: it approved something in ${s.empty.approved}. With a pattern worth ${(s.strong.edge*100).toFixed(1)}% a day planted, it approved the right idea in ${s.strong.rightOne}; at ${(s.weak.edge*100).toFixed(1)}% a day, only in ${s.weak.rightOne}. So a rejection means "not proven", not "proven useless".`:""}
function open_(id){
  const i=D.ideas.find(x=>x.id===id);if(!i)return;const v=V[i.verdict],W=320,H=150,c=i.curve;
  const all=c.flatMap(r=>[r[1],r[2]]).map(Math.log),lo=Math.min(...all),hi=Math.max(...all),x=k=>k/(c.length-1)*W,y=q=>H-4-(Math.log(q)-lo)/(hi-lo)*(H-8);
  const row=(k,a,b)=>`<div class="ar"><span class="k">${k}</span><span class="v dk-c">${a}</span><span class="v dk-c">${b}</span></div>`;
  $("#sheet").innerHTML=`<div class="grip"></div><div class="row between"><div class="grow"><h1 style="font-size:20px">${esc(i.name)}</h1><div class="sub">${esc(i.group)} · added ${dfmt(i.added)}</div></div><button class="icon-btn" id="sh-x" aria-label="Close">✕</button></div>
  <div class="dk-p" style="margin-top:12px"><span class="tag ${v[1]}">${v[0]}</span> ${v[2]}</div>
  <div class="dk-p">${esc(i.does)}</div>
  <div class="section" style="margin:14px 0 0;box-shadow:var(--shadow-sm)"><h2>The test</h2>
   <div class="ar"><span class="k">Timing score, build years</span><span class="v">${i.build.toFixed(2)}</span></div>
   <div class="ar"><span class="k">Luck bar at ${i.tries} tries</span><span class="v">${i.bar.toFixed(2)}</span></div>
   <div class="ar"><span class="k"><b>Sure it beats luck</b></span><span class="v"><b>${p0(i.conf)}</b> · needs ${p0(D.need)}</span></div>
   <div class="ar"><span class="k">Sealed years, from ${dfmt(D.sealedFrom)}</span><span class="v">${i.sealed==null?"still sealed":i.sealed.toFixed(2)}</span></div>
   ${i.paper?`<div class="ar"><span class="k">Paper, day ${i.paper.days} of ${i.paper.need}<br><span class="sub">now ${i.paper.now?"holding BTC":"in cash"}</span></span><span class="v">${(i.paper.ret*100).toFixed(1)}%<br>BTC ${(i.paper.hold*100).toFixed(1)}%</span></div>`:""}
   <div class="sub" style="margin-top:6px">The score is the yearly Sharpe ratio of the timing alone, after ${(D.cost*100).toFixed(1)}% per switch.</div></div>
  <div class="section" style="margin:14px 0 0;box-shadow:var(--shadow-sm)"><h2>2015 to mid-2023</h2>
   <svg class="dk-g" viewBox="0 0 ${W} ${H}" role="img" aria-label="Growth of the rule against holding Bitcoin, log scale"><path class="b" d="${path(c.map(r=>r[2]),x,y)}"/><path class="a" d="${path(c.map(r=>r[1]),x,y)}"/></svg>
   <div class="dk-k"><span><i class="a"></i>This idea</span><span><i class="b"></i>Holding BTC</span><span class="sub">log scale</span></div>
   ${row("","Idea","Hold")}${row("$1 became","$"+fmt(i.x),"$"+fmt(i.hold))}${row("Worst fall",p0(i.dd),p0(i.holdDd))}${row("Time in BTC",p0(i.inPct),"100%")}${row("Round trips",i.trades,"–")}</div>
  <div class="section" style="margin:14px 0 0;box-shadow:var(--shadow-sm)"><h2>Why would it work?</h2><div class="dk-p"><b>Who loses:</b> ${esc(i.loser)}</div><div class="dk-p">${esc(i.why)}</div></div>`;
  $("#sheet-bg").classList.add("on");$("#sheet").scrollTop=0;$("#sh-x").onclick=closeSheet}

/* ---------- 2. random market: pick the best of N rules on noise ---------- */
const DAYS=2520,CUT=1764;let seed=2,tries=2000;
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function rules(){const o=[];for(let n=1;n<=200;n++)for(const s of[1,-1])o.push([0,n,s]);
  for(let f=2;f<42;f+=2)for(let w=45;w<245;w+=5)for(const s of[1,-1])o.push([f,w,s]);return o}
function market(){
  const u=rng(seed*7919),r=new Float64Array(DAYS),c=new Float64Array(DAYS),S=new Float64Array(DAYS+1);let p=100;
  for(let i=0;i<DAYS;i++){r[i]=.012*Math.sqrt(-2*Math.log(1-u()))*Math.cos(6.283185307*u());p*=1+r[i];c[i]=p;S[i+1]=S[i]+p}
  let R=rules();if(tries<R.length){for(let i=0;i<tries;i++){const j=i+Math.floor(u()*(R.length-i));[R[i],R[j]]=[R[j],R[i]]}R=R.slice(0,tries)}
  const run=([f,w,s])=>{const x=new Float64Array(DAYS);let prev=0;for(let i=1;i<DAYS;i++){const k=i-1;let q=0;
      if(f){if(k>=w-1)q=s*Math.sign((S[i]-S[i-f])/f-(S[i]-S[i-w])/w)}else if(k>=w)q=s*Math.sign(c[k]-c[k-w]);
      x[i]=q*r[i]-Math.abs(q-prev)*2e-4;prev=q}return x};
  const sh=(x,a,b)=>{let m=0,v=0;for(let i=a;i<b;i++)m+=x[i];m/=b-a;for(let i=a;i<b;i++)v+=(x[i]-m)**2;return v?m/Math.sqrt(v/(b-a)):0};
  let best=null,bs=-9;const some=[],every=Math.max(1,Math.floor(R.length/24));
  R.forEach((q,i)=>{const x=run(q),s=sh(x,0,CUT);if(i%every===0&&some.length<24)some.push(x);if(s>bs){bs=s;best=x}});
  const eq=x=>{const o=[1e4];let e=1e4;for(let i=0;i<DAYS;i++){e*=1+x[i];if((i+1)%14===0||i+1===DAYS||i+1===CUT)o.push(e)}return o};
  const curve=eq(best),at=1+Math.ceil(CUT/14)-1,y0=Math.sqrt(252);
  return{n:R.length,curve,some:some.map(eq),cut:at,build:curve[at],end:curve[curve.length-1],bs,test:sh(best,CUT,DAYS)*y0,conf:conf(bs,CUT,luckBar(R.length,CUT))}}
function drawMarket(){
  const m=market(),W=320,H=160,n=m.curve.length,all=[m.curve,...m.some].flat(),lo=Math.min(...all),hi=Math.max(...all),x=i=>i/(n-1)*W,y=v=>H-4-(v-lo)/(hi-lo)*(H-12);
  $d("dk-n").innerHTML=[20,200,2000].map(k=>`<button class="chip ${k===tries?"on":""}" data-n="${k}">${k.toLocaleString("en-US")} rules</button>`).join("");
  $d("dk-n").querySelectorAll(".chip").forEach(b=>b.onclick=()=>{tries=+b.dataset.n;drawMarket()});
  $d("dk-rand").innerHTML=`<svg class="dk-g" viewBox="0 0 ${W} ${H}" role="img" aria-label="Best of ${m.n} rules on random prices"><rect x="${x(m.cut)}" y="0" width="${W-x(m.cut)}" height="${H}"/>${m.some.map(s=>`<path class="o" d="${path(s,x,y)}"/>`).join("")}<path class="a" d="${path(m.curve,x,y)}"/></svg>
   <div class="dk-k"><span><i class="a"></i>Best rule</span><span><i class="b"></i>Others</span><span><i class="s"></i>Years it never saw</span></div>
   <div class="ar"><span class="k">$10,000 after the 7 years used to pick it</span><span class="v">${money(m.build)}</span></div>
   <div class="ar"><span class="k">After 3 more years it never saw</span><span class="v">${money(m.end)}</span></div>
   <div class="ar"><span class="k"><b>Sure it beats luck</b></span><span class="v"><b>${p0(m.conf)}</b> · ${m.conf>.95?"fooled this time":"rejected"}</span></div>`}

/* ---------- 3. check your own backtest ---------- */
const val=id=>{const v=parseFloat(String($d(id).value).replace(/[, ]/g,""));return isFinite(v)?v:null};
function own(){
  const s=val("dk-s"),y=val("dk-y"),n=val("dk-t"),o=$d("dk-own");
  if(s==null||!(y>=.25)||!(n>=1)){o.innerHTML='<div class="empty">Fill in all three. Years can be 0.25 or more.</div>';return}
  const days=y*365,k=Math.sqrt(365),b=luckBar(Math.floor(n),days),c=conf(s/k,days,b),need=(b+1.6449/Math.sqrt(days-1))*k;
  o.innerHTML=`<div class="ar"><span class="k"><b>Sure it beats luck</b></span><span class="v"><b>${p0(c)}</b> · ${c>.95?"passes":"rejected"}</span></div><div class="ar"><span class="k">Sharpe you would need</span><span class="v">about ${need.toFixed(2)}</span></div>`}

/* ---------- 4. size check ---------- */
function size(){
  const a=val("dk-a"),e=val("dk-e"),s=val("dk-x"),o=$d("dk-size");
  if(!(a>0)||!(e>0)||!(s>0)){o.innerHTML='<div class="empty">Fill in all three.</div>';return}
  if(s>=e){o.innerHTML='<div class="empty">Blocked: the stop must sit below the entry.</div>';return}
  const q=maxSize(a,e,s),cap=a*LIM.cap/e<=a*LIM.risk/(e-s);
  o.innerHTML=`<div class="ar"><span class="k"><b>Most you may buy</b></span><span class="v"><b>${(Math.floor(q*1e6)/1e6).toFixed(6)} BTC</b><br>${money(q*e)}</span></div><div class="ar"><span class="k">Lost if the stop is hit</span><span class="v">${money(q*(e-s))} · ${(q*(e-s)/a*100).toFixed(2)}%</span></div><div class="sub" style="margin-top:6px">Limited by ${cap?"the 10% cap on one position":"the 0.5% risk per trade"}. Fees and price gaps can make the loss bigger.</div>`}
function fillPrice(){// live BTC with the primary cube below it as the stop
  const e=$d("dk-e"),p=st.px.BTC&&st.px.BTC.p;if(e.value||$d("dk-x").value||!p)return;
  e.value=Math.round(p);$d("dk-x").value=Math.floor(Math.cbrt(p)+1e-9)**3;
  if(+$d("dk-x").value>=+e.value)$d("dk-x").value="";size()}

let first=true,wait=0;
function show(){fillPrice();clearInterval(wait);let k=0;wait=setInterval(()=>{fillPrice();if($d("dk-e").value||++k>20)clearInterval(wait)},500);if(Date.now()-loaded>6e5)load();if(first){first=false;drawMarket();own();size()}}
["dk-s","dk-y","dk-t"].forEach(i=>$d(i).addEventListener("input",own));["dk-a","dk-e","dk-x"].forEach(i=>$d(i).addEventListener("input",size));
$d("dk-new").onclick=()=>{seed=1+Math.floor(Math.random()*1e6);drawMarket()};
const nb=document.querySelector('nav button[data-v="desk"]');nb.addEventListener("click",show);
$("#refresh").addEventListener("click",()=>{if(document.body.dataset.v==="desk")load()});
window.deskTest={luckBar,conf,maxSize};
if(location.hash==="#desk")nb.click();
})();
