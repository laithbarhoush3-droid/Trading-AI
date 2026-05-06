"""
indicators.py — Technical analysis indicators (RSI, MACD, EMA, Bollinger Bands, S&R).
All implemented in pure NumPy/Pandas for speed.
"""

import numpy as np
import pandas as pd
from typing import Optional


def _closes(candles: list[dict]) -> np.ndarray:
    return np.array([c["close"] for c in candles], dtype=float)

def _highs(candles: list[dict]) -> np.ndarray:
    return np.array([c["high"] for c in candles], dtype=float)

def _lows(candles: list[dict]) -> np.ndarray:
    return np.array([c["low"] for c in candles], dtype=float)


# ─── EMA ─────────────────────────────────────────────────────────────────────
def ema(series: np.ndarray, period: int) -> np.ndarray:
    result = np.full_like(series, np.nan)
    if len(series) < period:
        return result
    k = 2.0 / (period + 1)
    result[period - 1] = np.mean(series[:period])
    for i in range(period, len(series)):
        result[i] = series[i] * k + result[i - 1] * (1 - k)
    return result


def sma(series: np.ndarray, period: int) -> np.ndarray:
    result = np.full_like(series, np.nan)
    for i in range(period - 1, len(series)):
        result[i] = np.mean(series[i - period + 1: i + 1])
    return result


# ─── RSI ─────────────────────────────────────────────────────────────────────
def rsi(candles: list[dict], period: int = 14) -> Optional[float]:
    closes = _closes(candles)
    if len(closes) < period + 1:
        return None
    deltas = np.diff(closes)
    gains = np.where(deltas > 0, deltas, 0.0)
    losses = np.where(deltas < 0, -deltas, 0.0)
    avg_gain = np.mean(gains[-period:])
    avg_loss = np.mean(losses[-period:])
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return round(100 - 100 / (1 + rs), 2)


# ─── MACD ────────────────────────────────────────────────────────────────────
def macd(candles: list[dict], fast=12, slow=26, signal=9) -> dict:
    closes = _closes(candles)
    ema_fast = ema(closes, fast)
    ema_slow = ema(closes, slow)
    macd_line = ema_fast - ema_slow
    signal_line = ema(macd_line[~np.isnan(macd_line)], signal)

    # Align signal_line back to full length
    signal_full = np.full(len(macd_line), np.nan)
    valid_idx = np.where(~np.isnan(macd_line))[0]
    if len(valid_idx) >= signal:
        signal_full[valid_idx[signal - 1:]] = signal_line[~np.isnan(signal_line)]

    histogram = macd_line - signal_full

    def _last(arr):
        vals = arr[~np.isnan(arr)]
        return round(float(vals[-1]), 6) if len(vals) > 0 else None

    return {
        "macd": _last(macd_line),
        "signal": _last(signal_full),
        "histogram": _last(histogram),
        "crossover": _detect_crossover(macd_line, signal_full),
    }


def _detect_crossover(macd_line: np.ndarray, signal_line: np.ndarray) -> str:
    """Detect bullish/bearish crossover in last 3 bars."""
    valid = [(m, s) for m, s in zip(macd_line, signal_line)
             if not (np.isnan(m) or np.isnan(s))]
    if len(valid) < 2:
        return "none"
    prev_m, prev_s = valid[-2]
    curr_m, curr_s = valid[-1]
    if prev_m < prev_s and curr_m > curr_s:
        return "bullish"
    if prev_m > prev_s and curr_m < curr_s:
        return "bearish"
    return "none"


# ─── Bollinger Bands ──────────────────────────────────────────────────────────
def bollinger_bands(candles: list[dict], period: int = 20, std_dev: float = 2.0) -> dict:
    closes = _closes(candles)
    if len(closes) < period:
        return {"upper": None, "middle": None, "lower": None, "position": None}

    middle = sma(closes, period)
    rolling_std = np.array([np.std(closes[max(0, i - period + 1): i + 1])
                            for i in range(len(closes))])
    upper = middle + std_dev * rolling_std
    lower = middle - std_dev * rolling_std

    last_close = closes[-1]
    last_upper = upper[-1]
    last_lower = lower[-1]
    last_mid = middle[-1]

    if np.isnan(last_upper):
        position = None
    elif last_close > last_upper:
        position = "above_upper"
    elif last_close < last_lower:
        position = "below_lower"
    elif last_close > last_mid:
        position = "upper_half"
    else:
        position = "lower_half"

    def _r(x):
        return round(float(x), 6) if not np.isnan(x) else None

    return {
        "upper": _r(last_upper),
        "middle": _r(last_mid),
        "lower": _r(last_lower),
        "bandwidth": _r((last_upper - last_lower) / last_mid * 100) if last_mid else None,
        "position": position,
    }


# ─── Moving Averages ──────────────────────────────────────────────────────────
def moving_averages(candles: list[dict]) -> dict:
    closes = _closes(candles)

    def last_valid(arr):
        v = arr[~np.isnan(arr)]
        return round(float(v[-1]), 6) if len(v) > 0 else None

    ema9  = last_valid(ema(closes, 9))
    ema21 = last_valid(ema(closes, 21))
    ema50 = last_valid(ema(closes, 50))
    ema200= last_valid(ema(closes, 200))
    sma20 = last_valid(sma(closes, 20))

    price = closes[-1]

    # MA alignment signal
    bullish_alignment = (
        ema9 and ema21 and ema50 and
        ema9 > ema21 > ema50 and price > ema50
    )
    bearish_alignment = (
        ema9 and ema21 and ema50 and
        ema9 < ema21 < ema50 and price < ema50
    )

    return {
        "ema9": ema9, "ema21": ema21, "ema50": ema50, "ema200": ema200,
        "sma20": sma20,
        "ma_alignment": "bullish" if bullish_alignment else ("bearish" if bearish_alignment else "neutral"),
    }


# ─── Support & Resistance ────────────────────────────────────────────────────
def support_resistance(candles: list[dict], lookback: int = 50) -> dict:
    candles = candles[-lookback:] if len(candles) > lookback else candles
    highs = _highs(candles)
    lows  = _lows(candles)
    closes = _closes(candles)

    # Swing highs / lows
    resistance_levels = []
    support_levels = []
    for i in range(2, len(highs) - 2):
        if highs[i] > highs[i-1] and highs[i] > highs[i-2] and highs[i] > highs[i+1] and highs[i] > highs[i+2]:
            resistance_levels.append(highs[i])
        if lows[i] < lows[i-1] and lows[i] < lows[i-2] and lows[i] < lows[i+1] and lows[i] < lows[i+2]:
            support_levels.append(lows[i])

    current = closes[-1]
    nearest_resistance = min(resistance_levels, key=lambda x: abs(x - current)) if resistance_levels else None
    nearest_support    = min(support_levels,    key=lambda x: abs(x - current)) if support_levels    else None

    def _r(x):
        return round(float(x), 6) if x is not None and not np.isnan(x) else None

    return {
        "nearest_resistance": _r(nearest_resistance),
        "nearest_support":    _r(nearest_support),
        "near_resistance":    nearest_resistance is not None and abs(current - nearest_resistance) / current < 0.003,
        "near_support":       nearest_support    is not None and abs(current - nearest_support)    / current < 0.003,
    }


# ─── Volatility ───────────────────────────────────────────────────────────────
def volatility(candles: list[dict], period: int = 14) -> dict:
    closes = _closes(candles[-period:])
    if len(closes) < 2:
        return {"atr": None, "level": "unknown"}
    returns = np.diff(closes) / closes[:-1]
    vol = float(np.std(returns) * 100)
    level = "high" if vol > 0.5 else ("medium" if vol > 0.2 else "low")
    return {"std_pct": round(vol, 4), "level": level}


# ─── Momentum ────────────────────────────────────────────────────────────────
def momentum(candles: list[dict], period: int = 10) -> dict:
    closes = _closes(candles)
    if len(closes) < period + 1:
        return {"momentum": None, "direction": "neutral"}
    mom = closes[-1] - closes[-(period + 1)]
    pct = mom / closes[-(period + 1)] * 100
    direction = "bullish" if pct > 0.05 else ("bearish" if pct < -0.05 else "neutral")
    return {"momentum_pct": round(float(pct), 4), "direction": direction}


# ─── Full indicator snapshot ──────────────────────────────────────────────────
def full_analysis(candles: list[dict]) -> dict:
    return {
        "rsi":    rsi(candles),
        "macd":   macd(candles),
        "bb":     bollinger_bands(candles),
        "ma":     moving_averages(candles),
        "sr":     support_resistance(candles),
        "vol":    volatility(candles),
        "mom":    momentum(candles),
    }
