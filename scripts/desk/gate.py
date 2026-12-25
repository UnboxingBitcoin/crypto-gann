"""The gate: money rules that no idea can argue with. The Desk tab's size check uses the same numbers (desk.js)."""
import math
RISK, CAP, MAX_OPEN, DAY_STOP = 0.005, 0.10, 5, 0.02


def max_size(account, entry, stop):
    """Largest amount of the coin allowed, for a buy with a stop below it."""
    if not (account > 0 and 0 < stop < entry):
        return 0.0
    return min(account * RISK / (entry - stop), account * CAP / entry)


def check(qty, entry, stop, account, open_count=0, pnl_today=0.0):
    """None if the trade is allowed, else the reason it is not."""
    if not all(math.isfinite(v) for v in (qty, entry, stop, account, pnl_today)):
        return "a number is missing"
    if not 0 < stop < entry:
        return "the stop must sit below the entry"
    if pnl_today <= -DAY_STOP * account:
        return "daily loss limit reached"
    if open_count >= MAX_OPEN:
        return "too many open positions"
    if not 0 < qty <= max_size(account, entry, stop) * (1 + 1e-9):
        return f"size not allowed, the most is {max_size(account, entry, stop):.6f}"
    return None
