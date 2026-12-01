"""Watch BTC and push an ntfy alert whenever the price touches a Gann cube line.
Runs for RUN_MIN minutes per job, polling Coinbase 1-minute candles, so touches between polls are caught.
Each line alerts at most once every COOLDOWN_MIN minutes. State is kept on the 'alerts' branch."""
import datetime as dt, json, math, os, time, urllib.request

TOPIC = os.environ.get("NTFY_TOPIC", "").strip()
RUN_MIN = int(os.environ.get("RUN_MIN", "18"))
COOLDOWN_MIN = 10
POLL_S = 20
STATE = "state.json"
UA = {"User-Agent": "crypto-gann-alerts"}
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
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


def notify(name, label, level, price, t):
    when = dt.datetime.fromtimestamp(t, IST).strftime("%d %b %H:%M IST")
    body = f"Price ${price:,.0f} touched {label} = ${level:,.2f} at {when}."
    req = urllib.request.Request(f"https://ntfy.sh/{TOPIC}", data=body.encode(), headers={
        "Title": f"BTC at {name.lower()} ${level:,.0f}",
        "Tags": "cube" if name.startswith("Tertiary") else "rotating_light" if name.startswith("Primary") else "large_blue_diamond",
        "Priority": "high" if name.startswith("Primary") else "default",
        "Click": "https://unboxingbitcoin.github.io/crypto-gann/",
    })
    urllib.request.urlopen(req, timeout=20).read()
    print("alert", name, label, round(level, 2), "price", price, flush=True)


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
    while True:
        try:
            now = int(time.time())
            since = max(last, now - 15 * 60)  # never look back more than 15 minutes
            for t, lo, hi, op, cl, _ in candles(since):
                for key, name, label, lvl in lines_between(lo, hi, cl):
                    if now - sent.get(key, 0) >= COOLDOWN_MIN * 60:
                        notify(name, label, lvl, cl, t)
                        sent[key] = now
                last = max(last, t)  # the current minute is re-read next poll (it is still forming)
        except Exception as e:
            print("poll error", e, flush=True)
        cut = time.time() - 24 * 3600
        sent = {k: v for k, v in sent.items() if v > cut}
        json.dump({"last_ts": last, "sent": sent, "hello": st.get("hello", 0)}, open(STATE, "w"))
        if time.time() + POLL_S > end:
            break
        time.sleep(POLL_S)


if __name__ == "__main__":
    main()
