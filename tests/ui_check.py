import os
"""UI regression checks for the Gann chart tab (Crypto Gann and India Gann).
Runs the site from this folder with sample candles (no network), then checks the things that broke before:
the 18-bar space right of the latest candle, the bottom bar fitting on small phones, panel heights,
RSI's 20-80 view and console errors. Run: python3 tests/ui_check.py   (needs: pip install playwright; playwright install chromium)
Exit code 1 if any check fails. The same checks run on every pull request (.github/workflows/ui-check.yml)."""
import asyncio, json, os, subprocess, sys, time, datetime as dt, socket
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "india" if os.path.exists(os.path.join(ROOT, "scripts", "india_alerts.py")) else "crypto"
G, PRE = ("IG", "ig") if SITE == "india" else ("CG", "cg")
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
fails = []

def ok(cond, what):
    print(("PASS " if cond else "FAIL ") + what)
    if not cond: fails.append(what)

def binance(interval, limit):
    sec = {"1m":60,"5m":300,"15m":900,"30m":1800,"1h":3600,"2h":7200,"4h":14400,"1d":86400,"3d":259200,"1w":604800}.get(interval, 86400)
    now = int(time.time()); last = now - now % sec
    if interval == "1w": last -= ((last // 86400 + 3) % 7) * 86400
    if interval == "1M":
        d = dt.datetime.now(dt.timezone.utc); y, m = d.year, d.month; ts = []
        for _ in range(limit):
            ts.append(int(dt.datetime(y, m, 1, tzinfo=dt.timezone.utc).timestamp())); m -= 1
            if m == 0: m, y = 12, y - 1
        ts = ts[::-1]
    else: ts = [last - sec * (limit - 1 - i) for i in range(limit)]
    rows, p = [], 90000.0
    for i, t in enumerate(ts):
        o = p; c = p * (1 + 0.005 * ((i * 7) % 5 - 2)); p = c
        rows.append([t*1000, str(o), str(max(o,c)*1.004), str(min(o,c)*.996), str(c), "10", t*1000+sec*1000-1, "0", 1, "0", "0", "0"])
    return rows

def upstox(u, n):
    now = dt.datetime.now(IST); out = []
    if u in ("minutes", "hours"):
        step = n * (60 if u == "hours" else 1); d = now.date()
        while len(out) < 300:
            if d.weekday() < 5:
                t = dt.datetime(d.year, d.month, d.day, 9, 15, tzinfo=IST); day = []
                while t.hour * 60 + t.minute < 930:
                    if t <= now: day.append(t)
                    t += dt.timedelta(minutes=step)
                out += day[::-1]
            d -= dt.timedelta(days=1)
    elif u == "days":
        d = now.date() - dt.timedelta(days=1)
        while len(out) < 300:
            if d.weekday() < 5: out.append(dt.datetime(d.year, d.month, d.day, tzinfo=IST))
            d -= dt.timedelta(days=1)
    elif u == "weeks":
        d = now.date() - dt.timedelta(days=now.weekday())
        for _ in range(200): out.append(dt.datetime(d.year, d.month, d.day, tzinfo=IST)); d -= dt.timedelta(days=7)
    else:
        y, m = now.year, now.month
        for _ in range(150):
            out.append(dt.datetime(y, m, 1, tzinfo=IST)); m -= 1
            if m == 0: m, y = 12, y - 1
    rows, p = [], 26000.0
    for i, t in enumerate(out):
        o = p; c = p * (1 + 0.004 * ((i * 7) % 5 - 2)); rows.append([t.isoformat(), o, max(o,c)*1.002, min(o,c)*.998, c, 1000, 0]); p = c
    return rows

async def route(r, seen):
    u = r.request.url
    if u.startswith("http://127.0.0.1"): return await r.continue_()
    if "syms.json" in u:  # India's stock list (a small sample)
        rows = [["NIFTY 50","Nifty 50","NSE_INDEX|Nifty 50","I"],["NIFTY BANK","Nifty Bank","NSE_INDEX|Nifty Bank","I"],["RELIANCE","Reliance Industries","NSE_EQ|INE002A01018","N"],["TCS","Tata Consultancy Services","NSE_EQ|INE467B01029","N"]]
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps({"asof":"2026-12-14","cols":["sym","name","key","ex"],"rows":rows}))
    if "ticker/price" in u:  # Binance coin list (a small sample)
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps([{"symbol":s,"price":"1"} for s in ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT"]]))
    if "klines" in u:
        q = dict(x.split("=") for x in u.split("?")[1].split("&"))
        if "endTime" in q: return await r.fulfill(status=200, content_type="application/json", body="[]")
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps(binance(q["interval"], min(int(q.get("limit", "500")), 500))))
    if "api.upstox.com" in u:
        parts = u.split("historical-candle/")[1].split("/")
        if parts[0] == "intraday": return await r.fulfill(status=200, content_type="application/json", body='{"data":{"candles":[]}}')
        key = (parts[1], parts[2]); body = {"data": {"candles": [] if key in seen and parts[1] != "days" else upstox(parts[1], int(parts[2]))}}; seen.add(key)
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    return await r.abort()

async def page(pw, w, h, port):
    b = await pw.chromium.launch()
    pg = await b.new_page(viewport={"width": w, "height": h}, is_mobile=True, has_touch=True)
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); seen = set()
    await pg.route("**/*", lambda r: route(r, seen))
    await pg.goto(f"http://127.0.0.1:{port}/" + ("#chart" if SITE == "india" else ""))
    await pg.wait_for_function("window.CH&&CH.bars&&CH.bars.length>50&&CH.chart", timeout=20000)
    await pg.wait_for_timeout(800)
    return b, pg, errs, seen

GAP = "(()=>{const r=CH.chart.timeScale().getVisibleLogicalRange();return r?Math.round(r.to-(CH.bars.length-1)):null})()"
NEW = "(()=>{const a=CH.bars,l=a[a.length-1],s=l.time-a[a.length-2].time;return {...l,time:l.time+s,ot:(l.ot||0)+s*1000}})()"

async def main():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "-d", ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as pw:
            b, pg, errs, seen = await page(pw, 393, 852, port)
            ok(await pg.evaluate(GAP) == 18, "18 bars of space right of the latest candle on opening")
            for k in ["4h", "1w", "1d"]:
                await pg.evaluate(f"window.__{PRE}SetTf('{k}')"); await pg.wait_for_timeout(2000)
                ok(await pg.evaluate(GAP) == 18, f"space stays 18 bars after switching to {k}")
            for _ in range(3):
                await pg.evaluate(f"(()=>{{CH.bars.push({NEW});window.__{PRE}Redraw()}})()"); await pg.wait_for_timeout(150)
            ok(await pg.evaluate(GAP) == 18, "space stays 18 bars when newer candles are loaded")
            await pg.evaluate(f"window.__{PRE}Push({NEW})"); await pg.wait_for_timeout(300)
            ok(await pg.evaluate(GAP) == 18, "space stays 18 bars when a live candle starts")
            for sel in ["#cg-rsi", "#cg-rsi", "#cg-gann", "[data-sc=auto]", "[data-sc=log]", "[data-sc=log]"]:
                await pg.click(sel); await pg.wait_for_timeout(350)
            ok(await pg.evaluate(GAP) == 18, "space stays 18 bars after RSI on and off, Cubes, Auto and Log")
            # RSI opens at 20-80
            # Dec 21: the RSI button steps RSI only, MACD only, both, off. After the two taps above MACD shows; three more taps: both, off, RSI only
            vis = "(id=>{G}.S.inds.filter(z=>z.id===id).some(z=>!z.hide))".replace("{G}", G)
            ok(await pg.evaluate(f"[{vis}('rsi'),{vis}('macd'),document.querySelector('#cg-rsi').textContent].join()") == "false,true,MACD", "RSI button, 2nd tap: MACD only")
            await pg.click("#cg-rsi"); await pg.wait_for_timeout(500)
            ok(await pg.evaluate(f"[{vis}('rsi'),{vis}('macd'),document.querySelector('#cg-rsi').textContent].join()") == "true,true,R+M", "RSI button, 3rd tap: both")
            await pg.click("#cg-rsi"); await pg.wait_for_timeout(500)
            ok(await pg.evaluate(f"[{vis}('rsi'),{vis}('macd'),document.querySelector('#cg-rsi').textContent].join()") == "false,false,RSI", "RSI button, 4th tap: neither")
            await pg.click("#cg-rsi"); await pg.wait_for_timeout(700)
            ok(await pg.evaluate(f"[{vis}('rsi'),{vis}('macd')].join()") == "true,false", "RSI button, 5th tap: RSI only again")
            rg = await pg.evaluate(f"(()=>{{const x={G}.S.inds.find(z=>z.id==='rsi');const r=x&&x._s&&x._s[0].priceScale().getVisibleRange();return r?[Math.round(r.from),Math.round(r.to)]:null}})()")
            ok(rg == [10, 90], f"RSI opens at 10-90 (got {rg})")
            # Dec 21: drawings on RSI and other lower panels: each panel has its own drawing layer
            ok(await pg.evaluate("CH.dps&&[...CH.dps.keys()].length>=2"), "RSI's panel has a drawing layer of its own")
            # Dec 21 ("it just draws a little bit, and then stops"): while drawing or with a drawing selected, the browser leaves the chart's touches alone
            ta = await pg.evaluate("(()=>{const c=document.querySelector('#cg-chart'),a=getComputedStyle(c).touchAction;c.classList.add('dsel');const b=getComputedStyle(c).touchAction;c.classList.remove('dsel');return a+','+b})()")
            ok(ta == "auto,none", f"chart keeps touches from the browser only while drawing (got {ta})")
            # Dec 21: every card has the swipe-down bar on touch screens
            await pg.click("#cg-more"); await pg.wait_for_timeout(400)
            ok(await pg.evaluate("!!document.querySelector('.cg-sheet .cg-sh .cg-grab')"), "cards have the swipe-down bar")
            await pg.evaluate("document.querySelector('.cg-sheet .cg-x').click()"); await pg.wait_for_timeout(400)
            # Dec 21: a bottom-row button shows or hides every drawing; the magnet shows there only while drawing, and is on when the tools open
            ok(await pg.evaluate("document.querySelector('#cg-mag').hidden"), "magnet button hidden while not drawing")
            await pg.click("#cg-dv"); await pg.wait_for_timeout(200)
            ok(await pg.evaluate("CH.draw.hide===true"), "drawings button hides drawings")
            await pg.click("#cg-dv"); await pg.wait_for_timeout(200)
            ok(await pg.evaluate("CH.draw.hide===false"), "drawings button shows them again")
            # panel height doesn't change when dragging a panel's price column
            H = "[...document.querySelectorAll('#cg-chart table tr')].map(t=>Math.round(t.getBoundingClientRect().height))"
            rows = await pg.evaluate("[...document.querySelectorAll('#cg-chart table tr')].map(t=>{const r=t.getBoundingClientRect();return[r.top,r.bottom]})")
            h0 = await pg.evaluate(H); bb = await pg.locator("#cg-chart").bounding_box()
            if len(rows) >= 3:
                x = bb["x"] + bb["width"] - 25; y = (rows[2][0] + rows[2][1]) / 2
                for _ in range(4):
                    await pg.mouse.move(x, y); await pg.mouse.down()
                    for k in range(1, 7): await pg.mouse.move(x, y + k * 4); await pg.wait_for_timeout(10)
                    await pg.mouse.up(); await pg.wait_for_timeout(200)
                ok(await pg.evaluate(H) == h0, "dragging a panel's price column doesn't change panel heights")
            # the alert + shows only while a finger is on the chart, at 16 px, and goes about 1.2 s after the finger lifts
            cdp = await pg.context.new_cdp_session(pg); bb = await pg.locator("#cg-chart").bounding_box()
            x0, y0 = bb["x"] + bb["width"] * 0.45, bb["y"] + bb["height"] * 0.3
            T = lambda t, x, y: cdp.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": [] if t == "touchEnd" else [{"x": x, "y": y}]})
            await T("touchStart", x0, y0); await pg.wait_for_timeout(700)
            for k in range(1, 6): await T("touchMove", x0, y0 + k * 6); await pg.wait_for_timeout(40)
            st = await pg.evaluate("(()=>{const p=document.querySelector('.cg-al-plus');return p?[p.classList.contains('on'),Math.round(p.getBoundingClientRect().width)]:null})()")
            ok(st is not None and st[0] and st[1] <= 17, f"alert + shows while the finger is on the chart, 16 px (got {st})")
            await T("touchEnd", 0, 0); await pg.wait_for_timeout(1700)
            gone = await pg.evaluate("!document.querySelector('.cg-al-plus.on')")
            ok(gone, "alert + goes after the finger lifts")
            # swipe the coin/stock wheel left or right: the card lists the watchlists, the list changes and its first symbol opens
            WH_ = "#cg-swheel" if SITE == "india" else "#cg-symw"; WI_ = "wlc" if SITE == "india" else "wi"
            first_js = "(l=>l.length?(l[0].key||l[0]):null)"
            await pg.evaluate(f"(()=>{{const S={G}.S;S.wls.splice(S.{WI_}+1,0," + ("{n:'Test list',s:[{sym:'TCS',name:'TCS',key:'NSE_EQ|INE467B01029',ex:'N'}]}" if SITE == "india" else "{n:'Test list',s:['ETHUSDT']}") + ")})()")
            bb = await pg.evaluate(f"(()=>{{const r=document.querySelector('{WH_}').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]}})()")
            async def swipe(dx):
                await T("touchStart", bb[0], bb[1]); await pg.wait_for_timeout(80)
                for k in range(1, 9): await T("touchMove", bb[0] + dx * k / 8, bb[1] + 2); await pg.wait_for_timeout(40)
                card = await pg.evaluate("(()=>{const v=document.querySelector('#cg-whov.on');return v?[...v.querySelectorAll('.whov-r.on')].map(x=>x.textContent).join('|'):null})()")
                await T("touchEnd", 0, 0); await pg.wait_for_timeout(900)
                return card
            i0 = await pg.evaluate(f"{G}.S.{WI_}"); n0 = await pg.evaluate(f"{G}.S.wls.length")
            card = await swipe(-19)
            i1 = await pg.evaluate(f"{G}.S.{WI_}")
            ok(i1 == (i0 + 1) % n0, f"swipe left on the wheel goes to the next watchlist ({i0} to {i1} of {n0})")
            nm = await pg.evaluate(f"{G}.S.wls[{G}.S.{WI_}].n")
            ok(card == nm, f"the card shows the watchlist name while swiping (got {card!r}, want {nm!r})")
            exp = await pg.evaluate(f"(()=>{{const S={G}.S,l=S.wls[S.{WI_}].s;return l.length?(l[0].key||l[0]):null}})()")
            cur = await pg.evaluate(f"(()=>{{const y={G}.S.sym;return y.key||y}})()")
            ok(exp is None or cur == exp, f"the first symbol of the new list opens (got {cur}, want {exp})")
            await swipe(19)
            ok(await pg.evaluate(f"{G}.S.{WI_}") == i0, "swipe right goes back to the previous watchlist")
            if SITE != "india":
                # Dec 29 (as India PR 137): a tap on the coin wheel with a little finger movement opens the list and keeps the coin
                async def vtap(dy):
                    k0 = await pg.evaluate(f"{G}.S.sym")
                    await T("touchStart", bb[0], bb[1]); await pg.wait_for_timeout(60)
                    for k in range(1, 5): await T("touchMove", bb[0] + 1, bb[1] + dy * k / 4); await pg.wait_for_timeout(30)
                    await T("touchEnd", 0, 0); await pg.wait_for_timeout(700)
                    r = await pg.evaluate(f"[!!document.querySelector('.cg-wl'),{G}.S.sym]")
                    await pg.evaluate(f"{G}.closeSheet(true)"); await pg.wait_for_timeout(400)
                    return [r[0], r[1] == k0]
                k_start = await pg.evaluate(f"{G}.S.sym")
                vt1 = await vtap(10)
                ok(vt1 == [True, True], f"a shaky tap on the coin wheel opens the list, same coin (got {vt1})")
                vt3 = await vtap(-48)
                ok(vt3 == [False, False], f"a real swipe on the coin wheel still moves to the next coin (got {vt3})")
                vt4 = await vtap(48)  # back to the coin the later checks expect
                ok(vt4 == [False, False] and await pg.evaluate(f"{G}.S.sym") == k_start, f"a swipe the other way goes back to the first coin (got {vt4})")
            # Cubes switch off above 1W by themselves (Dec 28; was above 1D) and come back on 1D
            cu = await pg.evaluate("(async()=>{const G=window.CG,S=G.S,w=()=>new Promise(r=>setTimeout(r,1200)),on=()=>S.inds.some(x=>x.id==='gann'&&!x.hide);G.setTf('1d');await w();if(!on()){document.querySelector('#cg-gann').click();await w()}const a=on();G.setTf('1M');await w();const b=on();G.setTf('1d');await w();const c=on();G.setTf('1M');await w();document.querySelector('#cg-gann').click();await w();document.querySelector('#cg-gann').click();await w();G.setTf('1d');await w();return[a,b,c,on()]})()")
            ok(cu[0] and not cu[1] and cu[2], f"cubes off on 1M, back on 1D (got {cu})")
            # Dec 28: 1W primary only, 3D and 1D primary and secondary, 4H and below all (squares not counted)
            ct = await pg.evaluate("(async()=>{const G=window.CG,w=()=>new Promise(r=>setTimeout(r,1200)),c=()=>(G.gLv()||[]).filter(x=>x<3);G.setTf('1d');await w();if(!(G.gLv()||[]).length){document.querySelector('#cg-gann').click();await w()}const o={},g=G.S.inds.find(x=>x.id==='gann'&&!x.hide),op=g&&g.p;for(const k of ['1w','3d','1d','4h','1h']){G.setTf(k);await w();o[k]=c();if(g)g.p={...(op||{}),SQ:true};o[k+'q']=(G.gLv()||[]).filter(x=>x>=3&&x<=5).length;if(g)g.p=op}G.setTf('1d');await w();return o})()")
            ok(ct.get("1wq") == 0 and ct.get("3dq") == 0 and ct.get("1dq") == 0 and ct.get("4hq", 0) > 0 and ct.get("1hq", 0) > 0, f"squares only where tertiary cubes show: none on 1W, 3D, 1D; there on 4H, 1H (got {ct})")
            ok(ct.get("1w") == [0] and ct.get("3d") == [0, 1] and ct.get("1d") == [0, 1] and ct.get("4h") == [0, 1, 2] and ct.get("1h") == [0, 1, 2], f"cubes by timeframe: 1W primary, 3D/1D +secondary, 4H/1H all (got {ct})")
            # Dec 28: the Lvl button opens a menu: Lvl1 (this week's daily opens only), Lvl2 (plus day/week/month), Lvl3 (all), Off
            lv = await pg.evaluate("(async()=>{const G=window.CG,b=document.querySelector('#cg-lvl'),w=()=>new Promise(r=>setTimeout(r,1500)),out=[];G.setTf('1h');await w();const mi=async s=>{if(!document.querySelector('#cg-lvlm'))b.click();await new Promise(r=>setTimeout(r,150));document.querySelector('#cg-lvlm '+s).click();await w()};if(b.classList.contains('on'))await mi('[data-lv=\\'0\\']');const wd=x=>/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) [OHL]$/.test(x);for(const n of [1,2,3]){await mi('[data-lv=\\''+n+'\\']');const L=G.kpLabs();out.push([b.textContent.trim(),b.classList.contains('on'),L.length,L.filter(wd).length,L.filter(x=>!wd(x)&&!/^P?[DWM][OHLC]$/.test(x)).length])}await mi('[data-lv=\\'0\\']');out.push([b.textContent.trim(),b.classList.contains('on'),0,0,0,!!document.querySelector('#cg-lvlm')]);G.setTf('1d');await w();return out})()")
            ok(lv[0][0] == "Lvl1" and lv[0][2] > 0 and lv[0][2] == lv[0][3] and lv[1][0] == "Lvl2" and lv[1][3] == lv[0][3] and lv[1][4] == 0 and lv[1][2] > lv[0][2] and lv[2][0] == "Lvl3" and lv[2][3] == 0 and lv[2][4] > 0 and not lv[3][1] and not lv[3][5], f"Lvl menu: week's daily opens, then +day/week/month, then all, then Off closes it (got {lv})")
            # Dec 28: the D W M Q Y chips work on any timeframe: on 1W, W gives this week plus the last 7 weeks, M the months too
            # (gap settings 0 = every line); by default lines of another period within 1% give way to the newer or bigger one
            ck = await pg.evaluate("(async()=>{const G=window.CG,b=document.querySelector('#cg-lvl'),w=()=>new Promise(r=>setTimeout(r,1500));G.setTf('1w');await w();const mi=async s=>{if(!document.querySelector('#cg-lvlm'))b.click();await new Promise(r=>setTimeout(r,150));document.querySelector('#cg-lvlm '+s).click();await w()};await mi('[data-lk=W]');const g=G.S.inds.find(x=>x.id==='lvl');g.p={...(g.p||{}),cGap:0,bGap:0};CH.kp.k=null;CH.kp.req&&CH.kp.req();await w();const a=G.kpLabs(),t1=b.textContent.trim();await mi('[data-lk=M]');const c=G.kpLabs(),t2=b.textContent.trim(),nAll=CH.kp.lv.filter(l=>l.ck).length;delete g.p.cGap;delete g.p.bGap;CH.kp.k=null;CH.kp.req&&CH.kp.req();await w();const C=CH.kp.lv.filter(l=>l.ck&&l.ci>0);let mg=0;for(let i=0;i<C.length;i++)for(let j=i+1;j<C.length;j++){const x=C[i],y=C[j];const kd=l=>l.hl?l.lab.slice(-1):'OC';if(kd(x)===kd(y)&&Math.abs(x.p-y.p)<=Math.max(x.p,y.p)*(!x.hl&&!y.hl||(x.ci===y.ci&&x.ag<=3&&y.ag<=3)?.005:.01)&&!(x.ci===y.ci&&x.s===y.s)&&x.ci!==4&&y.ci!==4&&(()=>{const RK={1:1,2:2,3:3,5:4,4:5},L=RK[x.ci]!==RK[y.ci]?(RK[x.ci]<RK[y.ci]?x:y):(x.ag>=y.ag?x:y);return L.ag>1})())mg++}const nThin=C.length,rec=C.filter(l=>l.ci===1&&l.ag<=1).length;await mi('[data-lv=\\'0\\']');G.setTf('1d');await w();return[t1,a.filter(x=>/^W-[1-7] [OHLC]$/.test(x)).length,a.filter(x=>/^W[OHL]$/.test(x)).length,t2,c.filter(x=>/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [OHLC]$/.test(x)).length,c.filter(x=>/^W-/.test(x)).length,nThin,mg,nAll,rec]})()")
            ok(ck[0] == "W" and ck[1] >= 21 and ck[2] == 3 and ck[3] == "WM" and ck[4] >= 21 and ck[5] >= 21, f"Lvl chips: W on 1W gives this week and the last 7 weeks, M adds the last 7 months (got {ck[:6]})")
            ok(ck[9] >= 6, f"Lvl chips: this week's and last week's lines always stay (got {ck[9]})")
            ok(0 < ck[6] <= ck[8] and ck[7] == 0, f"Lvl chips: week and month lines within 1% of another period's line give way to the newer or bigger one (got {ck[6]} of {ck[8]} lines, {ck[7]} clashes)")
            # Dec 28: with D on, every day open of the last 7 days stays; only day highs, lows and closes give way (0.33%)
            dk = await pg.evaluate("(async()=>{const G=window.CG,b=document.querySelector('#cg-lvl'),w=()=>new Promise(r=>setTimeout(r,1500));G.setTf('4h');await w();const mi=async s=>{if(!document.querySelector('#cg-lvlm'))b.click();await new Promise(r=>setTimeout(r,150));document.querySelector('#cg-lvlm '+s).click();await w()};await mi('[data-lk=D]');const L=G.kpLabs(),D=CH.kp.lv.filter(l=>l.ck&&l.ci===0),dop=D.length&&D.every(l=>l.cur?(l.op===.7&&l.cc==='#4fc3f7'):(l.op===.3&&!l.cc))&&D.some(l=>l.cur);const o=L.filter(x=>/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) O$/.test(x)||x==='DO').length;await mi('[data-lk=D]');await mi('[data-lk=H]');const hL=G.kpLabs().filter(x=>/^(6M[OHL]|H[12]'\\d\\d [OHLC])$/.test(x)).length,hb=b.textContent.trim();await mi('[data-lv=\\'0\\']');G.setTf('1d');await w();return[o,L.length,hL,hb,dop]})()")
            ok(dk[0] == 8, f"Lvl D chip keeps every day open (today and the last 7 days) (got {dk})")
            ok(dk[2] >= 3 and dk[3] == "H", f"Lvl H chip draws half-year lines (got {dk})")
            ok(dk[4] is True, f"Lvl D chip: today's lines light blue at 70%, older days at 30% (got {dk})")
            # Dec 30: bar replay starts at a candle, steps, keeps only the primary cube, and closes back to the live chart
            rp = await pg.evaluate("(async()=>{const G=window.CG,w=t=>new Promise(r=>setTimeout(r,t));G.setTf('1h');await w(1800);const ot=CH.bars[300].ot;G.rp.start(ot);await w(1800);const a=[CH.bars.length,CH.bars[CH.bars.length-1].ot===ot,CH.src,G.gTier(),!!(CH.ws||CH.poll),!document.querySelector('#cg-rp').hidden];await G.rp.step(1);await w(200);const b=CH.bars.length;await G.rp.step(-1);await w(200);const c=CH.bars.length;G.rp.exit();await w(1800);const d=[CH.src,CH.bars.length,document.querySelector('#cg-rp').hidden];G.setTf('1d');await w(1500);return[a,b,c,d]})()")
            ok(rp[0][0] == 301 and rp[0][1] and rp[0][2] == "Replay" and rp[0][3] == 0 and not rp[0][4] and rp[0][5] and rp[1] == 302 and rp[2] == 301 and rp[3][0] != "Replay" and rp[3][1] > 301 and rp[3][2], f"bar replay starts at the candle, steps forward and back, primary cube only, live feed off, closes back to live (got {rp})")
            # Jan 2: Astro events load from astro.json, nothing shows until a planet is picked, picked ones draw, and it removes cleanly
            ax = await pg.evaluate("(async()=>{const G=window.CG,w=()=>new Promise(r=>setTimeout(r,1200));G.setTf('1w');await w();const i=G.addInd('astro');await w();G.closeSheet&&G.closeSheet();await w();const n0=G.astro().n;i.p={...(i.p||{}),sMa:true,sMe:true,aOut:true,iSa:true,eS:true,mPg:true};G.quiet&&G.quiet();CH.ap.k=null;CH.ap.req&&CH.ap.req();await w();const a=G.astro(),pg1=CH.ap.ev.some(e=>/perigee/.test(e.full));G.setTf('1d');await w();CH.ap.k=null;CH.ap.req&&CH.ap.req();await w();const pg2=CH.ap.ev.some(e=>/perigee/.test(e.full));const del=document.querySelector('#cg-legend [data-del=\\''+i.u+'\\']');del&&del.click();await w();return[n0,a.n,a.hit,pg1,pg2,!!CH.apOn]})()")
            ok(ax[0] == 0 and ax[1] > 50 and ax[2] > 0 and not ax[3] and ax[4] and not ax[5], f"Astro: off until picked, picked events draw, Moon perigee only on 1D and below, removes cleanly (got {ax})")
            # Invert and RSI keep a gap, and a button press fires the haptic
            gp = await pg.evaluate("(()=>{const a=document.querySelector('#cg-sc [data-sc=inv]').getBoundingClientRect(),b=document.querySelector('#cg-rsi').getBoundingClientRect();let n=0;const o=navigator.vibrate;navigator.vibrate=()=>{n++;return true};document.querySelector('#cg-sc [data-sc=log]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));navigator.vibrate=o;return[b.left-a.right,n]})()")
            ok(gp[0] >= 6, f"Invert and RSI have a gap (got {gp[0]}px)")
            ok(gp[1] >= 1, f"a button press gives a haptic (got {gp[1]})")
            # Line chart: the shortcut gives a black line; the ••• menu switches it to blue and back
            lc_ = await pg.evaluate("(async()=>{const S=window.CG.S,w=()=>new Promise(r=>setTimeout(r,300)),b=document.querySelector('#cg-cty');if(S.type!=='line'){b.click();await w()}const c0=CH.main.options().color;document.querySelector('#cg-more').click();await w();document.querySelector('[data-lc=blue]').click();await w();const c1=CH.main.options().color;document.querySelector('[data-lc=black]').click();await w();const c2=CH.main.options().color;return[c0,c1,c2]})()")
            ok(lc_[0] == "#000000" and lc_[1] == "#2962ff" and lc_[2] == "#000000", f"line chart is black by default, blue and black switch in the menu (got {lc_})")
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
            await pg.evaluate("(()=>{const b=document.querySelector('#cg-cty');if(window.CG.S.type==='line')b.click()})()"); await pg.wait_for_timeout(400)
            # Key levels button: day, week, month and quarter levels appear, solid, 30% opaque, with an opacity slider in the settings
            # (on 4 hours: on the daily chart the day lines are left out, Dec 22)
            await pg.evaluate(f"window.__{PRE}SetTf('4h')"); await pg.wait_for_timeout(2000)
            await pg.click("#cg-lvl"); await pg.wait_for_timeout(400); await pg.click('#cg-lvlm [data-lv="3"]'); await pg.wait_for_timeout(2500); await pg.click("#cg-lvl"); await pg.wait_for_timeout(300)  # Dec 28: Lvl3 from the menu shows all levels; tapping Lvl again closes the menu
            n = await pg.evaluate("CH.kp&&CH.kp.lv?CH.kp.lv.length:0")
            # Dec 20: quarter and month lines always show (14); day and week lines only within 3% of the price, so their count depends on the candles
            ok(n >= 14, f"Key levels draw quarter and month lines, plus day and week lines near the price (got {n})")
            far = await pg.evaluate("(()=>{const lp=CH.bars[CH.bars.length-1].close;return CH.kp.lv.filter(l=>l.ci<=1&&l.lab[0]!=='P'&&!l.lab.includes('·')&&Math.abs(l.p-lp)>lp*.03+1e-9).length})()")
            ok(far == 0, f"no line of today or this week further than 3% from the price (got {far})")
            # Dec 21: yesterday's and last week's open, high, low and close always show
            pl = await pg.evaluate("CH.kp.lv.filter(l=>/^P[WD][OHLC]$/.test(l.lab)).map(l=>l.lab).sort().join(' ')")
            ok(set("PDH PDL PDO PWH PWL PWO".split()) <= set(pl.split()), f"last week and yesterday lines all show (got {pl})")
            # Dec 22: a last close that is this period's open is left out
            dup = await pg.evaluate("(()=>{const L=CH.kp.lv;return L.filter(l=>/^P[DWMQ]C$/.test(l.lab)&&L.some(m=>m.lab===l.lab[1]+'O'&&Math.abs(m.p-l.p)<=Math.abs(m.p)*1e-6)).length})()")
            ok(dup == 0, f"no last close on top of this period's open (got {dup})")
            # Dec 22: light/dark button at the chart's top right; the symbol's name is no longer in the top-left legend
            # Dec 22: the light/dark button and a candle/line button sit in the price column at the top
            await pg.wait_for_timeout(900)
            pc = await pg.evaluate("(()=>{const pl=document.querySelector('#cg-card .cg-plot').getBoundingClientRect(),w=CH.chart.priceScale('right',0).width(),r=['#cg-thm','#cg-cty'].map(s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return[Math.round(b.left-(pl.right-w)),Math.round(pl.right-b.right),Math.round(b.top-pl.top)]});return{w,r}})()")
            ok(pc["r"][0] and pc["r"][1] and all(x[0] >= 0 and x[1] >= 0 for x in pc["r"]) and pc["r"][1][2] > pc["r"][0][2], f"light/dark and candle/line buttons sit in the price column, one under the other (got {pc})")
            ct = await pg.evaluate(f"(async()=>{{const S={G}.S,b=document.querySelector('#cg-cty'),t0=S.type,w=()=>new Promise(r=>setTimeout(r,300));b.click();await w();const t1=S.type,l1=b.title;b.click();await w();return[t0,t1,S.type,l1,b.title]}})()")
            ok(ct[1] == "line" and ct[2] == ct[0] and ct[0] != "line" and ct[3] == "Candles", f"candle/line button switches to a line chart and back (got {ct})")
            # Dec 23: the same button at the top right of the first indicator panel, left of its number column
            await pg.evaluate("(()=>{const S=window.{G}.S;if(!S.inds.some(x=>!x.hide&&(window.IND.find(d=>d.id===x.id)||{}).group==='pane'))document.querySelector('#cg-rsi').click()})()".replace("{G}", G)); await pg.wait_for_timeout(1200)
            c2 = await pg.evaluate("(()=>{const e=document.querySelector('#cg-cty2');if(!e||e.hidden)return null;const b=e.getBoundingClientRect(),p=CH.chart.panes()[1].getHTMLElement().getBoundingClientRect(),pl=document.querySelector('#cg-card .cg-plot').getBoundingClientRect(),w=CH.chart.priceScale('right',0).width();return[Math.round(b.top-p.top),Math.round(pl.right-w-b.right)]})()")
            ok(c2 is not None and 0 <= c2[0] <= 20 and 0 <= c2[1] <= 20, f"second candle/line button sits at the top right of the indicator panel, left of its number column (got {c2})")
            c3 = await pg.evaluate("(async()=>{const S=window.{G}.S,b=document.querySelector('#cg-cty2'),t0=S.type,w=()=>new Promise(r=>setTimeout(r,300));b.click();await w();const t1=S.type,m=document.querySelector('#cg-cty').title;b.click();await w();return[t0,t1,S.type,m]})()".replace("{G}", G))
            ok(c3[1] == "line" and c3[2] == c3[0] and c3[3] == "Candles", f"the indicator panel's button switches the chart to a line and back, like the top one (got {c3})")
            th = await pg.evaluate("(()=>{const b=document.querySelector('#cg-thm');if(!b)return null;const d0=document.documentElement.getAttribute('data-theme');b.click();const d1=document.documentElement.getAttribute('data-theme');b.click();const d2=document.documentElement.getAttribute('data-theme');return[d0,d1,d2]})()")
            ok(th is not None and th[0] != th[1] and th[2] == th[0], f"the light/dark button switches the theme and back (got {th})")
            # Dec 23: the light/dark and candle/line buttons tick when tapped ("Add ticking sound to dark light mode button amd candle line button"), and the wheel tick is twice as loud (gain .06)
            await pg.evaluate("(()=>{window.__snd=[];const P=(window.AudioContext||window.webkitAudioContext).prototype,o=P.createGain;P.createGain=function(){const g=o.call(this),s=window.__snd;queueMicrotask(()=>s.push(+g.gain.value.toFixed(3)));return g}})()")
            for sel in ("#cg-thm", "#cg-thm", "#cg-cty", "#cg-cty"):
                await pg.click(sel); await pg.wait_for_timeout(250)
            snd = await pg.evaluate("window.__snd")
            ok(len(snd) >= 3 and all(v == 0.06 for v in snd), f"the light/dark and candle/line buttons tick at the doubled volume (got {snd})")
            ok(await pg.evaluate("!document.querySelector('#cg-legend .lg1').textContent.includes(String(window.CG.S.sym))"), "the top-left legend no longer repeats the symbol's name")
            # Dec 22: double-tap empty space on the price chart hides every indicator, and again brings them back
            await pg.evaluate("(()=>{const S=window.CG.S;if(!S.inds.some(x=>!x.hide&&(window.IND.find(d=>d.id===x.id)||{}).group==='pane'))document.querySelector('#cg-rsi').click()})()"); await pg.wait_for_timeout(500)
            k0 = await pg.evaluate("window.CG.S.inds.filter(x=>!x.hide&&!((window.IND.find(d=>d.id===x.id)||{}).group==='pane')).map(x=>x.u).join()")
            r0 = await pg.evaluate("window.CG.S.inds.filter(x=>!x.hide&&(window.IND.find(d=>d.id===x.id)||{}).group==='pane').map(x=>x.u).join()")
            pb = await pg.evaluate("(()=>{const e=CH.chart.panes()[0].getHTMLElement().getBoundingClientRect();return[e.left+e.width*.15,e.top+e.height*.85]})()")
            await pg.mouse.dblclick(pb[0], pb[1]); await pg.wait_for_timeout(500)
            r1 = await pg.evaluate("window.CG.S.inds.filter(x=>!x.hide&&(window.IND.find(d=>d.id===x.id)||{}).group==='pane').length"); k1 = await pg.evaluate("window.CG.S.inds.filter(x=>!x.hide&&!((window.IND.find(d=>d.id===x.id)||{}).group==='pane')).map(x=>x.u).join()")
            await pg.mouse.dblclick(pb[0], pb[1]); await pg.wait_for_timeout(500)
            r2 = await pg.evaluate("window.CG.S.inds.filter(x=>!x.hide&&(window.IND.find(d=>d.id===x.id)||{}).group==='pane').map(x=>x.u).join()")
            ok(r0 != "" and r1 == 0 and r2 == r0, f"double-tap hides the lower-panel indicators and brings the same ones back (got {r0!r}, {r1}, {r2!r})")
            ok(k1 == k0, f"double-tap leaves Cubes, Key levels and price-chart lines as they are (got {k0!r}, {k1!r})")
            # Dec 22: a line comment once swallowed the Key levels colour (x.fillStyle) after it on the same line
            src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "chart.js"), encoding="utf-8").read()
            ok(all("//" not in ln.split("x.fillStyle=hh")[0] for ln in src.splitlines() if "x.fillStyle=hh" in ln), "Key levels colour is set (no comment hides it)")
            ok(await pg.evaluate("CH.kp.lv.some(l=>l.cur)&&CH.kp.lv.some(l=>!l.cur)"), "this period's lines are marked to draw at half the opacity")
            # Dec 22: switches for high and low lines, and open and close lines
            hk = await pg.evaluate("(async()=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');i.p=i.p||{};const kd=l=>l.lab.includes('·')?l.lab[1]:l.lab[l.lab.length-1];i.p.hl=false;CH.kp.req();await new Promise(r=>setTimeout(r,500));const a=CH.kp.lv.some(l=>'HL'.includes(kd(l)));i.p.hl=true;i.p.oc=false;CH.kp.req();await new Promise(r=>setTimeout(r,500));const b=CH.kp.lv.some(l=>'OC'.includes(kd(l)));delete i.p.hl;delete i.p.oc;CH.kp.req();await new Promise(r=>setTimeout(r,500));return[a,b,CH.kp.lv.length>0]})()")
            ok(hk == [False, False, True], f"the high-and-low and open-and-close switches each hide their lines (got {hk})")
            # Dec 22: old weeks (within 5%), months, quarters and years (within 10%) show their highs and lows near the price, at most 3 of each kind on each side
            # (the test's made-up prices may sit far from every old level, so the distances are widened once to see the old lines arrive)
            OL = "(()=>{const lp=CH.bars[CH.bars.length-1].close,i=window.CG.S.inds.find(x=>x.id==='lvl'),p=Object.assign({nOW:5,nOM:10},i.p),o=CH.kp.lv.filter(l=>l.lab.includes('·')),c={};let bad=0;for(const l of o){if(!/^([WMQ][HL]|Y[OHLC])·/.test(l.lab)||(l.lab[0]!=='Y'&&Math.abs(l.p-lp)>lp*(l.lab[0]==='W'?p.nOW:p.nOM)/100+1e-9))bad++;if(!/^Y[OC]/.test(l.lab)){const k=l.lab[0]+(l.p>=lp);c[k]=(c[k]||0)+1}}return[o.length,bad,Math.max(0,...Object.values(c))]})()"
            await pg.wait_for_timeout(2500)
            ol = await pg.evaluate(OL)
            ok(ol[1] == 0 and ol[2] <= 3, f"old highs and lows show only within 5% (weeks) and 10% (the rest), 3 at most per side (got {ol})")
            ok(await pg.evaluate("!CH.kp.lv.some(l=>/^Q[HL]·/.test(l.lab))"), "old quarter lines are off by default")
            ok(await pg.evaluate("!CH.kp.lv.some(l=>/^Y[OC]·/.test(l.lab))"), "old year open and close lines are off by default")
            # Dec 22: once on, year open and close lines skip the 7% gap (within 10% of the price, nearest 3 each side)
            await pg.evaluate("(()=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');i.p=i.p||{};i.p.yOC=true;CH.kp.req()})()"); await pg.wait_for_timeout(600)
            yoc = await pg.evaluate("(()=>{const lp=CH.bars[CH.bars.length-1].close,M=CH.lvlL.mo,y=ot=>new Date(ot+0).getUTCFullYear(),now=y(M[M.length-1].ot),Y={};for(const b of M){const k=y(b.ot);if(k===now)continue;if(!Y[k])Y[k]={o:b.open};Y[k].c=b.close}const v=[];for(const k in Y)for(const z of[Y[k].o,Y[k].c])if(Math.abs(z-lp)<=lp*.1)v.push(z);const want=Math.min(3,v.filter(z=>z>=lp).length)+Math.min(3,v.filter(z=>z<lp).length),got=CH.kp.lv.filter(l=>/^Y[OC]·/.test(l.lab)).length;const i=window.CG.S.inds.find(x=>x.id==='lvl');delete i.p.yOC;CH.kp.req();return[got,want]})()")
            ok(yoc[0] == yoc[1], f"year open and close lines within 10% all show, whatever the 7% gap (got {yoc})")
            yn = await pg.evaluate("(()=>{const lp=CH.bars[CH.bars.length-1].close,y=CH.kp.lv.filter(l=>/^Y[HL]·/.test(l.lab));return[y.some(l=>l.lab[1]==='H'&&l.p>lp),y.some(l=>l.lab[1]==='L'&&l.p<lp),y.length]})()")
            ok(yn[0] or yn[1], f"the nearest old year high above or low below shows at any distance (got {yn})")
            await pg.wait_for_timeout(500)  # (the open and close check just above turned its lines off again)
            gp = await pg.evaluate("(()=>{const v=CH.kp.lv.filter(l=>l.lab.includes('·')&&!/^Y[OC]/.test(l.lab)).map(l=>l.p).sort((a,b)=>a-b);let m=1;for(let i=1;i<v.length;i++)m=Math.min(m,(v[i]-v[i-1])/v[i]);return[v.length,+m.toFixed(3),CH.kp.lv.filter(l=>l.lab.includes('·')).map(l=>l.lab+':'+l.p.toFixed(1)).join(' ')]})()")
            ok(gp[0] < 2 or gp[1] >= 0.07, f"old lines sit at least 7% apart (got {gp})")
            await pg.evaluate("(()=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');i.p=Object.assign(i.p||{},{nOW:500,nOM:500,oQ:true,oGap:0,yOC:true});CH.kp.req()})()"); await pg.wait_for_timeout(800)
            ol = await pg.evaluate(OL)
            ok(ol[0] > 0 and ol[1] == 0 and ol[2] <= 4, f"with wider distances, old week, month, quarter and year lines show, 3 at most per side (4 for years: the nearest year line comes on top) (got {ol})")
            ok(await pg.evaluate("CH.kp.lv.some(l=>/^Q[HL]·/.test(l.lab))"), "old quarter lines show once turned on")
            # (with every year's lines allowed, as the made-up prices may put only lows nearest)
            await pg.evaluate("(()=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');i.p.oN=500;CH.kp.req()})()"); await pg.wait_for_timeout(600)
            ok(await pg.evaluate("CH.kp.lv.some(l=>/^Y[OC]·/.test(l.lab))"), "old year open and close lines show once turned on")
            await pg.evaluate("(()=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');delete i.p.oN;CH.kp.req()})()")
            await pg.evaluate("(()=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');delete i.p.nOW;delete i.p.nOM;delete i.p.oQ;delete i.p.oGap;delete i.p.yOC;CH.kp.req()})()"); await pg.wait_for_timeout(500)
            st = await pg.evaluate("CH.kp.lv.every(l=>l.i!=null)")
            ok(st, "every Key levels line knows the candle where its period starts")
            labs = await pg.evaluate("CH.kp.lv.map(l=>l.lab).join(' ')")
            ok(" QO " in " "+labs+" " and " PQO " in " "+labs+" ", "quarter levels are there: QO, QH, QL and PQO..PQC")
            ok(await pg.evaluate("CH.kp.lv.every(l=>!l.dash)"), "no dashed key levels")
            cols = await pg.evaluate("[0,1,2,3].map((c=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');return(i.c&&i.c[c])||window.IND.find(d=>d.id==='lvl').colors[c]}))")
            ok(cols == ["#00000080", "#4caf5080", "#f2364580", "#9c27b080"], f"key level colours: day black, week green, month red, quarter purple, all 50% (this period's lines draw at half) (got {cols})")
            await pg.evaluate("[...document.querySelectorAll('.lg-r[data-u]')].find(r=>r.dataset.u==String(window.CG.S.inds.find(x=>x.id==='lvl').u)).querySelector('[data-set]').click()"); await pg.wait_for_timeout(500)
            ok(await pg.evaluate("document.querySelectorAll('[data-op]').length")==6, "settings has an opacity slider for each of the 6 groups (day, week, month, quarter, year, half-year)")
            ok(await pg.evaluate("['nOW','nOM','oN'].every(k=>document.querySelector(`.cg-sheet input[type=number][data-k=${k}]`))"), "settings has the old-level distances and count")
            await pg.evaluate("(()=>{const r=document.querySelector('[data-op=\"0\"]');r.value=100;r.dispatchEvent(new Event('input',{bubbles:true}))})()"); await pg.wait_for_timeout(300)
            ok(await pg.evaluate("((c=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');return(i.c&&i.c[c])||window.IND.find(d=>d.id==='lvl').colors[c]}))(0)")=="#000000", "slider at 100% makes the day colour solid")
            await pg.evaluate("(()=>{const r=document.querySelector('[data-op=\"0\"]');r.value=50;r.dispatchEvent(new Event('input',{bubbles:true}))})()"); await pg.wait_for_timeout(300)
            ok(await pg.evaluate("((c=>{const i=window.CG.S.inds.find(x=>x.id==='lvl');return(i.c&&i.c[c])||window.IND.find(d=>d.id==='lvl').colors[c]}))(0)")=="#00000080", "slider back at 50%")
            await pg.evaluate("(document.querySelector('[data-act=done]')||{click(){}}).click()"); await pg.wait_for_timeout(300)
            # Dec 22: half-year lines, and only lines from periods bigger than the chart timeframe (day lines gone on 1D, and so on)
            ok(await pg.evaluate("CH.kp.lv.some(l=>l.lab==='6MO')&&CH.kp.lv.some(l=>l.lab==='P6MH')"), "half-year lines show: 6MO and last half-year P6MH")
            TL = f"(async()=>{{const f=async k=>{{window.__{PRE}SetTf(k);await new Promise(r=>setTimeout(r,1800));CH.kp.req();await new Promise(r=>setTimeout(r,500));return[...new Set(CH.kp.lv.map(l=>l.ci))].sort().join('')}};const o={{}};for(const k of['4h','1d','1w','1M','3M','6M','12M'])o[k]=await f(k);const i=window.{G}.S.inds.find(x=>x.id==='lvl');i.p=i.p||{{}};i.p.tfOnly=false;o.off=await f('1d');delete i.p.tfOnly;o.back=await f('4h');return o}})()"
            tl = await pg.evaluate(TL)
            ok("0" in tl["4h"] and "5" in tl["4h"], f"on 4 hours day and half-year lines show (got {tl})")
            ok("0" not in tl["1d"] and "1" in tl["1d"], f"on 1 day no day lines, week lines show (got {tl})")
            ok(not set(tl["1w"]) & set("01"), f"on 1 week no day or week lines (got {tl})")
            ok(set(tl["1M"]) <= set("345"), f"on 1 month only quarter, half-year and year lines (got {tl})")
            ok(set(tl["3M"]) <= set("45"), f"on 3 months only half-year and year lines (got {tl})")
            ok(set(tl["6M"]) <= set("4") and set(tl["12M"]) <= set("4"), f"on 6 and 12 months only year lines (got {tl})")
            ok("0" in tl["off"], f"with the setting off, day lines show on 1 day again (got {tl})")
            await pg.click("#cg-lvl"); await pg.wait_for_timeout(400); await pg.click('#cg-lvlm [data-lv="0"]'); await pg.wait_for_timeout(500)
            # the longer-timeframe wheel sits left of the shorter one
            ok(await pg.evaluate("document.getElementById('cg-wheel2').getBoundingClientRect().left<document.getElementById('cg-wheel').getBoundingClientRect().left"), "longer-timeframe wheel is on the left")
            ok(not errs, "no page errors" + (f": {errs[:2]}" if errs else ""))
            await b.close()
            # computer: the symbol and timeframe bar sits above the chart, and typing a timeframe + Enter changes it
            b = await pw.chromium.launch(); pg = await b.new_page(viewport={"width": 1440, "height": 900}); seen = set()
            await pg.route("**/*", lambda r: route(r, seen))
            await pg.goto(f"http://127.0.0.1:{port}/" + ("#chart" if SITE == "india" else ""))
            await pg.wait_for_function("window.CH&&CH.bars&&CH.bars.length>50&&CH.chart", timeout=20000); await pg.wait_for_timeout(600)
            top = await pg.evaluate("document.querySelector('#cg-tvb').getBoundingClientRect().top<document.querySelector('.cg-plot').getBoundingClientRect().top")
            ok(top, "on a computer the timeframe bar is at the top")
            for k in ["4", "h", "Enter"]: await pg.keyboard.press(k)
            await pg.wait_for_timeout(1000)
            ok(await pg.evaluate(f"{G}.S.tf") == "4h", "typing 4h + Enter switches to 4 hours")
            word, want = ("RELI", "RELIANCE") if SITE == "india" else ("ETH", "ETHUSDT")
            await pg.keyboard.type(word, delay=40); await pg.wait_for_timeout(900); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(1500)
            got = await pg.evaluate(f"(s=>s&&s.sym||s)({G}.S.sym)")
            ok(got == want, f"typing {word} + Enter opens {want} (got {got})")
            await b.close()
            # bottom bar and bottom-right buttons fit on every phone width
            for w in [320, 360, 393, 411, 430]:
                b, pg, errs, seen = await page(pw, w, 800, port)
                fit = await pg.evaluate("""(()=>{const R=e=>e&&e.getBoundingClientRect(),vw=innerWidth,bad=[];
                  for(const id of ['cg-wheel','cg-wheel2']){const e=document.getElementById(id),p=e&&e.parentElement.closest('.tvb-pick,.tvb-pill');if(e&&p&&R(e).right>R(p).right+1)bad.push(id+' cut off')}
                  const chk=t=>document.querySelectorAll('#cg-sc button').forEach(b=>{if(b.hidden||!b.getClientRects().length)return;/* Jan 2: the Astro shortcuts are left out on phones */const r=R(b);if(r.right>vw+.5||r.left<-.5||r.width<24)bad.push((b.id||b.textContent)+' off screen or squeezed'+t)});
                  chk('');const m=document.getElementById('cg-mag');if(m){const cd=document.querySelector('.cg-card');m.hidden=false;cd&&cd.classList.add('drawing');chk(' (with the magnet showing)');m.hidden=true;cd&&cd.classList.remove('drawing')}
                  const rb=document.getElementById('cg-rsi');if(rb){const t0=rb.textContent;for(const L of ['MACD','R+M']){rb.textContent=L;rb.classList.add('lng');const cd=document.querySelector('.cg-card');if(m){m.hidden=false;cd&&cd.classList.add('drawing')}chk(' (RSI button reading '+L+', magnet showing)');if(m){m.hidden=true;cd&&cd.classList.remove('drawing')}}rb.textContent=t0;rb.classList.remove('lng')}
                  return bad})()""")
                ok(not fit, f"bottom bar fits at {w} px" + (f": {fit}" if fit else ""))
                await b.close()
    finally:
        srv.terminate()
    print(f"\n{len(fails)} failed" if fails else "\nall passed")
    sys.exit(1 if fails else 0)

asyncio.run(main())
