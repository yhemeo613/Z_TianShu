"""独立风控组件：回撤熔断 + 报价频率令牌桶。

设计约束（见 docs/okx-engine-spec.md）：
- 必须独立于 Strategy 进程生命周期（独立 Actor / 纯逻辑类）
- 任何风控动作通过 msgbus 发布 risk.halt，由 run.py/策略订阅响应
"""
import logging
import time

from nautilus_trader.common.actor import Actor
from nautilus_trader.common.config import ActorConfig

LIVE = logging.getLogger("okx-engine.risk")


# ---------------- 回撤熔断 ----------------
class DrawdownGuardConfig(ActorConfig):
    equity_currency: str = "USDT"
    max_drawdown_pct: float = 1.0  # 当日回撤百分比，如 1.0 = 1%


class DrawdownGuard(Actor):
    """订阅账户事件，权益较峰值回撤超限 → msgbus 发布 `risk.halt`。

    halt_sink: 可选 list，注入后 halts 会 append 到其中（测试/离线场景）；
    生产环境不传，走真实 msgbus。
    """

    def __init__(self, config: DrawdownGuardConfig, halt_sink: list | None = None) -> None:
        super().__init__(config)
        self._ccy = config.equity_currency
        self._max_dd_pct = config.max_drawdown_pct
        self._peak: float | None = None
        self._halted = False
        self._halt_sink = halt_sink

    @property
    def halted(self) -> bool:
        return self._halted

    def on_start(self) -> None:
        self.msgbus.subscribe(topic="events.account.*", handler=self._on_account_state)

    def _on_account_state(self, event) -> None:
        balances = getattr(event, "balances", []) or []
        equity = 0.0
        for b in balances:
            if getattr(b.currency, "code", "") == self._ccy:
                equity = float(b.total)
                break
        if equity <= 0:
            return

        if self._peak is None or equity > self._peak:
            self._peak = equity

        drawdown_pct = (self._peak - equity) / self._peak * 100.0
        if drawdown_pct >= self._max_dd_pct and not self._halted:
            self._halted = True
            LIVE.critical(
                f"回撤熔断触发：峰值 {self._peak:.2f} {self._ccy}，"
                f"当前 {equity:.2f}，回撤 {drawdown_pct:.2f}% >= {self._max_dd_pct}%"
            )
            halt_msg = {
                "reason": "drawdown",
                "peak": self._peak,
                "equity": equity,
                "drawdown_pct": drawdown_pct,
            }
            if self._halt_sink is not None:
                self._halt_sink.append(halt_msg)
            elif self.msgbus is not None:
                self.msgbus.publish(topic="risk.halt", msg=halt_msg)


# ---------------- 报价频率限制 ----------------
class RateGuard:
    """令牌桶：每秒最多 max_actions_per_sec 个动作；allow(n) 原子扣减。"""

    def __init__(self, max_actions_per_sec: float = 4.0) -> None:
        self._rate = float(max_actions_per_sec)
        self._tokens = float(max_actions_per_sec)
        self._last = time.monotonic()

    def allow(self, n: int = 1) -> bool:
        self._refill()
        if self._tokens >= n:
            self._tokens -= n
            return True
        return False

    def _refill(self) -> None:
        now = time.monotonic()
        elapsed = now - self._last
        if elapsed > 0:
            self._tokens = min(self._rate, self._tokens + elapsed * self._rate)
        self._last = now
