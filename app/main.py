"""
main.py — FastAPI application entry point.
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import asyncio
import logging
import threading

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

from .ws_manager import manager, broadcast_loop
from .ml_model import train_model, start_periodic_retraining
from .market_data import generate_historical_candles, get_asset_list, ASSETS, get_candles
from .signals import get_signal_history, get_performance_stats, record_outcome, generate_signal
from .indicators import full_analysis
from .patterns import scan_patterns

app = FastAPI(title="Binary Options AI Platform", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    """Pre-generate historical data and train the ML model."""
    logger.info("Generating historical market data...")
    for asset in get_asset_list():
        generate_historical_candles(asset, count=300)

    logger.info("Starting ML model training (background)...")
    t = threading.Thread(target=train_model, daemon=True)
    t.start()

    # Periodic retraining every hour
    start_periodic_retraining(3600)

    # Start WebSocket broadcast loop
    asyncio.create_task(broadcast_loop())


# ─── WebSocket ────────────────────────────────────────────────────────────────
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()  # Keep connection alive
    except WebSocketDisconnect:
        manager.disconnect(websocket)


# ─── Health ───────────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "ok"}


# ─── Assets ──────────────────────────────────────────────────────────────────
@app.get("/api/assets")
async def list_assets():
    return {
        "assets": [
            {"symbol": k, "base_price": v["base"], "volatility": v["volatility"]}
            for k, v in ASSETS.items()
        ]
    }


# ─── Candles ──────────────────────────────────────────────────────────────────
@app.get("/api/candles/{asset}")
async def get_candle_history(asset: str, limit: int = 100, tf: int = 60):
    asset = asset.replace("-", "/")
    candles = get_candles(asset, tf)
    return {"asset": asset, "candles": candles[-limit:]}


# ─── Signals ─────────────────────────────────────────────────────────────────
@app.get("/api/signals")
async def list_signals(limit: int = 20):
    return {"signals": get_signal_history(limit)}


@app.post("/api/signals/generate/{asset}")
async def force_signal(asset: str):
    asset = asset.replace("-", "/")
    sig = generate_signal(asset)
    return {"signal": sig}


# ─── Analysis snapshot ───────────────────────────────────────────────────────
@app.get("/api/analysis/{asset}")
async def get_analysis(asset: str):
    asset = asset.replace("-", "/")
    candles = get_candles(asset)
    ind = full_analysis(candles)
    pat = scan_patterns(candles)
    return {"asset": asset, "indicators": ind, "patterns": pat}


# ─── History & Performance ───────────────────────────────────────────────────
@app.get("/api/history")
async def trade_history(limit: int = 50):
    return {"history": get_signal_history(limit)}


@app.post("/api/history/{signal_id}/outcome")
async def submit_outcome(signal_id: str, outcome: str):
    ok = record_outcome(signal_id, outcome.upper())
    return {"recorded": ok}


@app.get("/api/performance")
async def performance():
    from .ml_model import get_model_stats
    return {
        "signals": get_performance_stats(),
        "model": get_model_stats(),
    }


# ─── Admin ────────────────────────────────────────────────────────────────────
@app.get("/api/admin/stats")
async def admin_stats():
    from .ml_model import get_model_stats
    return {
        "assets": len(ASSETS),
        "active_connections": len(manager.active),
        "model": get_model_stats(),
        "performance": get_performance_stats(),
    }
