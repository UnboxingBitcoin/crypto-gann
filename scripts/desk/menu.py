"""The menu: every rule the desk may test. An idea picks a rule name and its numbers, never its own code.

Each rule gets daily BTC candles and returns, for every day, 1 (hold BTC) or 0 (sit in cash), decided at that
day's close. The judge applies it from the NEXT day, so a rule cannot trade on a price it has not seen.
test_desk.py proves that no rule changes its past when future candles are added.
"""
import inspect, hashlib, json, math, os, sys
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def hold_for(trigger, days):
    """1 on each trigger day and the days after it, `days` in all."""
    return pd.Series(trigger.astype(float)).rolling(days, min_periods=1).max().to_numpy()


def cube_trend(d):
    """In when BTC closes above a primary cube (n x n x n), out when it closes below one."""
    n = np.floor(np.cbrt(d.c.to_numpy()) + 1e-9)
    step = pd.Series(np.sign(np.diff(n, prepend=n[0]))).replace(0, np.nan).ffill().fillna(0)
    return (step > 0).astype(float).to_numpy()


def cube_bounce(d, near=0.01, days=10):
    """In for `days` days after the low touches the primary cube below and the close holds above it."""
    cube = np.floor(np.cbrt(d.c.to_numpy()) + 1e-9) ** 3
    return hold_for(d.l.to_numpy() <= cube * (1 + near), days)


def sq9_turn(d, turn=360):
    """Square of 9: in when the close is `turn` degrees above the last low, out when it is that far below the last high."""
    k, c = turn / 180, np.sqrt(d.c.to_numpy())
    out, pos, ext = np.zeros(len(c)), 0, c[0]
    for i, x in enumerate(c):
        if pos:
            ext = max(ext, x)
            if x <= ext - k:
                pos, ext = 0, x
        else:
            ext = min(ext, x)
            if x >= ext + k:
                pos, ext = 1, x
        out[i] = pos
    return out


SEASON = {(2, 4), (3, 21), (5, 6), (6, 21), (8, 8), (9, 23), (11, 8), (12, 21)}   # same dates as the Time tab


def season_turn(d, look=10, days=10):
    """Gann pressure dates as turns: if BTC fell into the date, in for the next `days` days."""
    day = np.array([(t.month, t.day) in SEASON for t in d.index])
    fell = (d.c < d.c.shift(look)).to_numpy()
    return hold_for(day & fell, days)


def new_moon(d, half=90):
    """In while the Moon is within `half` degrees of new moon (about 7 days each side), out around full moon."""
    import astro
    e = np.array([astro.wrap(astro.lon("Moon", astro.jd(t) + 1) - astro.lon("Sun", astro.jd(t) + 1)) for t in d.index])
    return (np.abs(e) < half).astype(float)


def mercury_direct(d):
    """In while Mercury moves forward, out while it is retrograde."""
    import astro
    return np.array([astro.spd("Mercury", astro.jd(t) + 1) > 0 for t in d.index], float)


def momentum(d, days=28):
    """In while BTC is higher than `days` days ago."""
    return (d.c > d.c.shift(days)).astype(float).to_numpy()


def above_average(d, days=200):
    """In while BTC closes above its `days`-day average."""
    return (d.c > d.c.rolling(days).mean()).astype(float).to_numpy()


def breakout(d, up=20, down=10):
    """In on a close above the highest high of the last `up` days, out on a close below the lowest low of `down` days."""
    hi, lo = d.h.shift(1).rolling(up).max(), d.l.shift(1).rolling(down).min()
    s = pd.Series(np.where(d.c > hi, 1.0, np.where(d.c < lo, 0.0, np.nan)))
    return s.ffill().fillna(0).to_numpy()


def rsi_dip(d, days=14, below=30, hold=10):
    """In for `hold` days after RSI closes under `below`."""
    x = d.c.diff()
    up = x.clip(lower=0).ewm(alpha=1 / days, adjust=False, min_periods=days).mean()
    dn = (-x).clip(lower=0).ewm(alpha=1 / days, adjust=False, min_periods=days).mean()
    return hold_for((100 - 100 / (1 + up / dn) < below).to_numpy(), hold)


def average_cross(d, fast=50, slow=200):
    """In while the `fast`-day average is above the `slow`-day average."""
    return (d.c.rolling(fast).mean() > d.c.rolling(slow).mean()).astype(float).to_numpy()


def calm_market(d, days=30, year=365):
    """In while the last `days` days swing less than the usual (median) level of the past year."""
    v = np.log(d.c).diff().rolling(days).std()
    return (v < v.rolling(year, min_periods=180).median()).astype(float).to_numpy()


def deep_fall(d, fall=30, hold=60, look=365):
    """In for `hold` days after BTC closes `fall`% or more under its highest close of the last `look` days."""
    return hold_for((d.c <= d.c.rolling(look, min_periods=30).max() * (1 - fall / 100)).to_numpy(), hold)


def red_streak(d, days=5, hold=5):
    """In for `hold` days after `days` falling closes in a row."""
    return hold_for(((d.c.diff() < 0).rolling(days).sum() == days).to_numpy(), hold)


def weekdays(d, first=0, last=4):
    """In for the UTC days `first` to `last` (Monday is 0). Decided the evening before."""
    t = (d.index.dayofweek.to_numpy() + 1) % 7
    return ((t >= first) & (t <= last)).astype(float)


def month_turn(d, before=2, after=3):
    """In for the last `before` days and first `after` days of each month."""
    t = d.index + pd.Timedelta(days=1)
    return ((t.day.to_numpy() <= after) | (t.days_in_month.to_numpy() - t.day.to_numpy() < before)).astype(float)


RULES = {f.__name__: f for f in (cube_trend, cube_bounce, sq9_turn, season_turn, new_moon, mercury_direct,
                                 momentum, above_average, breakout, rsi_dip,
                                 average_cross, calm_market, deep_fall, red_streak, weekdays, month_turn)}

# What each number may be. Adding a rule here costs nothing; testing one raises the luck bar for all.
LIMITS = {"cube_trend": {}, "cube_bounce": {"near": (.002, .05), "days": (2, 60)}, "sq9_turn": {"turn": (45, 2880)},
          "season_turn": {"look": (3, 60), "days": (3, 60)}, "new_moon": {"half": (20, 160)}, "mercury_direct": {},
          "momentum": {"days": (2, 365)}, "above_average": {"days": (5, 400)}, "breakout": {"up": (5, 250), "down": (3, 250)},
          "rsi_dip": {"days": (5, 50), "below": (10, 50), "hold": (2, 90)}, "average_cross": {"fast": (3, 150), "slow": (20, 400)},
          "calm_market": {"days": (7, 90), "year": (180, 730)}, "deep_fall": {"fall": (5, 80), "hold": (5, 365), "look": (30, 730)},
          "red_streak": {"days": (2, 12), "hold": (1, 60)}, "weekdays": {"first": (0, 6), "last": (0, 6)},
          "month_turn": {"before": (0, 10), "after": (0, 10)}}


def problem(idea):
    """Why this idea may not enter, or None."""
    want = {"id", "name", "group", "added", "rule", "params", "does", "loser", "why"}
    if set(idea) - {"source"} != want:
        return "fields must be " + ", ".join(sorted(want)) + " (and source, if any)"
    if not all(isinstance(v, str) and 0 < len(v) <= 240 for k, v in idea.items() if k != "params"):
        return "texts must be 1 to 240 characters"
    if idea["rule"] not in RULES:
        return f"{idea['rule']} is not on the menu"
    lim = LIMITS[idea["rule"]]
    if set(idea["params"]) != set(lim):
        return f"{idea['rule']} needs exactly these numbers: {sorted(lim)}"
    for k, v in idea["params"].items():
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not lim[k][0] <= v <= lim[k][1]:
            return f"{k} must be from {lim[k][0]} to {lim[k][1]}"
        if k != "near" and v != int(v):
            return f"{k} must be a whole number"
    return None


def key(rule, params):
    """Fingerprint of an idea: the rule's code and its numbers. Change either and it counts as a new try."""
    src = inspect.getsource(RULES[rule]) + json.dumps(params, sort_keys=True)
    return hashlib.sha256(src.encode()).hexdigest()[:12]


def positions(d, rule, params):
    return RULES[rule](d, **params)
