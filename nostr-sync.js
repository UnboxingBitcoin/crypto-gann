/* Nostr sign-in for the Crypto Gann chart: watchlists, drawings and chart settings are
   encrypted with your own key and kept on Nostr relays, so they follow you to any device.
   A copy always stays on this device, signed in or not.
   NIP-01 events and relays, NIP-78 app data (kind 30078, addressable), NIP-44 encryption to self,
   NIP-07 browser extension login. Same approach as the Prediction Journal. */
(()=>{
const NT=window.NT,IG=window.CG;if(!NT||!IG)return;
const KIND=30078,APP_TAG="crypto-gann",DPRE="cg1:",SET_D=DPRE+"set",DD=DPRE+"d:";
const DEFAULT_RELAYS=["wss://relay.damus.io","wss://nos.lol","wss://relay.primal.net","wss://nostr.mom"];
const FIELDS=["wls","wi","inds","gannP","fav","cust","type","tf","tfLo","tfHi","tfW","log","inv","dMag","dHide","frP","legFold","ntfy","tfBar","dKeep","d45","dLast","cuL","cuD"];
const NEWF=["tfBar","dKeep","d45","dLast"];// added Dec 20 (the floating drawing bar's spot, dsPos, stays on each device: screens differ)
// drawings: one entry per localStorage key, "cg-draw" for BTCUSDT and "cg-draw:SYMBOL" for the others
const DKEY=/^cg-draw(:[A-Z0-9]{2,20}(\.\d{1,2})?)?$/;
const ns={mode:null,pk:null,sk:null,ck:null,relays:DEFAULT_RELAYS.slice(),remember:true,lastSync:null,status:"",showKey:false,fresh:false};
const relayState={},lastTs={},evCache={},dirty=new Set();
let setAhead=false,pushing=false,tapped=false,pubTimer=null,syncing=false,syncAgain=false,applying=false,box=null,lastPull=0,lastFlush=0,chipEl=null,chipT=null;
/* Relays limit how fast one device may write. To stay under every relay's limit:
   - chart changes are saved 2 s after the last change, at most once every 10 s, and at once when you leave the app (Dec 20: was 20 s / 1 min)
   - each relay gets at most one message every 1.5 s and 12 a minute
   - a relay that answers "rate limited" (or similar) is left alone for 2 minutes, then 4, 8… up to 30
   - checking the relays for changes from other devices: on opening, every 5 minutes while the app is open, and on coming back to it,
     asking only for newer events
   Each chart setting keeps its own time of change, so the newest change of each setting wins (Dec 20: before, the whole block of
   settings went by one time, and a device whose settings the app itself had changed on an update could overwrite another device's). */
const AUTO_IDLE=2000,AUTO_GAP=10000,GAP=1500,PER_MIN=12,PULL_EVERY=300000,BACK_AFTER=15000;
const RATE=/rate.?limit|too many|slow down|throttl|banned|blocked|spam|try again later|limit exceeded/i;
const tsUse={t:0,n:0};
const $=s=>box&&box.querySelector(s),esc=IG.esc,toast=IG.toast;

/* ---------- what is synced, and when it last changed on this device ---------- */
let meta={set:null,d:{}};try{const m=JSON.parse(localStorage.getItem("cg-sync")||"null");if(m&&typeof m==="object"){meta.set=m.set||null;meta.d=m.d||{}}}catch(e){}
const saveMeta=()=>{try{localStorage.setItem("cg-sync",JSON.stringify(meta))}catch(e){}};
const noLive=(k,v)=>k[0]==="_"?undefined:v;// live chart objects on indicators start with "_"
const setJSON=()=>{const o={};FIELDS.forEach(k=>{if(IG.S[k]!==undefined)o[k]=IG.S[k]});return JSON.stringify(o,noLive)};
const fj=k=>IG.S[k]===undefined?undefined:JSON.stringify(IG.S[k],noLive);
const drawJSON=k=>{try{return localStorage.getItem(k)||"[]"}catch(e){return"[]"}};
// first run: what is already here counts as old (updated 0 or 1), so a newer copy on the relays wins
if(!meta.set)meta.set={u:0,h:setJSON()};
// each setting's time of change (meta.set.f). Moving from one time for all: every setting takes the old time, except new
// settings that are still at their defaults, which count as never changed
let migrated=false;
if(!meta.set.f||typeof meta.set.f!=="object"){const u=meta.set.u||0,TFB0=JSON.stringify(["5m","10m","15m","1h","4h","1d","1w","1M"]);meta.set.f={};
  FIELDS.forEach(k=>{const j=fj(k);meta.set.f[k]=NEWF.includes(k)&&(j===undefined||(k==="tfBar"&&j===TFB0))?0:u});migrated=true}
// what the app itself changed on opening (new defaults after an update, for example) is not a change of yours, so it gets no new time
const rebase=()=>{meta.set.fh={};FIELDS.forEach(k=>{meta.set.fh[k]=fj(k)});meta.set.h=setJSON()};
const setU=()=>Math.max(1,...FIELDS.map(k=>+meta.set.f[k]||0));
rebase();
try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&DKEY.test(k)){const key=k;if(!meta.d[key])meta.d[key]={u:1,h:drawJSON(key)}}}}catch(e){}
saveMeta();
function touch(){if(applying)return;const now=Date.now();let ch=false;
  FIELDS.forEach(k=>{const j=fj(k);if(j!==meta.set.fh[k]){meta.set.fh[k]=j;meta.set.f[k]=now;ch=true}});
  if(!ch)return;meta.set.u=now;meta.set.h=setJSON();saveMeta();markDirty(SET_D)}
function touchD(key){if(applying||!key||!DKEY.test(key))return;const h=drawJSON(key),m=meta.d[key];if(m&&m.h===h)return;meta.d[key]={u:Date.now(),h};saveMeta();markDirty(DD+key)}

/* ---------- login ---------- */
function persist(){const o={mode:ns.mode,relays:ns.relays,remember:ns.remember,lastSync:ns.lastSync};
  if(ns.mode==="local"&&ns.remember&&ns.sk)o.nsec=NT.nip19.nsecEncode(ns.sk);
  try{localStorage.setItem("cg-nostr",JSON.stringify(o))}catch(e){}}
function setLocalKey(sk){ns.mode="local";ns.sk=sk;ns.pk=NT.getPublicKey(sk);ns.ck=NT.nip44.v2.utils.getConversationKey(sk,ns.pk)}
function parseKey(v){v=String(v||"").trim();
  if(/^[0-9a-f]{64}$/i.test(v))return Uint8Array.from(v.match(/../g).map(h=>parseInt(h,16)));
  if(/^npub1/.test(v))throw new Error("That's a public key (npub). Paste the secret key that starts with nsec1.");
  const d=NT.nip19.decode(v);if(d.type!=="nsec")throw new Error("Not a secret key");return d.data}
const journalKey=()=>{try{const o=JSON.parse(localStorage.getItem("pj-nostr")||"null");return o&&o.nsec?o.nsec:null}catch(e){return null}};
function afterLogin(){ns.merge=true;persist();render();syncNow();if(window.cgAlerts)setTimeout(cgAlerts.pull,1500)}
function logout(){Object.values(relayState).forEach(r=>{try{r.ws&&r.ws.close()}catch(e){}});Object.keys(relayState).forEach(k=>delete relayState[k]);
  ns.mode=ns.pk=ns.sk=ns.ck=null;ns.status="";ns.showKey=false;ns.fresh=false;dirty.clear();persist();render()}

/* ---------- relays ---------- */
const rs=url=>relayState[url]||(relayState[url]={ws:null,state:"idle",msg:"",subs:{},oks:{},connecting:null});
function setStatus(m){ns.status=m;renderStatus();chip()}
const hhmm=t=>new Date(t).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
const resting=url=>{const r=rs(url);return!!(r.restUntil&&Date.now()<r.restUntil)};
function cool(url,why){const r=rs(url);r.cool=Math.min((r.cool||60000)*2,1800000);r.restUntil=Date.now()+r.cool;
  r.msg=`Asked to slow down. Resting until ${hhmm(r.restUntil)}`+(why?` (${String(why).slice(0,50)})`:"");
  try{r.ws&&r.ws.close()}catch(e){}renderStatus()}
async function slot(r){// space out messages to one relay
  const now=Date.now();r.sent=(r.sent||[]).filter(t=>t>now-60000);
  let at=Math.max(now,(r.next||0));if(r.sent.length>=PER_MIN)at=Math.max(at,r.sent[r.sent.length-PER_MIN]+60000);
  r.next=at+GAP;r.sent.push(at);if(at>now)await new Promise(f=>setTimeout(f,at-now))}
function connect(url){const r=rs(url);
  if(r.ws&&r.ws.readyState===1)return Promise.resolve(r);
  if(r.connecting)return r.connecting;
  if(resting(url))return Promise.reject(new Error("resting"));
  if(r.failAt&&Date.now()-r.failAt<30000)return Promise.reject(new Error(r.msg||"Can't connect"));
  r.state="connecting";renderStatus();
  r.connecting=new Promise((res,rej)=>{let ws,done=false;
    const fail=m=>{if(done)return;done=true;clearTimeout(t);r.state="error";r.msg=m;r.failAt=Date.now();r.connecting=null;renderStatus();rej(new Error(m))};
    const t=setTimeout(()=>{try{ws&&ws.close()}catch(e){}fail("Timed out")},8000);
    try{ws=new WebSocket(url)}catch(e){return fail("Blocked or invalid address")}
    ws.onopen=()=>{if(done)return;done=true;clearTimeout(t);r.ws=ws;r.state="open";r.msg="";r.connecting=null;renderStatus();res(r)};
    ws.onerror=()=>fail("Can't connect");
    ws.onclose=()=>{if(!done)return fail("Can't connect");
      if(r.ws===ws){r.ws=null;if(r.state==="open")r.state="idle";Object.values(r.subs).forEach(s=>{s.err=s.err||"closed";s.finish()});Object.values(r.oks).forEach(f=>f(false,"connection closed"));renderStatus()}};
    ws.onmessage=m=>{let d;try{d=JSON.parse(m.data)}catch(e){return}if(!Array.isArray(d))return;
      if(d[0]==="EVENT"&&r.subs[d[1]])r.subs[d[1]].events.push(d[2]);
      else if(d[0]==="EOSE"&&r.subs[d[1]])r.subs[d[1]].finish();
      else if(d[0]==="CLOSED"&&r.subs[d[1]]){r.subs[d[1]].err=String(d[2]||"closed");if(RATE.test(r.subs[d[1]].err))cool(url,d[2]);r.subs[d[1]].finish()}
      else if(d[0]==="OK"&&r.oks[d[1]]){if(!d[2]&&RATE.test(String(d[3]||"")))cool(url,d[3]);r.oks[d[1]](!!d[2],String(d[3]||""))}
      else if(d[0]==="NOTICE"&&RATE.test(String(d[1]||"")))cool(url,d[1])}});
  return r.connecting}
async function relayReq(url,filter){if(resting(url))throw new Error("resting");await slot(rs(url));const r=await connect(url),id="cg"+Math.random().toString(36).slice(2,10);
  return new Promise(res=>{const sub={events:[],err:null,finish(){clearTimeout(t);if(!r.subs[id])return;delete r.subs[id];try{r.ws&&r.ws.send(JSON.stringify(["CLOSE",id]))}catch(e){}res(sub)}};
    const t=setTimeout(()=>{sub.err="timeout";sub.finish()},10000);r.subs[id]=sub;
    try{r.ws.send(JSON.stringify(["REQ",id,filter]))}catch(e){sub.err="send failed";sub.finish()}})}
async function relayPub(url,ev){if(resting(url))return{ok:false,msg:"resting"};await slot(rs(url));if(resting(url))return{ok:false,msg:"resting"};const r=await connect(url);
  return new Promise(res=>{const t=setTimeout(()=>{delete r.oks[ev.id];res({ok:false,msg:"timeout"})},8000);
    r.oks[ev.id]=(ok,msg)=>{clearTimeout(t);delete r.oks[ev.id];res({ok:ok||/^duplicate/.test(msg),msg})};
    try{r.ws.send(JSON.stringify(["EVENT",ev]))}catch(e){clearTimeout(t);delete r.oks[ev.id];res({ok:false,msg:"send failed"})}})}

/* ---------- encrypted events ---------- */
const enc=async t=>ns.mode==="ext"?window.nostr.nip44.encrypt(ns.pk,t):NT.nip44.v2.encrypt(t,ns.ck);
const dec=async c=>ns.mode==="ext"?window.nostr.nip44.decrypt(ns.pk,c):NT.nip44.v2.decrypt(c,ns.ck);
const sign=async tpl=>ns.mode==="ext"?window.nostr.signEvent(tpl):NT.finalizeEvent(tpl,ns.sk);
const localU=d=>d===SET_D?setU():((meta.d[d.slice(DD.length)]||{}).u||0);
function objFor(d){
  if(d===SET_D)return Object.assign(JSON.parse(setJSON()),{updated:localU(d),fu:Object.assign({},meta.set.f)});
  if(d.startsWith(DD)){const key=d.slice(DD.length);if(!meta.d[key]||!DKEY.test(key))return null;let list=[];try{list=JSON.parse(drawJSON(key))}catch(e){}return{list,updated:localU(d)}}
  return null}
const localDs=()=>[SET_D].concat(Object.keys(meta.d).map(k=>DD+k));
async function buildEvent(d){const obj=objFor(d);if(!obj)return null;
  let ts=Math.max(Math.floor(Date.now()/1000),(lastTs[d]||0)+1,tsUse.t);
  if(ts===tsUse.t){if(tsUse.n>=10){ts++;tsUse.t=ts;tsUse.n=1}else tsUse.n++}else{tsUse.t=ts;tsUse.n=1}
  lastTs[d]=ts;
  return sign({kind:KIND,created_at:ts,tags:[["d",d],["t",APP_TAG]],content:await enc(JSON.stringify(obj))})}
function markDirty(d){if(!ns.pk)return;dirty.add(d);clearTimeout(pubTimer);
  pubTimer=setTimeout(flush,Math.max(AUTO_IDLE,lastFlush+AUTO_GAP-Date.now()));chip()}
async function flush(){if(!ns.pk||!dirty.size)return;if(syncing){syncAgain=true;return}clearTimeout(pubTimer);
  const ds=[...dirty];dirty.clear();lastFlush=Date.now();pushing=true;setStatus("Saving to relays…");let best=0,failed=false;
  for(const d of ds){let ev;try{ev=await buildEvent(d)}catch(e){failed=true;toast("Couldn't encrypt: "+(e.message||e));continue}
    if(!ev)continue;
    const res=await Promise.all(ns.relays.map(u=>relayPub(u,ev).catch(e=>({ok:false,msg:e.message}))));
    res.forEach((x,i)=>{if(!x.ok&&x.msg&&!resting(ns.relays[i])&&rs(ns.relays[i]).state==="open")rs(ns.relays[i]).msg=x.msg});
    const n=res.filter(x=>x.ok).length;if(!n)failed=true;best=Math.max(best,n)}
  pushing=false;
  if(failed&&!best){ds.forEach(d=>dirty.add(d));pubTimer=setTimeout(flush,300000);setStatus("Not saved to any relay yet. Kept on this device; tap Sync to try again.")}
  else{ns.lastSync=Date.now();persist();tapped=false;setStatus(`Saved to ${best} of ${ns.relays.length} relays`);chip("done")}}
async function pullRelay(url,since){const have={},items=[],seen=new Set();let until=null,complete=!since;
  for(let page=0;page<40;page++){const f={kinds:[KIND],authors:[ns.pk],"#t":[APP_TAG],limit:300};if(until!==null)f.until=until;if(since)f.since=since;
    const sub=await relayReq(url,f);if(sub.err){complete=false;rs(url).msg="Read failed: "+sub.err;break}
    let minTs=Infinity,fresh=0;
    for(const ev of sub.events){if(!ev||ev.kind!==KIND||ev.pubkey!==ns.pk||typeof ev.id!=="string"||seen.has(ev.id))continue;
      seen.add(ev.id);fresh++;minTs=Math.min(minTs,ev.created_at);let c=evCache[ev.id];
      if(!c){const d=((ev.tags||[]).find(t=>t[0]==="d")||[])[1];if(!d||!d.startsWith(DPRE))continue;
        let ok=false;try{ok=NT.verifyEvent(ev)}catch(e){}if(!ok)continue;
        try{c=evCache[ev.id]={d,obj:JSON.parse(await dec(ev.content)),ts:ev.created_at}}catch(e){continue}}
      items.push(c);have[c.d]=Math.max(have[c.d]??-1,(c.obj&&c.obj.updated)||0)}
    if(!fresh){if(until!==null&&sub.events.length&&sub.events.every(ev=>ev&&ev.created_at===until)){until=until-1;continue}break}
    until=minTs}
  return{items,have,complete}}
function applyRemote(d,obj){if(!obj||typeof obj!=="object")return false;const u=+obj.updated||0;
  if(d===SET_D){// setting by setting: the newer change wins. Copies saved before Dec 20 have one time for all their settings
    const fu=obj.fu&&typeof obj.fu==="object"?obj.fu:null,ru=k=>fu?(+fu[k]||0):u,f=meta.set.f,take=FIELDS.filter(k=>obj[k]!==undefined&&ru(k)>(+f[k]||0));
    if(FIELDS.some(k=>fj(k)!==undefined&&(+f[k]||0)>(obj[k]===undefined?0:ru(k))))setAhead=true;// this device has newer changes: send them
    if(!take.length)return false;
    applying=true;try{IG._tf=IG.S.tf;take.forEach(k=>{IG.S[k]=obj[k]});IG.quiet();IG.apply("set")}catch(e){}finally{applying=false}
    take.forEach(k=>{f[k]=ru(k)});meta.set.u=setU();rebase();saveMeta();return true}
  if(d.startsWith(DD)){const key=d.slice(DD.length),m=meta.d[key];if(!DKEY.test(key))return false;if(m&&u<=m.u)return false;if(!Array.isArray(obj.list))return false;
    applying=true;try{if(obj.list.length)localStorage.setItem(key,JSON.stringify(obj.list));else localStorage.removeItem(key);IG.apply("d",key)}catch(e){}finally{applying=false}
    meta.d[key]={u,h:drawJSON(key)};saveMeta();return true}
  return false}
/* the first sync after signing in: nothing on this device is lost (same as India Gann). Watchlists that only this device
   has are added to the ones on the relays (same-named lists get each other's coins), and drawings on the same coin are put
   together; the result is saved to the relays. Other chart settings come from the relays. */
function mergeFirst(results){const best={};
  for(const r of results){if(r.fail)continue;for(const it of r.items){const u=(it.obj&&it.obj.updated)||0;if(!best[it.d]||u>((best[it.d].obj||{}).updated||0))best[it.d]={...it}}}
  const now=Date.now();
  const rs=best[SET_D];if(rs&&rs.obj&&Array.isArray(rs.obj.wls)){
    // The relays' chart settings always win on a device's first sync (bug fixed Dec 15: the newer copy won, and a new device's
    // untouched defaults were usually newer, so they replaced the real settings everywhere). Only watchlists this device has are added.
    meta.set.u=0;FIELDS.forEach(k=>{meta.set.f[k]=0});const loc=Object.assign(JSON.parse(setJSON()),{updated:0}),lw=true;
    const o=JSON.parse(JSON.stringify(lw?rs.obj:loc)),other=(lw?loc:rs.obj).wls||[];if(!Array.isArray(o.wls))o.wls=[];
    for(const w of other){if(!w||!Array.isArray(w.s))continue;const t=o.wls.find(x=>x&&x.n===w.n);
      if(!t){if(w.s.length)o.wls.push(JSON.parse(JSON.stringify(w)));continue}
      if(!Array.isArray(t.s))t.s=[];const have=new Set(t.s);for(const x of w.s)if(typeof x==="string"&&!have.has(x)){t.s.push(x);have.add(x)}}
    const same=JSON.stringify({...o,updated:0})===JSON.stringify({...rs.obj,updated:0});
    if(!same){const fu={};FIELDS.forEach(k=>{fu[k]=rs.obj.fu&&typeof rs.obj.fu==="object"?(+rs.obj.fu[k]||0):(+rs.obj.updated||0)});fu.wls=now;
      o.updated=now;o.fu=fu;rs.obj=o;markDirty(SET_D)}}
  for(const d of Object.keys(best)){if(!d.startsWith(DD))continue;const key=d.slice(DD.length),it=best[d];if(!it.obj||!Array.isArray(it.obj.list))continue;
    let mine=[];try{mine=JSON.parse(drawJSON(key))}catch(e){}if(!Array.isArray(mine)||!mine.length)continue;
    const seen=new Set(it.obj.list.map(x=>JSON.stringify(x))),extra=mine.filter(x=>!seen.has(JSON.stringify(x)));
    if(extra.length){it.obj={list:it.obj.list.concat(extra),updated:now};markDirty(d)}}
  for(const r of results){if(r.fail)continue;r.items=r.items.map(it=>best[it.d]&&best[it.d].obj&&best[it.d].obj.updated===now?best[it.d]:it)}}
// full: read everything and send relays what they're missing (on opening, after sign-in, Sync now in the sheet);
// otherwise only events newer than the last check
async function syncNow(full){if(!ns.pk)return;if(syncing){syncAgain=true;return}
  if(!ns.fullDone||ns.merge)full=true;const since=full?0:Math.max(0,Math.floor((ns.pulledAt||0)/1000)-300);
  syncing=true;lastPull=Date.now();setStatus("Syncing…");let got=0;setAhead=false;
  try{const results=await Promise.all(ns.relays.map(async url=>{try{return Object.assign({url},await pullRelay(url,since))}catch(e){return{url,fail:true}}}));
    if(results.some(r=>!r.fail)){ns.pulledAt=lastPull;if(full)ns.fullDone=true}
    if(ns.merge&&results.some(r=>!r.fail)){ns.merge=false;mergeFirst(results)}
    for(const r of results){if(r.fail)continue;for(const it of r.items){lastTs[it.d]=Math.max(lastTs[it.d]||0,it.ts);if(applyRemote(it.d,it.obj))got++}}
    if(setAhead)markDirty(SET_D);// this device changed settings the relays don't have yet (another device saved over them): send them
    const built={};let okRelays=0;
    for(const r of results){if(r.fail||!r.complete)continue;okRelays++;
      for(const d of localDs()){const u=localU(d);if(r.have[d]!==undefined&&r.have[d]>=u)continue;
        try{built[d]=built[d]||await buildEvent(d)}catch(e){continue}if(!built[d])continue;
        const x=await relayPub(r.url,built[d]).catch(e=>({ok:false,msg:e.message}));if(!x.ok&&x.msg&&!resting(r.url))rs(r.url).msg=x.msg}}
    if(!full)okRelays=results.filter(r=>!r.fail).length;
    const rest=ns.relays.filter(resting).length;
    if(okRelays){ns.lastSync=Date.now();persist();setStatus(`Synced with ${okRelays} of ${ns.relays.length} relays`+(rest?`, ${rest} resting`:""));if(got)toast("Synced from Nostr")}
    else setStatus(rest?"Relays asked to slow down. Everything is saved on this device; sync again later.":"Couldn't reach any relay. Everything is still saved on this device.")}
  finally{syncing=false;if(syncAgain){syncAgain=false;if(dirty.size)flush();else syncNow()}const t=tapped&&!dirty.size;if(t)tapped=false;chip(t&&ns.lastSync>lastPull-1?"done":undefined)}}

/* ---------- the sign-in sheet (••• › Account) ---------- */
const shortKey=k=>k.slice(0,12)+"…"+k.slice(-6);
function label(){return ns.pk?"Nostr: "+shortKey(NT.nip19.npubEncode(ns.pk)):"Sign in with Nostr"}
function open(){box=IG.h2el(`<div class="ns-box"></div>`);IG.sheet("Nostr sign-in",box);render()}
async function copy(text,msg){try{await navigator.clipboard.writeText(text);toast(msg);return true}catch(e){toast("Copy blocked. Select and copy it yourself.");return false}}
function render(){if(!box||!box.isConnected)return;
  if(!ns.pk){const jk=journalKey();
    box.innerHTML=`<p class="ns-tip" style="margin-top:0">Sign in with a Nostr key to keep your watchlists, drawings and chart settings on Nostr relays. Everything is encrypted with your key before it leaves this device, so relays can't read it. A copy always stays on this device too.</p>
      <button class="ns-btn" id="n-create">Create a new key</button>
      ${jk?`<button class="ns-btn ns-alt" id="n-journal">Use my Prediction Journal key</button>`:""}
      <label class="ns-l" for="n-nsec">Or use a key you already have</label>
      <div class="ns-row"><input id="n-nsec" class="pk-q" type="password" placeholder="nsec1…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button class="ns-link ns-dark" id="n-login">Sign in</button></div>
      ${window.nostr?`<button class="ns-link" id="n-ext" style="margin-top:12px">Use browser extension</button>`:""}
      <label class="ns-check"><input type="checkbox" id="n-remember" ${ns.remember?"checked":""}> Remember key on this device</label>
      <p class="ns-tip">Best practice: use a key made only for your charts, not your main Nostr identity.</p>`;
    const rem=()=>{ns.remember=$("#n-remember").checked};
    $("#n-create").onclick=()=>{rem();setLocalKey(NT.generateSecretKey());ns.fresh=true;ns.showKey=true;afterLogin();toast("Key created. Save it now.")};
    const jb=$("#n-journal");if(jb)jb.onclick=()=>{try{rem();setLocalKey(parseKey(jk));afterLogin();toast("Signed in")}catch(e){toast("That key couldn't be read")}};
    const login=()=>{try{const sk=parseKey($("#n-nsec").value);rem();setLocalKey(sk);afterLogin();toast("Signed in")}catch(e){toast(e.message&&e.message.length<90?e.message:"That key isn't valid")}};
    $("#n-login").onclick=login;$("#n-nsec").onkeydown=e=>{if(e.key==="Enter")login()};
    const ext=$("#n-ext");if(ext)ext.onclick=async()=>{try{if(!window.nostr.nip44)throw new Error("This extension can't do NIP-44 encryption");const pk=await window.nostr.getPublicKey();ns.mode="ext";ns.pk=pk;ns.sk=ns.ck=null;afterLogin();toast("Signed in")}catch(e){toast(e.message||"Extension sign-in failed")}};
    return}
  const npub=NT.nip19.npubEncode(ns.pk),nsec=ns.sk?NT.nip19.nsecEncode(ns.sk):"";
  box.innerHTML=`<div class="ns-row ns-between"><div><div class="ns-sub">Signed in as</div><div class="ns-mono">${shortKey(npub)}</div></div><button class="ns-link" id="n-copy-npub">Copy npub</button></div>
    ${ns.sk?`<div class="ns-key${ns.fresh?" warn":""}">${ns.fresh?`<b>Save your secret key now.</b> It's the only way to get your watchlists and drawings back on another device. Anyone who has it can read them. Keep it in a password manager.`:`<b>Secret key</b>`}
      ${ns.showKey?`<div class="ns-mono ns-wrap">${nsec}</div>`:""}
      <div class="ns-row" style="margin-top:10px;gap:8px"><button class="ns-link ns-dark" id="n-copy-nsec">Copy secret key</button><button class="ns-link" id="n-toggle">${ns.showKey?"Hide":"Show"}</button></div>
      ${ns.remember?"":`<p class="ns-tip">Not remembered on this device. You'll need to paste it again next time.</p>`}</div>`:`<p class="ns-tip">Signing and encryption are handled by your browser extension.</p>`}
    <div class="ns-row ns-between" style="margin-top:14px"><div class="ns-sub" id="n-status"></div><button class="ns-link ns-dark" id="n-sync">Sync now</button></div>
    <label class="ns-l">Relays</label><div id="n-relays"></div>
    <div class="ns-row" style="margin-top:10px"><input id="n-new-relay" class="pk-q" placeholder="wss://relay.example.com" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button class="ns-link ns-dark" id="n-add-relay">Add</button></div>
    <div class="ns-row" style="margin-top:16px"><button class="ns-link" id="n-logout" style="margin-left:auto">Sign out</button></div>`;
  $("#n-copy-npub").onclick=()=>copy(npub,"npub copied");
  if(ns.sk){$("#n-copy-nsec").onclick=async()=>{const ok=await copy(nsec,"Secret key copied");if(!ok){ns.showKey=true;render()}};$("#n-toggle").onclick=()=>{ns.showKey=!ns.showKey;render()}}
  $("#n-sync").onclick=()=>{Object.values(relayState).forEach(r=>{r.failAt=0});if(dirty.size)flush();syncNow(true)};
  $("#n-add-relay").onclick=()=>{let v=$("#n-new-relay").value.trim().replace(/\/+$/,"");
    if(!/^wss?:\/\/[^\s/]+/.test(v))return toast("A relay address starts with wss://");if(ns.relays.includes(v))return toast("Already added");
    ns.relays.push(v);persist();render();syncNow()};
  $("#n-relays").onclick=e=>{const b=e.target.closest("[data-rm]");if(!b)return;const u=b.dataset.rm;ns.relays=ns.relays.filter(x=>x!==u);try{rs(u).ws&&rs(u).ws.close()}catch(err){}delete relayState[u];persist();renderStatus()};
  $("#n-logout").onclick=e=>{const b=e.currentTarget;if(b.dataset.c){logout();toast("Signed out. Everything stays on this device.")}else{b.dataset.c="1";b.textContent=ns.sk?"Tap again. Is your key saved?":"Tap again to sign out"}};
  renderStatus()}
function renderStatus(){if(!box||!box.isConnected)return;
  const st=$("#n-status");if(st)st.textContent=ns.status||(ns.lastSync?"Last synced "+new Date(ns.lastSync).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"Not synced yet");
  const el=$("#n-relays");if(!el)return;
  el.innerHTML=ns.relays.map(u=>{const r=rs(u),c=r.state==="open"?"#089981":r.state==="error"?"#f23645":"var(--tv-line)";
    return`<div class="ns-relay"><span class="ns-dot" style="background:${c}"></span><div class="ns-grow"><div class="ns-mono">${esc(u.replace(/^wss?:\/\//,""))}</div>${r.msg?`<div class="ns-sub">${esc(r.msg.slice(0,80))}</div>`:""}</div><button class="ns-link" data-rm="${esc(u)}">Remove</button></div>`}).join("")||`<p class="ns-tip">No relays. Add one to sync.</p>`}

/* ---------- start ---------- */
function init(){let o=null;try{o=JSON.parse(localStorage.getItem("cg-nostr")||"null")}catch(e){}
  if(o){if(Array.isArray(o.relays))ns.relays=o.relays.filter(u=>typeof u==="string"&&/^wss?:\/\//.test(u));
    ns.remember=o.remember!==false;ns.lastSync=o.lastSync||null;
    if(o.nsec){try{setLocalKey(parseKey(o.nsec))}catch(e){}}
    else if(o.mode==="ext"){let n=0;const tryExt=async()=>{if(window.nostr&&window.nostr.nip44){try{ns.pk=await window.nostr.getPublicKey();ns.mode="ext";render();syncNow()}catch(e){}}else if(n++<10)setTimeout(tryExt,500)};tryExt()}}
  if(ns.pk){syncNow(true);if(migrated)markDirty(SET_D)}}
/* ---------- Sync button on the chart: shows when there are changes not yet on the relays ---------- */
function chip(st){if(!chipEl){const card=document.querySelector("#cg-card .cg-plot");if(!card)return;// the chart area
    chipEl=document.createElement("button");chipEl.className="ns-chip";chipEl.type="button";chipEl.setAttribute("aria-live","polite");
    chipEl.onclick=()=>{Object.values(relayState).forEach(r=>{r.failAt=0});tapped=true;if(dirty.size)flush();else if(!syncing)syncNow();chip()};card.appendChild(chipEl)}
  clearTimeout(chipT);const busy=pushing||(tapped&&syncing);
  let t="",cls="";
  if(!ns.pk)t="";
  else if(busy)t="Syncing…",cls="busy";
  else if(dirty.size)t="Sync",cls="dirty";
  else if(st==="done"){t="Synced ✓";cls="ok";chipT=setTimeout(()=>chip(),2500)}
  chipEl.textContent=t;chipEl.className="ns-chip "+cls;chipEl.hidden=!t;
  chipEl.title=dirty.size?"Changes saved on this device. Tap to save them to Nostr now.":""}
window.addEventListener("online",()=>syncNow());
// leaving the app: save what's waiting at once. Coming back: check the relays for changes made on another device
document.addEventListener("visibilitychange",()=>{if(!ns.pk)return;
  if(document.hidden){if(dirty.size)flush()}
  else if(Date.now()-lastPull>BACK_AFTER)syncNow()});
window.addEventListener("pagehide",()=>{if(ns.pk&&dirty.size)flush()});
// while the app stays open: check the relays every 5 minutes
setInterval(()=>{if(ns.pk&&!document.hidden&&!syncing&&Date.now()-lastPull>=PULL_EVERY-1000)syncNow()},15000);
window.cgSync={touch,touchD,open,label,syncNow,_ns:ns,_io:{relayReq,relayPub,sign}};
init();
})();
