/* Options tab (Dec 26; owner: "Yeah, build the option tab"). Reads options.json from the "options" branch, written every hour by
   .github/workflows/options.yml (scripts/options.py) from Deribit's free public API. Six charts plus the key numbers:
   open interest by strike, max pain by expiry, expiry calendar, put/call history, volatility (term structure, skew, DVOL vs realised)
   and estimated dealer gamma. Research only, not advice. */
(function(){
const SRC="https://raw.githubusercontent.com/UnboxingBitcoin/crypto-gann/options/options.json";
const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const UP="#089981",DN="#f23645";
const OP={d:null,t:0,sel:null,W:600};
const k$=v=>v==null?"–":v>=1e9?"$"+(v/1e9).toFixed(2)+"B":v>=1e6?"$"+Math.round(v/1e6)+"M":"$"+Math.round(v/1e3)+"K";
const px=v=>v==null?"–":"$"+Math.round(v).toLocaleString("en-US");
const kk=v=>v>=1000?(v/1000).toFixed(v%1000?1:0)+"K":String(v);
const dlab=e=>{const d=new Date(e+"T08:00:00Z");return d.toLocaleDateString("en-GB",{day:"numeric",month:"short"})};
const left=e=>{const ms=new Date(e+"T08:00:00Z")-Date.now();if(ms<=0)return"now";const h=ms/36e5;return h<24?Math.floor(h)+"h "+Math.round((h%1)*60)+"m":Math.floor(h/24)+"d "+Math.round(h%24)+"h"};
const TY={daily:"Daily",weekly:"Weekly",monthly:"Monthly",quarterly:"Quarterly"};
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim()||"#888";

/* a small SVG frame: x and y scales with axis labels */
function frame(W,H,pad){return{W,H,l:pad[0],t:pad[1],r:pad[2],b:pad[3],iw:W-pad[0]-pad[2],ih:H-pad[1]-pad[3]}}
function svg(f,inner){return`<svg class="op-svg" viewBox="0 0 ${f.W} ${f.H}" preserveAspectRatio="none" role="img">${inner}</svg>`}
const T=(x,y,s,a="middle",cls="op-ax")=>`<text x="${x}" y="${y}" text-anchor="${a}" class="${cls}">${esc(s)}</text>`;
function yTicks(lo,hi,n=4){const st=(hi-lo)/n,p=10**Math.floor(Math.log10(st||1)),m=[1,2,2.5,5,10].find(m=>m*p>=st)*p,a=Math.ceil(lo/m)*m,o=[];for(let v=a;v<=hi+1e-9;v+=m)o.push(+v.toFixed(6));return o}

/* 1. open interest by strike for one expiry: calls up, puts down, spot and max pain lines */
function chStrikes(){const d=OP.d,e=OP.sel,rows=(d.strikes[e]||[]);if(!rows.length)return`<div class="empty">No open interest near the price for this expiry.</div>`;
  const ex=d.exp.find(x=>x.e===e)||{},f=frame(OP.W,240,[44,12,8,28]),ks=rows.map(r=>r[0]),k0=Math.min(...ks),k1=Math.max(...ks),mx=Math.max(1,...rows.map(r=>Math.max(r[1],r[2])));
  const X=k=>f.l+(k-k0)/(k1-k0||1)*f.iw,mid=f.t+f.ih/2,Y=v=>v/mx*(f.ih/2),bw=Math.max(2,f.iw/rows.length*0.8);
  let g=`<line x1="${f.l}" x2="${f.W-f.r}" y1="${mid}" y2="${mid}" class="op-grid"/>`;
  for(const[k,c,p]of rows){const x=X(k)-bw/2;g+=`<rect x="${x}" y="${mid-Y(c)}" width="${bw}" height="${Y(c)}" fill="${UP}"/><rect x="${x}" y="${mid}" width="${bw}" height="${Y(p)}" fill="${DN}"/>`}
  const vl=(v,c,lab,dy)=>v>=k0&&v<=k1?`<line x1="${X(v)}" x2="${X(v)}" y1="${f.t}" y2="${f.t+f.ih}" stroke="${c}" stroke-dasharray="4 3" stroke-width="1.2"/>${T(X(v),f.t+dy,lab,X(v)>f.W-90?"end":"start","op-lab")}`:"";
  g+=vl(d.sum.spot,css("--ink"),"  Spot "+kk(Math.round(d.sum.spot/100)*100)+" ",10)+(ex.mp?vl(ex.mp,css("--warn"),"  Max pain "+kk(ex.mp)+" ",24):"");
  const step=Math.max(1,Math.ceil(rows.length/8));rows.forEach((r,i)=>{if(i%step===0)g+=T(X(r[0]),f.H-8,kk(r[0]))});
  g+=T(f.l-6,f.t+10,mx.toFixed(0)+" BTC","end")+T(f.l-6,mid+4,"0","end")+T(f.l-6,f.t+f.ih,mx.toFixed(0),"end");
  return svg(f,g)+`<div class="op-key"><i style="background:${UP}"></i>Calls <i style="background:${DN}"></i>Puts · open interest in BTC</div>`}

/* 2. max pain by expiry against spot: dot size grows with open interest */
function chPain(){const d=OP.d,E=d.exp.filter(x=>x.mp&&x.usd>=2e7);if(!E.length)return"";const f=frame(OP.W,220,[50,14,10,40]);
  const vs=E.map(x=>x.mp).concat(d.sum.spot),lo=Math.min(...vs)*0.97,hi=Math.max(...vs)*1.03,Y=v=>f.t+(hi-v)/(hi-lo)*f.ih,X=i=>f.l+(E.length===1?f.iw/2:i/(E.length-1)*f.iw),mu=Math.max(...E.map(x=>x.usd));
  let g="";for(const v of yTicks(lo,hi))g+=`<line x1="${f.l}" x2="${f.W-f.r}" y1="${Y(v)}" y2="${Y(v)}" class="op-grid"/>`+T(f.l-6,Y(v)+4,kk(v),"end");
  g+=`<line x1="${f.l}" x2="${f.W-f.r}" y1="${Y(d.sum.spot)}" y2="${Y(d.sum.spot)}" stroke="${css("--ink")}" stroke-dasharray="4 3"/>`+T(f.W-f.r,Y(d.sum.spot)-5,"Spot "+kk(Math.round(d.sum.spot/100)*100),"end","op-lab");
  E.forEach((x,i)=>{const r=3+9*Math.sqrt(x.usd/mu);g+=`<circle cx="${X(i)}" cy="${Y(x.mp)}" r="${r}" fill="${css("--warn")}" fill-opacity=".75"/>`;if(x.usd>=1e9)g+=T(X(i),Y(x.mp)-r-4,kk(x.mp),"middle","op-lab");
    if(i%Math.max(1,Math.ceil(E.length/7))===0||i===E.length-1)g+=T(X(i),f.H-22,dlab(x.e))});
  return svg(f,g)+`<div class="op-key">Dot size grows with open interest. Max pain is where option holders as a group lose most at expiry: a map of old positions, not a forecast.</div>`}

/* 3. volatility: ATM IV by expiry (line) and 25-delta skew (bars) */
function chVol(){const d=OP.d,E=d.exp.filter(x=>x.iv!=null&&x.usd>=2e7);if(!E.length)return"";const f=frame(OP.W,200,[44,14,44,40]);
  const iv=E.map(x=>x.iv),lo=Math.floor(Math.min(...iv)-3),hi=Math.ceil(Math.max(...iv)+3),sk=E.map(x=>x.skew||0),sm=Math.max(4,...sk.map(Math.abs));
  const X=i=>f.l+(E.length===1?f.iw/2:i/(E.length-1)*f.iw),Y=v=>f.t+(hi-v)/(hi-lo)*f.ih,Ys=v=>f.t+f.ih/2-v/sm*(f.ih/2)*0.9,bw=Math.max(4,f.iw/E.length*0.45);
  let g="";for(const v of yTicks(lo,hi))g+=`<line x1="${f.l}" x2="${f.W-f.r}" y1="${Y(v)}" y2="${Y(v)}" class="op-grid"/>`+T(f.l-6,Y(v)+4,v+"%","end");
  E.forEach((x,i)=>{const s=x.skew||0,y0=Ys(0),y1=Ys(s);g+=`<rect x="${X(i)-bw/2}" y="${Math.min(y0,y1)}" width="${bw}" height="${Math.abs(y1-y0)}" fill="${s>=0?DN:UP}" fill-opacity=".35"/>`});
  g+=`<polyline fill="none" stroke="${css("--ink")}" stroke-width="2" points="${E.map((x,i)=>X(i)+","+Y(x.iv)).join(" ")}"/>`;
  E.forEach((x,i)=>{g+=`<circle cx="${X(i)}" cy="${Y(x.iv)}" r="2.5" fill="${css("--ink")}"/>`;if(i%Math.max(1,Math.ceil(E.length/7))===0||i===E.length-1)g+=T(X(i),f.H-22,dlab(x.e))});
  g+=T(f.W-f.r+6,Ys(sm*0.9)+4,"+"+sm.toFixed(0),"start")+T(f.W-f.r+6,Ys(0)+4,"0","start")+T(f.W-f.r+6,Ys(-sm*0.9)+4,"−"+sm.toFixed(0),"start");
  return svg(f,g)+`<div class="op-key"><i style="background:${css("--ink")}"></i>At-the-money implied volatility · bars: 25-delta skew in vol points (<span style="color:${DN}">puts dearer</span> above 0, <span style="color:${UP}">calls dearer</span> below)</div>`}

/* 4. DVOL (30-day implied, hourly) with realised volatility history */
function chDvol(){const d=OP.d,D=d.dvol||[];if(D.length<2)return"";const f=frame(OP.W,170,[44,12,10,26]);
  const R=(d.hist||[]).filter(h=>h.rv!=null).map(h=>[Date.parse(h.d+"T12:00:00Z")/1000,h.rv]),all=D.map(x=>x[1]).concat(R.map(x=>x[1])),lo=Math.floor(Math.min(...all)-2),hi=Math.ceil(Math.max(...all)+2);
  const t0=D[0][0],t1=D[D.length-1][0],X=t=>f.l+(t-t0)/(t1-t0||1)*f.iw,Y=v=>f.t+(hi-v)/(hi-lo)*f.ih;
  let g="";for(const v of yTicks(lo,hi,3))g+=`<line x1="${f.l}" x2="${f.W-f.r}" y1="${Y(v)}" y2="${Y(v)}" class="op-grid"/>`+T(f.l-6,Y(v)+4,v,"end");
  g+=`<polyline fill="none" stroke="${css("--ink")}" stroke-width="1.6" points="${D.map(x=>X(x[0]).toFixed(1)+","+Y(x[1]).toFixed(1)).join(" ")}"/>`;
  const Rin=R.filter(x=>x[0]>=t0);if(Rin.length>1)g+=`<polyline fill="none" stroke="${css("--warn")}" stroke-width="1.6" stroke-dasharray="5 3" points="${Rin.map(x=>X(x[0])+","+Y(x[1])).join(" ")}"/>`;
  for(let i=0;i<=3;i++){const t=t0+(t1-t0)*i/3;g+=T(X(t),f.H-8,new Date(t*1000).toLocaleDateString("en-GB",{day:"numeric",month:"short"}),i===0?"start":i===3?"end":"middle")}
  return svg(f,g)+`<div class="op-key"><i style="background:${css("--ink")}"></i>DVOL, 30-day implied <i style="background:${css("--warn")}"></i>Realised 30-day (one point a day, builds up)</div>`}

/* 5. put/call history, one point a day (builds up from today) */
function chPcr(){const H=(OP.d.hist||[]).filter(h=>h.pcr!=null);if(H.length<2)return`<div class="empty">History starts today: one point a day, so this chart fills in over the coming days. Today: ${OP.d.sum.pcr} by open interest, ${OP.d.sum.pcrV} by 24h volume.</div>`;
  const f=frame(OP.W,160,[40,12,10,26]),vs=H.flatMap(h=>[h.pcr,h.pcrV].filter(v=>v!=null)).concat(1),lo=Math.max(0,Math.min(...vs)-0.1),hi=Math.max(...vs)+0.1;
  const X=i=>f.l+i/(H.length-1)*f.iw,Y=v=>f.t+(hi-v)/(hi-lo)*f.ih;
  let g=`<line x1="${f.l}" x2="${f.W-f.r}" y1="${Y(1)}" y2="${Y(1)}" class="op-grid" stroke-dasharray="3 3"/>`+T(f.l-6,Y(1)+4,"1.0","end");
  g+=`<polyline fill="none" stroke="${css("--ink")}" stroke-width="1.8" points="${H.map((h,i)=>X(i)+","+Y(h.pcr)).join(" ")}"/>`;
  const V=H.map((h,i)=>h.pcrV!=null?X(i)+","+Y(h.pcrV):null).filter(Boolean);if(V.length>1)g+=`<polyline fill="none" stroke="${DN}" stroke-width="1.5" points="${V.join(" ")}"/>`;
  g+=T(f.l,f.H-8,H[0].d.slice(5),"start")+T(f.W-f.r,f.H-8,H[H.length-1].d.slice(5),"end");
  return svg(f,g)+`<div class="op-key"><i style="background:${css("--ink")}"></i>By open interest <i style="background:${DN}"></i>By 24h volume · above 1 means more puts than calls</div>`}

/* 6. estimated dealer gamma by strike, with the gamma flip */
function chGex(){const d=OP.d,G=d.gex||[];if(!G.length)return"";const f=frame(OP.W,200,[52,12,8,28]);
  const ks=G.map(x=>x[0]),k0=Math.min(...ks),k1=Math.max(...ks),mx=Math.max(1,...G.map(x=>Math.abs(x[1])));const X=k=>f.l+(k-k0)/(k1-k0||1)*f.iw,mid=f.t+f.ih/2,Y=v=>v/mx*(f.ih/2),bw=Math.max(2,f.iw/G.length*0.8);
  let g=`<line x1="${f.l}" x2="${f.W-f.r}" y1="${mid}" y2="${mid}" class="op-grid"/>`;
  for(const[k,v]of G){const h=Math.abs(Y(v));g+=`<rect x="${X(k)-bw/2}" y="${v>=0?mid-h:mid}" width="${bw}" height="${h}" fill="${v>=0?UP:DN}" fill-opacity=".8"/>`}
  const vl=(v,c,lab,dy)=>v>=k0&&v<=k1?`<line x1="${X(v)}" x2="${X(v)}" y1="${f.t}" y2="${f.t+f.ih}" stroke="${c}" stroke-dasharray="4 3" stroke-width="1.2"/>${T(X(v),f.t+dy,lab,X(v)>f.W-100?"end":"start","op-lab")}`:"";
  g+=vl(d.sum.spot,css("--ink"),"  Spot ",10)+(d.sum.flip?vl(d.sum.flip,css("--warn"),"  Flip "+kk(Math.round(d.sum.flip/100)*100)+" ",24):"");
  const step=Math.max(1,Math.ceil(G.length/8));G.forEach((x,i)=>{if(i%step===0)g+=T(X(x[0]),f.H-8,kk(x[0]))});g+=T(f.l-6,f.t+10,k$(mx),"end")+T(f.l-6,f.t+f.ih,"−"+k$(mx),"end");
  return svg(f,g)+`<div class="op-key">An estimate: assumes dealers sold every option, which is often not true in crypto. Above the flip dealers tend to calm moves; below it they can speed them up. $ of hedging per 1% move.</div>`}

function draw(){const box=$("#op-body");if(!box)return;const d=OP.d;
  OP.W=Math.round(Math.max(280,Math.min(640,(box.clientWidth||360)-36)));// charts drawn at the card's own width, so the text stays readable
  if(!d){box.innerHTML=`<div class="section"><div class="empty">${OP.t?"Options data didn't load. Try again in a minute.":"Loading…"}</div></div>`;return}
  const s=d.sum,big=d.exp.filter(x=>x.usd>=5e7);if(!OP.sel||!d.strikes[OP.sel])OP.sel=(big.find(x=>x.days>=2)||big[0]||d.exp[0]).e;
  const nx=d.exp.find(x=>x.usd>=2e7)||d.exp[0],nb=d.exp.find(x=>x.t!=="daily"&&x.usd>=2e8);
  const tiles=[["Spot (Deribit index)",px(s.spot)],["Open interest",k$(s.oiUsd)],["Put/call, OI / 24h",`${s.pcr!=null?s.pcr.toFixed(2):"–"} / ${s.pcrV!=null?s.pcrV.toFixed(2):"–"}`],
    ["Implied / realised vol",`${s.dvol??"–"} / ${s.rv??"–"}`],["Gamma flip (est.)",s.flip?px(s.flip):"–"],["Next big expiry",nb?`${dlab(nb.e)} <small>in ${left(nb.e)}</small>`:"–"]];
  const cal=d.exp.filter(x=>x.usd>=1e7).map(x=>`<tr data-e="${x.e}"${x.e===OP.sel?' class="on"':""}><td>${dlab(x.e)}<small>${TY[x.t]}</small></td><td>${left(x.e)}</td><td>${k$(x.usd)}</td><td>${x.pcr??"–"}</td><td>${x.mp?kk(x.mp):"–"}</td><td>${x.lo?kk(Math.round(x.lo/100)*100)+"–"+kk(Math.round(x.hi/100)*100):"–"}</td></tr>`).join("");
  const asof=new Date(d.asof);
  box.innerHTML=`<div class="section"><div class="row between"><h2>Options</h2><span class="sub">Deribit · ${asof.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</span></div>
      <div class="op-tiles">${tiles.map(([a,b])=>`<div class="op-t"><span>${a}</span><b>${b}</b></div>`).join("")}</div>
      ${nx?`<div class="sub" style="margin-top:8px">Next expiry ${dlab(nx.e)}, 1:30 PM IST, in ${left(nx.e)}: options price ${kk(Math.round(nx.lo/100)*100)} to ${kk(Math.round(nx.hi/100)*100)} (one standard deviation) and max pain ${nx.mp?kk(nx.mp):"–"}.</div>`:""}</div>
    <div class="section"><h2>Open interest by strike</h2><div class="chips" id="op-exp" style="margin:10px 0">${big.slice(0,10).map(x=>`<button class="chip${x.e===OP.sel?" on":""}" data-e="${x.e}">${dlab(x.e)}</button>`).join("")}</div>${chStrikes()}</div>
    <div class="section"><h2>Expiry calendar</h2><div class="op-tw"><table class="op-tab"><thead><tr><th>Expiry</th><th>In</th><th>Open</th><th>P/C</th><th>Max pain</th><th>1σ range</th></tr></thead><tbody>${cal}</tbody></table></div>
      <div class="sub" style="margin-top:6px">Every expiry settles at 08:00 UTC, 1:30 PM IST. Tap a row to see its strikes.</div></div>
    <div class="section"><h2>Max pain by expiry</h2>${chPain()}</div>
    <div class="section"><h2>Volatility</h2>${chVol()}<div style="height:10px"></div>${chDvol()}</div>
    <div class="section"><h2>Put/call ratio</h2>${chPcr()}</div>
    <div class="section"><h2>Dealer gamma (estimate)</h2>${chGex()}</div>
    <div class="sub" style="margin:0 4px 12px">Data from Deribit's public API, read every hour. Research and education, not investment advice.</div>`;
  box.onclick=e=>{const b=e.target.closest("[data-e]");if(!b)return;OP.sel=b.dataset.e;draw();if(b.tagName==="TR")$("#op-exp")?.scrollIntoView({behavior:"smooth",block:"center"})}}

async function load(force){if(!force&&OP.d&&Date.now()-OP.t<10*60e3){draw();return}OP.t=Date.now();draw();
  try{const r=await fetch(SRC+"?t="+Math.floor(Date.now()/300e3));if(!r.ok)throw 0;const d=await r.json();if(d&&d.sum&&Array.isArray(d.exp))OP.d=d}catch(e){}draw()}
window.cgOptions={load,draw};
let rzT=0;addEventListener("resize",()=>{clearTimeout(rzT);rzT=setTimeout(()=>{if(OP.d&&document.body.dataset.v==="options")draw()},250)});
})();
