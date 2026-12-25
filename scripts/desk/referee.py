"""The referee. Usage: python scripts/desk/referee.py <btc.json> <record folder>

Reads ideas.json (the only file an idea-hunting AI may write) and keeps the record folder:
  trials.csv   one line per idea ever tried, added once and never changed. More lines = a higher luck bar.
  desk.json    what the Desk tab shows.

Three stretches of BTC history, fixed by date so they cannot be moved to suit an idea:
  build    2015-01-01 to 2023-06-30   the idea must beat the luck bar here, with 95% confidence
  sealed   2023-07-01 to the day the idea was added   opened once, only if it passed the build years
  paper    every day after that   30 days at least before anyone thinks about real money
No orders are ever sent: there are no keys and no exchange connection anywhere in this folder.
"""
import csv, datetime as dt, json, os, sys
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import menu
from judge import COST, YEAR, confidence, luck_bar, sharpe, streams

BUILD_FROM, SEALED_FROM = "2015-01-01", "2023-07-01"
NEED, PAPER_DAYS = 0.95, 30
MAX_NEW, MAX_AGE = 3, 7        # at most 3 new ideas a run, dated within a week, once the record exists
FIELDS = ["key", "id", "rule", "params", "added", "judged", "tries", "bar", "build", "conf", "sealed", "verdict"]


def candles(path):
    rows = json.load(open(path))["rows"]
    d = pd.DataFrame([r[:5] for r in rows], columns=["t", "o", "h", "l", "c"])
    d.index = pd.to_datetime(d.pop("t"), unit="s")
    d = d[d.index >= "2014-01-01"].astype(float)      # a year of run-up for the averages
    if len(d) < 3500 or (d <= 0).any().any() or not d.index.is_monotonic_increasing or d.index.has_duplicates:
        sys.exit("BTC history looks wrong; nothing judged")
    return d


def cut(d, pos, a, b):
    """Rule, timing and BTC returns for days a..b. Average holding always comes from the build years."""
    i = d.index
    m = (i[1:] >= a) & (i[1:] <= b)
    bm = (i[1:] >= BUILD_FROM) & (i[1:] < SEALED_FROM)
    avg = pos[:-1][bm].mean()
    x, t, r = streams(d.c.to_numpy(), pos, avg)
    return x[m], t[m], r[m], i[1:][m]


def judge_new(d, idea, tries):
    pos = menu.positions(d, idea["rule"], idea["params"])
    end = (pd.Timestamp(SEALED_FROM) - pd.Timedelta(days=1)).strftime("%Y-%m-%d")
    _, t, _, _ = cut(d, pos, BUILD_FROM, end)
    bar, y = luck_bar(tries, len(t)), YEAR ** .5
    conf, sealed, build = confidence(t, bar), "", sharpe(t)
    if build <= 0 or conf <= NEED:
        verdict = "luck"
    else:                                              # the one look at the sealed years
        _, s, _, _ = cut(d, pos, SEALED_FROM, idea["added"])
        sealed = sharpe(s)
        verdict = "paper" if sealed >= build / 2 else "faded"
        sealed = round(sealed * y, 3)
    return dict(bar=round(bar * y, 3), build=round(build * y, 3), conf=round(conf, 4), sealed=sealed, verdict=verdict)


def growth(x):
    return float(np.prod(1 + x))


def drawdown(x):
    e = np.cumprod(np.concatenate([[1.0], 1 + x]))
    return float((e / np.maximum.accumulate(e) - 1).min())


def show(d, idea, row):
    """Numbers and curve for the site. The sealed stretch is shown only for ideas that opened it."""
    pos = menu.positions(d, idea["rule"], idea["params"])
    last = d.index[-1].strftime("%Y-%m-%d")
    end = (pd.Timestamp(SEALED_FROM) - pd.Timedelta(days=1)).strftime("%Y-%m-%d")
    x, _, r, days = cut(d, pos, BUILD_FROM, end)
    k = 14
    curve = [[days[j].strftime("%Y-%m-%d"), round(float(a), 3), round(float(b), 3)] for j, a, b in
             zip(range(0, len(x), k), np.cumprod(1 + x)[::k], np.cumprod(1 + r)[::k])]
    out = {k2: idea[k2] for k2 in ("id", "name", "group", "added", "does", "loser", "why")}
    p = pos[:-1][(d.index[1:] >= BUILD_FROM) & (d.index[1:] < SEALED_FROM)]
    out.update(verdict=row["verdict"], build=float(row["build"]), bar=float(row["bar"]), conf=float(row["conf"]),
               tries=int(row["tries"]), sealed=float(row["sealed"]) if row["sealed"] != "" else None,
               x=round(growth(x), 2), hold=round(growth(r), 2), dd=round(drawdown(x), 3), holdDd=round(drawdown(r), 3),
               inPct=round(float(p.mean()), 3), trades=int(np.abs(np.diff(p, prepend=0)).sum() / 2 + .5),
               curve=curve)
    f = (pd.Timestamp(idea["added"]) + pd.Timedelta(days=1)).strftime("%Y-%m-%d")
    if row["verdict"] == "paper":
        px, _, pr, _ = cut(d, pos, f, last)
        out["paper"] = dict(days=len(px), need=PAPER_DAYS, ret=round(growth(px) - 1, 4), hold=round(growth(pr) - 1, 4),
                            now=int(pos[-1]))
    return out


def main(path, rec):
    os.makedirs(rec, exist_ok=True)
    d = candles(path)
    ideas = json.load(open(os.path.join(HERE, "ideas.json")))
    if len({i["id"] for i in ideas}) != len(ideas):
        sys.exit("two ideas share an id")
    log = os.path.join(rec, "trials.csv")
    done = list(csv.DictReader(open(log))) if os.path.exists(log) else []
    seen = {r["key"]: r for r in done}
    new = []
    for i in ideas:
        if menu.problem(i):
            sys.exit(f"REFUSED {i.get('id')}: {menu.problem(i)}")
        dt.date.fromisoformat(i["added"])
        i["key"] = menu.key(i["rule"], i["params"])
        if i["key"] not in seen and i["key"] not in {n["key"] for n in new}:
            new.append(i)
    today = dt.datetime.now(dt.timezone.utc).date()
    if done and len(new) > MAX_NEW:
        sys.exit(f"REFUSED: {len(new)} new ideas, the most is {MAX_NEW}")
    if done and any(not -1 <= (today - dt.date.fromisoformat(i["added"])).days <= MAX_AGE for i in new):
        sys.exit("REFUSED: a new idea must carry the date it was added")
    tries = len(done) + len(new)                      # a batch is counted in full before any of it is judged
    for i in new:
        res = judge_new(d, i, tries)
        row = dict(key=i["key"], id=i["id"], rule=i["rule"], params=json.dumps(i["params"], sort_keys=True),
                   added=i["added"], judged=dt.datetime.now(dt.timezone.utc).date().isoformat(), tries=tries, **res)
        done.append(row)
        seen[i["key"]] = row
        print(f"{i['name']:28s} build {res['build']:6.2f}  bar {res['bar']:.2f}  confidence {res['conf']:.0%}  {res['verdict']}")
    if new:
        fresh = not os.path.exists(log)
        with open(log, "a", newline="") as f:         # append only
            w = csv.DictWriter(f, FIELDS)
            if fresh:
                w.writeheader()
            w.writerows(done[-len(new):])
    _, t, _, _ = cut(d, np.ones(len(d)), BUILD_FROM, "2023-06-30")
    out = dict(asof=d.index[-1].strftime("%Y-%m-%d"), tries=len(done), bar=round(luck_bar(len(done), len(t)) * YEAR ** .5, 3),
               need=NEED, cost=COST, build=[BUILD_FROM, "2023-06-30"], sealedFrom=SEALED_FROM, paperDays=PAPER_DAYS,
               passed=sum(r["verdict"] == "paper" for r in done),
               batch=dict(added=max(r["added"] for r in done)),
               ideas=[show(d, i, seen[i["key"]]) for i in ideas if seen[i["key"]]["verdict"] == "paper"])   # rejected ideas stay off the site
    b = [r for r in done if r["added"] == out["batch"]["added"]]
    out["batch"].update(n=len(b), passed=sum(r["verdict"] == "paper" for r in b))
    check = os.path.join(HERE, "selfcheck.json")
    if os.path.exists(check):
        out["selfcheck"] = json.load(open(check))
    json.dump(out, open(os.path.join(rec, "desk.json"), "w"), separators=(",", ":"), ensure_ascii=False)
    print(f"{len(new)} new, {len(done)} tries on record, luck bar {out['bar']}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
