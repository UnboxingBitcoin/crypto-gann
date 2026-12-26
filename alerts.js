/* Price alerts for the Crypto Gann chart (BTC for now).
   Tap + on the price column to set one; nothing is drawn on the chart. The bell lists them.
   The list is kept on this device and on Nostr (kind 30078, d "cg1:alerts"), encrypted with NIP-44 to a key that only
   the alert watcher (the "BTC cube alerts" GitHub job) can make, from your ntfy topic. The watcher reads the list every
   30 seconds, watches Coinbase's live BTC trades, and sends one ntfy notification when BTC reaches each alert.
   Alerts that went off are listed in fired.json on the repo's 'alerts' branch; this page moves them to History. */
(()=>{
const IG=window.CG,NT=window.NT;if(!IG)return;
const KEY="cg-alerts",D_TAG="cg1:alerts",T_TAG="crypto-gann-alerts",KIND=30078;
const RELAYS=["wss://relay.damus.io","wss://nos.lol","wss://relay.primal.net","wss://nostr.mom"];
const FIRED_URL="https://raw.githubusercontent.com/UnboxingBitcoin/crypto-gann/alerts/fired.json";
const esc=IG.esc,toast=IG.toast;
// Dec 26: the BTC ALL chart (full history, live from BTCUSDT) takes alerts too ("plus doesn't appear on BTC ALL chart")
const isBtc=s=>["BTCUSDT","BTCHIST"].includes(String(s||"").split(".")[0]);
let A={list:[],hist:[],u:0,pubU:0};
try{const o=JSON.parse(localStorage.getItem(KEY)||"null");if(o&&Array.isArray(o.list))A=Object.assign(A,o,{hist:Array.isArray(o.hist)?o.hist:[]})}catch(e){}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}};
let box=null,status="",pubT=null,lastTs=0;
const topic=()=>String(IG.S.ntfy||"").trim();
const ns=()=>window.cgSync&&cgSync._ns;
const io=()=>window.cgSync&&cgSync._io;
const signedIn=()=>!!(ns()&&ns().pk);
const ready=()=>!!(topic()&&signedIn()&&io());
const money=p=>p>=100?"$"+Math.round(p).toLocaleString("en-US"):"$"+(+p.toPrecision(5));
const uid=()=>Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-4);
const lastPx=()=>{const r=IG.ref&&IG.ref();return r&&r.last};

/* ---------- the watcher's key, made from the ntfy topic ---------- */
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
const sha=async t=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)));
let kc={t:null};
async function keys(){const t=topic();if(kc.t===t)return kc;
  kc={t,cpk:NT.getPublicKey(await sha("crypto-gann-alerts:"+t)),auth:hex(await sha("cg-alert-auth:"+t))};return kc}
async function enc(cpk,text){const n=ns();
  if(n.mode==="ext"){if(!window.nostr||!window.nostr.nip44)throw new Error("Your extension can't encrypt");return window.nostr.nip44.encrypt(cpk,text)}
  return NT.nip44.v2.encrypt(text,NT.nip44.v2.utils.getConversationKey(n.sk,cpk))}
async function dec(cpk,c){const n=ns();
  if(n.mode==="ext")return window.nostr.nip44.decrypt(cpk,c);
  return NT.nip44.v2.decrypt(c,NT.nip44.v2.utils.getConversationKey(n.sk,cpk))}
const relays=()=>[...new Set(RELAYS.concat((ns()&&ns().relays)||[]))];

/* ---------- save to Nostr, read back on other devices ---------- */
function changed(){A.u=Date.now();keep();render();badge();clearTimeout(pubT);pubT=setTimeout(pub,900)}
async function pub(){if(!ready())return;const n=ns(),{relayPub,sign}=io();
  try{const k=await keys(),u=A.u;
    const body={v:1,auth:k.auth,u,list:A.list.map(({id,sym,p,dir,at})=>({id,sym,p,dir,at}))};
    const ts=Math.max(Math.floor(Date.now()/1000),lastTs+1);lastTs=ts;
    const ev=await sign({kind:KIND,created_at:ts,tags:[["d",D_TAG],["p",k.cpk],["t",T_TAG]],content:await enc(k.cpk,JSON.stringify(body))});
    setStatus("Saving…");
    const res=await Promise.all(relays().map(r=>relayPub(r,ev).catch(()=>({ok:false}))));
    const ok=res.filter(x=>x.ok).length;
    if(ok){A.pubU=u;keep();setStatus(`Saved to ${ok} of ${res.length} relays. The watcher reads them within a minute.`)}
    else setStatus("Not saved to any relay yet. Kept on this device; I'll try again.")}
  catch(e){setStatus("Couldn't save: "+(e.message||e))}}
async function pull(){if(!ready())return;const n=ns(),{relayReq}=io();
  try{const k=await keys();
    const subs=await Promise.all(relays().map(r=>relayReq(r,{kinds:[KIND],authors:[n.pk],"#d":[D_TAG]}).catch(()=>null)));
    let best=null;subs.forEach(s=>s&&s.events.forEach(ev=>{if(ev&&ev.pubkey===n.pk&&(!best||ev.created_at>best.created_at))best=ev}));
    if(best){lastTs=Math.max(lastTs,best.created_at);
      let o=null;try{if(NT.verifyEvent(best))o=JSON.parse(await dec(k.cpk,best.content))}catch(e){}
      if(o&&o.auth===k.auth&&Array.isArray(o.list)&&+o.u>A.u){
        const gone=new Set(A.hist.map(h=>h.id)),mine=A.pubU?[]:A.list,ids=new Set(o.list.map(a=>a&&a.id));
        A.list=o.list.filter(a=>a&&a.id&&!gone.has(a.id));A.u=+o.u;A.pubU=A.u;
        // alerts set here before this device was connected are added to the ones on Nostr
        const extra=mine.filter(a=>!ids.has(a.id));if(extra.length){A.list=A.list.concat(extra);changed();return}
        keep();render();badge();return}}
    if(A.u>A.pubU||(!best&&A.list.length))pub()}
  catch(e){}}

/* ---------- alerts that went off ---------- */
let firedAt=0;
async function checkFired(force){if(!A.list.length||(!force&&Date.now()-firedAt<20000))return;firedAt=Date.now();
  try{const r=await fetch(FIRED_URL+"?t="+Math.floor(Date.now()/60000),{cache:"no-store"});if(!r.ok)return;
    const ids=(await r.json()).ids||{};const hit=A.list.filter(a=>ids[a.id]);if(!hit.length)return;
    hit.forEach(a=>A.hist.unshift(Object.assign({},a,{ft:ids[a.id][0]*1000,fp:ids[a.id][1]})));
    A.hist=A.hist.slice(0,30);A.list=A.list.filter(a=>!ids[a.id]);changed();
    if(window.cgMotion)cgMotion.ring();toast(hit.length>1?`${hit.length} alerts went off`:`Alert at ${money(hit[0].p)} went off`)}
  catch(e){}}

/* ---------- set, change, delete ---------- */
function add(p){p=+p;if(!(p>0))return false;const last=lastPx();
  A.list.push({id:uid(),sym:"BTCUSDT",p,dir:last&&p<last?"down":"up",at:Date.now()});changed();
  if(window.cgMotion)cgMotion.ring();toast(`Alert set at ${money(p)}`+(ready()?"":". Open the bell to turn on notifications"));return true}
function edit(id,p){const a=A.list.find(x=>x.id===id),last=lastPx();if(!a||!(p>0))return;
  // a changed alert is a new one for the watcher: new id, new direction from the current price
  Object.assign(a,{id:uid(),p,dir:last&&p<last?"down":"up",at:Date.now()});changed()}
function del(id){A.list=A.list.filter(x=>x.id!==id);changed()}

/* ---------- the + on the price column (follows the crosshair; nothing is drawn) ---------- */
let plus=null,plusY=null,hideT=null;
function plusEl(){if(plus&&plus.isConnected)return plus;const el=document.getElementById("cg-chart");if(!el||!el.parentElement)return null;
  plus=document.createElement("button");plus.className="cg-al-plus";plus.setAttribute("aria-label","Set a price alert here");plus.title="Set a price alert here";
  plus.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
  ["pointerdown","mousedown","touchstart"].forEach(t=>plus.addEventListener(t,e=>e.stopPropagation(),{passive:true}));
  plus.onclick=e=>{e.preventDefault();e.stopPropagation();const r=IG.ref();if(!r||!r.main||plusY==null)return;
    const p=r.main.coordinateToPrice(plusY);if(p==null)return;add(p>=100?Math.round(p):+p.toPrecision(5));hide()};
  el.parentElement.appendChild(plus);return plus}
function hide(){if(plus)plus.classList.remove("on");plusY=null}
function show(y){const r=IG.ref();if(!r||!r.chart||!isBtc(r.sym)||r.drawing)return hide();const el=plusEl();if(!el)return;
  const ch=document.getElementById("cg-chart"),H=r.chart.paneSize(0).height;if(y<4||y>H-4)return hide();
  const w=r.chart.priceScale("right").width();plusY=y;
  const sz=el.offsetWidth||12;el.style.left=(ch.offsetLeft+ch.clientWidth-w-sz-4)+"px";el.style.top=(ch.offsetTop+y-sz/2)+"px";el.classList.add("on");
  clearTimeout(hideT)}
function cross(p){if(p&&p.point&&(p.paneIndex||0)===0)show(p.point.y);else if(!matchMedia("(pointer:coarse)").matches&&!(plus&&plus.matches(":hover")))hide()}
// Phones (Dec 16): the + shows only while a finger is on the chart. After the finger lifts it stays 1.2 s, just long enough to tap
// it, then goes. A new touch on the chart keeps it.
(function(){const on=()=>document.getElementById("cg-chart");
  document.addEventListener("touchstart",e=>{const c=on();if(c&&c.contains(e.target))clearTimeout(hideT)},{passive:true,capture:true});
  const up=e=>{const c=on();if(!c||!plus||!plus.classList.contains("on"))return;if(e.target===plus||plus.contains(e.target))return;clearTimeout(hideT);hideT=setTimeout(hide,1200)};
  document.addEventListener("touchend",up,{passive:true,capture:true});document.addEventListener("touchcancel",up,{passive:true,capture:true});
  document.addEventListener("mouseleave",()=>hide());})();
function tap(p){if(p&&p.point&&(p.paneIndex||0)===0)show(p.point.y)}

/* ---------- the bell and its sheet ---------- */
function badge(){const b=document.getElementById("cg-alerts");if(!b)return;const seen=badge.seen;badge.seen=1;let n=b.querySelector(".cg-al-n");
  const c=A.list.length;if(!c){if(n)n.remove();return}if(!n){n=document.createElement("span");n.className="cg-al-n";b.appendChild(n)}const t=c>99?"99+":String(c);if(n.textContent!==t){n.textContent=t;if(seen&&window.cgMotion)cgMotion.bump(n)}}
function setStatus(m){status=m;const s=box&&box.querySelector(".al-status");if(s)s.textContent=m}
function open(){box=IG.h2el(`<div class="ns-box al-box"></div>`);IG.sheet("Price alerts",box);render();pull();checkFired()}
function render(){if(!box||!box.isConnected)return;const r=IG.ref()||{},last=lastPx(),t=topic(),on=ready();
  const rows=A.list.slice().sort((a,b)=>b.p-a.p).map(a=>{const d=last?(a.p/last-1)*100:null;
    return`<div class="al-row" data-id="${esc(a.id)}"><span class="al-dir ${a.dir}">${a.dir==="up"?"▲":"▼"}</span>
      <input class="pk-q al-p" inputmode="decimal" value="${a.p}" aria-label="Alert price">
      <span class="al-d">${d==null?"":(d>=0?"+":"−")+Math.abs(d).toFixed(2)+"%"}</span>
      <button class="cg-ib al-del" aria-label="Delete alert">✕</button></div>`}).join("");
  const hist=A.hist.slice(0,10).map(h=>`<div class="al-h"><span class="al-dir ${h.dir}">${h.dir==="up"?"▲":"▼"}</span><b>${money(h.p)}</b>
    <span class="ns-sub">${new Date(h.ft).toLocaleString([], {day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</span></div>`).join("");
  box.innerHTML=`${isBtc(r.sym)?"":`<div class="ns-key">Alerts work on BTC for now. Switch to BTC to set them with +.</div>`}
    <div class="ns-tip">Tap <b>+</b> on the price column to set an alert there. Nothing is drawn on the chart. You get one notification on ntfy when BTC reaches it.</div>
    <div class="ns-row al-add"><input class="pk-q" id="al-new" inputmode="decimal" placeholder="Price" value="${last?Math.round(last):""}"><button class="ns-link ns-dark" id="al-addb">Add alert</button></div>
    <span class="ns-l">Active (${A.list.length})</span>
    ${rows||`<div class="ns-sub" style="margin:4px 2px">No alerts yet.</div>`}
    ${hist?`<span class="ns-l">Went off</span>${hist}<button class="ns-link" id="al-clear" style="margin-top:8px">Clear history</button>`:""}
    <span class="ns-l">Notifications</span>
    <div class="ns-key ${on?"":"warn"}">${on?"On. Your alerts are saved to Nostr for the watcher, which checks BTC's live price."
      :!signedIn()?"Sign in with Nostr so the watcher can read your alerts.":"Paste your ntfy topic so the watcher can read your alerts."}</div>
    ${signedIn()?"":`<button class="ns-btn" id="al-nostr">Sign in with Nostr</button>`}
    <span class="ns-l">ntfy topic</span>
    <div class="ns-row"><input class="pk-q ns-mono" id="al-topic" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Same topic as your cube alerts" value="${esc(t)}">
      <button class="ns-link" id="al-show">Show</button></div>
    <div class="ns-row" style="margin-top:8px"><button class="ns-link" id="al-save">Save topic</button><button class="ns-link" id="al-test"${t?"":" disabled"}>Send test</button></div>
    <div class="ns-tip">Use the same topic your cube alerts come on (copy it from the ntfy app). After you save it, ntfy says "Chart alerts are connected" within a minute once you have an alert. If that doesn't come, the topic doesn't match.</div>
    <div class="ns-sub al-status">${esc(status)}</div>`;
  const $=s=>box.querySelector(s),num=v=>parseFloat(String(v).replace(/[,$\s]/g,""));
  $("#al-addb").onclick=()=>{if(add(num($("#al-new").value)))$("#al-new").value=""};
  $("#al-new").onkeydown=e=>{if(e.key==="Enter")$("#al-addb").click()};
  box.querySelectorAll(".al-row").forEach(row=>{const id=row.dataset.id;
    row.querySelector(".al-del").onclick=()=>del(id);
    row.querySelector(".al-p").onchange=e=>{const p=num(e.target.value);if(p>0)edit(id,p);else render()}});
  const c=$("#al-clear");if(c)c.onclick=()=>{A.hist=[];keep();render()};
  const n=$("#al-nostr");if(n)n.onclick=()=>{if(window.cgSync)cgSync.open()};
  $("#al-show").onclick=e=>{const i=$("#al-topic");i.type=i.type==="password"?"text":"password";e.target.textContent=i.type==="password"?"Show":"Hide"};
  $("#al-save").onclick=()=>{const v=$("#al-topic").value.trim();
    if(v&&!/^[-_A-Za-z0-9]{1,64}$/.test(v)){toast("A topic uses letters, numbers, - and _ only");return}
    IG.S.ntfy=v;IG.quiet();kc={t:null};toast(v?"Topic saved":"Topic removed");render();if(v){A.pubU=0;pull()}};
  $("#al-test").onclick=async()=>{const v=$("#al-topic").value.trim()||t;if(!v)return;
    try{const res=await fetch("https://ntfy.sh/",{method:"POST",body:JSON.stringify({topic:v,title:"Test from Crypto Gann",message:"Price alerts will arrive like this.",tags:["bell"]})});
      toast(res.ok?"Test sent. Check ntfy":"ntfy said no ("+res.status+")")}catch(e){toast("Couldn't reach ntfy")}}}

window.cgAlerts={open,cross,tap,hide,add,badge,_A:()=>A,pull,checkFired};
badge();
// keep in step: read the list when signed in, look for alerts that went off now and then
let tries=0;const boot=()=>{if(signedIn()&&topic())pull();else if(tries++<20)setTimeout(boot,1500)};setTimeout(boot,1500);
setTimeout(checkFired,4000);setInterval(()=>{if(!document.hidden)checkFired()},120000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){checkFired();if(ready()&&A.u>A.pubU)pub()}});
window.addEventListener("online",()=>{if(ready()&&A.u>A.pubU)pub()});
})();
