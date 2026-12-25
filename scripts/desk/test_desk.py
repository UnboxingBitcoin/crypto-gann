"""Proves the desk can FAIL. Usage: python scripts/desk/test_desk.py <btc.json> [--full]
--full also shuffles BTC's own days many times and writes selfcheck.json: how often the judge is fooled by an empty
market, and how often it finds an edge that was planted on purpose."""
import contextlib, csv, io, json, os, sys, tempfile, datetime as dt
import numpy as np
import pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import menu, referee, gate
from judge import confidence, luck_bar, sharpe, streams

bad = []


def ok(c, what):
    print(("PASS " if c else "FAIL ") + what)
    if not c:
        bad.append(what)


def shuffled(d, rng, edge=0.0):
    """BTC's own candles in random order: same rises, falls and wild days, nothing to predict. edge plants a real pattern."""
    c = d.c.to_numpy()
    prev = np.concatenate([[d.o.iloc[0]], c[:-1]])
    f = np.stack([d.o / prev, d.h / prev, d.l / prev, d.c / prev], 1)
    f = f[rng.permutation(len(f))]
    if edge:                                           # days after a 28-day rise get a little better, others a little worse
        lc, out = np.zeros(len(f)), f.copy()
        for i in range(len(f)):
            up = 0 if i < 29 else (1 if lc[i - 1] > lc[i - 29] else -1)
            out[i] = f[i] * np.exp(edge * up)
            lc[i] = (lc[i - 1] if i else 0) + np.log(out[i, 3])
        f = out
    close = c[0] * np.exp(np.cumsum(np.log(f[:, 3])))
    prev = np.concatenate([[c[0]], close[:-1]])
    return pd.DataFrame({k: f[:, j] * prev for j, k in enumerate("ohlc")}, index=d.index)


def main(path, full):
    d = referee.candles(path)
    ideas = json.load(open(os.path.join(HERE, "ideas.json")))
    todo = ideas + [dict(id="menu: " + r, rule=r, params={k: int(v) if k != "near" else v for k, v in zip(menu.LIMITS[r], [(a + b) // 4 or 1 for a, b in menu.LIMITS[r].values()])})
                    for r in menu.RULES if r not in {i["rule"] for i in ideas}]
    for i in todo:                                     # 1. no peeking, for every idea and every rule on the menu
        a = menu.positions(d, i["rule"], i["params"])
        same = all(np.array_equal(a[:n], menu.positions(d.iloc[:n], i["rule"], i["params"])) for n in (900, 2500, 4000))
        ok(same and set(np.unique(a)) <= {0.0, 1.0}, f"{i['id']}: adding future candles does not change the past")
    r = np.diff(d.c.to_numpy()) / d.c.to_numpy()[:-1]
    cheat = np.append((r > 0).astype(float), 0)         # knows tomorrow
    ok(confidence(streams(d.c.to_numpy(), cheat)[1], luck_bar(1000, len(r))) > .99, "a rule that knows tomorrow passes")
    ok(abs(sharpe(streams(d.c.to_numpy(), np.ones(len(d)))[1])) < .05, "always holding BTC scores zero for timing")
    ok(luck_bar(2000, 3000) > luck_bar(20, 3000) > luck_bar(2, 3000) > 0, "more tries raise the luck bar")
    with tempfile.TemporaryDirectory() as t:           # 2. the record
        quiet = contextlib.redirect_stdout(io.StringIO())   # results are not printed: whoever adds an idea must not see them first
        with quiet:
            referee.main(path, t)
        one = open(t + "/trials.csv").read()
        with quiet:
            referee.main(path, t)
        ok(open(t + "/trials.csv").read() == one, "a second run adds nothing to the record")
        j = json.load(open(t + "/desk.json"))
        log = list(csv.DictReader(io.StringIO(one)))
        ok(all((r["sealed"] == "") == (r["verdict"] == "luck") for r in log), "sealed years stay shut for rejected ideas")
        ok(all(i["verdict"] == "paper" for i in j["ideas"]) and j["tries"] == len(log), "rejected ideas are counted but not sent to the site")
        base, now = dict(ideas[0], rule="momentum"), dt.datetime.now(dt.timezone.utc).date().isoformat()
        def refused(extra, why=""):
            keep = referee.json.load
            referee.json.load = lambda f: [dict(i) for i in ideas + extra] if f.name.endswith("ideas.json") else keep(f)
            try:
                with quiet:
                    referee.main(path, t)
                return False
            except SystemExit as e:
                return "REFUSED" in str(e) and why in str(e)
            finally:
                referee.json.load = keep
        mk = lambda n, **k: dict(base, **{"id": f"t{n}", "added": now, "params": {"days": 100 + n}, **k})
        ok(refused([mk(n) for n in range(4)], "the most is"), "four new ideas at once are refused")
        ok(refused([mk(1, added="2023-01-01")], "date it was added"), "a backdated idea is refused")
        ok(refused([mk(1, rule="os.system")], "not on the menu") and refused([mk(1, params={"days": 9999})], "must be from") and refused([mk(1, params={})], "exactly these numbers"), "an unknown rule or a number out of range is refused")
        ok(open(t + "/trials.csv").read() == one, "a refused idea leaves no trace in the record")
        ok(not refused([mk(1)]) and open(t + "/trials.csv").read().startswith(one), "one good new idea is judged and added at the end")
        ok("NaN" not in open(t + "/desk.json").read(), "no broken numbers in desk.json")
    ok(menu.key("momentum", {"days": 28}) != menu.key("momentum", {"days": 29}), "changing a number counts as a new try")
    ok(gate.check(.1, 50000, 49000, 100000) is None and gate.check(.21, 50000, 49000, 100000) is not None, "gate: 10% cap")   # 3. the gate
    ok(gate.check(.05, 50000, 40000, 100000) is None and gate.check(.06, 50000, 40000, 100000) is not None, "gate: 0.5% risk")
    ok(gate.check(.01, 50000, 51000, 100000) is not None, "gate: stop above entry blocked")
    ok(gate.check(.01, 50000, 49000, 100000, pnl_today=-2000) is not None, "gate: stops after a 2% down day")
    ok(gate.check(.01, 50000, 49000, 100000, open_count=5) is not None, "gate: sixth position blocked")
    ok(gate.check(float("nan"), 50000, 49000, 100000) is not None, "gate: missing number blocked")
    if full:
        n, rng = 400, np.random.default_rng(7)
        fixed = {i["id"]: menu.positions(d, i["rule"], i["params"]) for i in ideas if i["group"] == "Astro"}   # dates only
        res = {}
        for name, edge in (("empty", 0.0), ("weak", .001), ("strong", .003)):
            fooled = found = looked = 0
            for _ in range(n):
                m = shuffled(d, rng, edge)
                win = []
                for i in ideas:
                    pos = fixed.get(i["id"])
                    pos = menu.positions(m, i["rule"], i["params"]) if pos is None else pos
                    t = referee.cut(m, pos, referee.BUILD_FROM, "2023-06-30")[1]
                    if sharpe(t) > 0 and confidence(t, luck_bar(len(ideas), len(t))) > referee.NEED:
                        s = referee.cut(m, pos, referee.SEALED_FROM, "2026-12-24")[1]
                        win.append((i["id"], sharpe(s) >= sharpe(t) / 2))
                looked += bool(win)
                fooled += any(w for _, w in win)
                found += any(w for k, w in win if k == "momentum-28")
            res[name] = dict(markets=n, beatLuck=looked, approved=fooled, rightOne=found, edge=edge)
            print(name, res[name], flush=True)
        ok(res["empty"]["approved"] <= .05 * n, "empty markets: approved at most 1 in 20")
        ok(res["strong"]["rightOne"] >= .5 * n, "strong planted edge: found more often than not")
        json.dump(dict(date=dt.date.today().isoformat(), **res), open(os.path.join(HERE, "selfcheck.json"), "w"))
    if bad:
        sys.exit(f"{len(bad)} checks failed")
    print("ALL PASSED")


if __name__ == "__main__":
    main(sys.argv[1], "--full" in sys.argv)
