"""P1-001 config 鍔犺浇鍗曟祴"""
from engine.config import DEFAULTS, load_config


def test_load_full_config(tmp_path):
    cfg_file = tmp_path / "config.toml"
    cfg_file.write_text(
        '[strategy]\norder_size = 0.02\n'
        '[risk]\nmax_drawdown_pct = 2.5\n',
        encoding="utf-8",
    )
    cfg = load_config(cfg_file)
    assert cfg["strategy"]["order_size"] == 0.02
    assert cfg["risk"]["max_drawdown_pct"] == 2.5
    # 鏈鐩栧瓧娈典繚鎸侀粯璁?    assert cfg["strategy"]["spread_ratio"] == DEFAULTS["strategy"]["spread_ratio"]


def test_missing_section_uses_defaults(tmp_path):
    cfg_file = tmp_path / "config.toml"
    cfg_file.write_text('[redis]\nport = 7000\n', encoding="utf-8")
    cfg = load_config(cfg_file)
    assert cfg["redis"]["port"] == 7000
    assert cfg["redis"]["host"] == DEFAULTS["redis"]["host"]
    for section in DEFAULTS:
        assert section in cfg


def test_missing_file_returns_defaults(tmp_path):
    cfg = load_config(tmp_path / "not-exist.toml")
    assert cfg == DEFAULTS


# pytest rootdir 已含项目根，直接导入
