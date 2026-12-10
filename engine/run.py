"""
OKX USDT 永续做市引擎入口。
一键切换模拟盘 / 实盘：
  python run.py --env demo                       # 模拟盘
  python run.py --env live --size 0.0005         # 实盘（需输入 YES 确认）
"""
import argparse
import os
import sys
import tomllib
from pathlib import Path

PROFILE_FILE = Path(__file__).parent / "profiles.toml"

ENV_MAP = {"demo": "DEMO", "live": "LIVE"}


def load_profile(env: str) -> dict:
    with open(PROFILE_FILE, "rb") as f:
        data = tomllib.load(f)
    profiles = data.get("profiles", data)  # 支持 [profiles.demo] 或 [demo] 两种写法
    if env not in profiles:
        sys.exit(f"profiles.toml 中没有 [{env}] 档")
    return profiles[env]


def main() -> None:
    parser = argparse.ArgumentParser(description="OKX USDT 永续做市引擎")
    parser.add_argument("--env", choices=["demo", "live"], default="demo", help="运行环境")
    parser.add_argument("--pair", default="BTC-USDT-SWAP", help="合约（如 BTC-USDT-SWAP / ETH-USDT-SWAP）")
    parser.add_argument("--size", type=float, default=0.001, help="每档下单量（币数量）")
    parser.add_argument("--spread", type=float, default=0.0005, help="挂单价差比例")
    parser.add_argument("--max-position", type=float, default=0.01, help="单边净持仓上限（币数量）")
    parser.add_argument("--duration", type=int, default=0, help="自动运行秒数（0=手动回车停止）")
    parser.add_argument("--proxy", default="http://127.0.0.1:7890", help="HTTP 代理（留空则不用代理）")
    args = parser.parse_args()

    profile = load_profile(args.env)

    # 凭证经环境变量传给 adapter；代理供 Rust 内核 reqwest 使用
    os.environ["OKX_API_KEY"] = profile["api_key"]
    os.environ["OKX_API_SECRET"] = profile["secret_key"]
    os.environ["OKX_API_PASSPHRASE"] = profile["passphrase"]
    if args.proxy:
        os.environ["HTTPS_PROXY"] = args.proxy
        os.environ["HTTP_PROXY"] = args.proxy

    if args.env == "live":
        print("=" * 60)
        print(f"⚠️  实盘模式！合约={args.pair} 单量={args.size} 价差={args.spread}")
        print("    确认实盘 key 已绑定 IP 白名单、已关闭提币权限")
        print("=" * 60)
        if input("输入 YES 确认启动实盘交易: ") != "YES":
            return print("已取消")

    # 延迟导入：确保环境变量先就位
    from nautilus_trader.adapters.okx import (
        OKXDataClientConfig,
        OKXExecClientConfig,
        OKXLiveDataClientFactory,
        OKXLiveExecClientFactory,
    )
    from nautilus_trader.config import InstrumentProviderConfig, TradingNodeConfig
    from nautilus_trader.live.node import TradingNode
    from nautilus_trader.core.nautilus_pyo3.okx import (
        OKXContractType,
        OKXEnvironment,
        OKXInstrumentType,
    )

    from market_maker import UsdtSwapMarketMaker, UsdtSwapMarketMakerConfig

    env = OKXEnvironment.DEMO if args.env == "demo" else OKXEnvironment.LIVE
    print(f"环境: {args.env} | 合约: {args.pair} | 每档: {args.size} | 价差: {args.spread}")

    common = dict(
        environment=env,
        api_key=profile["api_key"],
        api_secret=profile["secret_key"],
        api_passphrase=profile["passphrase"],
        instrument_types=(OKXInstrumentType.SWAP,),      # 元组，缓存键要求可哈希
        contract_types=(OKXContractType.LINEAR,),
        instrument_provider=InstrumentProviderConfig(load_ids=(args.pair + ".OKX",)),
        proxy_url=args.proxy or None,
    )

    node_config = TradingNodeConfig(
        trader_id=f"OKX-{args.env.upper()}-001",
        data_clients={
            "OKX": OKXDataClientConfig(**common),
        },
        exec_clients={
            "OKX": OKXExecClientConfig(**common),
        },
        timeout_connection=60.0,
    )

    node = TradingNode(config=node_config)
    node.add_data_client_factory("OKX", OKXLiveDataClientFactory)
    node.add_exec_client_factory("OKX", OKXLiveExecClientFactory)
    strategy = UsdtSwapMarketMaker(config=UsdtSwapMarketMakerConfig(
        instrument_id=args.pair + ".OKX",
        order_size=args.size,
        spread_ratio=args.spread,
        max_position=args.max_position,
    ))
    node.trader.add_strategy(strategy)
    node.build()

    try:
        if args.duration > 0:
            print(f"运行 {args.duration} 秒后自动停止...")
            node.run()          # 阻塞式启动
            import time
            time.sleep(args.duration)
            node.stop()
        else:
            node.run()          # 阻塞式运行，Ctrl+C 停止
    except KeyboardInterrupt:
        print("收到 Ctrl+C，停止...")
    finally:
        node.stop()
        node.dispose()


if __name__ == "__main__":
    main()
