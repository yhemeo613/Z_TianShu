"""
OKX USDT 永续做市引擎入口（全组件装配）。
  python engine/run.py --env demo --duration 60
  python engine/run.py --env live --size 0.005    # 实盘需输入 YES
"""
import argparse
import os
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

ENV_MAP = {"demo": "DEMO", "live": "LIVE"}


def load_profile(env: str) -> dict:
    with open(ROOT / "profiles.toml", "rb") as f:
        data = tomllib.load(f)
    profiles = data.get("profiles", data)
    if env not in profiles:
        sys.exit(f"profiles.toml 中没有 [{env}] 档")
    return profiles[env]


def main() -> None:
    parser = argparse.ArgumentParser(description="OKX USDT 永续做市引擎")
    parser.add_argument("--env", choices=["demo", "live"], default="demo")
    parser.add_argument("--pair", default=None, help="默认读 config.toml")
    parser.add_argument("--size", type=float, default=None)
    parser.add_argument("--spread", type=float, default=None)
    parser.add_argument("--max-position", type=float, default=None)
    parser.add_argument("--duration", type=int, default=0, help="秒；0=Ctrl+C 停止")
    parser.add_argument("--proxy", default="http://127.0.0.1:7890")
    parser.add_argument("--config", default=str(ROOT / "config.toml"))
    args = parser.parse_args()

    from engine.config import load_config

    profile = load_profile(args.env)
    cfg = load_config(args.config)
    strat_cfg = cfg["strategy"]
    risk_cfg = cfg["risk"]
    redis_cfg = cfg["redis"]
    metrics_cfg = cfg["metrics"]
    notify_cfg = cfg["notify"]
    parquet_cfg = cfg["parquet"]

    pair = args.pair or strat_cfg["instrument_id"]
    size = args.size if args.size is not None else strat_cfg["order_size"]
    spread = args.spread if args.spread is not None else strat_cfg["spread_ratio"]
    max_pos = args.max_position if args.max_position is not None else strat_cfg["max_position"]

    os.environ["OKX_API_KEY"] = profile["api_key"]
    os.environ["OKX_API_SECRET"] = profile["secret_key"]
    os.environ["OKX_API_PASSPHRASE"] = profile["passphrase"]
    if args.proxy:
        os.environ["HTTPS_PROXY"] = args.proxy
        os.environ["HTTP_PROXY"] = args.proxy

    if args.env == "live":
        print("=" * 60)
        print(f"⚠️  实盘模式！合约={pair} 单量={size} 价差={spread} 回撤熔断={risk_cfg['max_drawdown_pct']}%")
        print("=" * 60)
        if input("输入 YES 确认启动实盘交易: ") != "YES":
            return print("已取消")

    from nautilus_trader.adapters.okx import (
        OKXDataClientConfig,
        OKXExecClientConfig,
        OKXLiveDataClientFactory,
        OKXLiveExecClientFactory,
    )
    from nautilus_trader.config import InstrumentProviderConfig, TradingNodeConfig
    from nautilus_trader.core.nautilus_pyo3.okx import (
        OKXContractType,
        OKXEnvironment,
        OKXInstrumentType,
    )
    from nautilus_trader.live.node import TradingNode

    from engine.metrics import Metrics
    from engine.notify import Notifier
    from engine.risk.guards import DrawdownGuard, DrawdownGuardConfig, RateGuard
    from engine.sinks.parquet_sink import ParquetSink, ParquetSinkConfig
    from engine.sinks.redis_sink import RedisSink, RedisSinkConfig
    from engine.strategies.market_maker import (
        UsdtSwapMarketMaker,
        UsdtSwapMarketMakerConfig,
    )

    trader_id = f"OKX-{args.env.upper()}-001"
    env = OKXEnvironment.DEMO if args.env == "demo" else OKXEnvironment.LIVE
    print(f"环境: {args.env} | 合约: {pair} | 每档: {size} | 价差: {spread} | 熔断: {risk_cfg['max_drawdown_pct']}%")

    # ---------- 旁路组件（先于交易启动） ----------
    metrics = Metrics(enabled=metrics_cfg["enabled"], port=metrics_cfg["port"])
    metrics.start()
    notifier = Notifier(notify_cfg["telegram_token"], notify_cfg["telegram_chat_id"])

    rate_guard = RateGuard(risk_cfg["max_actions_per_sec"])
    drawdown = DrawdownGuard(DrawdownGuardConfig(
        component_id="DrawdownGuard",
        equity_currency=risk_cfg["equity_currency"],
        max_drawdown_pct=risk_cfg["max_drawdown_pct"],
    ))

    redis_sink = RedisSink(RedisSinkConfig(
        component_id="RedisSink",
        host=redis_cfg["host"], port=redis_cfg["port"], db=redis_cfg["db"],
        trader_id=trader_id,
    ))
    parquet_sink = ParquetSink(ParquetSinkConfig(
        component_id="ParquetSink",
        root=parquet_cfg["root"], flush_secs=parquet_cfg["flush_secs"],
        trader_id=trader_id,
    ))

    # ---------- 交易节点 ----------
    common = dict(
        environment=env,
        api_key=profile["api_key"],
        api_secret=profile["secret_key"],
        api_passphrase=profile["passphrase"],
        instrument_types=(OKXInstrumentType.SWAP,),
        contract_types=(OKXContractType.LINEAR,),
        instrument_provider=InstrumentProviderConfig(load_ids=(pair + ".OKX",)),
        proxy_url=args.proxy or None,
    )

    node_config = TradingNodeConfig(
        trader_id=trader_id,
        data_clients={"OKX": OKXDataClientConfig(**common)},
        exec_clients={"OKX": OKXExecClientConfig(**common)},
        timeout_connection=60.0,
    )

    node = TradingNode(config=node_config)
    node.add_data_client_factory("OKX", OKXLiveDataClientFactory)
    node.add_exec_client_factory("OKX", OKXLiveExecClientFactory)

    strategy = UsdtSwapMarketMaker(config=UsdtSwapMarketMakerConfig(
        instrument_id=pair + ".OKX",
        order_size=size,
        spread_ratio=spread,
        max_position=max_pos,
    ))
    strategy.rate_guard = rate_guard
    strategy.metrics = metrics
    strategy.notifier = notifier

    node.trader.add_strategy(strategy)
    node.trader.add_actor(drawdown)
    node.trader.add_actor(redis_sink)
    node.trader.add_actor(parquet_sink)
    node.build()

    # 回撤熔断响应：停止全部策略并撤单
    node.msgbus.subscribe(topic="risk.halt", handler=lambda msg: (
        notifier.send("⛔ 回撤熔断", str(msg)),
        node.trader.stop(),
    ))

    try:
        if args.duration > 0:
            print(f"运行 {args.duration} 秒后自动停止...")
            node.run()
            import time
            time.sleep(args.duration)
            node.stop()
        else:
            node.run()
    except KeyboardInterrupt:
        print("收到 Ctrl+C，停止...")
    finally:
        node.stop()
        node.dispose()


if __name__ == "__main__":
    main()
