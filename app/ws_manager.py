"""
ws_manager.py — WebSocket connection manager + broadcast loop.
Pushes live candles and new signals to all connected clients.
"""

import asyncio
import json
import logging
import time
from fastapi import WebSocket

from .market_data import get_latest_candle, get_asset_list
from .signals import generate_signal

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)
        logger.info(f"WS connected. Total: {len(self.active)}")

    def disconnect(self, ws: WebSocket):
        self.active = [c for c in self.active if c != ws]

    async def broadcast(self, data: dict):
        if not self.active:
            return
        msg = json.dumps(data)
        dead = []
        for ws in self.active:
            try:
                await ws.send_text(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


manager = ConnectionManager()


async def broadcast_loop():
    """Background task: every second push candle updates; every 5s generate signals."""
    assets = get_asset_list()
    tick = 0

    while True:
        await asyncio.sleep(1)
        tick += 1

        # Push latest candle for every asset
        candles_update = {}
        for asset in assets:
            candle = get_latest_candle(asset)
            candles_update[asset] = candle

        await manager.broadcast({"type": "candles", "data": candles_update})

        # Generate signals every 5 ticks
        if tick % 5 == 0:
            new_signals = []
            for asset in assets:
                sig = generate_signal(asset)
                if sig:
                    new_signals.append(sig)

            if new_signals:
                await manager.broadcast({"type": "signals", "data": new_signals})
