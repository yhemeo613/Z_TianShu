"""ParquetSink：行情与订单事件 buffer 后批量落 Parquet；pyarrow 缺失时降级 no-op。"""
import datetime
import logging
from pathlib import Path

from nautilus_trader.common.actor import Actor
from nautilus_trader.common.config import ActorConfig

LIVE = logging.getLogger("okx-engine.sinks.parquet")

try:
    import pyarrow as pa
    import pyarrow.parquet as pq
    _AVAILABLE = True
except ImportError:  # pragma: no cover
    _AVAILABLE = False

QUOTE_SCHEMA = pa.schema([
    ("instrument_id", pa.string()),
    ("bid", pa.float64()),
    ("ask", pa.float64()),
    ("ts_event", pa.int64()),
]) if _AVAILABLE else None

ORDER_SCHEMA = pa.schema([
    ("event_type", pa.string()),
    ("client_order_id", pa.string()),
    ("order_side", pa.string()),
    ("last_px", pa.string()),
    ("last_qty", pa.string()),
    ("ts_event", pa.int64()),
]) if _AVAILABLE else None


class ParquetSinkConfig(ActorConfig):
    root: str = "data"
    flush_secs: int = 5
    trader_id: str = "OKX-DEMO-001"


class ParquetSink(Actor):
    """订阅行情与订单事件，批量写 data/{date}/quotes.parquet 与 orders.parquet。"""

    def __init__(self, config: ParquetSinkConfig) -> None:
        super().__init__(config)
        self._cfg = config
        self._degraded = not _AVAILABLE
        self._quote_buffer: list[dict] = []
        self._order_buffer: list[dict] = []

    # ---------- 生命周期 ----------
    def on_start(self) -> None:
        if self._degraded:
            LIVE.warning("pyarrow 未安装，ParquetSink 降级 no-op")
            return
        self.msgbus.subscribe(topic="data.quotes.*", handler=self._on_quote)
        self.msgbus.subscribe(topic="events.order.*", handler=self._on_order)
        self.clock.set_timer(
            name="ParquetSink-flush",
            interval=datetime.timedelta(seconds=self._cfg.flush_secs),
            callback=self._on_timer,
        )
        self.log.info(f"ParquetSink 启动（root={self._cfg.root} flush={self._cfg.flush_secs}s）")

    def on_stop(self) -> None:
        self._flush()  # 停止前强制落盘，不丢数据

    # ---------- 订阅回调 ----------
    def _on_quote(self, tick) -> None:
        self._quote_buffer.append({
            "instrument_id": str(getattr(tick, "instrument_id", "")),
            "bid": float(getattr(tick, "bid_price", 0)),
            "ask": float(getattr(tick, "ask_price", 0)),
            "ts_event": getattr(tick, "ts_event", 0),
        })

    def _on_order(self, event) -> None:
        self._order_buffer.append({
            "event_type": type(event).__name__,
            "client_order_id": str(getattr(event, "client_order_id", "")),
            "order_side": str(getattr(event, "order_side", "")),
            "last_px": str(getattr(event, "last_px", "")),
            "last_qty": str(getattr(event, "last_qty", "")),
            "ts_event": getattr(event, "ts_event", 0),
        })

    def _on_timer(self, _event) -> None:
        self._flush()

    # ---------- 落盘 ----------
    def _flush(self) -> None:
        if self._degraded:
            self._quote_buffer.clear()
            self._order_buffer.clear()
            return
        day = datetime.datetime.now(datetime.UTC).strftime("%Y%m%d")
        out_dir = Path(self._cfg.root) / day
        try:
            out_dir.mkdir(parents=True, exist_ok=True)
            if self._quote_buffer:
                table = pa.Table.from_pylist(self._quote_buffer, schema=QUOTE_SCHEMA)
                pq.write_table(table, out_dir / "quotes.parquet")
                self._quote_buffer.clear()
            if self._order_buffer:
                table = pa.Table.from_pylist(self._order_buffer, schema=ORDER_SCHEMA)
                pq.write_table(table, out_dir / "orders.parquet")
                self._order_buffer.clear()
        except Exception as e:  # noqa: BLE001 磁盘问题不影响交易
            self._degraded = True
            LIVE.warning(f"Parquet 落盘失败，降级 no-op: {e}")

    # ---------- 测试辅助 ----------
    @property
    def quote_buffer_size(self) -> int:
        return len(self._quote_buffer)

    @property
    def order_buffer_size(self) -> int:
        return len(self._order_buffer)
