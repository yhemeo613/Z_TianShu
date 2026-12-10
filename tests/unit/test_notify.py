"""P1-003 notify 单测"""
from engine.notify import Notifier


def test_noop_without_token():
    n = Notifier(token="", chat_id="123")
    assert n.send("t") is False
    n2 = Notifier(token="abc", chat_id="")
    assert n2.send("t") is False


def test_send_success(monkeypatch):
    n = Notifier(token="tok", chat_id="42")
    captured = {}

    class FakeResp:
        status_code = 200

    def fake_post(url, json=None, timeout=None):
        captured["url"] = url
        captured["json"] = json
        return FakeResp()

    import engine.notify as mod
    monkeypatch.setattr(mod.requests, "post", fake_post)
    assert n.send("成交", "BTC 0.01") is True
    assert captured["json"]["chat_id"] == "42"
    assert "成交" in captured["json"]["text"]


def test_network_error_swallowed(monkeypatch):
    n = Notifier(token="tok", chat_id="42")

    def boom(*_a, **_k):
        raise ConnectionError("net down")

    import engine.notify as mod
    monkeypatch.setattr(mod.requests, "post", boom)
    assert n.send("t") is False  # 不抛出
