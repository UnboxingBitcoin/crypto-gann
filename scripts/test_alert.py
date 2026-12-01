"""Send one test notification to the ntfy channel."""
import json, os, urllib.request
topic = os.environ.get("NTFY_TOPIC", "").strip()
p = json.loads(urllib.request.urlopen(urllib.request.Request(
    "https://api.exchange.coinbase.com/products/BTC-USD/ticker", headers={"User-Agent": "crypto-gann"}), timeout=20).read())["price"]
req = urllib.request.Request(f"https://ntfy.sh/{topic}", data=f"Test alert. BTC is ${float(p):,.0f}. Cube alerts are running.".encode(),
                            headers={"Title": "Crypto Gann test alert", "Tags": "white_check_mark",
                                     "Click": "https://unboxingbitcoin.github.io/crypto-gann/"})
print(urllib.request.urlopen(req, timeout=20).read().decode()[:200])
