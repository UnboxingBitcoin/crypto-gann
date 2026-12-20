/* Small motion touches, after Animate UI (animate-ui.com), written in plain JS and CSS (no library):
   a highlight that glides between tabs, timeframes and chips; a bell that rings; a badge that bounces;
   price digits that roll. Phones set to reduce motion get none of it. */
(()=>{
const MQS=matchMedia("(prefers-reduced-motion: reduce)"),still=()=>MQS.matches;

/* ---------- gliding highlight: one pill moves to the item marked .on ---------- */
const mem=new Map();// last place per list, so a list that is drawn again still glides from where it was
function glider(box,key,part){
  if(!box||box._gl)return;box._gl=1;box.classList.add("gl");
  let last=key?mem.get(key)||null:null,raf=0;
  const place=()=>{raf=0;
    let g=box.querySelector(":scope>.glide");
    const on=box.querySelector(":scope>.on");
    if(!on||!on.offsetWidth||!box.offsetWidth){if(g)g.style.opacity="0";return}
    if(!g){g=document.createElement("span");g.className="glide";g.setAttribute("aria-hidden","true");box.prepend(g);
      if(last){g.style.transition="none";set(g,last);g.offsetWidth;g.style.transition=""}}
    const t=part&&on.querySelector(part)||on,a=t.getBoundingClientRect(),o=box.getBoundingClientRect();
    const r={x:a.left-o.left-box.clientLeft+box.scrollLeft,y:a.top-o.top-box.clientTop+box.scrollTop,w:a.width,h:a.height,rad:getComputedStyle(t).borderRadius};
    if(!last||still()){g.style.transition="none";set(g,r);g.offsetWidth;g.style.transition=""}else set(g,r);
    g.style.opacity="1";last=r;if(key)mem.set(key,r)};
  const set=(g,r)=>{g.style.width=r.w+"px";g.style.height=r.h+"px";g.style.transform=`translate(${r.x}px,${r.y}px)`;g.style.borderRadius=r.rad};
  const later=()=>{if(!raf)raf=requestAnimationFrame(place)};
  new MutationObserver(ms=>{if(ms.some(m=>m.type==="childList"||m.target.parentNode===box))later()})
    .observe(box,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});
  addEventListener("resize",later);
  if(window.ResizeObserver)new ResizeObserver(later).observe(box);
  later()}
// [list, the part of the chosen item that the highlight covers]: the bottom menu marks only the icon
const LISTS=[["nav .in","svg"],["#cg-dtf"],[".chips"],[".wv-tabs"]];
function glideAll(){LISTS.forEach(([s,part])=>document.querySelectorAll(s).forEach((b,i)=>glider(b,s+"#"+(b.id||i),part)))}
let scan=0;new MutationObserver(()=>{if(!scan)scan=requestAnimationFrame(()=>{scan=0;glideAll()})}).observe(document.documentElement,{childList:true,subtree:true});

/* ---------- the bell rings, a badge bounces ---------- */
function replay(el,cls){if(!el||still())return;el.classList.remove(cls);el.offsetWidth;el.classList.add(cls);
  clearTimeout(el["_"+cls]);el["_"+cls]=setTimeout(()=>el.classList.remove(cls),900)}
const ring=()=>replay(document.getElementById("cg-alerts"),"ring");
const bump=el=>replay(el,"bump");

/* ---------- rolling digits: only the characters that changed roll in, green up, red down ---------- */
function roll(prev,next,up){
  const esc=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  if(still()||prev==null||prev===next||prev.length!==next.length)return esc(next);
  let out="",go=false;
  for(let i=0;i<next.length;i++){const c=next[i];if(!go&&c!==prev[i])go=true;
    out+=go&&/\d/.test(c)?`<span class="rl ${up?"rl-u":"rl-d"}">${esc(c)}</span>`:esc(c)}
  return out}

window.cgMotion={glider,glideAll,ring,bump,roll,still};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",glideAll);else glideAll();
})();
