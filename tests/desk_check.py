"""Desk tab checks. Usage: python tests/desk_check.py [desk.json] [screenshot folder]   (needs playwright)
Serves the site from this folder with no network; uses a small sample when no desk.json is given."""
import asyncio, functools, http.server, json, os, sys, threading
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts", "desk"))
import gate
from statistics import NormalDist
import math
bad = []


def ok(c, w):
    print(("PASS " if c else "FAIL ") + w)
    if not c:
        bad.append(w)


def bar(n, days):                                       # judge.py's luck bar, repeated so this file needs no numpy
    N, g = NormalDist(), 0.5772156649015329
    return ((1 - g) * N.inv_cdf(1 - 1 / n) + g * N.inv_cdf(1 - 1 / (n * math.e))) / math.sqrt(days)


def sample():
    b = dict(group="Classic", added="2026-12-25", does="Hold.", loser="Sellers.", why="Habit.", build=1.2, bar=.5, tries=3, x=9.5, hold=95.0,
             dd=-.5, holdDd=-.83, inPct=.5, trades=40, curve=[["2015-01-01", 1, 1], ["2019-01-01", 4, 12], ["2023-06-30", 9.5, 95]])
    return dict(asof="2026-12-24", tries=3, bar=.5, need=.95, cost=.001, build=["2015-01-01", "2023-06-30"], sealedFrom="2023-07-01", paperDays=30, ideas=[
        dict(b, id="a", name="Rejected one", verdict="luck", conf=.4, sealed=None), dict(b, id="b", name="Faded one", verdict="faded", conf=.97, sealed=.1),
        dict(b, id="c", name="A rather long idea name that must wrap", verdict="paper", conf=.99, sealed=1.1, paper=dict(days=4, need=30, ret=.012, hold=.02, now=1))])


async def main(data, shots):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_port}/"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
        for w, h in ((320, 640), (360, 740), (390, 844), (820, 1180), (1440, 900)):
            pg = await b.new_page(viewport=dict(width=w, height=h))
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            async def route(r):
                u = r.request.url
                if u.startswith(url): return await r.continue_()
                if "/desk/desk.json" in u: return await r.fulfill(json=data)
                if "coingecko" in u: return await r.fulfill(json={"bitcoin": {"usd": 50302.67, "usd_24h_change": 2.27}})
                await r.abort()
            await pg.route("**/*", route)
            await pg.goto(url + "#desk"); await pg.wait_for_selector("#dk-ideas .stock"); await pg.wait_for_timeout(500)
            ok(await pg.evaluate("document.body.dataset.v==='desk'&&document.documentElement.scrollWidth<=innerWidth"), f"{w}px: #desk opens the tab, no sideways scroll")
            ok(await pg.evaluate("[...document.querySelectorAll('nav button')].every((b,i,a)=>{const s=b.querySelector('span').getBoundingClientRect(),n=a[i+1]&&a[i+1].querySelector('span').getBoundingClientRect();return s.left>=0&&s.right<=innerWidth&&(!n||s.right<=n.left)})"), f"{w}px: menu labels don't touch")
            ok(await pg.locator("#dk-ideas .stock").count() == len(data["ideas"]), f"{w}px: every idea is listed")
            if shots: await pg.screenshot(path=f"{shots}/desk-{w}.png", full_page=True)
            for i in range(len(data["ideas"])):
                await pg.locator("#dk-ideas .stock").nth(i).click(); await pg.wait_for_timeout(350)
                if i == 0 and shots: await pg.screenshot(path=f"{shots}/sheet-{w}.png")
                ok(await pg.evaluate("(()=>{const s=document.querySelector('#sheet');return s.scrollWidth<=s.clientWidth&&!/NaN|undefined/.test(s.innerText)})()"), f"{w}px: idea {i + 1} sheet fits and has no broken numbers")
                await pg.click("#sh-x")
            if w == 390:
                j = await pg.evaluate("[deskTest.luckBar(2000,3000),deskTest.luckBar(20,900),deskTest.maxSize(10000,50000,46656),deskTest.maxSize(10000,50000,49900),deskTest.conf(.05,3000,.02)]")
                want = [bar(2000, 3000), bar(20, 900), gate.max_size(10000, 50000, 46656), gate.max_size(10000, 50000, 49900), NormalDist().cdf(.03 * math.sqrt(2999) / math.sqrt(1 + .05 ** 2 / 2))]
                ok(all(abs(a - c) < 1e-6 for a, c in zip(j, want)), "page maths matches the referee and the gate")
                await pg.wait_for_function("document.querySelector('#dk-e').value"); ok(await pg.input_value("#dk-x") == "46656", "live price and the cube below fill the size check"); await pg.fill("#dk-x", "60000"); ok("Blocked" in await pg.inner_text("#dk-size"), "a stop above the entry is blocked")
                await pg.fill("#dk-t", ""); ok("Fill in" in await pg.inner_text("#dk-own"), "an empty field asks for a number")
                a = await pg.inner_text("#dk-rand"); await pg.click("#dk-new"); await pg.wait_for_timeout(200)
                ok(a != await pg.inner_text("#dk-rand"), "a new random market draws")
                n = 0
                for _ in range(60):
                    await pg.click("#dk-new"); n += "fooled" in await pg.inner_text("#dk-rand")
                ok(n <= 9, f"random markets are nearly always rejected (fooled {n} of 60)")
            ok(not errs, f"{w}px: no page errors {errs[:2]}")
            await pg.close()
        pg = await b.new_page(viewport=dict(width=390, height=844))   # first run has not happened yet
        await pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        await pg.goto(url + "#desk"); await pg.wait_for_timeout(600)
        ok("didn't load" in await pg.inner_text("#dk-top"), "results missing: the tab says so")
        await b.close()
    if bad: sys.exit(f"{len(bad)} checks failed")

if __name__ == "__main__":
    asyncio.run(main(json.load(open(sys.argv[1])) if len(sys.argv) > 1 else sample(), sys.argv[2] if len(sys.argv) > 2 else None))
