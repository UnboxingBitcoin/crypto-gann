"""Daily build of the Crypto tab: blockchain and lending tables from the Blockworks Data API.

Writes OUT/chains.json. Needs the BLOCKWORKS_API_KEY environment variable (a GitHub secret).
If the key is missing or Blockworks fails, it keeps yesterday's chains.json so the page never goes blank,
and it never stops the rest of the daily build.
"""
import datetime as dt, json, os, sys, time, urllib.parse, urllib.request

OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
FIXTURES = os.environ.get("BW_FIXTURES")  # folder of saved responses, for testing without a key
API = "https://api.blockworks.com/query/timeseries"
REPO = os.environ.get("GITHUB_REPOSITORY", "UnboxingBitcoin/crypto-gann")

# Chains on the Crypto tab. Several network ids are added together into one row (Hyperliquid = HyperCore + HyperEVM).
CHAINS = [
    ("ethereum", "Ethereum", "ETH", ["09f15639-06cf-4460-83b8-a86de2f2db28"]),
    ("solana", "Solana", "SOL", ["b204e48e-9812-43e6-a00b-5fcfd40e04a2"]),
    ("hyperliquid", "Hyperliquid", "HYPE", ["be404878-b0f8-4989-9640-341d983e1f3a", "cdd097e5-bfcc-424f-b99a-a41a95fd7e98"]),
    ("base", "Base", "L2", ["d1696128-579b-46e9-ab5a-2ab33d8c4b7e"]),
    ("bnb", "BNB Chain", "BNB", ["ce84ab09-fec6-4024-a42a-53bdc0293038"]),
    ("tron", "Tron", "TRX", ["b0b77938-d093-4d3e-ba5e-a27608b55e9d"]),
    ("arbitrum", "Arbitrum", "L2", ["383aabb9-285c-4813-aa76-6987091b93a6"]),
]
# key in chains.json -> (Blockworks field, kind). "level" = value on the day; "flow" = 7-day total.
CHAIN_METRICS = {
    "tvl": ("tvl-usd", "level"),
    "stable": ("stablecoin-outstanding-supply-usd", "level"),
    "lend": ("lending-tvl-usd", "level"),
    "borrow": ("borrowed-usd", "level"),
    "addr": ("active-addresses", "avg"),
    "dex": ("dex-volume-usd", "flow"),
    "perp": ("perp-dex-volume-usd", "flow"),
    "rev": ("real-economic-value-usd", "flow"),
    "flow": ("net-capital-flow-usd", "flow"),
}
# Lending products per chain tab: (series key, label shown on the page).
LENDING = {
    "ethereum": [
        ("aave_aave-v3_ethereum", "Aave v3"), ("aave_aave-v4_ethereum", "Aave v4"),
        ("spark_spark-lend_ethereum", "Spark"), ("morpho_morpho-blue_ethereum", "Morpho"),
        ("compound_compound-v3_ethereum", "Compound v3"), ("fluid_fluid-lend_ethereum", "Fluid"),
        ("sky_sky-lockstake_ethereum", "Sky Lockstake"), ("euler_euler-evk_ethereum", "Euler"),
        ("lista-dao_lista-lend_ethereum", "Lista"),
    ],
    "solana": [
        ("jupiter_jupiter-lend_solana", "Jupiter Lend"), ("kamino_kamino-lend_solana", "Kamino"),
        ("loopscale_loopscale-core-lending_solana", "Loopscale"), ("save_save-lend_solana", "Save"),
        ("marginfi_marginfi-v2_solana", "marginfi"),
    ],
    "hyperliquid": [
        ("hyperliquid_hyperliquid-lend_hypercore", "Hyperliquid (HyperCore)"),
        ("hyperlend_hyperlend-pooled_hyperevm", "HyperLend"), ("morpho_morpho-blue_hyperevm", "Morpho"),
        ("euler_euler-evk_hyperevm", "Euler"), ("hyperlend_hyperlend-isolated_hyperevm", "HyperLend Isolated"),
    ],
}
LEND_METRICS = {"dep": ("deposits-usd", "level"), "bor": ("borrowed-usd", "level"), "rev": ("revenue-usd", "flow")}


def fetch(model, series, fields, name):
    """One timeseries request (at most 10 series). Returns {series key: {date: {field: value}}}."""
    if FIXTURES:
        body = json.load(open(os.path.join(FIXTURES, name + ".json")))
    else:
        q = urllib.parse.urlencode({"series": ",".join(series), "timeframe": "21d", "selections": ",".join(fields)})
        req = urllib.request.Request(f"{API}/{model}/1d?{q}", headers={
            "X-Blockworks-API-Key": os.environ["BLOCKWORKS_API_KEY"].strip(), "Accept": "application/json",
            "User-Agent": "crypto-gann/1.0 (+https://github.com/UnboxingBitcoin/crypto-gann)"})
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    body = json.load(r)
                break
            except urllib.error.HTTPError as e:
                if e.code == 429 and attempt < 2:
                    time.sleep(int(e.headers.get("Retry-After", "10")) + 1)
                    continue
                raise RuntimeError(f"{model}: HTTP {e.code}: {e.read()[:400].decode('utf-8', 'replace')}")
        time.sleep(1)
    d = body.get("data", body) if isinstance(body, dict) else body
    if isinstance(body, dict) and body.get("error"):
        raise RuntimeError(f"{model}: {body['error']}")
    names = [c["field"] for c in d["point_schema"]]
    out = {}
    for s in d["series"]:
        days = {}
        for p in s["points"]:
            day = dt.datetime.fromtimestamp(p[0], dt.timezone.utc).date()
            days[day] = dict(zip(names[1:], p[1:]))
        out[s["key"]] = days
    return out


def complete_day(data):
    """Latest day that is fully reported. Blockworks fills the newest day in over time,
    so a last day with clearly fewer values than the day before is left out."""
    count = {}
    for days in data.values():
        for day, vals in days.items():
            count[day] = count.get(day, 0) + sum(v is not None for v in vals.values())
    days = sorted(count)
    while len(days) > 8 and count[days[-1]] < 0.85 * count[days[-2]]:
        days.pop()
    return days[-1]


def value(days, field, kind, asof):
    """[value, change over 7 days as a ratio]. Levels look back up to 3 days for a gap."""
    def level(day):
        for k in range(4):
            v = days.get(day - dt.timedelta(days=k), {}).get(field)
            if v is not None:
                return v
        return None

    def window(end):
        vs = [days.get(end - dt.timedelta(days=k), {}).get(field) for k in range(7)]
        vs = [v for v in vs if v is not None]
        if not vs:
            return None
        return sum(vs) / len(vs) if kind == "avg" else sum(vs) * 7 / len(vs)

    if kind == "level":
        now, before = level(asof), level(asof - dt.timedelta(days=7))
    else:
        now, before = window(asof), window(asof - dt.timedelta(days=7))
    chg = now / before - 1 if now is not None and before not in (None, 0) and before > 0 and now >= 0 else None
    return [now, chg]


def add(a, b):
    """Add two [value, change] pairs, used to join HyperCore and HyperEVM."""
    if a[0] is None:
        return b
    if b[0] is None:
        return a
    # Rebuild the combined change from each part's previous value.
    prev = [v / (1 + c) if c is not None else None for v, c in (a, b)]
    tot = a[0] + b[0]
    chg = tot / sum(prev) - 1 if None not in prev and sum(prev) > 0 else None
    return [tot, chg]


def r(x):
    return None if x is None else round(x, 4) if abs(x) < 10 else round(x)


def build():
    fields = [f for f, _ in CHAIN_METRICS.values()]
    ids = [i for c in CHAINS for i in c[3]]
    data = fetch("blockchains", ids, fields, "blockchains")
    asof = complete_day(data)
    chains = []
    for key, name, tag, nets in CHAINS:
        m = {}
        for k, (f, kind) in CHAIN_METRICS.items():
            pair = [None, None]
            for n in nets:
                if n in data:
                    pair = add(pair, value(data[n], f, kind, asof))
            m[k] = [r(pair[0]), r(pair[1])]
        chains.append({"id": key, "name": name, "tag": tag, "m": m})

    lending, lend_asof = {}, None
    for chain, products in LENDING.items():
        d = fetch("lending-protocols-by-product", [k for k, _ in products],
                  [f for f, _ in LEND_METRICS.values()], "lending-" + chain)
        day = complete_day(d)
        lend_asof = max(lend_asof or day, day)
        rows = []
        for k, label in products:
            if k not in d:
                continue
            row = {"name": label, "proto": k.split("_")[0]}
            for mk, (f, kind) in LEND_METRICS.items():
                row[mk] = [r(x) for x in value(d[k], f, kind, day)]
            if not row["dep"][0]:
                continue
            row["util"] = r(row["bor"][0] / row["dep"][0]) if row["bor"][0] is not None else None
            rows.append(row)
        rows.sort(key=lambda x: -(x["dep"][0] or 0))
        lending[chain] = rows

    return {"asof": asof.isoformat(), "lendAsof": lend_asof.isoformat(),
            "built": dt.datetime.now(dt.timezone.utc).isoformat(timespec="minutes"),
            "src": "Blockworks", "chains": chains, "lending": lending}


def keep_previous(reason):
    print("chains: " + reason + "; keeping the last published chains.json", flush=True)
    try:
        url = f"https://raw.githubusercontent.com/{REPO}/data/chains.json"
        with urllib.request.urlopen(url, timeout=30) as r_:
            body = r_.read()
        json.loads(body)
        open(os.path.join(OUT, "chains.json"), "wb").write(body)
    except Exception as e:  # first run, or GitHub unreachable: the page shows "appears after the next run"
        print("chains: no previous file either (" + str(e) + ")", flush=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    if not FIXTURES and not os.environ.get("BLOCKWORKS_API_KEY"):
        return keep_previous("BLOCKWORKS_API_KEY is not set")
    try:
        doc = build()
    except Exception as e:
        return keep_previous("Blockworks request failed: " + repr(e)[:300])
    json.dump(doc, open(os.path.join(OUT, "chains.json"), "w"), separators=(",", ":"))
    print("chains: as of", doc["asof"], "·", len(doc["chains"]), "chains ·",
          sum(len(v) for v in doc["lending"].values()), "lending rows", flush=True)


if __name__ == "__main__":
    main()
