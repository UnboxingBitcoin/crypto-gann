"""Watch BTC and push an ntfy alert whenever the price touches a Gann cube line.
Runs for RUN_MIN minutes per job on Coinbase's live trade stream (alerts within seconds); on start and after any
disconnect it back-fills from 1-minute candles so a touch during the gap still alerts.
After alerting, a line stays quiet until price moves 1% away and returns; nearby lines (0.3%) alert together. State is kept on the 'alerts' branch.

It also watches the price alerts you set on the chart (the + on the price column). The chart keeps them on Nostr relays,
encrypted to a key only this watcher has (made from your ntfy topic), and each one sends you one notification when BTC
reaches it. The ids of alerts that went off are kept in fired.json on the 'alerts' branch, so the chart can move them to
its history."""
import asyncio, datetime as dt, hashlib, json, math, os, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nip44

TOPIC = os.environ.get("NTFY_TOPIC", "").strip()
RUN_MIN = int(os.environ.get("RUN_MIN", "18"))
COOLDOWN_MIN = 10
POLL_S = 20
STATE = "state.json"
UA = {"User-Agent": "crypto-gann-alerts"}
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
NEAR = {"Primary cube": 0.0025, "Secondary cube": 0.0011, "Tertiary cube": 0.0005}  # alert band per tier
TIERS = [("Primary cube", 1), ("Secondary cube", 10), ("Tertiary cube", 100)]


def get(url):
    return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20).read())


def candles(since):
    """1-minute candles [time, low, high, open, close, vol] from Coinbase, oldest first."""
    rows = get("https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60")
    return sorted([r for r in rows if r[0] >= since], key=lambda r: r[0])


def lines_between(lo, hi, price):
    """All cube lines inside [lo, hi]. Coins under $100 shift one step (n³/10, n³/100, n³/1000)."""
    shift = 10 if price < 100 else 1
    out = []
    for name, div in TIERS:
        d = div * shift
        n = math.ceil((lo * d) ** (1 / 3) - 1e-9)
        while n ** 3 / d <= hi:
            v = n ** 3 / d
            if v >= lo:
                label = f"{n}³" + (f"/{d}" if d > 1 else "")
                out.append((f"{name}|{label}", name, label, v))
            n += 1
    return out


REARM = 0.01   # a line alerts again only after price has moved 1% away from it and come back
ZONE = 0.003   # lines within 0.3% of each other are one zone: one alert lists them all
RANK = {"Primary cube": 0, "Secondary cube": 1, "Tertiary cube": 2}


def notify(zone, price, t):
    """zone: list of (name, label, level), strongest tier first."""
    when = dt.datetime.fromtimestamp(t, IST).strftime("%d %b %H:%M IST")
    top = zone[0][0]
    lines = "\n".join(f"{n.split()[0]} {l} = ${v:,.2f} ({price / v - 1:+.2%})" for n, l, v in zone)
    title = f"BTC near {top.lower()} ${zone[0][2]:,.0f}" + (f" + {len(zone) - 1} more" if len(zone) > 1 else "")
    req = urllib.request.Request(f"https://ntfy.sh/{TOPIC}", data=f"Price ${price:,.0f} at {when}\n{lines}".encode(), headers={
        "Title": title,
        "Tags": "rotating_light" if top.startswith("Primary") else "large_blue_diamond" if top.startswith("Secondary") else "cube",
        "Priority": "high" if top.startswith("Primary") else "default",
        "Click": "https://unboxingbitcoin.github.io/crypto-gann/",
    })
    urllib.request.urlopen(req, timeout=20).read()
    print("alert", " | ".join(f"{n} {l} {v:.2f}" for n, l, v in zone), "price", price, flush=True)


def check_range(lo, hi, price, t, sent):
    """sent: {line key: [last alert time, level]}. A line stays quiet after alerting until price moves REARM away."""
    now = int(time.time())
    w = max(NEAR.values())
    hit = []
    for key, name, label, lvl in lines_between(lo / (1 + w), hi / (1 - w), price):
        b = NEAR[name]
        if lvl * (1 - b) <= hi and lvl * (1 + b) >= lo and key not in sent:
            hit.append((key, name, label, lvl))
    # re-arm lines price has moved well away from (checked after this move's hits, so a fast swing
    # through a zone doesn't alert twice)
    for key in [k for k, (ts, lv) in sent.items() if abs(price / lv - 1) > REARM and k not in {h[0] for h in hit}]:
        del sent[key]
    if not hit:
        return
    # add every other line in the same zone so one alert covers the cluster
    zone = {k: (n, l, v) for k, n, l, v in hit}
    for k, n, l, v in lines_between(min(x[3] for x in hit) * (1 - ZONE), max(x[3] for x in hit) * (1 + ZONE), price):
        zone.setdefault(k, (n, l, v))
    items = sorted(zone.items(), key=lambda kv: (RANK[kv[1][0]], abs(kv[1][2] - price)))
    try:
        notify([v for _, v in items], price, t)
        for k, (n, l, v) in items:
            sent[k] = [now, v]
    except Exception as e:
        print("notify error", e, flush=True)


def save(last, sent, st):
    for k in [k for k, v in sent.items() if not isinstance(v, list)]:
        del sent[k]
    old = time.time() - 30 * 86400
    st["ufired"] = {k: v for k, v in st.get("ufired", {}).items() if v[0] > old}
    json.dump({"last_ts": last, "sent": sent, "hello": st.get("hello", 0), "ufired": st["ufired"],
               "uhello": st.get("uhello", 0)}, open(STATE, "w"))
    json.dump({"ids": st["ufired"]}, open(FIRED, "w"))
    return sent


# ---------- your own price alerts, set on the chart ----------
FIRED = "fired.json"
RELAYS = ["wss://relay.damus.io", "wss://nos.lol", "wss://relay.primal.net", "wss://nostr.mom"]
ALERT_TAG = "crypto-gann-alerts"
CHECK_S = 30                      # how often the alert list is read again from the relays
CK = hashlib.sha256(("crypto-gann-alerts:" + TOPIC).encode()).digest()
CPK = nip44.pubkey(CK) if TOPIC else ""
AUTH = hashlib.sha256(("cg-alert-auth:" + TOPIC).encode()).hexdigest()
USER = {"alerts": [], "ck": {}, "dirty": False}
BTC = {"BTCUSDT"}


def clean_alert(a):
    try:
        out = {"id": str(a["id"])[:40], "sym": str(a["sym"])[:24], "p": float(a["p"]), "dir": a["dir"],
               "at": int(a.get("at", 0))}
        return out if out["p"] > 0 and out["dir"] in ("up", "down") and out["id"] else None
    except Exception:
        return None


def read_events(events):
    """Newest list per Nostr key; only lists that carry the right auth (made from the ntfy topic) count."""
    best = {}
    for ev in events:
        try:
            d = next((t[1] for t in ev.get("tags", []) if t[0] == "d"), "")
            k = (ev["pubkey"], d)
            if k not in best or ev["created_at"] > best[k]["created_at"]:
                best[k] = ev
        except Exception:
            pass
    alerts = {}
    for ev in best.values():
        try:
            ck = USER["ck"].get(ev["pubkey"]) or USER["ck"].setdefault(ev["pubkey"], nip44.conversation_key(CK, ev["pubkey"]))
            obj = json.loads(nip44.decrypt(ev["content"], ck))
            if obj.get("auth") != AUTH:
                continue
            for a in obj.get("list", [])[:500]:
                a = clean_alert(a)
                if a:
                    alerts[a["id"]] = a
        except Exception as e:
            print("alert list unreadable:", e, flush=True)
    return list(alerts.values())


async def relay_events(url, flt):
    import websockets
    out = []
    async with websockets.connect(url, open_timeout=10, max_size=2**22) as ws:
        await ws.send(json.dumps(["REQ", "cga", flt]))
        while True:
            m = json.loads(await asyncio.wait_for(ws.recv(), timeout=10))
            if m[0] == "EVENT":
                out.append(m[2])
            elif m[0] in ("EOSE", "CLOSED"):
                return out


async def fetch_alerts(st):
    flt = {"kinds": [30078], "#p": [CPK], "#t": [ALERT_TAG], "limit": 50}
    res = await asyncio.gather(*[relay_events(u, flt) for u in RELAYS], return_exceptions=True)
    ok = [r for r in res if isinstance(r, list)]
    if not ok:
        print("no relay answered for the alert list", flush=True)
        return
    USER["alerts"] = read_events([e for r in ok for e in r])
    live = [a for a in USER["alerts"] if a["id"] not in st.get("ufired", {})]
    if live and not st.get("uhello"):
        try:
            post("Chart alerts are connected", f"Watching {len(live)} BTC price alert{'s' if len(live) > 1 else ''} "
                 "from your chart. You'll get one notification when BTC reaches each one.", "bell", "default")
            st["uhello"] = 1
            USER["dirty"] = True
        except Exception as e:
            print("hello failed", e, flush=True)


def post(title, body, tags, prio):
    req = urllib.request.Request(f"https://ntfy.sh/{TOPIC}", data=body.encode(), headers={
        "Title": title, "Tags": tags, "Priority": prio, "Click": "https://unboxingbitcoin.github.io/crypto-gann/"})
    urllib.request.urlopen(req, timeout=20).read()


def check_user(lo, hi, price, t, st):
    """An alert goes off once, when a trade (or a back-filled 1-minute candle) reaches its price."""
    fired = st.setdefault("ufired", {})
    for a in USER["alerts"]:
        if a["id"] in fired or a["sym"].split(".")[0] not in BTC or t + 60 < a["at"] / 1000:
            continue
        if (a["dir"] == "up" and hi >= a["p"]) or (a["dir"] == "down" and lo <= a["p"]):
            when = dt.datetime.fromtimestamp(t, IST).strftime("%d %b %H:%M IST")
            p = f"${a['p']:,.0f}" if a["p"] >= 100 else f"${a['p']:,.4g}"
            try:
                post(f"BTC {'rose to' if a['dir'] == 'up' else 'fell to'} {p}",
                     f"Your alert at {p} went off. BTC ${price:,.0f} at {when}.",
                     "chart_with_upwards_trend" if a["dir"] == "up" else "chart_with_downwards_trend", "high")
                fired[a["id"]] = [t, price]
                USER["dirty"] = True
                print("user alert", a["id"], a["p"], "price", price, flush=True)
            except Exception as e:
                print("notify error", e, flush=True)


def push_state():
    """Save state.json and fired.json to the 'alerts' branch now, so the chart sees fired alerts within minutes."""
    url = os.environ.get("PUSH_URL")
    if not url:
        return
    env = dict(os.environ, GIT_AUTHOR_NAME="gann-bot", GIT_AUTHOR_EMAIL="gann-bot@users.noreply.github.com",
               GIT_COMMITTER_NAME="gann-bot", GIT_COMMITTER_EMAIL="gann-bot@users.noreply.github.com")
    run = lambda *a: subprocess.run(a, check=True, capture_output=True, text=True, env=env, timeout=60).stdout.strip()
    try:
        run("git", "add", STATE, FIRED)
        c = run("git", "commit-tree", run("git", "write-tree"), "-m", "fired " + dt.datetime.utcnow().strftime("%FT%TZ"))
        run("git", "push", "-fq", url, c + ":refs/heads/alerts")
        print("state pushed", flush=True)
    except Exception as e:
        print("push failed", getattr(e, "stderr", e), flush=True)


async def alerts_loop(st, sent_ref, end):
    while time.time() < end:
        await asyncio.sleep(CHECK_S)
        try:
            await fetch_alerts(st)
        except Exception as e:
            print("alert list error", e, flush=True)
        if USER["dirty"]:
            USER["dirty"] = False
            sent_ref[0] = save(int(time.time()) - 60, sent_ref[0], st)
            await asyncio.to_thread(push_state)


def backfill(st, sent):
    """Cover the gap since the last watcher stopped (up to 15 min) from 1-minute candles."""
    last = st.get("last_ts", 0)
    try:
        for t, lo, hi, op, cl, _ in candles(max(last, int(time.time()) - 15 * 60)):
            check_range(lo, hi, cl, t, sent)
            check_user(lo, hi, cl, t, st)
    except Exception as e:
        print("backfill error", e, flush=True)


async def stream(st, sent_ref, end):
    """Live trades from Coinbase's public feed; a line counts as touched when a trade lands on or crosses it."""
    import websockets
    sent = sent_ref[0]
    prev = None
    last_save = 0
    while time.time() < end:
        try:
            async with websockets.connect("wss://ws-feed.exchange.coinbase.com", ping_interval=20, max_size=2**20) as ws:
                await ws.send(json.dumps({"type": "subscribe", "product_ids": ["BTC-USD"], "channels": ["ticker"]}))
                print("stream connected", flush=True)
                while time.time() < end:
                    m = json.loads(await asyncio.wait_for(ws.recv(), timeout=60))
                    if m.get("type") != "ticker" or "price" not in m:
                        continue
                    p = float(m["price"])
                    if prev is not None:
                        check_range(min(prev, p), max(prev, p), p, int(time.time()), sent)
                    check_user(min(prev or p, p), max(prev or p, p), p, int(time.time()), st)
                    prev = p
                    if time.time() - last_save > 60:
                        sent = sent_ref[0] = save(int(time.time()) - 60, sent, st)
                        last_save = time.time()
        except Exception as e:
            print("stream error, reconnecting:", e, flush=True)
            # cover the disconnect with candles, then reconnect
            st["last_ts"] = int(time.time()) - 120
            backfill(st, sent)
            prev = None
            await asyncio.sleep(3)
    save(int(time.time()) - 60, sent, st)


async def run(st, sent, end):
    try:
        await fetch_alerts(st)
    except Exception as e:
        print("alert list error", e, flush=True)
    backfill(st, sent)
    ref = [sent]
    await asyncio.gather(stream(st, ref, end), alerts_loop(st, ref, end))


def main():
    if not TOPIC:
        print("NTFY_TOPIC secret not set yet; nothing to do")
        return
    st = json.load(open(STATE)) if os.path.exists(STATE) else {}
    last = st.get("last_ts", 0)
    sent = st.get("sent", {})
    if not st.get("hello"):
        try:
            cs = candles(int(time.time()) - 3600)
            p = cs[-1][4] if cs else float(get("https://api.exchange.coinbase.com/products/BTC-USD/ticker")["price"])
            req = urllib.request.Request(f"https://ntfy.sh/{TOPIC}", data=(
                f"BTC is ${p:,.0f}. You'll get a notification each time it touches a primary, secondary or tertiary cube line "
                f"(each line at most once every {COOLDOWN_MIN} minutes).").encode(),
                headers={"Title": "Crypto Gann cube alerts are on", "Tags": "white_check_mark",
                         "Click": "https://unboxingbitcoin.github.io/crypto-gann/"})
            urllib.request.urlopen(req, timeout=20).read()
            st["hello"] = 1
            print("hello sent", flush=True)
        except Exception as e:
            print("hello failed", e, flush=True)
    end = time.time() + RUN_MIN * 60
    sent = st.get("sent", {})
    asyncio.run(run(st, sent, end))

if __name__ == "__main__":
    main()
