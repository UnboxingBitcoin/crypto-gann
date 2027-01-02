"""Stock candles for the Chart tab (Jan 2: owner asked for Strategy and its preferreds, Strive and its preferred, Metaplanet and other
treasury companies, Tesla, the big AI stocks, the top chip and memory/storage stocks).

Yahoo Finance through yfinance, about 15 minutes behind. Writes, per stock, to the "stocks" branch:
  s/<KEY>/d.json   daily bars, full history        s/<KEY>/h.json   hourly bars (Yahoo keeps 2 years; kept here after that)
  s/<KEY>/m5.json  5-minute bars, last 120 days    s/quotes.json    last price and previous close for every stock
Each run reads the branch's files and adds the newest bars, so only the first run downloads whole histories.
Usage: python scripts/stocks.py OUT_DIR   (OUT_DIR holds the branch's current files, if any)
"""
import datetime as dt
import json
import os
import sys
import time

# key on the site: (Yahoo ticker, group). Keys stay plain letters because the site splits chart names at dots.
STOCKS = {
    "MSTR": ("MSTR", "t"), "STRK": ("STRK", "t"), "STRF": ("STRF", "t"), "STRD": ("STRD", "t"), "STRC": ("STRC", "t"),
    "ASST": ("ASST", "t"), "SATA": ("SATA", "t"), "METAPLANET": ("3350.T", "t"), "MARA": ("MARA", "t"), "XXI": ("XXI", "t"),
    "RIOT": ("RIOT", "t"), "BMNR": ("BMNR", "t"), "COIN": ("COIN", "t"),
    "NVDA": ("NVDA", "a"), "MSFT": ("MSFT", "a"), "GOOGL": ("GOOGL", "a"), "META": ("META", "a"), "AMZN": ("AMZN", "a"),
    "AAPL": ("AAPL", "a"), "TSLA": ("TSLA", "a"), "AVGO": ("AVGO", "a"), "AMD": ("AMD", "a"), "TSM": ("TSM", "a"),
    "ORCL": ("ORCL", "a"), "PLTR": ("PLTR", "a"), "ARM": ("ARM", "a"), "ASML": ("ASML", "a"), "ANET": ("ANET", "a"),
    "SMCI": ("SMCI", "a"), "CRWV": ("CRWV", "a"), "NBIS": ("NBIS", "a"), "VRT": ("VRT", "a"), "DELL": ("DELL", "a"),
    "QCOM": ("QCOM", "c"), "INTC": ("INTC", "c"),
    "MU": ("MU", "m"), "SKHYNIX": ("000660.KS", "m"), "SAMSUNG": ("005930.KS", "m"), "SNDK": ("SNDK", "m"),
    "WDC": ("WDC", "m"), "STX": ("STX", "m"),
}
KEEP_M5 = 120 * 86400


def r(x):
    x = float(x)
    return round(x, 2) if abs(x) >= 100 else round(x, 4) if abs(x) >= 1 else round(x, 6)


def load(path):
    try:
        with open(path) as f:
            return json.load(f)["rows"]
    except Exception:
        return []


def fetch(tk, interval, period):
    import yfinance as yf
    for i in range(3):
        try:
            d = yf.Ticker(tk).history(period=period, interval=interval, auto_adjust=False, prepost=False)
            break
        except Exception as e:
            err = e
            time.sleep(3 * (i + 1))
    else:
        raise err
    out = []
    for ix, x in d.iterrows():
        o, h, l, c = (float(x[k]) for k in ("Open", "High", "Low", "Close"))
        if not all(v == v and v > 0 for v in (o, h, l, c)):
            continue
        if interval == "1d":
            t = int(dt.datetime(ix.year, ix.month, ix.day, tzinfo=dt.timezone.utc).timestamp())
        else:
            t = int(ix.timestamp())
        v = x.get("Volume")
        out.append([t, r(o), r(max(o, h, l, c)), r(min(o, h, l, c)), r(c), int(v) if v == v and v else 0])
    return out


def merge(old, new):
    """New bars replace old ones at the same time. If a split moved the prices, the older stored bars are scaled to match."""
    if not new:
        return old
    first = new[0][0]
    keep = [a for a in old if a[0] < first]
    ov = {a[0]: a for a in old if a[0] >= first}
    for b in new:
        a = ov.get(b[0])
        if a and a[4] > 0 and abs(b[4] / a[4] - 1) > 0.2:  # same bar, price off by more than 20%: a split
            f = b[4] / a[4]
            keep = [[k[0], r(k[1] * f), r(k[2] * f), r(k[3] * f), r(k[4] * f), int(k[5] / f)] for k in keep]
            print(f"  scaled older bars by {f:.4f}", flush=True)
            break
    return keep + new


def write(path, rows, src):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump({"src": src, "rows": rows}, f, separators=(",", ":"))


def main(out):
    quotes, bad = {}, []
    for key, (tk, grp) in STOCKS.items():
        base = os.path.join(out, "s", key)
        try:
            for iv, name, full, part in (("1d", "d", "max", "1mo"), ("60m", "h", "730d", "5d"), ("5m", "m5", "60d", "5d")):
                p = os.path.join(base, name + ".json")
                old = load(p)
                rows = merge(old, fetch(tk, iv, part if old else full))
                if name == "m5" and rows:
                    rows = [a for a in rows if a[0] >= rows[-1][0] - KEEP_M5]
                if rows:
                    write(p, rows, "Yahoo Finance " + tk)
                if name == "d":
                    if len(rows) < 2:
                        raise ValueError("no daily bars")
                    quotes[key] = [rows[-1][4], rows[-2][4], rows[-1][0]]
                    print(f"{key:<11} {tk:<10} {len(rows):>6} days  last {rows[-1][4]}", flush=True)
        except Exception as e:
            bad.append(key)
            print(f"{key:<11} {tk:<10} failed: {e}", flush=True)
            try:  # keep the last known quote
                with open(os.path.join(out, "s", "quotes.json")) as f:
                    q0 = json.load(f)["q"]
                if key in q0:
                    quotes[key] = q0[key]
            except Exception:
                pass
    os.makedirs(os.path.join(out, "s"), exist_ok=True)
    with open(os.path.join(out, "s", "quotes.json"), "w") as f:
        json.dump({"at": int(time.time()), "q": quotes}, f, separators=(",", ":"))
    print(f"{len(quotes)} quotes, {len(bad)} failed: {' '.join(bad)}", flush=True)
    if len(bad) > len(STOCKS) // 2:
        sys.exit("more than half failed")


if __name__ == "__main__":
    main(sys.argv[1])
