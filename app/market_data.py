"""
market_data.py — Simulated OHLCV price feed with realistic market behaviour.
In production, replace `get_live_price` with a WebSocket connection to your broker.
"""

import numpy as np
import pandas as pd
from datetime import datetime, timedelta
import random
import time

# ─── Asset registry ──────────────────────────────────────────────────────────
ASSETS = {
    "EUR/USD":  {"base": 1.0850, "volatility": 0.0003},
    "GBP/USD":  {"base": 1.2700, "volatility": 0.0004},
    "USD/JPY":  {"base": 154.50, "volatility": 0.050},
    "BTC/USD":  {"base": 62000, "volatility": 120.0},
    "ETH/USD":  {"base": 3100,  "volatility": 18.0},
    "XAU/USD":  {"base": 2320,  "volatility": 2.5},
    "EUR/GBP":  {"base": 0.8550, "volatility": 0.0002},
    "USD/CAD":  {"base": 1.3620, "volatility": 0.0003},
    "EUR/USD OTC": {"base": 1.0850, "volatility": 0.0005},
    "GBP/USD OTC": {"base": 1.2700, "volatility": 0.0006},
    "USD/JPY OTC": {"base": 154.50, "volatility": 0.080},
    "BTC/USD OTC": {"base": 62000, "volatility": 150.0},
    "AAPL OTC":    {"base": 170.00, "volatility": 0.15},
}

# In-memory state for each asset
_state: dict[str, dict] = {
    asset: {
        "price": info["base"],
        "trend": random.choice([-1, 0, 1]),
        "trend_strength": random.uniform(0.3, 1.0),
        "candles": {}, # tf_seconds -> list of candles
    }
    for asset, info in ASSETS.items()
}


def _next_price(asset: str) -> float:
    """Simulate next tick using Geometric Brownian Motion + trend bias."""
    info = ASSETS[asset]
    state = _state[asset]

    vol = info["volatility"]
    trend = state["trend"] * state["trend_strength"]

    if random.random() < 0.01:
        state["trend"] = random.choice([-1, 0, 1])
        state["trend_strength"] = random.uniform(0.3, 1.0)

    drift = trend * vol * 0.15
    shock = np.random.normal(0, vol)
    state["price"] = max(state["price"] + drift + shock, info["base"] * 0.5)
    return round(state["price"], 6 if info["base"] < 10 else 2)


def generate_historical_candles(asset: str, count: int = 200, tf_seconds: int = 60) -> list[dict]:
    """Generate synthetic historical OHLCV candles for charting."""
    info = ASSETS[asset]
    price = info["base"]
    vol = info["volatility"]
    trend = random.choice([-1, 0, 1])
    candles = []
    
    # Start time
    now_ts = int(datetime.utcnow().timestamp())
    now_ts = (now_ts // tf_seconds) * tf_seconds

    for i in range(count):
        if random.random() < 0.02:
            trend = random.choice([-1, 0, 1])

        o = price
        ticks = [o + trend * vol * 0.1 * j + np.random.normal(0, vol) for j in range(20)]
        h = max(o, max(ticks))
        l = min(o, min(ticks))
        c = ticks[-1]
        volume = random.randint(100, 5000)
        price = c

        candles.append({
            "time": now_ts - ((count - i - 1) * tf_seconds),
            "open": round(o, 6 if info["base"] < 10 else 2),
            "high": round(h, 6 if info["base"] < 10 else 2),
            "low":  round(l, 6 if info["base"] < 10 else 2),
            "close": round(c, 6 if info["base"] < 10 else 2),
            "volume": volume,
        })

    _state[asset]["candles"][tf_seconds] = candles
    return candles


def get_candles(asset: str, tf_seconds: int = 60) -> list[dict]:
    """Return cached candles for a specific timeframe."""
    candles_dict = _state[asset]["candles"]
    if tf_seconds not in candles_dict or not candles_dict[tf_seconds]:
        generate_historical_candles(asset, count=200, tf_seconds=tf_seconds)
    return candles_dict[tf_seconds]


def get_latest_candle(asset: str) -> dict:
    """Produce a new 1-second tick candle. Does not mutate historical arrays."""
    info = ASSETS[asset]
    o = _state[asset]["price"]
    
    # 1 second of price action
    ticks = [o + np.random.normal(0, info["volatility"]) for _ in range(5)]
    ticks = [t + _state[asset]["trend"] * info["volatility"] * 0.05 for t in ticks]
    h = max(o, max(ticks))
    l = min(o, min(ticks))
    c = ticks[-1]
    
    _state[asset]["price"] = c

    candle = {
        "time": int(datetime.utcnow().timestamp()),
        "open": round(o, 6 if info["base"] < 10 else 2),
        "high": round(h, 6 if info["base"] < 10 else 2),
        "low":  round(l, 6 if info["base"] < 10 else 2),
        "close": round(c, 6 if info["base"] < 10 else 2),
        "volume": random.randint(10, 500),
    }

    # Also update the 60s memory array so ML predictions still work (it expects get_candles to grow)
    candles_60s = _state[asset]["candles"].get(60, [])
    if candles_60s:
        last = candles_60s[-1]
        now_ts = int(datetime.utcnow().timestamp())
        current_tf_time = (now_ts // 60) * 60
        if last["time"] == current_tf_time:
            last["high"] = max(last["high"], h)
            last["low"] = min(last["low"], l)
            last["close"] = round(c, 6 if info["base"] < 10 else 2)
            last["volume"] += candle["volume"]
        else:
            candles_60s.append({
                "time": current_tf_time,
                "open": last["close"],
                "high": h,
                "low": l,
                "close": round(c, 6 if info["base"] < 10 else 2),
                "volume": candle["volume"]
            })
            if len(candles_60s) > 500:
                candles_60s.pop(0)

    return candle


def get_current_price(asset: str) -> float:
    return _state[asset]["price"]


def get_asset_list() -> list[str]:
    return list(ASSETS.keys())
