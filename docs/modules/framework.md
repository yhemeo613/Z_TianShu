# framework 模块 · 实现状态

> 最后更新：2026-12-15 · 任务：P0-006

## 1. 领域定位

流程编排体系自身：任务工单协议、看板状态机、门禁执行器、上下文包、角色/命令定义与跨工具适配层。它不包含业务代码；挂载项目后，项目代码与规格进入仓库，本模块继续提供约束与验证。

## 2. 已实现能力

| 能力 | 任务 | 状态 | 备注 |
|---|---|---|---|
| 工单结构/依赖/环校验 | P0-004 | done | `board.mjs --check` |
| 状态机/WIP/history/时间戳/锚点校验 | P0-005 | done | `board.mjs --check --strict` |
| 语言无关门禁 + runner 检测 | P0-004 | done | pnpm → npm，`--runner` 覆盖 |
| 密钥扫描（零依赖） | P0-005 | done | `gate` 内置，命中即失败 |
| 范围/预算/依赖/高风险审批 | P0-005 | done | `gate --task` 强制 |
| 超时/skip/零测试检测 | P0-005 | done | 每步默认 600s |
| G3/G4 可选门禁 | P0-005 | done | `test:contract` / `test:e2e` |
| 证据落盘 | P0-005 | done | `agent/runs/<id>/gate-latest.json`（本地） |
| 门禁摘要 + 全量日志 | P0-006 | done | 默认摘要；日志 `agent/runs/<id>/logs/`；`--verbose` 全量 |
| 上下文包 | P0-006 | done | `context-pack.mjs`：specRefs 精确抽取 + token 预算 |
| 风险 lane | P0-006 | done | `risk=low/normal/high`；low 不得碰高风险/依赖 |
| acceptanceChecks | P0-006 | done | 可选证据线索，与 acceptance 等长 |
| token 用量估算 | P0-006 | done | `usage.json` + `metrics.mjs` 汇总 |
| 流程度量 | P0-005 | done | `metrics.mjs` |
| 框架回归测试 | P0-006 | done | `node agent/scripts/test-framework.mjs`（48 用例） |

## 3. 接口清单

| 入口 | 说明 |
|---|---|
| `node agent/scripts/board.mjs [--check] [--strict] [--json] [--active] [--max-wip N]` | 看板与工单校验 |
| `node agent/scripts/context-pack.mjs --task ID [--strict] [--max-tokens N] [--json]` | 生成 `agent/runs/<id>/context.md` 与 usage |
| `node agent/scripts/gate.mjs [--fast] [--task ID] [--runner npm] [--timeout S] [--allow-empty] [--verbose]` | 门禁：密钥 + 范围 + 项目脚本 + verify + 摘要/日志/证据 |
| `node agent/scripts/secret-scan.mjs` | 独立密钥扫描 |
| `node agent/scripts/metrics.mjs [--json]` | 周期/通过率/返工/阻塞 + token 估算 |
| `npm run lint` | 框架自检（board strict） |
| `npm run test:unit` | 框架回归测试 |
| `npm run context:pack -- --task ID` | 上下文包 |

工单字段：`history`、`claimedAt`、`completedAt`、`approvals`、`allowDependencyChanges`、`budgetOverride`、`risk`、`acceptanceChecks`。

## 4. 状态机

```
backlog → ready → in_progress → verify → review → done
                        └──────────┴────────┴──────→ blocked → ready
```

- `in_progress → verify`：builder 自检/verifier 跑门禁。
- `verify → review`：门禁通过后评审。
- `review → done`：合并 + push 完成后由 orchestrator 写入。
- 任何失败回 `in_progress`；同一失败 2 次后 `blocked`。

## 5. 已知限制

- 权限配置是工具层的提示/审批，不是 OS 沙箱；shell 白名单无法阻止任意脚本读写文件。真正的边界由 `gate --task` 事后检查 diff、密钥扫描与人工评审兜底。
- 密钥扫描只覆盖当前工作树/跟踪文件，不覆盖 git 历史；历史泄漏必须轮换密钥，必要时用专用工具清理历史。
- 默认 WIP=1；并行 worktree 需要显式 `--max-wip` 并自行承担合并冲突与认领竞争。
- 无项目挂载时 `gate` 以退出码 2 提示接线；仅框架 CI 使用 `--allow-empty`。
- 证据文件 `agent/runs/` 默认不入 git，跨机器审计需另行归档。
- Token 估算按字符类型启发式计算（CJK 0.75/字，其他 4 字符/token），只用于相对比较与预算告警，不是计费数据。
- 模型分级（强/中/快）没有硬编码到适配层：各工具模型 ID 不同，需按环境配置；角色文件只给建议。
- 摘要模式不打印全量 stdout；日志在 `agent/runs/<id>/logs/`，清理该目录会失去失败现场。`--verbose` 可临时恢复全量。
- `risk=low` 的硬拦截只覆盖高风险路径/依赖清单；文件数 >2 仅告警，仍是流程约定。

## 6. 设计决策

- ADR-001：门禁以 npm scripts 作为任意语言的通用适配层。
- ADR-002：范围/预算/密钥检查内置到 gate，而不是依赖提示词。
- ADR-003：合并归 orchestrator，push 需人类批准。
- P0-006：门禁默认摘要 + 日志落盘；context-pack 精确抽取规格；角色按风险 lane 裁剪；文档回写并入 builder；token 估算入 usage/metrics。

## 7. 变更记录

| 日期 | 任务 | 变更 |
|---|---|---|
| 2026-12-14 | P0-004 | 语言无关门禁与多语言适配层 |
| 2026-12-14 | P0-005 | 范围/密钥/状态机/权限硬化，测试与度量 |
| 2026-12-15 | P0-006 | Token 优化：门禁摘要/日志、上下文包、risk lane、流程合并、usage 度量 |