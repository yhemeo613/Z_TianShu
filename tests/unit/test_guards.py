"""P3-001 风控组件单测"""
import time
from types import SimpleNamespace

from engine.risk.guards import DrawdownGuard, DrawdownGuardConfig, RateGuard


class FakeCurrency:
    def __init__(self, code):
        self.code = code


class FakeBalance:
    def __init__(self, code, total):
        self.currency = FakeCurrency(code)
        self.total = total


def make_guard():
    """halt_sink 注入收集熔断消息，绕过只读 msgbus。"""
    cfg = DrawdownGuardConfig(component_id="DrawdownGuard-T001", max_drawdown_pct=1.0)
    halts = []
    guard = DrawdownGuard(cfg, halt_sink=halts)
    return guard, halts


def account_state(ccy, total):
    return SimpleNamespace(balances=[FakeBalance(ccy, total)])


def test_no_halt_when_drawdown_below_threshold():
    g, halts = make_guard()
    g._on_account_state(account_state("USDT", 100000))
    g._on_account_state(account_state("USDT", 99500))  # -0.5% < 1%
    assert not g.halted
    assert halts == []


def test_halt_when_drawdown_exceeds_threshold():
    g, halts = make_guard()
    g._on_account_state(account_state("USDT", 100000))
    g._on_account_state(account_state("USDT", 98999))  # -1.001% >= 1%
    assert g.halted
    assert len(halts) == 1
    assert halts[0]["reason"] == "drawdown"


def test_halt_fires_only_once():
    g, halts = make_guard()
    g._on_account_state(account_state("USDT", 100000))
    g._on_account_state(account_state("USDT", 98000))
    g._on_account_state(account_state("USDT", 97000))
    assert len(halts) == 1


def test_ignores_other_currencies():
    g, halts = make_guard()
    g._on_account_state(account_state("BTC", 100))  # BTC 余额不影响 USDT 权益
    assert g._peak is None
    assert halts == []


def test_rate_guard_allows_within_budget():
    r = RateGuard(max_actions_per_sec=4)
    assert r.allow(2) is True
    assert r.allow(2) is True


def test_rate_guard_blocks_when_exhausted():
    r = RateGuard(max_actions_per_sec=4)
    assert r.allow(4) is True
    assert r.allow(1) is False
    time.sleep(0.25)  # 回复约 1 个令牌
    assert r.allow(1) is True
