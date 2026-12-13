"""Daily build for the Crypto Gann site: astro events + per-coin Gann pivots, windows and astro history."""
import datetime as dt, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import astro, gann

OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
# code -> (name, Yahoo ticker). Add more coins here and in index.html (COINS).
CRYPTO = {"BTC": ("Bitcoin", "BTC-USD")}


def main():
    gann.OUT = OUT
    os.makedirs(os.path.join(OUT, "s"), exist_ok=True)
    today = gann.TODAY
    ev = astro.events(gann.ASTRO_FROM, today + dt.timedelta(days=gann.HORIZON))
    ev_hist = [e for e in ev if e["d"] <= today.isoformat()]
    since = (today - dt.timedelta(days=30)).isoformat()
    json.dump({"asof": today.isoformat(), "events": [e for e in ev if e["d"] >= since],
               "pressure": [e for e in gann.seasonal(today.year - 1, today.year + 2) if e["d"] >= since]},
              open(os.path.join(OUT, "astro.json"), "w"), separators=(",", ":"))
    rows = []
    for code, (name, tk) in CRYPTO.items():
        t, d = gann.index_history([tk])
        print(code, None if d is None else len(d), flush=True)
        if d is not None:
            rows.append(gann.record("C_" + code, name, d, ev_hist) + [tk])
    if not rows:
        sys.exit("no coin data; not publishing")
    json.dump({"asof": today.isoformat(), "rows": rows}, open(os.path.join(OUT, "crypto.json"), "w"), separators=(",", ":"))
    try:  # full-history chart files (h/btc.json, h/ibit.json); never blocks the rest of the data
        import build_history
        build_history.build(OUT)
    except Exception as e:
        print("history skipped:", e, flush=True)


if __name__ == "__main__":
    main()
