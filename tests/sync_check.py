"""Nostr sync check with two devices and a fake relay: settings made on one device must reach a new device on sign-in and
must not be replaced by the new device's defaults (bug fixed Dec 15). Run: python3 tests/sync_check.py"""
import asyncio,json,sys,subprocess,time
from playwright.async_api import async_playwright
import os,socket
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));pre="ig" if os.path.exists(os.path.join(root,"scripts","india_alerts.py")) else "cg"
_s=socket.socket();_s.bind(("127.0.0.1",0));port=str(_s.getsockname()[1]);_s.close();G="CG" if pre=="cg" else "IG";SY="cgSync" if pre=="cg" else "igSync"
src=open(root+"/tests/ui_check.py").read().split("async def main")[0]
U={"__file__":root+"/tests/ui_check.py"};exec(src,U)
srv=subprocess.Popen([sys.executable,"-m","http.server",port,"--bind","127.0.0.1","-d",root],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
STORE={};RES=[]
FAKE="""(()=>{class FWS{constructor(u){this.url=u;this.readyState=0;setTimeout(()=>{this.readyState=1;this.onopen&&this.onopen()},20)}
 send(m){window.__relay(this.url,m).then(rs=>rs.forEach((x,i)=>setTimeout(()=>this.onmessage&&this.onmessage({data:JSON.stringify(x)}),10+i)))}
 close(){this.readyState=3;setTimeout(()=>this.onclose&&this.onclose(),10)}}
 window.WebSocket=new Proxy(window.WebSocket,{construct(T,a){return /binance|coinbase/.test(a[0])?new T(...a):new FWS(a[0])}})})();"""
async def relay(url,m):
    d=json.loads(m);st=STORE.setdefault(url,{})
    if d[0]=="EVENT":
        e=d[1];k=(e["kind"],e["pubkey"],next((t[1] for t in e["tags"] if t[0]=="d"),""))
        if k not in st or st[k]["created_at"]<=e["created_at"]: st[k]=e
        return [["OK",e["id"],True,""]]
    if d[0]=="REQ":
        f=d[2];out=[["EVENT",d[1],e] for e in st.values() if not f.get("since") or e["created_at"]>=f["since"]]
        return out+[["EOSE",d[1]]]
    return []
async def device(b,name,signin,pre_inds=None):
    ctx=await b.new_context(viewport={"width":393,"height":852},is_mobile=True,has_touch=True)
    pg=await ctx.new_page();errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
    await pg.expose_function("__relay",relay);await pg.add_init_script(FAKE)
    seen=set();pg._seen=seen;await pg.route("**/*",lambda r:U["route"](r,seen))
    await pg.goto(f"http://127.0.0.1:{port}/"+("#chart" if pre=="ig" else ""))
    await pg.wait_for_function("window.CH&&CH.bars&&CH.bars.length>50",timeout=20000);await pg.wait_for_timeout(800)
    return ctx,pg,errs
KEY="2"*64
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch()
        # phone: signed in, adds RSI with a custom colour and thickness, saves
        ctx,ph,e1=await device(b,"phone",True)
        await ph.evaluate(f"localStorage.setItem('{pre}-nostr',JSON.stringify({{mode:'local',nsec:'{KEY}',remember:true}}))")
        ph._seen.clear();await ph.reload();await ph.wait_for_function("window.CH&&CH.bars&&CH.bars.length>50",timeout=20000);await ph.wait_for_timeout(2500)
        await ph.evaluate(f"(()=>{{{G}.S.inds.push({{u:777,id:'rsi',c:['#ff00ff','#00ff00'],w:[3,3]}});}})()");await ph.click("#cg-gann");await ph.wait_for_timeout(300)
        await ph.click(".ns-chip");await ph.wait_for_timeout(4000)
        print("phone RSI:",await ph.evaluate(f"JSON.stringify({G}.S.inds.filter(z=>z.id==='rsi').map(z=>[z.c,z.w]))"))
        # mac: fresh device, no RSI, makes a change first (newer timestamp), then signs in
        ctx2,mac,e2=await device(b,"mac",False)
        await mac.click("#cg-gann");await mac.wait_for_timeout(300)
        await mac.evaluate(f"{SY}.open()");await mac.wait_for_timeout(300)
        await mac.fill("#n-nsec",KEY);await mac.click("#n-login");await mac.wait_for_timeout(5000)
        0 and print("store",{u:len(v) for u,v in STORE.items()}, "mac status",await mac.evaluate(f"JSON.stringify([{SY}._ns.status,{SY}._ns.pk&&1,{SY}._ns.merge])"))
        m=await mac.evaluate(f"JSON.stringify({G}.S.inds.filter(z=>z.id==='rsi').map(z=>[z.c,z.w]))");print("new device RSI after sign-in:",m);RES.append(m)
        await ph.evaluate(f"{SY}.open&&0");ph._seen.clear();await ph.reload();await ph.wait_for_function("window.CH&&CH.bars&&CH.bars.length>50",timeout=20000);await ph.wait_for_timeout(4000)
        p=await ph.evaluate(f"JSON.stringify({G}.S.inds.filter(z=>z.id==='rsi').map(z=>[z.c,z.w]))");print("first device RSI after that:",p);RES.append(p)
        print("errors",e1[:2],e2[:2])
        await b.close()
    srv.terminate()
asyncio.run(main())
want='[[["#ff00ff","#00ff00"],[3,3]]]'
ok=len(RES)==2 and all(r==want for r in RES)
print("PASS sync keeps settings across devices" if ok else "FAIL sync lost settings: "+str(RES));sys.exit(0 if ok else 1)
