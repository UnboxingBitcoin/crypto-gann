"""Macro card for the Crypto tab. Usage: python scripts/macro.py <raw folder> <out folder>

<raw folder> holds fed_rates.json, recession.json and btc_crypto.json from Digital Oracle (MIT,
github.com/komako-workshop/digital-oracle), fetched by macro.yml in a job that cannot write to this repo.
This file picks the few readings we show, checks each one, and writes <out>/macro.json. A reading missing today keeps
its last value and date for up to 14 days; the page marks anything past its age limit as old.
"""
import datetime as dt, json, math, os, re, sys


def cards(raw, topic):
    try:
        d = json.load(open(os.path.join(raw, topic + ".json")))
        return [c for c in d["cards"] + d["derived_cards"] if isinstance(c.get("latest"), (int, float)) and math.isfinite(c["latest"]) and c.get("as_of")]
    except (OSError, ValueError, KeyError, TypeError) as e:
        print("no", topic, type(e).__name__)
        return []


def usd(v):
    a = abs(v)
    return f"${v / 1e12:.2f}T" if a >= 1e12 else f"${v / 1e9:.1f}B" if a >= 1e9 else f"${v / 1e6:.0f}M"


def vol(c):
    m = re.search(r"volume \$([\d,.]+)([MB]?)", c["context"])
    return float(m[1].replace(",", "")) * {"": 1, "M": 1e6, "B": 1e9}[m[2]] if m else 0


def signed(v, f):
    return ("+" if v > 0 else "−" if v < 0 else "") + f(abs(v))


def build(raw):
    out, fed, rec, btc = [], cards(raw, "fed_rates"), cards(raw, "recession"), cards(raw, "btc_crypto")
    by = lambda cs, p: next((c for c in cs if c["id"].startswith(p)), None)
    pc = lambda n: lambda v: f"{math.floor(v * 10 ** n + 0.5) / 10 ** n:.{n}f}%"

    def add(group, key, c, name, show, what, unit="pp", note="", hi=None, lo=None):
        if not c or (hi is not None and c["latest"] > hi) or (lo is not None and c["latest"] < lo):
            return
        dt.date.fromisoformat(c["as_of"])
        ch = [None if c.get(k) is None else signed(c[k], show if unit == "same" else lambda v: f"{v:.{1 if unit == 'odds' else 2}f} pts")
              for k in ("delta_7d", "delta_30d")]
        out.append(dict(g=group, k=key, n=name, v=show(c["latest"]), d=c["as_of"], max=int(c.get("max_age_days") or 5),
                        c7=ch[0], c30=ch[1], what=what, note=note, src=c["source"]))

    # Fed
    odds = []
    for c in fed:
        m = re.search(r"Will the Fed (increase|decrease) interest rates by (\d+)(\+?) bps after the (\w+ \d{4}) meeting", c["title"])
        if m and c["id"].startswith("polymarket_"):
            odds.append((c, m))
    if odds:
        c, m = max(odds, key=lambda x: vol(x[0]))
        add("fed", "odds", c, f"Fed {'raises' if m[1] == 'increase' else 'cuts'} {int(m[2]) / 100:g}%{' or more' if m[3] else ''}, {m[4]}", pc(0),
            "Chance that traders give this move at that Fed meeting. Real money is bet on it.", "odds", f"{usd(vol(c))} traded." + (" Thin market." if vol(c) < 1e5 else ""), 100, 0)
    c = by(fed, "nyfed_effr")
    r = c and re.search(r"target range ([\d.]+-[\d.]+%)", c["context"])
    add("fed", "now", c, "Fed rate now", pc(2), "What banks pay each other overnight. The Fed steers it.", note=f"Target range {r[1]}." if r else "", hi=25, lo=-2)
    path = sorted((c for c in fed if re.fullmatch(r"fed_path_\d{4}-\d\d", c["id"])), key=lambda c: c["id"])
    if path:
        c = path[-1]
        when = dt.date.fromisoformat(c["id"][9:] + "-01").strftime("%b %Y")
        m = re.search(r"= ([\d.]+) (hikes?|cuts?) priced", c["context"])
        add("fed", "path", c, f"Rate priced for {when}", pc(2), "Where futures traders expect the Fed rate to be by then.", note=f"About {m[1]} {m[2]} of 0.25%." if m else "", hi=25, lo=-2)
    add("fed", "y2", by(fed, "fred_dgs2"), "2-year Treasury yield", pc(2), "Moves with what traders expect from the Fed. A rising yield usually supports the dollar.", hi=25, lo=-2)
    # Recession
    m = [(c, x) for c in rec if c["id"].startswith("polymarket_") and (x := re.search(r": US recession (by end of|in) (\d{4})\?$", c["title"]))]
    if m:
        c, x = max(m, key=lambda y: vol(y[0]))
        add("rec", "odds", c, f"US recession {x[1]} {x[2]}", pc(0), "Chance that traders give a US recession. Real money is bet on it.", "odds",
            f"{usd(vol(c)) if vol(c) >= 1e6 else '$%s' % format(int(vol(c)), ',')} traded." + (" Thin market, so treat it as a rough guess." if vol(c) < 1e5 else ""), 100, 0)
    add("rec", "gdp", by(rec, "fred_gdpnow"), "US growth, live estimate", pc(1), "The Atlanta Fed's running estimate of this quarter's growth, as a yearly rate. Below 0% means shrinking.", note="Dated by the start of the quarter it covers.", hi=60, lo=-60)
    add("rec", "sahm", by(rec, "fred_sahm"), "Sahm rule", lambda v: f"{v:.2f}".replace("-", "−"), "Rise in US unemployment from its low. 0.50 or more has marked the start of past recessions.", note="Dated by month.", hi=20, lo=-5)
    add("rec", "curve", by(rec, "2s10s"), "10-year minus 2-year yield", lambda v: f"{v:.2f}%".replace("-", "−"), "Below zero has often come before a recession. A quick rise back above zero is a late warning.", hi=10, lo=-10)
    add("rec", "vix", by(rec, "cboe_vix"), "Stock market fear (VIX)", lambda v: f"{v:.1f}", "Under 15 is calm, 15 to 25 is normal, over 30 is fear.", hi=200, lo=0)
    # Bitcoin
    c = by(btc, "funding_btc")
    names = c and re.findall(r"(\w+) [+-][\d.]+%", c["context"])
    add("btc", "fund", c, "BTC funding, yearly", lambda v: f"{v:.1f}%".replace("-", "−"), "What traders with borrowed money pay to stay long. High means many leveraged buyers. Below zero means sellers pay.",
        note=f"Average of {', '.join(names)}." if names else "", hi=1000, lo=-1000)
    c = by(btc, "crypto_oi_btc")
    m = c and re.search(r"aggregated ([\w /+,]+?);", c["context"])
    part = bool(c and "blocked" in c["context"])
    who = re.sub(r"\s*[/+,]\s*", ", ", m[1].strip()) if m else ""
    add("btc", "oi", c, "BTC open interest" + (f", {who} only" if part and who else ""), usd, "Size of all open BTC futures bets. A fast rise means more leverage in the market.", "same",
        "Some exchanges block the server that fetches this, so it is not the whole market." if part else "", lo=0)
    add("btc", "stable", by(btc, "stablecoin_supply"), "Stablecoin supply", usd, "Digital dollars in crypto. Rising means new money is coming in, falling means it is leaving.", "same", lo=0)
    add("btc", "liq", by(btc, "us_net_liquidity"), "US dollar liquidity", usd, "Fed assets minus the government's cash and money parked at the Fed. Rising tends to help Bitcoin and stocks.", "same", lo=0)
    return out


def main(raw, out):
    os.makedirs(out, exist_ok=True)
    f, today = os.path.join(out, "macro.json"), dt.datetime.now(dt.timezone.utc).date()
    rows = build(raw)
    if not rows:
        sys.exit("no readings today; nothing published")
    have = {(r["g"], r["k"]) for r in rows}
    if os.path.exists(f):
        old = json.load(open(f))
        for r in old["rows"]:
            seen = r.get("seen", old["asof"])
            if (r["g"], r["k"]) not in have and (today - dt.date.fromisoformat(seen)).days <= 14:
                rows.append({**r, "seen": seen})
    order = ["odds", "now", "path", "y2", "gdp", "sahm", "curve", "vix", "fund", "oi", "stable", "liq"]
    rows.sort(key=lambda r: (["fed", "rec", "btc"].index(r["g"]), order.index(r["k"])))
    json.dump(dict(asof=today.isoformat(), rows=rows), open(f, "w"), separators=(",", ":"), ensure_ascii=False)
    for r in rows:
        print(r["g"], r["n"], r["v"], r["d"], r["c7"], r["c30"], r["note"])


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
