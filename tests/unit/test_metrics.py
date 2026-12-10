"""P1-002 metrics 单测"""
import pytest

from engine.metrics import Metrics


@pytest.fixture
def metrics_no_server(monkeypatch):
    """不真正开 HTTP 端口的 Metrics（enabled 保持真，用于计数断言）。"""
    m = Metrics(enabled=True, port=0)
    m._server_started = True  # 阻止 start 真绑端口
    return m


def test_counters_increment(metrics_no_server):
    before = metrics_no_server.orders_submitted._value.get()
    metrics_no_server.bump("orders_submitted")
    metrics_no_server.bump("orders_submitted")
    assert metrics_no_server.orders_submitted._value.get() == before + 2


def test_gauge_set(metrics_no_server):
    metrics_no_server.set_position(0.02)
    assert metrics_no_server.position_net._value.get() == pytest.approx(0.02)
    metrics_no_server.record_mid(49107.5)
    assert metrics_no_server.quote_mid._value.get() == pytest.approx(49107.5)


def test_start_noop_when_disabled():
    m = Metrics(enabled=False)
    m.start()  # 不应抛异常
    assert not m._server_started


def test_start_failure_is_swallowed(monkeypatch):
    import engine.metrics as mod

    m = Metrics(enabled=True, port=9100)

    def boom(_port):
        raise OSError("port in use")

    monkeypatch.setattr(mod, "start_http_server", boom)
    m.start()  # 不应抛出
    assert m._enabled is False
