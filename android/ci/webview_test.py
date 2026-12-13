"""Emulator check for the Crypto Gann app (debug build, WebView debugging on).

Installs the APK, opens the Chart tab, waits for live prices, swipes the timeframe
wheel with a real touch, checks the vibration bridge, enters and leaves full screen
with the phone's back button, and saves screenshots plus results.json.
Usage: webview_test.py APK OUTDIR
"""
import json, os, re, subprocess, sys, time, urllib.request
import websocket

APK, OUT = sys.argv[1], sys.argv[2]
PKG = "com.unboxingbitcoin.cryptogann"
os.makedirs(OUT, exist_ok=True)
R = {"steps": [], "errors": [], "console": []}

def sh(*a, check=False):
    p = subprocess.run(["adb", *a], capture_output=True, text=True)
    if check and p.returncode: raise RuntimeError(p.stderr)
    return p.stdout

def shot(name):
    with open(os.path.join(OUT, name), "wb") as f:
        f.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True).stdout)

def step(name, ok, **info):
    R["steps"].append({"step": name, "ok": bool(ok), **info}); print(("PASS " if ok else "FAIL ") + name, info, flush=True)

def logcat():
    return sh("logcat", "-d", "-s", "CGApp:*")

class CDP:
    def __init__(self, url):
        self.ws = websocket.create_connection(url, timeout=30, suppress_origin=True); self.n = 0
    def call(self, method, **params):
        self.n += 1; i = self.n
        self.ws.send(json.dumps({"id": i, "method": method, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == i: return m.get("result", m.get("error"))
            self.event(m)
    def event(self, m):
        meth = m.get("method")
        if meth == "Runtime.exceptionThrown":
            d = m["params"]["exceptionDetails"]; R["errors"].append((d.get("exception") or {}).get("description") or d.get("text"))
        elif meth == "Runtime.consoleAPICalled" and m["params"]["type"] in ("error", "warning"):
            R["console"].append(" ".join(str(a.get("value", a.get("description", ""))) for a in m["params"]["args"]))
        elif meth == "Log.entryAdded" and m["params"]["entry"]["level"] in ("error",):
            R["console"].append(m["params"]["entry"]["text"] + " " + m["params"]["entry"].get("url", ""))
    def js(self, expr):
        r = self.call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
        return (r or {}).get("result", {}).get("value")
    def pump(self, secs):
        end = time.time() + secs; self.ws.settimeout(0.5)
        while time.time() < end:
            try: self.event(json.loads(self.ws.recv()))
            except Exception: pass
        self.ws.settimeout(30)

def wait_js(c, expr, secs):
    end = time.time() + secs
    while time.time() < end:
        v = c.js(expr)
        if v: return v
        c.pump(1)
    return c.js(expr)

try:
    for _ in range(90):
        if "1 received" in sh("shell", "ping", "-c", "1", "-W", "2", "8.8.8.8"): break
        time.sleep(1)
    step("emulator online", "1 received" in sh("shell", "ping", "-c", "1", "-W", "2", "8.8.8.8"))
    # skip Android's one-time "Viewing full screen" tip, which would swallow the back key
    sh("shell", "settings", "put", "secure", "immersive_mode_confirmations", "confirmed")
    sh("install", "-r", "-g", APK, check=True)
    sh("shell", "am", "start", "-W", "-n", PKG + "/.MainActivity")
    time.sleep(6)
    pid = sh("shell", "pidof", PKG).strip()
    step("app process running", pid, pid=pid)
    sock = None
    for _ in range(30):
        m = re.search(r"@(webview_devtools_remote_\d+)", sh("shell", "cat", "/proc/net/unix"))
        if m: sock = m.group(1); break
        time.sleep(1)
    sh("forward", "tcp:9222", "localabstract:" + sock, check=True)
    page, pages = None, []
    for _ in range(90):
        try: pages = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json"))
        except Exception as e: pages = [repr(e)]
        page = next((p for p in pages if isinstance(p, dict) and "crypto-gann" in p.get("url", "")), None)
        if page: break
        time.sleep(1)
    step("webview page found", page, pages=[p.get("url") if isinstance(p, dict) else p for p in pages], socket=sock)
    c = CDP(page["webSocketDebuggerUrl"])
    c.call("Runtime.enable"); c.call("Log.enable")
    c.js("location.reload()")
    ok = wait_js(c, "document.readyState==='complete' && !!window.__cgApp", 60)
    step("site loaded in app, bridge injected", ok, url=c.js("location.href"), ua=c.js("navigator.userAgent"))
    c.pump(4); shot("01-bitcoin-tab.png")

    c.js("document.querySelector('nav button[data-v=chart]').click()")
    px = wait_js(c, "(()=>{const t=(document.querySelector('#cg-px')||{}).textContent||'';return /\\d/.test(t)?t:''})()", 60)
    step("chart tab shows a live price", px, price=px, status=c.js("(document.querySelector('#cg-status')||{}).textContent"))
    c.pump(12)
    px2 = c.js("document.querySelector('#cg-px').textContent")
    live = c.js("(()=>{const e=document.querySelector('#cg-live');return e?e.className+' '+getComputedStyle(e).backgroundColor:''})()")
    step("price after 12 s", True, price=px2, live_dot=live, changed=(px2 != px))
    shot("02-chart-tab.png")

    ins = re.findall(r"insets (\d+) (\d+) (\d+) (\d+)", logcat())
    top = int(ins[-1][1]) if ins else 0
    dpr = c.js("devicePixelRatio")
    def screen_xy(sel):
        r = c.js("(()=>{const e=document.querySelector('%s');e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2,b.height]})()" % sel)
        c.pump(1)
        r = c.js("(()=>{const b=document.querySelector('%s').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2,b.height]})()" % sel)
        return int(r[0] * dpr), int(r[1] * dpr + top), r[2] * dpr
    before = c.js("document.querySelector('#cg-wheel').innerText.replace(/\\s+/g,' ')")
    sh("logcat", "-c")
    x, y, h = screen_xy("#cg-wheel")
    sh("shell", "input", "swipe", str(x), str(y), str(x), str(int(y - max(h, 60 * dpr) * 1.2)), "400")
    c.pump(3)
    after = c.js("document.querySelector('#cg-wheel').innerText.replace(/\\s+/g,' ')")
    vib = re.findall(r"vibrate \d+", logcat())
    step("swipe on timeframe wheel changes timeframe", before != after, before=before, after=after, at=[x, y])
    step("wheel step vibrates through the app", len(vib) > 0, calls=len(vib))
    shot("03-after-swipe.png")
    step("chart still has a price after timeframe change", wait_js(c, "/\\d/.test(document.querySelector('#cg-px').textContent)", 30))

    sh("logcat", "-c")
    x, y, _ = screen_xy("#cg-full")
    sh("shell", "input", "tap", str(x), str(y))
    c.pump(2)
    full = c.js("document.body.classList.contains('chart-full')")
    step("full screen button", full, immersive=("fullscreen true" in logcat()))
    shot("04-full-screen.png")
    sh("shell", "input", "keyevent", "4"); c.pump(2)
    step("back button leaves full screen, app stays open",
         not c.js("document.body.classList.contains('chart-full')") and sh("shell", "pidof", PKG).strip(),
         bars_back=("fullscreen false" in logcat()))
    shot("05-after-back.png")
except Exception as e:
    step("test crashed", False, error=repr(e))

with open(os.path.join(OUT, "logcat-app.txt"), "w") as f: f.write(sh("logcat", "-d", "-s", "CGApp:*", "chromium:*", "cr_*:*", "AndroidRuntime:*"))
with open(os.path.join(OUT, "logcat.txt"), "w") as f: f.write(sh("logcat", "-d"))
R["passed"] = all(s["ok"] for s in R["steps"])
with open(os.path.join(OUT, "results.json"), "w") as f: json.dump(R, f, indent=1)
print(json.dumps(R, indent=1))
