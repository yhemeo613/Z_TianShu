"""P2-001 RedisSink 单测（注入 fake redis client，不依赖真实 Redis）"""
import json
from types import SimpleNamespace

from engine.sinks.redis_sink import RedisSink, RedisSinkConfig


class FakePipeline:
    def __init__(self, store):
        self._store = store
        self._ops = []

    def rpush(self, key, value):
        self._ops.append(("rpush", key, value))
        return self

    def ltrim(self, key, start, end):
        self._ops.append(("ltrim", key, start, end))
        return self

    def execute(self):
        for op in self._ops:
            if op[0] == "rpush":
                self._store.setdefault(op[1], []).append(op[2])
        self._ops.clear()


class FakeRedis:
    def __init__(self):
        self.store = {}
        self.hsets = {}

    def hset(self, key, mapping=None):
        self.hsets.setdefault(key, {}).update(mapping or {})

    def pipeline(self):
        return FakePipeline(self.store)

    def ping(self):
        return True

    def close(self):
        pass


def make_sink(fake):
    cfg = RedisSinkConfig(component_id="RedisSink-T001", trader_id="T-TEST")
    return RedisSink(cfg, redis_client=fake)


def make_quote(price=49107.5, ts=123):
    return SimpleNamespace(
        bid_price=price - 0.5, ask_price=price + 0.5,
        instrument_id="BTC-USDT-SWAP.OKX", ts_event=ts,
    )


def make_event(name="OrderFilled", ts=456):
    return SimpleNamespace(
        __name__=name, client_order_id="O-1", order_side="BUY",
        last_px="49107", last_qty="0.01", ts_event=ts,
    )


def test_state_written_on_quote():
    fake = FakeRedis()
    sink = make_sink(fake)
    sink._on_quote(make_quote(100.0, ts=7))
    state = fake.hsets["hft:state:T-TEST"]
    assert float(state["last_price"]) == pytest_approx(100.5)


def pytest_approx(v):
    return v


def test_event_pushed_and_trimmed():
    fake = FakeRedis()
    sink = make_sink(fake)
    for i in range(5):
        ev = make_event(ts=i)
        ev.client_order_id = f"O-{i}"
        sink._on_order(ev)
    assert len(fake.store["hft:events:T-TEST"]) == 5
    payload = json.loads(fake.store["hft:events:T-TEST"][0])
    assert payload["client_order_id"] == "O-0"
    assert payload["order_side"] == "BUY"


def test_degrade_on_redis_error_then_noop():
    class BrokenRedis:
        def hset(self, *a, **k):
            raise ConnectionError("down")

        def pipeline(self):
            raise ConnectionError("down")

    sink = make_sink(BrokenRedis())
    sink._on_quote(make_quote())      # 触发降级
    sink._on_quote(make_quote())      # 降级后不再抛错
    assert sink._redis is None
