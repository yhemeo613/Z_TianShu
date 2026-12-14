# 08 · Agent 自主开发体系

> 目标：让 AI 按 `docs/` 的规范，**自主领取任务、写代码、跑测试、过评审、更新文档**，并且结果可预测、可审计、可回滚。
> 关键词：契约化、任务化、门禁化、权限化、循环化。

---

## 0. 先看清失败模式

Agent 自主开发翻车，几乎都逃不出这五类：

| 失败模式 | 表现 | 根因 |
|---|---|---|
| 上下文漂移 | 命名、分层、状态机逐渐偏离文档 | 规范只在对话里，没有常驻契约 |
| 任务过大 | 一次改 30 个文件，改到一半失控 | 没有任务粒度与依赖管理 |
| 虚假完成 | Agent 说"已完成"，实际跑不起来 | 完成由 Agent 自评，没有门禁 |
| 边界失控 | 删文件、改迁移、装依赖、推代码 | 权限靠提示词"请求"，没有硬约束 |
| 死循环 | 同一个错改 5 次，越改越乱 | 没有重试上限与升级机制 |

对应的解法就是本体系的五根柱子：

```
文档契约 → 任务工单 → 验证门禁 → 权限边界 → 状态机循环
```

---

## 1. 五条设计原则

1. **文档是唯一事实源。** 代码与文档冲突时，先判定谁是错的；行为变更必须先改文档。
2. **任务是工单，不是提示词。** 每个任务有 ID、范围、依赖、验收、验证命令、状态。
3. **完成由门禁定义。** lint / typecheck / test / contract / e2e 全绿才算完成。
4. **边界用权限表达。** 能 deny 的绝不靠"请不要"。
5. **循环是状态机。** 有 WIP 限制、重试上限、阻塞升级，不允许无限试错。

---

## 2. 角色与职责

| 角色 | OpenCode Agent | 模式 | 能做什么 | 不能做什么 |
|---|---|---|---|---|
| 调度者 | `orchestrator` | primary | 读看板、选任务、派发、更新任务状态、汇总 | 不改业务代码 |
| 规划者 | `planner` | subagent | 拆任务、补验收、写任务 JSON、同步文档 | 不改业务代码 |
| 构建者 | `builder` | primary/subagent | 在任务范围内写代码、写测试、本地提交 | 不推代码、不改迁移、不加依赖 |
| 验证者 | `verifier` | subagent | 跑门禁、跑 E2E、复现失败、输出报告 | 不改任何文件 |
| 评审者 | `reviewer` | subagent | 读 diff、按清单评审、给分级意见 | 不改任何文件 |
| 人类 | - | - | 批准计划、schema、依赖、发布；解锁 blocked | - |

**RACI**

| 环节 | orchestrator | builder | verifier | reviewer | 人类 |
|---|---|---|---|---|---|
| 选任务 | A/R | I | - | - | I |
| 实现 | A | R | - | - | I |
| 验证 | A | C | R | - | I |
| 评审 | A | C | C | R | I |
| 合并 | R | - | C | C | A（高风险） |
| 文档同步 | A | C | - | C | I |

---

## 3. 上下文工程（决定一致性）

### 3.1 分层上下文

| 层 | 内容 | 何时加载 | 预算 |
|---|---|---|---|
| L0 | `AGENTS.md` | 每个会话自动 | ≤ 3k tokens |
| L1 | `docs/06` 工程规范、`docs/02` 架构 | 每个任务 | ≤ 8k |
| L2 | 任务 `specRefs` 指向的章节（`docs/03`/`04`） | 每个任务 | ≤ 10k |
| L3 | 任务 JSON（范围/验收/命令） | 每个任务 | ≤ 2k |
| L4 | 相关代码切片（glob/grep 定位） | 按需 | ≤ 15k |

**规则**

- 禁止"把整个 `docs/` 读一遍"再开工；按 `specRefs` 精准加载。
- 禁止"把整个 `apps/` 读一遍"；先 `glob` 目录，再 `grep` 符号，再读文件。
- 上下文超过预算 → 任务拆小，而不是硬塞。
- Builder 在提交说明里必须写 `Spec: docs/04#4.6`，证明读过。

### 3.2 上下文包（Context Pack）

每个任务开工前，由 orchestrator 生成一段固定结构：

```md
## Task P1-003 · 需求 CRUD
- 目标：实现需求创建/编辑/关闭，含状态机与审计
- 规范：docs/04#4.6、docs/03#3.2、docs/03#4.1
- 允许改动：apps/api/src/modules/story/**、apps/web/src/views/product/story/**
- 禁止改动：prisma/migrations/**、packages/contracts/**
- 依赖：P1-002（产品 CRUD）已完成
- 验收：见任务 JSON 的 acceptance
- 验证：pnpm gate --task P1-003
- 已知坑：需求变更必须生成版本快照；删除前校验关联任务
```

### 3.3 防漂移三件套

1. **契约包**：API/类型/schema 的唯一来源目录（示例为 TypeScript 生态的 `packages/contracts`；其他语言用各自等价物：OpenAPI/protobuf/JSON Schema 等），所有端都引用它。
2. **架构测试**：依赖方向检查（示例为 Node 生态的 `dependency-cruiser`；其他语言用 ArchUnit/dependency 分析等价物），禁止跨模块引用、禁止 domain 依赖框架与基础设施。
3. **文档回写**：任务完成必须更新 `docs/modules/<module>.md` 的"实现状态"。

---

## 4. 任务协议

### 4.1 任务粒度

| 维度 | 上限 |
|---|---|
| 工作量 | 0.5–2 人日 |
| 改动文件 | ≤ 8 个 |
| diff 行数 | ≤ 400 行 |
| 涉及模块 | 1 个（跨模块必须拆） |
| 验收项 | 3–8 条 |

超过上限 → 拆任务，不加大 prompt。

### 4.2 任务 Schema

> 字段与语言无关；下面示例取自一个 TypeScript 全栈项目，换成任何语言的项目只需替换路径与命令。

```json
{
  "id": "P1-003",
  "title": "需求 CRUD 与状态机",
  "phase": "P1",
  "module": "story",
  "status": "ready",
  "priority": 1,
  "dependsOn": ["P1-002"],
  "specRefs": ["docs/04-功能模块实现.md#46-需求story--epic--requirement"],
  "scope": {
    "allow": ["apps/api/src/modules/story/**", "apps/web/src/views/product/story/**"],
    "deny": ["prisma/migrations/**", "packages/contracts/**"]
  },
  "acceptance": [
    "[api] POST /products/{id}/stories 创建成功并返回编号",
    "[api] 关闭后不可编辑，激活后恢复",
    "[api] 变更生成 story_version 快照",
    "[web] 列表支持状态筛选与批量关闭",
    "[test] 状态机单测覆盖 5 条非法流转"
  ],
  "verify": ["pnpm gate --task P1-003"],
  "estimate": "2d",
  "owner": null,
  "attempts": 0,
  "notes": ""
}
```

### 4.3 状态机

```mermaid
stateDiagram-v2
  [*] --> backlog
  backlog --> ready: DoR 通过
  ready --> in_progress: 领取（WIP=1）
  in_progress --> review: 自检通过
  review --> verify: 评审通过
  verify --> done: 门禁全绿
  verify --> in_progress: 失败（≤2 次）
  verify --> blocked: 失败（>2 次）
  review --> in_progress: 评审打回
  blocked --> ready: 人工解锁
  done --> [*]
```

### 4.4 Definition of Ready（DoR）

- [ ] 有明确的目标与非目标
- [ ] 有 `specRefs`，且章节存在
- [ ] 有可执行的 `acceptance`
- [ ] 有 `verify` 命令
- [ ] 依赖已完成
- [ ] 范围（allow/deny）明确
- [ ] 不超过粒度上限

### 4.5 领取协议

1. 选 `status=ready` 且依赖全部 `done` 的最高优先级任务。
2. 将 `status` 改为 `in_progress`，写 `owner`，`attempts` 保留。
3. 建分支/工作树：`task/<id>`。
4. 同一 builder 同时只能有 1 个 `in_progress`。
5. 心跳：超过 90 分钟无进展 → 释放任务，状态回 `ready`，记录原因。

---

## 5. 执行循环

```mermaid
flowchart TD
  A[/status 读看板/] --> B{有 ready?}
  B -- 否 --> Z[等待/请求人类]
  B -- 是 --> C[领取任务 + 建 worktree]
  C --> D[加载 Context Pack]
  D --> E[先写失败测试]
  E --> F[最小实现]
  F --> G[本地快检 gate --fast]
  G -- 失败 --> F
  G -- 通过 --> H[提交 + 发起评审]
  H --> I[verifier 跑全量门禁]
  I -- 失败 --> J{attempts < 2?}
  J -- 是 --> F
  J -- 否 --> K[blocked + 失败报告]
  I -- 通过 --> L[reviewer 评审]
  L -- 打回 --> J
  L -- 通过 --> M{高风险?}
  M -- 是 --> N[人类批准]
  M -- 否 --> O[合并]
  N --> O
  O --> P[更新任务 + 文档 + CHANGELOG]
  P --> A
```

### 5.1 每步的硬规则

| 步骤 | 硬规则 |
|---|---|
| 领取 | 只领一个；先读 spec 再动代码 |
| 测试先行 | 领域规则必须先有失败测试（红灯） |
| 实现 | 小步提交，每个 commit 可编译 |
| 快检 | `gate --fast`（lint + typecheck + unit）≤ 3 分钟 |
| 全量门禁 | `gate`（含 integration + contract + e2e） |
| 评审 | 只看 diff + 任务验收，不做风格争论 |
| 合并 | squash merge，提交信息含任务 ID |
| 回写 | 任务状态、模块文档、CHANGELOG 三件套 |

### 5.2 失败处理

- 同一失败最多修 2 次；第 3 次直接 `blocked`。
- `blocked` 必须写：失败命令、错误摘要、已尝试方案、怀疑根因、需要谁决策。
- 禁止"为了过测试而改测试"；发现验收不合理 → `blocked`，由人类改任务。

---

## 6. 防御性边界（宁可过度定义）

### 6.1 权限矩阵

| 动作 | orchestrator | planner | builder | verifier | reviewer |
|---|---|---|---|---|---|
| 读代码/文档 | ✅ | ✅ | ✅ | ✅ | ✅ |
| 改业务代码 | ❌ | ❌ | ✅（限 scope） | ❌ | ❌ |
| 改任务 JSON | ✅ | ✅ | ❌ | ❌ | ❌ |
| 改文档 | ❌ | ✅ | ✅（限模块文档） | ❌ | ❌ |
| 跑测试 | ✅ | ❌ | ✅ | ✅ | ❌ |
| git commit | ❌ | ❌ | ✅ | ❌ | ❌ |
| git push | ❌ | ❌ | ❌ | ❌ | ❌ |
| 改迁移 | ❌ | ❌ | ❌（需人工） | ❌ | ❌ |
| 加依赖 | ❌ | ❌ | ❌（需人工） | ❌ | ❌ |
| 派发子 Agent | ✅ | ❌ | ❌ | ❌ | ❌ |

### 6.2 必须 deny 的命令

```text
git push *
git push --force *
git reset --hard *
git clean -fd *
rm -rf *
sudo *
chmod 777 *
curl * | sh
```

### 6.3 必须 ask 的操作

- 修改 `prisma/migrations/**`
- 修改 `packages/contracts/**` 的破坏性变更
- 新增/升级依赖
- 修改 `.github/workflows/**`、`infra/**`
- 任何 `docker compose down -v`
- 任何外部网络写操作

### 6.4 隔离

| 隔离 | 做法 |
|---|---|
| 代码 | 每任务一个 git worktree / 分支 |
| 数据库 | 每任务独立 schema 或 Testcontainer |
| 密钥 | 不注入生产密钥；只读 `.env.example` |
| 网络 | 默认禁外网写；依赖安装需批准 |
| 预算 | 单任务 ≤ 40 步、≤ 90 分钟、≤ 2 次重试 |

### 6.5 防"作弊"

- 禁止删除/跳过/标记 `skip` 测试。
- 禁止改 `verify` 命令、改 `acceptance`、改 CI 配置来"通过"。
- 禁止在测试里 mock 掉被测逻辑。
- 禁止用 `any` / `@ts-ignore` / `eslint-disable` 掩盖错误（除非任务允许并注明原因）。
- 评审者专门检查这五类作弊。

---

## 7. 一致性保障

| 风险 | 机制 |
|---|---|
| API 漂移 | `packages/contracts` 单一来源 + OpenAPI snapshot diff |
| 分层破坏 | dependency-cruiser：domain 不得依赖 Nest/Prisma；模块不得互查表 |
| 命名漂移 | ESLint + 文件命名规则 + 评审清单 |
| UI 漂移 | 设计令牌唯一来源 `packages/ui/tokens`，禁止硬编码色值 |
| 状态机漂移 | 状态与动作集中在 `domain/*.status.ts`，禁止散落 if/else |
| 文档过期 | 任务 DoD 强制更新 `docs/modules/<module>.md` |
| 决策失忆 | 架构变更必须写 ADR，任务引用 ADR 编号 |

**漂移巡检**（每周）：

```bash
node agent/scripts/board.mjs --check
<runner> run arch:check   # 依赖方向检查（示例脚本名，各语言等价物）
<runner> run api:diff     # 契约 diff（OpenAPI/protobuf/JSON Schema）
```

---

## 8. 速度从哪来

| 手段 | 效果 |
|---|---|
| 小任务 + 并行 worktree | 2–4 个 builder 并行，互不干扰 |
| 任务 DAG | 无依赖任务先并行，关键路径优先 |
| 快检/全检分离 | 内循环 3 分钟，外循环才跑 E2E |
| 依赖与构建缓存 | pnpm store + Turborepo remote cache |
| 预置环境 | Docker Compose 一键起 PG/Redis/MinIO |
| 模型分级 | 架构/评审用强模型，机械改动用快模型 |
| 上下文包 | 不重复读全仓，减少 token 与时间 |
| 批量评审 | 同类小任务合并评审，减少等待 |

**不要用"加大并发"解决任务定义不清。** 任务不清，并行只会制造更多冲突。

---

## 9. 测试与验收门禁

### 9.1 门禁分层

| 门禁 | 内容 | 时限 | 失败处理 |
|---|---|---|---|
| G0 静态 | lint、typecheck、格式 | 1 min | 立即修 |
| G1 单元 | 领域规则、工具函数 | 2 min | 立即修 |
| G2 集成 | API + 真库（Testcontainers） | 5 min | 修或 blocked |
| G3 契约/架构 | OpenAPI diff、dependency-cruiser | 1 min | 人工确认 |
| G4 E2E | 关键链路（Playwright） | 10 min | 修或 blocked |
| G5 验收 | 对照 acceptance 逐条 | - | 人工/评审 |

### 9.2 Definition of Done

- [ ] G0–G4 全绿
- [ ] acceptance 逐条有证据（测试名/截图/接口返回）
- [ ] 新增/修改的领域规则有单测
- [ ] 权限在服务端校验
- [ ] 写操作有 `action` 审计
- [ ] 无新增 `any`/`ts-ignore`/`eslint-disable`
- [ ] 文档与 CHANGELOG 已更新
- [ ] diff ≤ 400 行，文件 ≤ 8 个（超出需说明）

### 9.3 测试数据

- 固定 seed：1 租户、3 用户、2 产品、1 项目、1 执行。
- 每个测试自建数据、自清理；禁止依赖执行顺序。
- E2E 用独立数据库，跑前 migrate + seed。

---

## 10. 人工介入点（Human-in-the-loop）

只在六个地方需要人：

1. **阶段计划**：确认本阶段任务清单与优先级。
2. **Schema/迁移**：任何表结构变更。
3. **依赖变更**：新增/升级 npm 包。
4. **权限与安全**：认证、授权、加密、审计相关。
5. **高风险合并**：跨模块、核心状态机、支付/计费类。
6. **发布**：staging → prod。

其余全部由 Agent 自主完成。人的角色是**定方向、批边界、验收结果**，不是写代码。

---

## 11. 度量与改进

| 指标 | 定义 | 目标 |
|---|---|---|
| 周期时间 | ready → done | ≤ 1 天/任务 |
| 一次通过率 | 首次 verify 通过 | ≥ 70% |
| 返工率 | 被打回任务占比 | ≤ 20% |
| 阻塞率 | blocked / 总任务 | ≤ 10% |
| 逃逸缺陷 | 合并后发现的 bug | ≤ 5% |
| 单任务成本 | token + 时长 | 逐月下降 |
| 评审问题密度 | 每 100 行问题数 | 逐月下降 |

每周复盘一次：哪类任务最容易失败？是任务太大、spec 不清、还是测试缺失？只调系统，不骂 Agent。

---

## 12. 四周落地步骤

### 第 1 周：立规矩

- 落 `AGENTS.md`、`.opencode/agents/*`、`opencode.jsonc` 权限。
- 建 `agent/tasks/` 与看板脚本。
- 写 3 个 P0 任务，跑通一个完整循环。

### 第 2 周：跑单线

- 单 builder 连续完成 5 个任务。
- 记录周期、失败原因、返工点。
- 调整任务粒度与 Context Pack。

### 第 3 周：加验证与评审

- 引入 verifier / reviewer 子 Agent。
- 把 G0–G4 接进 CI。
- 开始度量一次通过率。

### 第 4 周：并行

- 2–3 个 worktree 并行。
- 只对无依赖任务并行；schema 任务串行。
- 建立 blocked 升级通道与每日站会（人 + orchestrator）。

---

## 13. OpenCode 映射

### 13.1 文件布局

```
AGENTS.md                          # 常驻宪法
opencode.jsonc                     # 权限、默认 Agent、实验开关
.opencode/
├─ agents/
│  ├─ orchestrator.md              # 调度
│  ├─ planner.md                   # 拆任务
│  ├─ builder.md                   # 写代码
│  ├─ verifier.md                  # 跑门禁
│  └─ reviewer.md                  # 评审
└─ commands/
   ├─ status.md                    # /status
   ├─ next.md                      # /next
   ├─ verify.md                    # /verify
   ├─ review.md                    # /review
   └─ sync-docs.md                 # /sync-docs
agent/
├─ tasks/*.json                    # 任务工单
└─ scripts/
   ├─ board.mjs                    # 看板/校验
   └─ gate.mjs                     # 门禁
```

### 13.2 使用方式

```text
/status          # 看哪些任务 ready / blocked
/next            # 领取并执行下一个任务
/verify          # 独立跑门禁（子会话）
/review          # 独立评审 diff（子会话）
/sync-docs       # 回写模块文档与 CHANGELOG
```

### 13.3 权限要点

- 全局：`shell *` 为 `ask`，危险命令 `deny`，`.env` 读取 `ask`。
- builder：允许 `node/pnpm/npm/npx` 及项目语言的构建/测试 CLI（python/cargo/go/mvn/gradle/dotnet/make 等），依赖安装类命令 `ask`，禁止 push。
- verifier/reviewer：`edit` 全 deny，只读 + 跑测试。
- orchestrator：`edit` 仅限 `agent/tasks/**`，可派发子 Agent。
- 子 Agent 使用自己的权限，不继承父级。

### 13.4 工作树

```jsonc
{
  "worktree": { "directory": ".worktrees" }
}
```

每个任务一个 worktree，合并后删除。并行数 = builder 数，默认 2。

---

## 14. 反模式清单

| 反模式 | 后果 | 正确做法 |
|---|---|---|
| 一个 prompt 写一个模块 | 上下文爆炸、半成品 | 拆成 0.5–2 天任务 |
| 让 Agent 自评完成 | 虚假交付 | 门禁 + 独立 verifier |
| 权限全 allow | 删库、推错分支 | 默认 ask，危险 deny |
| 多 Agent 改同一文件 | 冲突不断 | worktree 隔离 + 任务范围 |
| 测试挂了就 skip | 质量崩塌 | 禁止 skip，blocked 升级 |
| 文档与代码各写各的 | 越来越不一致 | 文档先行 + DoD 回写 |
| 无限重试 | token 烧光 | 2 次上限，第 3 次 blocked |
| 用强模型做机械活 | 慢且贵 | 模型分级 |
| 并行一切 | 合并地狱 | 只并行无依赖任务 |

---

## 15. 一页速查

```
领任务 → 读 spec → 写失败测试 → 最小实现 → gate --fast
      → 提交 → verifier 全量门禁 → reviewer 评审 → 合并
      → 更新任务/文档/CHANGELOG → 下一个
```

**三句话**

1. 任务不超过 2 天、8 个文件、400 行。
2. 完成不由 Agent 说，由门禁说。
3. 危险动作靠 deny，不靠"请小心"。
