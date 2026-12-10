# OKX 高频做市引擎 — 系统规格

## 1. 目标

基于 NautilusTrader 的 OKX USDT 永续做市系统，支持模拟盘/实盘一键切换，
具备：数据落库、实时状态缓存、指标监控、告警通知、独立风控、回测闭环。

## 2. 架构

```
行情(OKX WS) → TradingNode(DataEngine/ExecEngine/RiskEngine)
                 ├── Strategy: market_maker        # 双面挂单
                 ├── Actor: DrawdownGuard          # 回撤熔断（独立于策略）
                 ├── Actor: RateGuard              # 报价频率限制
                 ├── Actor: RedisSink              # 实时状态 → Redis
                 └── Actor: ParquetSink            # 全量行情/事件 → Parquet
Prometheus(/9100) ← metrics 埋点     Telegram ← notify
```

## 3. 模块契约

### config（engine/config.py）
- `load_config(path) -> dict`：读 `config.toml`；缺省值安全兜底
- 必含段：`[strategy] [risk] [redis] [metrics] [notify] [parquet]`

### metrics（engine/metrics.py）
- `Metrics.start(port)`：启动 Prometheus HTTP 端口
- 计数器：orders_submitted/orders_filled/orders_rejected
- 量规：position_net / quote_mid / last_fill_ts
- 引擎未安装 prometheus-client 时全部 no-op（import 容错）

### notify（engine/notify.py）
- `Notifier.send(title, body)`：Telegram Bot API；token/chat_id 为空时 no-op
- 网络异常必须吞掉并记录，不允许影响交易主循环

### risk（engine/risk/guards.py）
- `DrawdownGuard(Actor)`：订阅账户事件，按初始权益计算回撤；
  超过 `max_drawdown_pct` → msgbus 发布 `risk.halt` 并记录
- `RateGuard`：令牌桶，`max_actions_per_sec`；策略通过它判断是否允许再挂单
- 两者必须独立于 Strategy 进程生命周期（独立 Actor）

### sinks
- `RedisSink(Actor)`：持仓/余额/最新价/挂单数 → Hash `hft:state:{trader_id}`；
  事件流 → List `hft:events:{trader_id}`（LPATCH 截断 1000）；redis 不可用时告警一次并降级 no-op
- `ParquetSink(Actor)`：订阅 quotes 与 order events，内存 buffer，
  每 `flush_secs` 落 `data/{date}/quotes.parquet`、`orders.parquet`

### run.py 整合
- 读取 profiles.toml + config.toml
- 组装：node + factories + strategy + guards + sinks + metrics + notify
- `--env demo|live`；live 需输入 YES

## 4. 非功能约束
- 任何旁路组件（sinks/metrics/notify）异常不得影响交易主循环
- 所有密钥只存 profiles.toml（.gitignore）
- Python 3.13；依赖：nautilus_trader, redis, prometheus-client, pyarrow, requests, pytest

## 5. 验收基线
- `node agent/scripts/gate.mjs` 全绿（lint/typecheck/unit/integration/build）
- 模拟盘 60s 试跑：Redis 出现 `hft:state:*` 键、data/ 生成 parquet、metrics 端口 9100 可抓取
