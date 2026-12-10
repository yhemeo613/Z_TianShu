"""RedisSink：实时状态与事件流写入 Redis；连接失败降级 no-op（只告警一次）。"""
import json
import logging

from nautilus_trader.common.actor import Actor
from nautilus_trader.common.config import ActorConfig

LIVE = logging.getLogger("okx-engine.sinks.redis")


class RedisSinkConfig(ActorConfig):
    host: str = "127.0.0.1"
    port: int = 6380
    db: int = 0
    trader_id: str = "OKX-DEMO-001"
    max_events: int = 1000


class RedisSink(Actor):
    """把持仓/最新价/事件流写入 Redis。任何 Redis 异常不影响交易主循环。"""

    def __init__(self, config: RedisSinkConfig, redis_client=None) -> None:
        super().__init__(config)
        self._cfg = config
        self._redis = redis_client  # 允许测试注入
        self._degraded = False

    # ---------- 生命周期 ----------
    def on_start(self) -> None:
        if self._redis is None:
            try:
                import redis as redis_lib
                self._redis = redis_lib.Redis(
                    host=self._cfg.host, port=self._cfg.port, db=self._cfg.db,
                    socket_timeout=2, socket_connect_timeout=2,
                )
                self._redis.ping()
            except Exception as e:  # noqa: BLE001
                self._degrade(f"Redis 连接失败，降级 no-op: {e}")
                self._redis = None
        self.msgbus.subscribe(topic="data.quotes.*", handler=self._on_quote)
        self.msgbus.subscribe(topic="events.order.*", handler=self._on_order)
        self.log.info(f"RedisSink 启动（目标 {self._cfg.host}:{self._cfg.port}）")

    def on_stop(self) -> None:
        try:
            if self._redis is not None:
                self._redis.close()
        except Exception:  # noqa: BLE001
            pass

    # ---------- 数据处理 ----------
    def _on_quote(self, tick) -> None:
        self._write_state({
            "last_price": str(getattr(tick, "ask_price", 0) or getattr(tick, "bid_price", 0)),
            "last_quote_symbol": str(getattr(tick, "instrument_id", "")),
            "updated_at": str(tick.ts_event),
        })

    def _on_order(self, event) -> None:
        payload = {
            "type": type(event).__name__,
            "client_order_id": str(getattr(event, "client_order_id", "")),
            "order_side": str(getattr(event, "order_side", "")),
            "last_px": str(getattr(event, "last_px", "")),
            "last_qty": str(getattr(event, "last_qty", "")),
            "ts_event": getattr(event, "ts_event", 0),
        }
        self._push_event(payload)
        if type(event).__name__ in ("OrderFilled", "OrderRejected"):
            self._write_state({"last_event": payload["type"]})

    # ---------- 内部 ----------
    @property
    def _state_key(self) -> str:
        return f"hft:state:{self._cfg.trader_id}"

    @property
    def _events_key(self) -> str:
        return f"hft:events:{self._cfg.trader_id}"

    def _write_state(self, mapping: dict) -> None:
        if self._redis is None:
            return
        try:
            self._redis.hset(self._state_key, mapping=mapping)
        except Exception as e:  # noqa: BLE001
            self._degrade(f"Redis 写状态失败，降级 no-op: {e}")
            self._redis = None

    def _push_event(self, payload: dict) -> None:
        if self._redis is None:
            return
        try:
            pipe = self._redis.pipeline()
            pipe.rpush(self._events_key, json.dumps(payload, ensure_ascii=False))
            pipe.ltrim(self._events_key, -self._cfg.max_events, -1)
            pipe.execute()
        except Exception as e:  # noqa: BLE001
            self._degrade(f"Redis 写事件失败，降级 no-op: {e}")
            self._redis = None

    def _degrade(self, msg: str) -> None:
        if not self._degraded:
            self._degraded = True
            LIVE.warning(msg)
