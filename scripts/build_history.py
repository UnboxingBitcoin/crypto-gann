"""Daily history files for the chart's full-history symbols, written to <out>/h/.

h/btc.json  - Bitcoin in US dollars, one bar a day from July 2010 to yesterday.
              CryptoCompare's daily history (back to 17 Jul 2010) first, then
              Bitstamp, Yahoo and blockchain.info fill any day it lacks.
h/ibit.json - iShares Bitcoin Trust (IBIT) daily bars from Yahoo, refreshed after the US close.
h/xau.json  - Gold in US dollars an ounce: Yahoo's COMEX gold futures (GC=F) every trading day from Aug 2000, and
              before that one bar a month from 1833 (datahub's gold-prices set: World Bank monthly from 1960,
              yearly averages before). Added Dec 30 for the gold charts.
h/btcxau.json - Bitcoin in ounces of gold, every day of h/btc.json divided by the latest gold close on or before it.

Rows are [day start in UTC seconds, open, high, low, close, volume]. The site adds today's live
Binance candle on top of the BTC file, so the file stops at the last finished day.
Every source is optional: a source that fails is skipped, and a file is only written when it has rows.
"""
import datetime as dt, json, os, sys, time, urllib.request

DAY = 86400
UA = {"User-Agent": "Mozilla/5.0 (crypto-gann daily build)"}


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            err = e
            time.sleep(2 * (i + 1))
    raise err


def day0(ts):
    return int(ts) // DAY * DAY


def r(x):
    x = float(x)
    return round(x, 2) if abs(x) >= 100 else round(x, 4) if abs(x) >= 1 else round(x, 6)


def ok(o, h, l, c):
    return all(v and v > 0 for v in (o, h, l, c))


def cryptocompare():
    """CryptoCompare's aggregate BTC/USD, every day since 17 Jul 2010 (2000 days a call)."""
    out, to = {}, None
    for _ in range(6):
        url = "https://min-api.cryptocompare.com/data/v2/histoday?fsym=BTC&tsym=USD&limit=2000" + (f"&toTs={to}" if to else "")
        j = get(url)
        rows = (j.get("Data") or {}).get("Data") or []
        if j.get("Response") == "Error" or not rows:
            break
        for x in rows:
            o, h, l, c = x["open"], x["high"], x["low"], x["close"]
            if ok(o, h, l, c):
                out[day0(x["time"])] = [o, h, l, c, x.get("volumefrom") or 0]
        first = rows[0]["time"]
        if all(not ok(x["open"], x["high"], x["low"], x["close"]) for x in rows[:5]) or first < 1279238400:
            break
        to = first - DAY
    return out


def bitstamp():
    """Bitstamp BTC/USD daily OHLC, from August 2011 (1000 days a call)."""
    out, start = {}, 1312934400
    now = time.time()
    while start < now:
        j = get(f"https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=86400&limit=1000&start={start}")
        rows = (j.get("data") or {}).get("ohlc") or []
        if not rows:
            break
        for x in rows:
            o, h, l, c = float(x["open"]), float(x["high"]), float(x["low"]), float(x["close"])
            if ok(o, h, l, c):
                out[day0(x["timestamp"])] = [o, h, l, c, float(x["volume"])]
        last = int(rows[-1]["timestamp"])
        if last + DAY <= start:
            break
        start = last + DAY
    return out


def yahoo(ticker):
    """Daily bars from Yahoo through yfinance (BTC-USD starts 17 Sep 2014; IBIT 11 Jan 2024)."""
    import yfinance as yf
    d = yf.Ticker(ticker).history(period="max", interval="1d", auto_adjust=False)
    out = {}
    for ix, x in d.iterrows():
        t = int(dt.datetime(ix.year, ix.month, ix.day, tzinfo=dt.timezone.utc).timestamp())
        o, h, l, c = float(x["Open"]), float(x["High"]), float(x["Low"]), float(x["Close"])
        if ok(o, h, l, c):
            out[t] = [o, h, l, c, float(x.get("Volume") or 0)]
    return out


def gold_monthly():
    """Gold's monthly price since 1833 (close only), from datahub's gold-prices set (GitHub copy as a back-up)."""
    import csv, io
    for url in ("https://datahub.io/core/gold-prices/_r/-/data/monthly.csv",
                "https://raw.githubusercontent.com/datasets/gold-prices/main/data/monthly.csv"):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as f:
                txt = f.read().decode()
            out = {}
            for row in csv.DictReader(io.StringIO(txt)):
                d, v = (row.get("Date") or "")[:7], row.get("Price")
                try:
                    y, m, c = int(d[:4]), int(d[5:7]), float(v)
                except Exception:
                    continue
                if c > 0:
                    out[int(dt.datetime(y, m, 1, tzinfo=dt.timezone.utc).timestamp())] = [c, c, c, c, 0]
            if out:
                return out
        except Exception as e:
            err = e
    raise err


def ratio(btc, gold):
    """BTC rows over the latest gold close on or before each day."""
    gd = sorted(gold)
    out, j, g = [], 0, None
    for row in btc:
        while j < len(gd) and gd[j] <= row[0]:
            g = gold[gd[j]][3]
            j += 1
        if g:
            out.append([row[0]] + [r(v / g) for v in row[1:5]] + [0])
    return out


def blockchain():
    """blockchain.info's daily BTC price (close only), used only for days no other source has."""
    j = get("https://api.blockchain.info/charts/market-price?timespan=all&format=json&sampled=false")
    out = {}
    for p in j.get("values") or []:
        c = float(p["y"])
        if c > 0:
            out[day0(p["x"])] = [c, c, c, c, 0]
    return out


def merge(parts, end):
    days = {}
    for name, part in parts:  # earlier sources win
        for t, v in part.items():
            if t < end and t not in days:
                days[t] = v
    return [[t] + [r(v) for v in days[t][:4]] + [round(days[t][4])] for t in sorted(days)]


def fetch(name, fn, *a):
    try:
        d = fn(*a)
        print(f"history {name}: {len(d)} days", flush=True)
        return name, d
    except Exception as e:
        print(f"history {name}: skipped ({e})", flush=True)
        return name, {}


def write(path, rows, src):
    if not rows:
        print(f"history {path}: no rows, not written", flush=True)
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    asof = dt.datetime.fromtimestamp(rows[-1][0], dt.timezone.utc).date().isoformat()
    with open(path, "w") as f:
        json.dump({"asof": asof, "src": src, "rows": rows}, f, separators=(",", ":"))
    print(f"history {path}: {len(rows)} rows to {asof}", flush=True)


def build(out):
    today = day0(time.time())
    parts = [fetch("CryptoCompare", cryptocompare), fetch("Bitstamp", bitstamp),
             fetch("Yahoo", yahoo, "BTC-USD"), fetch("blockchain.info", blockchain)]
    btc = merge(parts, today)
    write(os.path.join(out, "h", "btc.json"), btc, [n for n, p in parts if p])
    ibit = [fetch("Yahoo", yahoo, "IBIT")]
    write(os.path.join(out, "h", "ibit.json"), merge(ibit, today + DAY), [n for n, p in ibit if p])
    # gold: daily futures from Aug 2000, monthly before; then Bitcoin in gold (daily gold only, so each day uses a real close)
    gold = fetch("Yahoo", yahoo, "GC=F")[1]
    mon = fetch("datahub", gold_monthly)[1]
    first = min(gold) if gold else None
    older = {t: v for t, v in mon.items() if first is None or t < first}
    write(os.path.join(out, "h", "xau.json"), merge([("Yahoo", gold), ("datahub", older)], today),
          [n for n, p in (("Yahoo", gold), ("datahub", older)) if p])
    if gold:
        write(os.path.join(out, "h", "btcxau.json"), ratio(btc, gold), ["h/btc.json", "Yahoo GC=F"])


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "out")
