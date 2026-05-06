"""
patterns.py — Candlestick pattern recognition and trend classification.
"""

import numpy as np
from typing import Optional


def _body(c: dict) -> float:
    return abs(c["close"] - c["open"])

def _range(c: dict) -> float:
    return c["high"] - c["low"]

def _upper_wick(c: dict) -> float:
    return c["high"] - max(c["open"], c["close"])

def _lower_wick(c: dict) -> float:
    return min(c["open"], c["close"]) - c["low"]

def _is_bullish(c: dict) -> bool:
    return c["close"] > c["open"]

def _is_bearish(c: dict) -> bool:
    return c["close"] < c["open"]


# ─── Single-candle patterns ───────────────────────────────────────────────────
def detect_doji(c: dict) -> bool:
    r = _range(c)
    if r == 0:
        return False
    return _body(c) / r < 0.1


def detect_hammer(c: dict) -> Optional[str]:
    """Bullish hammer (lower wick ≥ 2× body, small upper wick)."""
    body = _body(c)
    lower = _lower_wick(c)
    upper = _upper_wick(c)
    if body == 0:
        return None
    if lower >= 2 * body and upper <= 0.3 * body:
        return "hammer"
    return None


def detect_shooting_star(c: dict) -> Optional[str]:
    """Bearish shooting star (upper wick ≥ 2× body, small lower wick)."""
    body = _body(c)
    lower = _lower_wick(c)
    upper = _upper_wick(c)
    if body == 0:
        return None
    if upper >= 2 * body and lower <= 0.3 * body:
        return "shooting_star"
    return None


# ─── Two-candle patterns ──────────────────────────────────────────────────────
def detect_engulfing(prev: dict, curr: dict) -> Optional[str]:
    if _is_bearish(prev) and _is_bullish(curr):
        if curr["open"] < prev["close"] and curr["close"] > prev["open"]:
            return "bullish_engulfing"
    if _is_bullish(prev) and _is_bearish(curr):
        if curr["open"] > prev["close"] and curr["close"] < prev["open"]:
            return "bearish_engulfing"
    return None


def detect_tweezer(prev: dict, curr: dict) -> Optional[str]:
    tol = (prev["high"] - prev["low"]) * 0.05
    if abs(prev["low"] - curr["low"]) <= tol and _is_bearish(prev) and _is_bullish(curr):
        return "tweezer_bottom"
    if abs(prev["high"] - curr["high"]) <= tol and _is_bullish(prev) and _is_bearish(curr):
        return "tweezer_top"
    return None


# ─── Three-candle patterns ────────────────────────────────────────────────────
def detect_morning_star(c1: dict, c2: dict, c3: dict) -> bool:
    return (
        _is_bearish(c1) and _body(c1) > _range(c1) * 0.5 and
        _body(c2) < _body(c1) * 0.3 and
        _is_bullish(c3) and c3["close"] > (c1["open"] + c1["close"]) / 2
    )


def detect_evening_star(c1: dict, c2: dict, c3: dict) -> bool:
    return (
        _is_bullish(c1) and _body(c1) > _range(c1) * 0.5 and
        _body(c2) < _body(c1) * 0.3 and
        _is_bearish(c3) and c3["close"] < (c1["open"] + c1["close"]) / 2
    )


# ─── Trend detection ─────────────────────────────────────────────────────────
def detect_trend(candles: list[dict], period: int = 20) -> str:
    if len(candles) < period:
        return "sideways"
    closes = np.array([c["close"] for c in candles[-period:]])
    x = np.arange(len(closes))
    slope, _ = np.polyfit(x, closes, 1)
    pct_slope = slope / closes[0] * 100

    if pct_slope > 0.015:
        return "uptrend"
    elif pct_slope < -0.015:
        return "downtrend"
    return "sideways"


# ─── Full pattern scan ────────────────────────────────────────────────────────
def scan_patterns(candles: list[dict]) -> dict:
    if len(candles) < 3:
        return {"patterns": [], "trend": "unknown", "bias": "neutral"}

    c1, c2, c3 = candles[-3], candles[-2], candles[-1]
    found = []

    # Single candle
    if detect_doji(c3):
        found.append("doji")
    h = detect_hammer(c3)
    if h:
        found.append(h)
    ss = detect_shooting_star(c3)
    if ss:
        found.append(ss)

    # Two-candle
    eng = detect_engulfing(c2, c3)
    if eng:
        found.append(eng)
    twz = detect_tweezer(c2, c3)
    if twz:
        found.append(twz)

    # Three-candle
    if detect_morning_star(c1, c2, c3):
        found.append("morning_star")
    if detect_evening_star(c1, c2, c3):
        found.append("evening_star")

    trend = detect_trend(candles)

    # Bias from patterns
    bullish_patterns = {"hammer", "bullish_engulfing", "tweezer_bottom", "morning_star"}
    bearish_patterns = {"shooting_star", "bearish_engulfing", "tweezer_top", "evening_star"}
    bull_count = sum(1 for p in found if p in bullish_patterns)
    bear_count = sum(1 for p in found if p in bearish_patterns)
    bias = "bullish" if bull_count > bear_count else ("bearish" if bear_count > bull_count else "neutral")

    return {"patterns": found, "trend": trend, "bias": bias}
