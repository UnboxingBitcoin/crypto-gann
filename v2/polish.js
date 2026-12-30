/* Crypto Gann polish preview, the parts that need code: 1 rolling numbers in the watchlists, 4 the pop when a switch turns on,
   5 drag to reorder coins (hold a row, then move it). Uses only what the live site already offers (cgMotion.roll, CG.S, CG.quiet). */
(()=>{const still=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const b=document.createElement("div");b.className="pg-badge";b.textContent="Preview";document.addEventListener("DOMContentLoaded",()=>document.body.appendChild(b));

/* ---------- 1. rolling numbers: a watchlist price that changes rolls its changed digits, green up, red down ---------- */
const last=new Map();
function rollIn(box,rowSel,keyOf,numSel,textOf,setHtml){if(!box||!window.cgMotion)return;
  box.querySelectorAll(rowSel).forEach(r=>{const k=keyOf(r),n=r.querySelector(numSel);if(!k||!n)return;const t=textOf(n);if(!t||!/\d/.test(t))return;
    const p=last.get(k);last.set(k,t);if(p&&p!==t){const v=x=>+x.replace(/[^\d.]/g,"");setHtml(n,cgMotion.roll(p,t,v(t)>=v(p)))}})}
function wvKey(r){return r.getAttribute("data-s")}
const watchWl=()=>{const box=document.querySelector(".cg-wl");if(!box)return;
  rollIn(box,".wl-r",r=>{const g=r.querySelector("[data-go]");return g&&"wl:"+g.getAttribute("data-go")},".wl-p",n=>n.firstChild&&n.firstChild.nodeType===3?n.firstChild.nodeValue:"",(n,h)=>{const s=document.createElement("span");s.innerHTML=h;n.replaceChild(s,n.firstChild)})};
let busy=false;const mo=new MutationObserver(()=>{if(busy)return;busy=true;try{rollIn(document.getElementById("wv"),".wv-r",wvKey,".wv-p",n=>n.textContent,(n,h)=>{n.innerHTML=h});watchWl()}finally{mo.takeRecords();busy=false}});
document.addEventListener("DOMContentLoaded",()=>mo.observe(document.body,{childList:true,subtree:true}));

/* ---------- 4. a switch that turns on pops ---------- */
const POP=".cg-sc button,.tvb-b,.tvb-lg,.mo-c,.chip,#cg-lvlm button,.cg-rp button,#cg-thm,#cg-cty,#cg-cty2,.pk-b";
document.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest(POP);if(!t||still())return;
  requestAnimationFrame(()=>{const el=t.isConnected?t:null;if(!el)return;el.classList.remove("pg-pop");void el.offsetWidth;el.classList.add("pg-pop");setTimeout(()=>el.classList.remove("pg-pop"),500)})},true);

/* ---------- 5. drag to reorder: hold a coin row for a moment, then move it up or down ---------- */
function dragList(boxSel,rowSel,drop){let st=null,tm=0,eat=false;
  const rows=box=>[...box.querySelectorAll(rowSel)];
  const end=ok=>{clearTimeout(tm);if(!st)return;const s=st;st=null;document.body.classList.remove("pg-dragging");
    if(!s.on)return;eat=true;setTimeout(()=>eat=false,350);
    s.rows.forEach(r=>{r.style.transform="";r.classList.remove("pg-sh","pg-dr")});
    if(ok&&s.to!==s.from)drop(s.box,s.from,s.to,s.rows)};
  document.addEventListener("pointerdown",e=>{const box=e.target.closest&&e.target.closest(boxSel),row=box&&e.target.closest(rowSel);
    if(!row||e.target.closest(".wl-x,.wl-mv"))return;const R=rows(box);
    st={box,row,rows:R,from:R.indexOf(row),to:R.indexOf(row),y0:e.clientY,x0:e.clientX,on:false,h:row.getBoundingClientRect().height+parseFloat(getComputedStyle(row).marginBottom||0)};
    tm=setTimeout(()=>{if(!st)return;st.on=true;document.body.classList.add("pg-dragging");row.classList.add("pg-dr","pg-hold");
      R.forEach(r=>{if(r!==row)r.classList.add("pg-sh")});try{if(navigator.vibrate)navigator.vibrate(8)}catch(x){}},380)},true);
  document.addEventListener("pointermove",e=>{if(!st)return;const dy=e.clientY-st.y0;
    if(!st.on){if(Math.abs(dy)>8||Math.abs(e.clientX-st.x0)>8){clearTimeout(tm);st=null}return}
    st.row.style.transform=`translateY(${dy}px)`;const n=st.rows.length;let to=Math.max(0,Math.min(n-1,st.from+Math.round(dy/st.h)));st.to=to;
    st.rows.forEach((r,i)=>{if(r===st.row)return;let s=0;if(st.from<to&&i>st.from&&i<=to)s=-st.h;if(st.from>to&&i<st.from&&i>=to)s=st.h;r.style.transform=s?`translateY(${s}px)`:""})},true);
  document.addEventListener("touchmove",e=>{if(st&&st.on)e.preventDefault()},{passive:false,capture:true});
  document.addEventListener("pointerup",()=>end(true),true);document.addEventListener("pointercancel",()=>end(false),true);
  document.addEventListener("click",e=>{if(eat&&e.isTrusted&&e.target.closest&&e.target.closest(boxSel)){e.stopPropagation();e.preventDefault();eat=false}},true);
  document.addEventListener("contextmenu",e=>{if(st)e.preventDefault()},true)}
// the watchlist sheet: the site's own move-up buttons do the moving, so the list is saved and the coin wheel follows
dragList(".cg-wl .wl-rows",".wl-r",(box,from,to)=>{
  const up=i=>{const b=document.querySelector(`.cg-wl [data-up="${i}"]`);if(b)b.click()};
  if(to<from)for(let i=from;i>to;i--)up(i);else for(let i=from+1;i<=to;i++)up(i)});
// Markets › Watchlist: the list in the settings is changed and saved, and the rows stay where they were dropped
dragList("#wv .wv-l",".wv-r",(box,from,to,R)=>{const G=window.CG;if(!G)return;const L=G.S.wls[G.S.wi].s,[k]=L.splice(from,1);L.splice(to,0,k);G.quiet();
  const row=R[from];if(to<from)box.insertBefore(row,R[to]);else box.insertBefore(row,R[to].nextSibling)});
})();
