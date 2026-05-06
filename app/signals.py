"""
signals.py — Signal generation orchestrator.
Aggregates indicators + patterns + ML → weighted confidence → final signal.
"""

import time
import uuid
from typing import Optional

from .indicators import full_analysis
from .patterns import scan_patterns
from .ml_model import predict
from .market_data import get_candles, get_current_price, ASSETS

# ─── Risk management config ───────────────────────────────────────────────────
CONFIDENCE_THRESHOLD = 62.0          # Minimum confidence to emit a signal
MIN_SIGNAL_INTERVAL  = 30            # Seconds between signals per asset
_last_signal_time: dict[str, float] = {}

# Signal history (in-memory ring buffer)
_signal_history: list[dict] = []
MAX_HISTORY = 500


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _build_reasoning(ind: dict, pat: dict, ml: dict) -> list[str]:
    reasons = []

    # RSI
    r = ind.get("rsi")
    if r is not None:
        if r < 30:
            reasons.append(f"RSI {r} → oversold (bullish pressure)")
        elif r > 70:
            reasons.append(f"RSI {r} → overbought (bearish pressure)")
        else:
            reasons.append(f"RSI {r} → neutral zone")

    # MACD
    m = ind.get("macd", {})
    if m and m.get("crossover") != "none":
        reasons.append(f"MACD {m['crossover']} crossover detected")
    if m and m.get("histogram") is not None:
        hist = m["histogram"]
        reasons.append(f"MACD histogram: {'+' if hist > 0 else ''}{round(hist, 5)}")

    # Bollinger Bands
    bb = ind.get("bb", {})
    pos = bb.get("position")
    if pos == "below_lower":
        reasons.append("Price below lower Bollinger Band → potential bounce")
    elif pos == "above_upper":
        reasons.append("Price above upper Bollinger Band → potential reversal")

    # MA alignment
    ma = ind.get("ma", {})
    align = ma.get("ma_alignment")
    if align in ("bullish", "bearish"):
        reasons.append(f"Moving averages: {align} alignment")

    # Patterns
    if pat.get("patterns"):
        reasons.append(f"Patterns detected: {', '.join(pat['patterns'])}")
    trend = pat.get("trend", "sideways")
    reasons.append(f"Trend: {trend}")

    # Support / Resistance
    sr = ind.get("sr", {})
    if sr.get("near_support"):
        reasons.append("Near key support level")
    if sr.get("near_resistance"):
        reasons.append("Near key resistance level")

    # ML
    ml_prob = ml.get("ml_probability")
    if ml_prob is not None:
        reasons.append(f"ML model probability: {round(ml_prob * 100, 1)}% {ml['action']}")

    return reasons


def _weighted_confidence(ind: dict, pat: dict, ml: dict) -> tuple[str, float]:
    """Compute weighted BUY/SELL vote and confidence score."""
    buy_votes  = 0.0
    sell_votes = 0.0

    # RSI (weight 15)
    r = ind.get("rsi")
    if r is not None:
        if r < 35:
            buy_votes += 15
        elif r > 65:
            sell_votes += 15
        elif r < 50:
            buy_votes += 5
        else:
            sell_votes += 5

    # MACD (weight 20)
    m = ind.get("macd", {})
    if m:
        cross = m.get("crossover", "none")
        if cross == "bullish":
            buy_votes += 20
        elif cross == "bearish":
            sell_votes += 20
        hist = m.get("histogram")
        if hist is not None:
            if hist > 0:
                buy_votes += 8
            else:
                sell_votes += 8

    # BB (weight 12)
    bb = ind.get("bb", {})
    pos = bb.get("position")
    if pos == "below_lower":
        buy_votes += 12
    elif pos == "above_upper":
        sell_votes += 12
    elif pos == "upper_half":
        sell_votes += 4
    elif pos == "lower_half":
        buy_votes += 4

    # MA (weight 18)
    ma = ind.get("ma", {})
    align = ma.get("ma_alignment")
    if align == "bullish":
        buy_votes += 18
    elif align == "bearish":
        sell_votes += 18

    # Patterns (weight 15)
    bias = pat.get("bias", "neutral")
    if bias == "bullish":
        buy_votes += 15
    elif bias == "bearish":
        sell_votes += 15

    # Trend (weight 10)
    trend = pat.get("trend", "sideways")
    if trend == "uptrend":
        buy_votes += 10
    elif trend == "downtrend":
        sell_votes += 10

    # Momentum (weight 10)
    mom = ind.get("mom", {})
    mom_dir = mom.get("direction", "neutral")
    if mom_dir == "bullish":
        buy_votes += 10
    elif mom_dir == "bearish":
        sell_votes += 10

    # ML (weight 30)
    ml_action = ml.get("action", "HOLD")
    ml_conf   = ml.get("confidence", 50) / 100.0
    if ml_action == "BUY":
        buy_votes  += 30 * ml_conf
    elif ml_action == "SELL":
        sell_votes += 30 * ml_conf

    total = buy_votes + sell_votes
    if total == 0:
        return "HOLD", 0.0

    if buy_votes >= sell_votes:
        confidence = _clamp((buy_votes / total) * 100, 45, 95)
        return "BUY", round(confidence, 1)
    else:
        confidence = _clamp((sell_votes / total) * 100, 45, 95)
        return "SELL", round(confidence, 1)


def generate_signal(asset: str) -> Optional[dict]:
    """Generate a trading signal for the given asset."""
    now = time.time()
    last = _last_signal_time.get(asset, 0)
    if now - last < MIN_SIGNAL_INTERVAL:
        return None

    candles = get_candles(asset)
    if len(candles) < 35:
        return None

    ind = full_analysis(candles)
    pat = scan_patterns(candles)
    ml  = predict(candles)

    action, confidence = _weighted_confidence(ind, pat, ml)

    if action == "HOLD" or confidence < CONFIDENCE_THRESHOLD:
        return None

    # Suggest expiry based on volatility
    vol = ind.get("vol", {}).get("level", "medium")
    expiry = "30s" if vol == "high" else ("1m" if vol == "medium" else "5m")

    reasoning = _build_reasoning(ind, pat, ml)

    signal = {
        "id":           str(uuid.uuid4())[:8],
        "asset":        asset,
        "action":       action,
        "confidence":   confidence,
        "expiry":       expiry,
        "price":        get_current_price(asset),
        "reasoning":    reasoning,
        "indicators": {
            "rsi":      ind.get("rsi"),
            "macd":     ind.get("macd", {}).get("histogram"),
            "bb_pos":   ind.get("bb", {}).get("position"),
            "ma_align": ind.get("ma", {}).get("ma_alignment"),
            "trend":    pat.get("trend"),
            "patterns": pat.get("patterns", []),
        },
        "timestamp":    int(now * 1000),
    }

    _last_signal_time[asset] = now
    _signal_history.append(signal)
    if len(_signal_history) > MAX_HISTORY:
        _signal_history.pop(0)

    return signal


def get_signal_history(limit: int = 50) -> list[dict]:
    return list(reversed(_signal_history))[:limit]


def record_outcome(signal_id: str, outcome: str) -> bool:
    """Record WIN/LOSS outcome for a signal (for performance tracking)."""
    for s in _signal_history:
        if s["id"] == signal_id:
            s["outcome"] = outcome
            return True
    return False


def get_performance_stats() -> dict:
    outcomes = [s.get("outcome") for s in _signal_history if s.get("outcome")]
    wins  = outcomes.count("WIN")
    total = len(outcomes)
    return {
        "total_signals":  len(_signal_history),
        "resolved":       total,
        "wins":           wins,
        "losses":         total - wins,
        "win_rate":       round(wins / total * 100, 1) if total > 0 else 0,
    }
