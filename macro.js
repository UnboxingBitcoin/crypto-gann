/* Macro card on the Crypto tab: Fed, recession and Bitcoin readings from macro.json (branch "macro", made by scripts/macro.py). */
(()=>{
const SRC="https://raw.githubusercontent.com/UnboxingBitcoin/crypto-gann/macro/macro.json";
const G=[["fed","Fed"],["rec","Recession"],["btc","Bitcoin"]],$m=id=>document.getElementById(id);
let D=null,g="fed",at=0;
const old=r=>(Date.now()-Date.parse(r.d))/864e5>r.max+1;
async function load(){
  try{const r=await fetch(SRC+"?t="+Math.floor(Date.now()/6e5));if(!r.ok)throw 0;D=await r.json();at=Date.now()}catch(e){if(!D){$m("mc-table").innerHTML='<div class="empty">The readings didn\'t load. Tap refresh to try again.</div>';return}}
  draw()}
function draw(){
  $m("mc-asof").textContent="as of "+dshort(D.asof);
  $m("mc-tabs").innerHTML=G.map(([k,n])=>`<button class="chip ${k===g?"on":""}" data-k="${k}">${n}</button>`).join("");
  $m("mc-tabs").querySelectorAll(".chip").forEach(b=>b.onclick=()=>{g=b.dataset.k;draw()});
  const R=D.rows.filter(r=>r.g===g);
  $m("mc-table").innerHTML=R.map((r,i)=>`<button class="stock" data-i="${i}"><div class="grow"><div class="sy">${esc(r.n)}</div>${old(r)?`<span class="tag t">Old · ${dshort(r.d)}</span>`:""}</div><div class="px">${esc(r.v)}${r.c7?`<br><span class="sub">7d ${esc(r.c7)}</span>`:""}</div></button>`).join("")||'<div class="empty">No readings today.</div>';
  $m("mc-table").querySelectorAll(".stock").forEach(b=>b.onclick=()=>open_(R[+b.dataset.i]))}
function open_(r){
  const row=(k,v)=>v?`<div class="ar"><span class="k">${k}</span><span class="v mc-v">${esc(v)}</span></div>`:"";
  $("#sheet").innerHTML=`<div class="grip"></div><div class="row between"><div class="grow"><h1 style="font-size:20px">${esc(r.n)}</h1><div class="sub">${esc(G.find(x=>x[0]===r.g)[1])}</div></div><button class="icon-btn" id="sh-x" aria-label="Close">✕</button></div>
  <div class="row" style="margin-top:12px"><span class="big">${esc(r.v)}</span>${old(r)?'<span class="tag t">Old</span>':""}</div>
  <div class="dk-p">${esc(r.what)}</div>${r.note?`<div class="dk-p">${esc(r.note)}</div>`:""}
  <div style="margin-top:12px">${row("Change in 7 days",r.c7)}${row("Change in 30 days",r.c30)}${row("Date of this number",dfmt(r.d))}${row("Source",r.src)}</div>`;
  $("#sheet-bg").classList.add("on");$("#sheet").scrollTop=0;$("#sh-x").onclick=closeSheet}
document.querySelector('#mk-seg button[data-v="crypto"]').addEventListener("click",()=>{if(Date.now()-at>6e5)load()});
$("#refresh").addEventListener("click",()=>{if(document.body.dataset.v==="crypto")load()});
})();
