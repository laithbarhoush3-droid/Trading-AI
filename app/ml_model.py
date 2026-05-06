"""
ml_model.py — Random Forest classifier for signal prediction.
Features: RSI, MACD histogram, BB position, MA alignment, momentum, vol, trend.
Trained on synthetic historical data at startup, re-trains periodically.
"""

import numpy as np
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score
import threading
import time
import logging

from .indicators import rsi, macd, bollinger_bands, moving_averages, volatility, momentum
from .patterns import detect_trend
from .market_data import generate_historical_candles, get_asset_list

logger = logging.getLogger(__name__)

# Direction labels: 1 = BUY, 0 = SELL
LABEL_BUY  = 1
LABEL_SELL = 0

_model_lock = threading.Lock()
_model: Pipeline | None = None
_accuracy: float = 0.0
_training_samples: int = 0


def _extract_features(candles: list[dict]) -> np.ndarray | None:
    """Convert candle history to feature vector for the ML model."""
    if len(candles) < 30:
        return None

    r = rsi(candles)
    m = macd(candles)
    bb = bollinger_bands(candles)
    ma = moving_averages(candles)
    vol = volatility(candles)
    mom = momentum(candles)
    trend = detect_trend(candles)

    # Encode categoricals
    bb_pos = {"above_upper": 1, "upper_half": 0.5, "lower_half": -0.5, "below_lower": -1}.get(bb.get("position"), 0)
    ma_align = {"bullish": 1, "neutral": 0, "bearish": -1}.get(ma.get("ma_alignment"), 0)
    vol_level = {"high": 1, "medium": 0, "low": -1}.get(vol.get("level"), 0)
    mom_dir = {"bullish": 1, "neutral": 0, "bearish": -1}.get(mom.get("direction"), 0)
    trend_enc = {"uptrend": 1, "sideways": 0, "downtrend": -1}.get(trend, 0)
    macd_cross = {"bullish": 1, "none": 0, "bearish": -1}.get((m or {}).get("crossover", "none"), 0)

    features = [
        r or 50.0,
        (m or {}).get("histogram") or 0.0,
        (m or {}).get("macd") or 0.0,
        bb_pos,
        (bb or {}).get("bandwidth") or 0.0,
        ma_align,
        vol_level,
        mom_dir,
        trend_enc,
        macd_cross,
    ]

    if any(f is None for f in features):
        return None
    return np.array(features, dtype=float)


def _generate_training_data() -> tuple[np.ndarray, np.ndarray]:
    """Generate training dataset from synthetic candles across all assets."""
    X, y = [], []
    assets = get_asset_list()

    for asset in assets:
        candles = generate_historical_candles(asset, count=400)
        for i in range(30, len(candles) - 5):
            window = candles[:i]
            feat = _extract_features(window)
            if feat is None:
                continue

            # Label: did price go up in next 5 candles?
            future_close  = candles[i + 4]["close"]
            current_close = candles[i]["close"]
            label = LABEL_BUY if future_close > current_close else LABEL_SELL

            X.append(feat)
            y.append(label)

    return np.array(X), np.array(y)


def train_model() -> None:
    global _model, _accuracy, _training_samples
    logger.info("Training ML model...")
    try:
        X, y = _generate_training_data()
        _training_samples = len(X)

        if len(X) < 50:
            logger.warning("Insufficient training data.")
            return

        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        pipeline = Pipeline([
            ("scaler", StandardScaler()),
            ("clf", RandomForestClassifier(
                n_estimators=150,
                max_depth=8,
                min_samples_split=5,
                class_weight="balanced",
                random_state=42,
                n_jobs=-1,
            ))
        ])

        pipeline.fit(X_train, y_train)
        y_pred = pipeline.predict(X_test)
        acc = accuracy_score(y_test, y_pred)

        with _model_lock:
            _model = pipeline
            _accuracy = round(float(acc) * 100, 2)

        logger.info(f"Model trained. Accuracy: {_accuracy}% on {_training_samples} samples.")

    except Exception as e:
        logger.error(f"Training failed: {e}")


def predict(candles: list[dict]) -> dict:
    """Return BUY/SELL prediction with probability confidence."""
    global _model
    with _model_lock:
        m = _model

    if m is None:
        return {"action": "HOLD", "confidence": 0, "ml_probability": None}

    feat = _extract_features(candles)
    if feat is None:
        return {"action": "HOLD", "confidence": 0, "ml_probability": None}

    proba = m.predict_proba(feat.reshape(1, -1))[0]
    buy_prob  = float(proba[1]) if len(proba) > 1 else 0.5
    sell_prob = float(proba[0])

    if buy_prob > sell_prob:
        return {"action": "BUY", "confidence": round(buy_prob * 100, 1), "ml_probability": round(buy_prob, 4)}
    else:
        return {"action": "SELL", "confidence": round(sell_prob * 100, 1), "ml_probability": round(sell_prob, 4)}


def get_model_stats() -> dict:
    return {
        "accuracy": _accuracy,
        "training_samples": _training_samples,
        "model_ready": _model is not None,
    }


def start_periodic_retraining(interval_seconds: int = 3600) -> None:
    """Retrain model in background every `interval_seconds`."""
    def loop():
        while True:
            train_model()
            time.sleep(interval_seconds)
    t = threading.Thread(target=loop, daemon=True)
    t.start()
