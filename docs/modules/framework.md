# framework 模块 · 实现状态

> 最后更新：2026-12-14 · 任务：P0-005

## 1. 领域定位

流程编排体系自身：任务工单协议、看板状态机、门禁执行器、角色/命令定义与跨工具适配层。它不包含业务代码；挂载项目后，项目代码与规格进入仓库，本模块继续提供约束与验证。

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
| 流程度量 | P0-005 | done | `metrics.mjs` |
| 框架回归测试 | P0-005 | done | `node agent/scripts/test-framework.mjs`（33 用例） |

## 3. 接口清单

| 入口 | 说明 |
|---|---|
| `node agent/scripts/board.mjs [--check] [--strict] [--json] [--active] [--max-wip N]` | 看板与工单校验 |
| `node agent/scripts/gate.mjs [--fast] [--task ID] [--runner npm] [--timeout S] [--allow-empty]` | 门禁：密钥 + 范围 + 项目脚本 + verify |
| `node agent/scripts/secret-scan.mjs` | 独立密钥扫描 |
| `node agent/scripts/metrics.mjs [--json]` | 周期/一次通过率/返工率/阻塞率 |
| `npm run test:framework` | 框架回归测试 |

工单新增字段：`history`、`claimedAt`、`completedAt`、`approvals`、`allowDependencyChanges`、`budgetOverride`。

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

## 6. 设计决策

- ADR-001：门禁以 npm scripts 作为任意语言的通用适配层。
- ADR-002：范围/预算/密钥检查内置到 gate，而不是依赖提示词。
- ADR-003：合并归 orchestrator，push 需人类批准。

## 7. 变更记录

| 日期 | 任务 | 变更 |
|---|---|---|
| 2026-12-14 | P0-004 | 语言无关门禁与多语言适配层 |
| 2026-12-14 | P0-005 | 范围/密钥/状态机/权限硬化，测试与度量 |