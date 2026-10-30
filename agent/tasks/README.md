# 任务工单协议

每个任务一个 JSON 文件：`agent/tasks/<id>.json`。它是 Agent 的"工单"，不是提示词。

## 字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | ✅ | 形如 `P1-003`，全局唯一 |
| `title` | ✅ | 一句话，动词开头 |
| `phase` | ✅ | P0–P5，对应实施路线图 |
| `module` | ✅ | 领域模块：product/story/task/bug/qa/... |
| `status` | ✅ | backlog / ready / in_progress / review / verify / done / blocked |
| `priority` | ✅ | 1 最高 |
| `dependsOn` | ✅ | 任务 ID 数组，可为空 |
| `specRefs` | ✅ | 文档路径 + 锚点，必须存在 |
| `scope.allow` | ✅ | 允许改动的路径 glob |
| `scope.deny` | ✅ | 明确禁止的路径 glob |
| `acceptance` | ✅ | 3–8 条可观察的验收 |
| `verify` | ✅ | 具体命令（不要写 `gate --task` 自身，避免递归） |
| `estimate` | ✅ | 人日，如 `2d` |
| `owner` | - | Agent/人类标识 |
| `attempts` | - | 已尝试次数，默认 0 |
| `notes` | - | 阻塞原因、P2 问题、决策记录 |

## 粒度红线
 
- 0.5–2 人日
- ≤ 8 个文件
- ≤ 400 行 diff
- 只涉及 1 个模块
- 验收 3–8 条

## 状态流转

```
backlog → ready → in_progress → review → verify → done
                       ↑            │        │
                       └────────────┘        │
                       └─────────────────────┘
                       blocked（失败 2 次 / 需人工决策）
```

## 校验

```bash
node agent/scripts/board.mjs --check
```

会检查：必填字段、ID 重复、依赖存在、依赖环、specRefs 文件是否存在、状态合法性。
