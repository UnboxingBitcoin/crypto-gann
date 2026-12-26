"""Headlines for the News tab (Dec 26, owner: "all the news regarding Bitcoin, crypto, tokenizations, and many big funds moving to the
blockchain thing. AI and the emergence of AI and Bitcoin ... I only know the high headlines only").
Reads public RSS feeds (crypto news sites and Google News searches), keeps headlines from the last 7 days, tags each one by its words
and writes news.json: {"asof": ISO time, "feeds": {source: count}, "items": [{"t": title, "u": link, "s": source, "d": unix time, "k": [tags]}]}.
Usage: python scripts/news.py OUT_DIR [PREVIOUS_news.json]   (a feed that fails keeps its headlines from the previous file)."""
import json, os, re, sys, time, html, urllib.request, urllib.parse, urllib.error
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone

SITES = [  # (name, feed, domain: if the feed refuses us, a Google News search of that domain stands in)
    ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/", "coindesk.com"),
    ("Cointelegraph", "https://cointelegraph.com/rss", "cointelegraph.com"),
    ("Decrypt", "https://decrypt.co/feed", "decrypt.co"),
    ("The Block", "https://www.theblock.co/rss.xml", "theblock.co"),
    ("Bitcoin Magazine", "https://bitcoinmagazine.com/.rss/full/", "bitcoinmagazine.com"),
]
# Google News results are kept only from these publishers, so the tab stays big headlines (owner: "I only know the high headlines only")
MAJOR = {s.lower() for s in """Reuters|Bloomberg|Bloomberg.com|The Wall Street Journal|WSJ|Financial Times|FT|CNBC|Forbes|Fortune|Barron's|MarketWatch|
Yahoo Finance|Business Insider|Axios|Associated Press|AP News|BBC|CNN|CNN Business|The New York Times|The Washington Post|The Guardian|The Economist|
Nikkei Asia|South China Morning Post|The Economic Times|Mint|Livemint|Moneycontrol|Business Standard|Hindustan Times|The Hindu BusinessLine|NDTV Profit|
TechCrunch|The Verge|Wired|Ars Technica|Fast Company|Investopedia|Morningstar|Kiplinger|Fox Business|ABC News|CBS News|NBC News|Time|The Information|
Semafor|Politico|Al Jazeera|Euronews|Handelsblatt|Le Monde|Yahoo News|Yahoo Finance UK|Benzinga|Investing.com|Blockworks|DL News|CoinDesk|The Block|
Decrypt|Cointelegraph|Bitcoin Magazine|Unchained|CryptoSlate|The Defiant|Fortune Crypto|Coinbase|BlackRock|Fidelity|U.Today""".replace("\n", "").split("|")}
GOOGLE = [  # Google News searches: wider coverage (Reuters, Bloomberg, CNBC ...); the publisher is named in each item
    "bitcoin",
    "tokenization OR tokenized fund OR \"real-world assets\"",
    "BlackRock OR Fidelity OR \"asset manager\" blockchain OR tokenized OR bitcoin",
    "\"artificial intelligence\" OR AI bitcoin OR crypto OR blockchain",
]
def gurl(q): return "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:7d", "hl": "en-US", "gl": "US", "ceid": "US:en"})

TAGS = {  # first match wins nothing: a headline can carry several tags
    "btc": r"\bbitcoin|\bbtc\b|\bsatoshi|\bhalving\b|\bsaylor\b|\blightning network",
    "tok": r"tokeni[sz]|\brwas?\b|real[- ]world assets?|on-?chain (?:fund|treasur|bond|stock|equit)|\bbuidl\b|blackrock|fidelity|franklin templeton|vanguard|jpmorgan|j\.p\. morgan|goldman|citi(?:group|bank)?\b|asset manager|money market|\betfs?\b|digital bond|tokenised|stablecoin law|genius act|clarity act",
    "ai": r"\bai\b|\ba\.i\.|artificial intelligence|openai|anthropic|nvidia|\bgpus?\b|machine learning|\bllms?\b|data cent(?:er|re)s?|bittensor|\bagi\b|chatgpt|ai agents?",
    "crypto": r"crypto|blockchain|ethereum|\beth\b|solana|\bxrp\b|ripple|stablecoin|\bdefi\b|\bweb3\b|binance|coinbase|altcoin|\btoken|\bnft|\bsec\b|on-?chain|\bdao\b|tether|usdc|memecoin|exchange hack|wallet",
}
TAGRE = {k: re.compile(v, re.I) for k, v in TAGS.items()}
UA = "Mozilla/5.0 (compatible; CryptoGannNews/1.0)"

def fetch(url, tries=3):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/xml, text/xml, */*"})
    for n in range(tries):
        if "news.google.com" in url: time.sleep(1.5)  # Google News refuses quick bursts now and then
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404, 410) or n == tries - 1: raise
            time.sleep(4 * (n + 1))
        except OSError:
            if n == tries - 1: raise
            time.sleep(4 * (n + 1))

def text(el, *names):
    for n in names:
        x = el.find(n)
        if x is not None:
            v = (x.text or x.get("href") or "").strip()
            if v: return v
    return ""

def when(s):
    if not s: return None
    try: return int(parsedate_to_datetime(s).timestamp())
    except Exception: pass
    try: return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())
    except Exception: return None

def clean(t):
    t = html.unescape(re.sub(r"<[^>]+>", "", t or "")).strip()
    return re.sub(r"\s+", " ", t)

def parse(raw, source, google=False):
    root = ET.fromstring(raw)
    A = "{http://www.w3.org/2005/Atom}"
    items = root.findall(".//item") or root.findall(f".//{A}entry")
    out = []
    for it in items:
        t = clean(text(it, "title", f"{A}title"))
        u = text(it, "link", f"{A}link")
        if not u:
            l = it.find(f"{A}link"); u = l.get("href", "") if l is not None else ""
        d = when(text(it, "pubDate", f"{A}published", f"{A}updated", "{http://purl.org/dc/elements/1.1/}date"))
        s = source
        if google:
            src = it.find("source")
            if src is not None and (src.text or "").strip(): s = src.text.strip()
            t = re.sub(r"\s*-\s+" + re.escape(s) + r"$", "", t)
        t = t.strip(" -|")
        if len(t) < 15 or not u.startswith(("https://", "http://")) or not d: continue
        out.append({"t": t[:220], "u": u, "s": s[:40], "d": d})
    return out

def tag(it, from_crypto_site):
    k = [n for n, r in TAGRE.items() if r.search(it["t"])]
    if from_crypto_site and "crypto" not in k: k.append("crypto")
    if "btc" in k and "crypto" not in k: k.append("crypto")
    return k

def norm(t): return re.sub(r"[^a-z0-9]+", " ", t.lower()).strip()[:90]

def main(out_dir, prev_path=None):
    prev = []
    if prev_path and os.path.exists(prev_path):
        try: prev = json.load(open(prev_path)).get("items", [])
        except Exception: prev = []
    now = int(time.time()); cutoff = now - 7 * 86400
    got, feeds, failed = [], {}, []
    jobs = [(n, u, False, True, dom) for n, u, dom in SITES] + [("Google News", gurl(q), True, False, None) for q in GOOGLE]
    for name, url, google, crypto_site, dom in jobs:
        label = name if not google else "Google News: " + urllib.parse.unquote_plus(url.split("q=")[1].split("&")[0]).replace(" when:7d", "")[:60]
        try:
            items = parse(fetch(url), name, google)
            if google: items = [i for i in items if i["s"].lower() in MAJOR]
        except Exception as e:
            items = []
            if dom:  # the site's own feed refused us: read its headlines through Google News instead
                try:
                    items = [dict(i, s=name) for i in parse(fetch(gurl("site:" + dom).replace("+when%3A7d", "+when%3A3d")), name, True)]
                    label += " (via Google News)"
                except Exception: items = []
            if not items: failed.append(f"{label}: {type(e).__name__}")
        for it in items: it["k"] = tag(it, crypto_site)
        got += items; feeds[label] = len(items)
    if failed:  # keep what a failed feed had last time
        names = {f.split(":")[0] for f in failed}
        got += [p for p in prev if p.get("s") in names]
    seen, items = set(), []
    for it in sorted(got, key=lambda x: -x["d"]):
        if it["d"] < cutoff or it["d"] > now + 3600: continue
        if not it.get("k"): continue  # Google results that match none of the topics
        n = norm(it["t"])
        if n in seen: continue
        seen.add(n); items.append(it)
    items = items[:250]
    os.makedirs(out_dir, exist_ok=True)
    doc = {"asof": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "feeds": feeds, "items": items}
    json.dump(doc, open(os.path.join(out_dir, "news.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print(json.dumps(feeds, indent=1)); print("kept", len(items), "failed", failed)
    if not items: sys.exit("no headlines at all")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
