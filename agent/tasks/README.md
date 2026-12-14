# 任务工单协议

每个任务一个 JSON 文件：`agent/tasks/<id>.json`。它是 Agent 的"工单"，不是提示词。

## 字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | ✅ | 形如 `P1-003`，全局唯一；文件名必须 `<id>.json` |
| `title` | ✅ | 一句话，动词开头 |
| `phase` | ✅ | P0–P5，对应实施路线图 |
| `module` | ✅ | 领域模块：product/story/task/bug/qa/...；非 backlog 任务需有 `docs/modules/<module>.md` |
| `status` | ✅ | backlog / ready / in_progress / verify / review / done / blocked |
| `priority` | ✅ | 1–9，1 最高 |
| `dependsOn` | ✅ | 任务 ID 数组，可为空；依赖必须存在且已 done |
| `specRefs` | ✅ | 文档路径 + 锚点；文件必须存在，锚点缺失会告警 |
| `scope.allow` | ✅ | 允许改动的路径 glob；非 backlog 不能为空 |
| `scope.deny` | ✅ | 明确禁止的路径 glob，优先级高于 allow |
| `acceptance` | ✅ | 3–8 条可观察的验收 |
| `verify` | ✅ | 具体命令（不要写 `gate --task` 自身，避免递归） |
| `estimate` | ✅ | 人日，如 `0.5d` / `2d` |
| `owner` | 条件 | in_progress / verify / review / done 必填 |
| `attempts` | - | 已尝试次数，默认 0；blocked 前应 ≥ 2 |
| `claimedAt` | 条件 | in_progress 起必填，UTC ISO；用于 90 分钟心跳 |
| `completedAt` | 条件 | done 必填，UTC ISO |
| `history` | 条件 | 非 backlog 建议必填；`[{status, at}]`，状态流转审计 |
| `notes` | - | 阻塞原因、P2 问题、决策记录；blocked 时必须写明失败报告 |
| `approvals` | 条件 | `{dependencies, security}`：依赖变更 / 高风险路径的人工批准记录 |
| `allowDependencyChanges` | 条件 | 锁文件或依赖清单变更时必须为 true，并配合 approvals.dependencies |
| `budgetOverride` | 条件 | `{files, lines, reason, approvedBy}`；超 8 文件/400 行时必需 |
| `framework` | - | 仅框架内部任务为 true；为 true 时允许没有项目 test 脚本（普通项目任务必须定义 `test:unit` 或 `test`） |

## 粒度红线

- 0.5–2 人日
- ≤ 8 个文件
- ≤ 400 行 diff
- 只涉及 1 个模块
- 验收 3–8 条

超限必须走 `budgetOverride`，并写清原因与批准人；否则 `gate --task` 直接失败。

## 状态流转

```
backlog → ready → in_progress → verify → review → done
                       ↑            │        │
                       ├────────────┘        │
                       ├─────────────────────┘
                       └──→ blocked → ready（失败 2 次 / 需人工决策）
```

每次状态变更都要向 `history` 追加 `{status, at}`；board `--strict` 会校验流转合法性、时间顺序、末状态与 `status` 一致。

## 领取与集成

1. orchestrator 选 `ready` + 依赖 done + 优先级最高。
2. 写 `in_progress`、`owner`、`claimedAt`，追加 history。
3. builder 在 `task/<id>` 分支实现并提交，禁止 merge/push。
4. verifier 跑 `gate --task <id>`（范围/预算/密钥/审批 + verify），读 `agent/runs/<id>/gate-latest.json`。
5. reviewer 评审 diff 与证据。
6. planner 在任务分支回写模块文档与 CHANGELOG。
7. orchestrator squash merge 到 main，push 前经人类批准，完成后追加 `done` + `completedAt`。

## 新建工单

复制 [`TEMPLATE.md`](./TEMPLATE.md) 的 JSON 骨架，改名为 `<id>.json` 放入本目录。工单是写给 Agent 的合同，不是提示词：验收必须可观察，verify 必须是能直接执行的命令。

## 校验

```bash
node agent/scripts/board.mjs --check          # 只校验（CI 使用），有错退出码 1
node agent/scripts/board.mjs --check --strict # warning 也视为失败
node agent/scripts/board.mjs                  # 完整看板：进行中 / 可领取 / 待提升 / 阻塞
node agent/scripts/board.mjs --json           # 机器可读摘要
node agent/scripts/board.mjs --active         # 隐藏 done
```

会检查：必填字段、ID/文件名、phase/priority/estimate、依赖存在与环、specRefs 文件与锚点、scope 非空、acceptance/verify 数量、WIP=1、状态流转 history、claimedAt/completedAt、blocked 报告、模块文档存在性。
未挂载项目时任务目录可以为空，`--check` 会输出 `0 个任务` 并通过。