"""Prometheus 指标：未安装 prometheus-client 时全部 no-op。"""
import logging

LIVE = logging.getLogger("okx-engine.metrics")

try:
    from prometheus_client import CollectorRegistry, Counter, Gauge, start_http_server
    _AVAILABLE = True
except ImportError:  # pragma: no cover - 环境容错
    _AVAILABLE = False


class Metrics:
    """交易引擎指标收集器。prometheus-client 缺失时自动降级为 no-op。

    每个实例持有独立 CollectorRegistry，多实例互不冲突。
    """

    def __init__(self, enabled: bool = True, port: int = 9100) -> None:
        self._enabled = enabled and _AVAILABLE
        self._port = port
        self._server_started = False
        if self._enabled:
            self._registry = CollectorRegistry()
            reg = self._registry
            self.orders_submitted = Counter(
                "okx_orders_submitted_total", "提交的订单数", registry=reg
            )
            self.orders_filled = Counter(
                "okx_orders_filled_total", "成交订单数", registry=reg
            )
            self.orders_rejected = Counter(
                "okx_orders_rejected_total", "被拒订单数", registry=reg
            )
            self.position_net = Gauge("okx_position_net", "净持仓（币数量）", registry=reg)
            self.quote_mid = Gauge("okx_quote_mid", "最新中间价", registry=reg)
            self.last_fill_ts = Gauge(
                "okx_last_fill_timestamp", "最近成交时间戳", registry=reg
            )
        else:
            self.orders_submitted = self._Noop()
            self.orders_filled = self._Noop()
            self.orders_rejected = self._Noop()
            self.position_net = self._Noop()
            self.quote_mid = self._Noop()
            self.last_fill_ts = self._Noop()

    class _Noop:
        def inc(self, *_a, **_k):
            pass

        def set(self, *_a, **_k):
            pass

    @staticmethod
    def available() -> bool:
        return _AVAILABLE

    def start(self) -> None:
        """启动 /metrics HTTP 端口。仅首次调用生效；失败只告警。"""
        if not self._enabled or self._server_started:
            return
        try:
            start_http_server(self._port, registry=self._registry)
            self._server_started = True
            LIVE.info(f"metrics 端口已启动: {self._port}")
        except Exception as e:  # noqa: BLE001 端口占用等不应影响交易
            LIVE.warning(f"metrics 启动失败（不影响交易）: {e}")
            self._enabled = False

    # ---------- 语义化快捷方法 ----------
    def bump(self, counter: str) -> None:
        getattr(self, counter).inc()

    def record_mid(self, mid: float) -> None:
        self.quote_mid.set(mid)

    def set_position(self, net: float) -> None:
        self.position_net.set(net)

    def record_fill(self, ts: float) -> None:
        self.orders_filled.inc()
        self.last_fill_ts.set(ts)
