"""The judge: is a rule better than the luckiest of N worthless ones?

Scores TIMING, not BTC. Bitcoin rose hugely, so any rule that holds it looks brilliant. We take away what you would
have made by always holding the rule's average amount of BTC; what is left is what the rule's timing added.

Luck bar and confidence: the Deflated Sharpe Ratio (Bailey and Lopez de Prado, 2014), simplified to independent tries.
"""
import math
from statistics import NormalDist
import numpy as np

N01 = NormalDist()
YEAR = 365            # crypto trades every day
COST = 0.001          # 0.10% each time the rule goes in or out


def sharpe(x):
    s = x.std()
    return float(x.mean() / s) if s > 0 else 0.0


def streams(close, pos, avg=None):
    """Daily returns of the rule (after costs) and of its timing alone. pos is decided at the close, used the next day."""
    r = np.diff(close) / close[:-1]
    p = pos[:-1]
    cost = np.abs(np.diff(p, prepend=0.0)) * COST
    avg = p.mean() if avg is None else avg
    return p * r - cost, (p - avg) * r - cost, r


def luck_bar(tries, days):
    """Best daily Sharpe that pure luck should reach after this many tries."""
    if tries < 2:
        return 0.0
    g = 0.5772156649015329
    z = (1 - g) * N01.inv_cdf(1 - 1 / tries) + g * N01.inv_cdf(1 - 1 / (tries * math.e))
    return z / math.sqrt(days)


def confidence(x, bar):
    """Chance that the true Sharpe is above the bar, allowing for fat tails and lopsided returns."""
    sd = x.std()
    if sd == 0:
        return 0.0
    s, z = sharpe(x), (x - x.mean()) / sd
    skew, kurt = float((z ** 3).mean()), float((z ** 4).mean())
    v = max(1 - skew * s + (kurt - 1) / 4 * s * s, 1e-9)
    return N01.cdf((s - bar) * math.sqrt(len(x) - 1) / math.sqrt(v))
