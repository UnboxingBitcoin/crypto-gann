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


RULES = {f.__name__: f for f in (cube_trend, cube_bounce, sq9_turn, season_turn, new_moon, mercury_direct,
                                 momentum, above_average, breakout, rsi_dip)}


def key(rule, params):
    """Fingerprint of an idea: the rule's code and its numbers. Change either and it counts as a new try."""
    src = inspect.getsource(RULES[rule]) + json.dumps(params, sort_keys=True)
    return hashlib.sha256(src.encode()).hexdigest()[:12]


def positions(d, rule, params):
    return RULES[rule](d, **params)
