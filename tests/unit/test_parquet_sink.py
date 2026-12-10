"""P2-002 ParquetSink 单测"""
from types import SimpleNamespace

import pytest

from engine.sinks.parquet_sink import ParquetSink, ParquetSinkConfig

pytest.importorskip("pyarrow", reason="pyarrow 未安装时 ParquetSink 降级，无单测意义")


def make_sink(tmp_path, flush_secs=3600):
    cfg = ParquetSinkConfig(
        component_id="ParquetSink-T001", root=str(tmp_path),
        flush_secs=flush_secs, trader_id="T-TEST",
    )
    return ParquetSink(cfg)


def make_quote(px=100.0, ts=1):
    return SimpleNamespace(
        bid_price=px - 0.5, ask_price=px + 0.5,
        instrument_id="BTC-USDT-SWAP.OKX", ts_event=ts,
    )


def make_event(name="OrderFilled", ts=2):
    return SimpleNamespace(
        client_order_id="O-1", order_side="BUY",
        last_px="100", last_qty="0.01", ts_event=ts,
    )


def test_buffer_then_flush_writes_files(tmp_path):
    sink = make_sink(tmp_path)
    sink._on_quote(make_quote(100.0))
    sink._on_quote(make_quote(101.0))
    sink._on_order(make_event())
    assert sink.quote_buffer_size == 2
    assert sink.order_buffer_size == 1

    sink._flush()
    files = {p.name for p in tmp_path.rglob("*.parquet")}
    assert files == {"quotes.parquet", "orders.parquet"}
    assert sink.quote_buffer_size == 0
    assert sink.order_buffer_size == 0


def test_stop_flushes_buffer(tmp_path):
    sink = make_sink(tmp_path)
    sink._on_quote(make_quote())
    sink.on_stop()
    assert any(tmp_path.rglob("quotes.parquet"))


def test_empty_flush_creates_nothing(tmp_path):
    sink = make_sink(tmp_path)
    sink._flush()
    assert list(tmp_path.rglob("*.parquet")) == []
