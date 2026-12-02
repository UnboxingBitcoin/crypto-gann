"""Watch BTC and push an ntfy alert whenever the price touches a Gann cube line.
Runs for RUN_MIN minutes per job on Coinbase's live trade stream (alerts within seconds); on start and after any
disconnect it back-fills from 1-minute candles so a touch during the gap still alerts.
After alerting, a line stays quiet until price moves 1% away and returns; nearby lines (0.3%) alert together. State is kept on the 'alerts' branch."""
import asyncio, datetime as dt, json, math, os, time, urllib.request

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
        # tertiary-only zones arrive quietly (no sound), primary ones loud
        "Priority": "high" if top.startswith("Primary") else "default" if top.startswith("Secondary") else "low",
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
    sent = {k: v for k, v in sent.items() if isinstance(v, list)}
    json.dump({"last_ts": last, "sent": sent, "hello": st.get("hello", 0)}, open(STATE, "w"))
    return sent


def backfill(st, sent):
    """Cover the gap since the last watcher stopped (up to 15 min) from 1-minute candles."""
    last = st.get("last_ts", 0)
    try:
        for t, lo, hi, op, cl, _ in candles(max(last, int(time.time()) - 15 * 60)):
            check_range(lo, hi, cl, t, sent)
    except Exception as e:
        print("backfill error", e, flush=True)


async def stream(st, sent, end):
    """Live trades from Coinbase's public feed; a line counts as touched when a trade lands on or crosses it."""
    import websockets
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
                    prev = p
                    if time.time() - last_save > 60:
                        sent = save(int(time.time()) - 60, sent, st)
                        last_save = time.time()
        except Exception as e:
            print("stream error, reconnecting:", e, flush=True)
            # cover the disconnect with candles, then reconnect
            st["last_ts"] = int(time.time()) - 120
            backfill(st, sent)
            prev = None
            await asyncio.sleep(3)
    save(int(time.time()) - 60, sent, st)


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
    backfill(st, sent)
    asyncio.run(stream(st, sent, end))

if __name__ == "__main__":
    main()
