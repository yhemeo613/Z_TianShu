"""P4-001 集成测试：组件装配与 node 配置可构建（不连接交易所）。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from engine.config import load_config  # noqa: E402


def test_all_components_instantiable():
    """全部组件可独立实例化（生产装配路径的前置条件）。"""
    from engine.metrics import Metrics
    from engine.notify import Notifier
    from engine.risk.guards import DrawdownGuard, DrawdownGuardConfig, RateGuard
    from engine.sinks.parquet_sink import ParquetSink, ParquetSinkConfig
    from engine.sinks.redis_sink import RedisSink, RedisSinkConfig

    cfg = load_config(ROOT / "config.toml")
    metrics = Metrics(enabled=False)
    notifier = Notifier()
    rate = RateGuard(cfg["risk"]["max_actions_per_sec"])
    dd = DrawdownGuard(DrawdownGuardConfig(component_id="DD-T"), halt_sink=[])
    rs = RedisSink(RedisSinkConfig(component_id="RS-T"), redis_client=object())
    ps = ParquetSink(ParquetSinkConfig(component_id="PS-T", root=str(tmp_dir())))
    assert all(x is not None for x in [metrics, notifier, rate, dd, rs, ps])


def tmp_dir():
    import tempfile
    return tempfile.mkdtemp()


def test_trading_node_config_builds():
    """TradingNodeConfig + OKX 配置对象可构建（不真正连接）。"""
    from nautilus_trader.adapters.okx import OKXDataClientConfig, OKXExecClientConfig
    from nautilus_trader.config import InstrumentProviderConfig, TradingNodeConfig
    from nautilus_trader.core.nautilus_pyo3.okx import (
        OKXContractType,
        OKXEnvironment,
        OKXInstrumentType,
    )

    common = dict(
        environment=OKXEnvironment.DEMO,
        api_key="k", api_secret="s", api_passphrase="p",
        instrument_types=(OKXInstrumentType.SWAP,),
        contract_types=(OKXContractType.LINEAR,),
        instrument_provider=InstrumentProviderConfig(load_ids=("BTC-USDT-SWAP.OKX",)),
        proxy_url="http://127.0.0.1:7890",
    )
    node_cfg = TradingNodeConfig(
        trader_id="OKX-TEST-001",
        data_clients={"OKX": OKXDataClientConfig(**common)},
        exec_clients={"OKX": OKXExecClientConfig(**common)},
        timeout_connection=60.0,
    )
    assert str(node_cfg.trader_id) == "OKX-TEST-001"


def test_strategy_wires_optional_components():
    from engine.strategies.market_maker import (
        UsdtSwapMarketMaker,
        UsdtSwapMarketMakerConfig,
    )
    from engine.risk.guards import RateGuard

    strat = UsdtSwapMarketMaker(config=UsdtSwapMarketMakerConfig(
        instrument_id="BTC-USDT-SWAP.OKX",
    ))
    strat.rate_guard = RateGuard(4)
    assert strat.rate_guard.allow(1) is True
