"""Bitcoin options data for the Options tab (Dec 26; owner: "Yeah, build the option tab", plan from the Bitcoin options study).
Reads Deribit's free public API (no key): every BTC option's open interest, mark IV and volume, the BTC index, DVOL, and daily
perpetual closes for realised volatility. Works out, per expiry: open interest, put/call, max pain, ATM IV, 25-delta skew and the
one-standard-deviation range; open interest by strike; and an estimate of dealer gamma by strike with the gamma flip.
Writes options.json and keeps one history row per day inside it.
Usage: python scripts/options.py OUT_DIR [PREVIOUS_options.json]
A failed read keeps the previous file and exits 0, so a Deribit outage never fails the run."""
import json, math, os, re, sys, time, urllib.request, urllib.parse, urllib.error
from datetime import datetime, timezone, timedelta

API = "https://www.deribit.com/api/v2/public/"
UA = {"User-Agent": "CryptoGannOptions/1.0", "Accept": "application/json"}
MON = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}

def get(method, **params):
    url = API + method + "?" + urllib.parse.urlencode(params)
    for n in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.loads(r.read())["result"]
        except Exception:
            if n == 2: raise
            time.sleep(5 * (n + 1))

def parse_name(name):
    """BTC-29JAN27-52000-C -> (expiry datetime 08:00 UTC, strike, 'C')"""
    m = re.match(r"BTC-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:\.\d+)?)-([CP])$", name)
    if not m: return None
    d, mo, y, k, cp = m.groups()
    return datetime(2000 + int(y), MON[mo], int(d), 8, tzinfo=timezone.utc), float(k), cp

def ncdf(x): return 0.5 * (1 + math.erf(x / math.sqrt(2)))
def npdf(x): return math.exp(-x * x / 2) / math.sqrt(2 * math.pi)

def bs_d1(F, K, T, iv): return (math.log(F / K) + 0.5 * iv * iv * T) / (iv * math.sqrt(T))
def delta(F, K, T, iv, cp):
    d1 = bs_d1(F, K, T, iv); return ncdf(d1) if cp == "C" else ncdf(d1) - 1
def gamma(F, K, T, iv): return npdf(bs_d1(F, K, T, iv)) / (F * iv * math.sqrt(T))

def max_pain(rows):
    strikes = sorted({r["k"] for r in rows})
    best, bp = None, None
    for P in strikes:
        pain = sum(r["oi"] * (max(P - r["k"], 0) if r["cp"] == "C" else max(r["k"] - P, 0)) for r in rows)
        if bp is None or pain < bp: best, bp = P, pain
    return best

def interp(xs, ys, x):
    """linear interpolation on sorted xs; None outside"""
    for i in range(len(xs) - 1):
        if xs[i] <= x <= xs[i + 1]:
            w = (x - xs[i]) / (xs[i + 1] - xs[i]) if xs[i + 1] != xs[i] else 0
            return ys[i] + w * (ys[i + 1] - ys[i])
    return None

def kind(exp):
    """daily, weekly (Friday), monthly (last Friday), quarterly (last Friday of Mar/Jun/Sep/Dec)"""
    if exp.weekday() != 4: return "daily"
    if (exp + timedelta(days=7)).month == exp.month: return "weekly"
    return "quarterly" if exp.month in (3, 6, 9, 12) else "monthly"

def build(book, spot, dvol, closes, prev, now):
    rows = []
    for b in book:
        p = parse_name(b.get("instrument_name", ""))
        if not p: continue
        exp, k, cp = p
        if exp <= now: continue
        rows.append({"exp": exp, "k": k, "cp": cp, "oi": float(b.get("open_interest") or 0), "iv": float(b.get("mark_iv") or 0) / 100,
                     "vol": float(b.get("volume") or 0), "F": float(b.get("underlying_price") or spot)})
    if not rows: raise ValueError("no options in the book")
    by = {}
    for r in rows: by.setdefault(r["exp"], []).append(r)
    expiries, strikes_out, gex = [], {}, {}
    for exp in sorted(by):
        R = by[exp]; T = max((exp - now).total_seconds() / 31557600, 1 / 8760); F = R[0]["F"] or spot
        oc = sum(r["oi"] for r in R if r["cp"] == "C"); op = sum(r["oi"] for r in R if r["cp"] == "P")
        vc = sum(r["vol"] for r in R if r["cp"] == "C"); vp = sum(r["vol"] for r in R if r["cp"] == "P")
        # ATM IV: mark IV interpolated at the forward, calls and puts averaged
        atm = []
        for cp in "CP":
            S = sorted((r["k"], r["iv"]) for r in R if r["cp"] == cp and r["iv"] > 0)
            v = interp([s[0] for s in S], [s[1] for s in S], F) if len(S) > 1 else None
            if v: atm.append(v)
        atm_iv = sum(atm) / len(atm) if atm else None
        # 25-delta skew: put IV at delta -0.25 minus call IV at delta +0.25 (positive = puts dearer)
        sk = None
        try:
            C = sorted((delta(F, r["k"], T, r["iv"], "C"), r["iv"]) for r in R if r["cp"] == "C" and r["iv"] > 0)
            P = sorted((delta(F, r["k"], T, r["iv"], "P"), r["iv"]) for r in R if r["cp"] == "P" and r["iv"] > 0)
            c25 = interp([c[0] for c in C], [c[1] for c in C], 0.25); p25 = interp([p[0] for p in P], [p[1] for p in P], -0.25)
            if c25 and p25: sk = (p25 - c25) * 100
        except (ValueError, ZeroDivisionError): sk = None
        mp = max_pain(R) if oc + op > 0 else None
        days = (exp - now).total_seconds() / 86400
        move = spot * atm_iv * math.sqrt(days / 365) if atm_iv else None
        key = exp.strftime("%Y-%m-%d")
        expiries.append({"e": key, "t": kind(exp), "days": round(days, 2), "oiC": round(oc, 1), "oiP": round(op, 1),
                         "usd": round((oc + op) * spot), "pcr": round(op / oc, 3) if oc else None, "pcrV": round(vp / vc, 3) if vc else None,
                         "mp": mp, "iv": round(atm_iv * 100, 1) if atm_iv else None, "skew": round(sk, 1) if sk is not None else None,
                         "lo": round(spot - move) if move else None, "hi": round(spot + move) if move else None})
        # open interest by strike within ±45% of spot
        st = {}
        for r in R:
            if r["oi"] <= 0 or not (0.55 * spot <= r["k"] <= 1.45 * spot): continue
            s = st.setdefault(r["k"], [0, 0]); s[0 if r["cp"] == "C" else 1] += r["oi"]
        strikes_out[key] = [[k, round(c, 1), round(p, 1)] for k, (c, p) in sorted(st.items())]
        # dealer gamma estimate ($ per 1% move): calls counted positive, puts negative (the usual public convention)
        for r in R:
            if r["oi"] <= 0 or r["iv"] <= 0: continue
            g = gamma(F, r["k"], T, r["iv"]) * r["oi"] * F * F * 0.01 * (1 if r["cp"] == "C" else -1)
            gex[r["k"]] = gex.get(r["k"], 0) + g
    # gamma flip: total exposure at a range of hypothetical prices; the zero crossing nearest spot
    def total_gex(S):
        tot = 0
        for r in rows:
            if r["oi"] <= 0 or r["iv"] <= 0: continue
            T = max((r["exp"] - now).total_seconds() / 31557600, 1 / 8760)
            tot += gamma(S, r["k"], T, r["iv"]) * r["oi"] * S * S * 0.01 * (1 if r["cp"] == "C" else -1)
        return tot
    grid = [spot * (0.7 + 0.005 * i) for i in range(121)]
    vals = [total_gex(S) for S in grid]
    flips = [grid[i] - vals[i] * (grid[i + 1] - grid[i]) / (vals[i + 1] - vals[i]) for i in range(len(grid) - 1) if vals[i] == 0 or vals[i] * vals[i + 1] < 0]
    flip = min(flips, key=lambda x: abs(x - spot)) if flips else None
    gx = [[k, round(v)] for k, v in sorted(gex.items()) if 0.6 * spot <= k <= 1.4 * spot and abs(v) >= 1]
    # realised volatility, 30 days, from daily closes
    rv = None
    if len(closes) >= 31:
        lr = [math.log(closes[i] / closes[i - 1]) for i in range(len(closes) - 30, len(closes))]
        m = sum(lr) / len(lr); rv = math.sqrt(sum((x - m) ** 2 for x in lr) / (len(lr) - 1) * 365) * 100
    oc = sum(e["oiC"] for e in expiries); op = sum(e["oiP"] for e in expiries)
    vc = sum(r["vol"] for r in rows if r["cp"] == "C"); vp = sum(r["vol"] for r in rows if r["cp"] == "P")
    summ = {"spot": round(spot, 1), "oiBtc": round(oc + op), "oiUsd": round((oc + op) * spot), "pcr": round(op / oc, 3) if oc else None,
            "pcrV": round(vp / vc, 3) if vc else None, "dvol": round(dvol[-1][1], 1) if dvol else None, "rv": round(rv, 1) if rv else None,
            "flip": round(flip) if flip else None, "gexNet": round(sum(v for _, v in gx))}
    # one history row per day (the latest reading of the day replaces earlier ones)
    hist = [h for h in (prev or {}).get("hist", []) if isinstance(h, dict) and h.get("d")]
    day = now.strftime("%Y-%m-%d"); hist = [h for h in hist if h["d"] != day]
    hist.append({"d": day, "pcr": summ["pcr"], "pcrV": summ["pcrV"], "dvol": summ["dvol"], "rv": summ["rv"], "oi": summ["oiUsd"], "spot": summ["spot"]})
    hist = hist[-400:]
    return {"asof": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "src": "Deribit public API", "sum": summ, "exp": expiries,
            "strikes": strikes_out, "gex": gx, "dvol": [[int(t / 1000), round(v, 1)] for t, v in (dvol or [])[-24 * 30:]], "hist": hist}

def main(out_dir, prev_path=None):
    prev = None
    if prev_path and os.path.exists(prev_path):
        try: prev = json.load(open(prev_path))
        except Exception: prev = None
    os.makedirs(out_dir, exist_ok=True); out = os.path.join(out_dir, "options.json")
    now = datetime.now(timezone.utc)
    try:
        book = get("get_book_summary_by_currency", currency="BTC", kind="option")
        spot = float(get("get_index_price", index_name="btc_usd")["index_price"])
        end = int(now.timestamp() * 1000)
        try:
            dv = get("get_volatility_index_data", currency="BTC", start_timestamp=end - 31 * 86400000, end_timestamp=end, resolution="3600")
            dvol = [[d[0], d[4]] for d in dv.get("data", [])]  # [time, open, high, low, close]
        except Exception: dvol = []
        try:
            ch = get("get_tradingview_chart_data", instrument_name="BTC-PERPETUAL", start_timestamp=end - 45 * 86400000, end_timestamp=end, resolution="1D")
            closes = [c for c in ch.get("close", []) if c]
        except Exception: closes = []
        doc = build(book, spot, dvol, closes, prev, now)
    except Exception as e:
        print("Deribit read failed:", type(e).__name__, str(e)[:200])
        if prev: json.dump(prev, open(out, "w"), separators=(",", ":")); print("kept the previous file")
        else: print("no previous file; nothing written")
        return
    json.dump(doc, open(out, "w"), separators=(",", ":"))
    s = doc["sum"]; print(f"spot {s['spot']} OI ${s['oiUsd']/1e9:.2f}B P/C {s['pcr']} / {s['pcrV']} DVOL {s['dvol']} RV {s['rv']} flip {s['flip']}")
    for e in doc["exp"][:14]: print(" ", e["e"], e["t"], f"${e['usd']/1e6:.0f}M", "maxpain", e["mp"], "P/C", e["pcr"], "IV", e["iv"], "skew", e["skew"])

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
