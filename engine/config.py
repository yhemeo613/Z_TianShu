"""配置加载：读 config.toml，缺段安全兜底。"""
import tomllib
from pathlib import Path

DEFAULTS = {
    "strategy": {
        "instrument_id": "BTC-USDT-SWAP.OKX",
        "order_size": 0.01,
        "spread_ratio": 0.0005,
        "requote_threshold": 0.0002,
        "max_position": 0.05,
    },
    "risk": {
        "max_drawdown_pct": 1.0,
        "max_actions_per_sec": 4,
        "equity_currency": "USDT",
    },
    "redis": {"host": "127.0.0.1", "port": 6380, "db": 0},
    "metrics": {"enabled": True, "port": 9100},
    "notify": {"telegram_token": "", "telegram_chat_id": ""},
    "parquet": {"enabled": True, "flush_secs": 5, "root": "data"},
}

REQUIRED_SECTIONS = ("strategy", "risk", "redis", "metrics", "notify", "parquet")


def load_config(path: str | Path) -> dict:
    """读取 TOML 配置并与默认值深合并；文件不存在/缺段时用默认值。"""
    merged = {k: dict(v) for k, v in DEFAULTS.items()}
    p = Path(path)
    if not p.exists():
        return merged
    with open(p, "rb") as f:
        raw = tomllib.load(f)
    for section in REQUIRED_SECTIONS:
        if section in raw and isinstance(raw[section], dict):
            merged[section].update(raw[section])
    return merged
