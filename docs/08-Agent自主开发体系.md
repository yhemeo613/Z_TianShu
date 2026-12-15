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
| 调度者 | `orchestrator` | primary | 读看板、选任务、派发、更新任务状态、squash merge、push（ask）、汇总 | 不改业务代码 |
| 规划者 | `planner` | subagent | 拆任务、补验收、写任务 JSON、按需同步文档/ADR | 不改业务代码 |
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
| 推送 | R（ask） | - | - | - | A（批准） |
| 文档同步 | A | R | - | C | I |

---

## 3. 上下文工程（决定一致性）

### 3.1 分层上下文

| 层 | 内容 | 何时加载 | 预算 |
|---|---|---|---|
| L0 | `AGENTS.md` | 每个会话自动 | ≤ 3k tokens |
| L1 | `docs/` 中的工程规范与架构章节（挂载项目后提供；纯架子阶段可为空） | 每个任务 | ≤ 8k |
| L2 | 任务 `specRefs` 指向的章节 | 每个任务 | ≤ 10k |
| L3 | 任务 JSON（范围/验收/命令） | 每个任务 | ≤ 2k |
| L4 | 相关代码切片（glob/grep 定位） | 按需 | ≤ 15k |

**规则**

- 开工先运行 `node agent/scripts/context-pack.mjs --task <id>`：只抽取 `specRefs` 章节、模块现状、scope 清单与 git 现场，默认预算 8000 tokens。
- 禁止"把整个 `docs/` 读一遍"再开工；按 `specRefs` 精准加载。
- 禁止"把整个 `apps/` 读一遍"；先 `glob` 目录，再 `grep` 符号，再按行范围读文件（单文件一次 ≤200 行）。
- 上下文超过预算 → 任务拆小，而不是硬塞。
- Builder 在提交说明里必须写 `Spec: docs/项目规格.md#章节`，证明读过。

### 3.2 上下文包（Context Pack）

每个任务开工前由 orchestrator 生成，落盘为 `agent/runs/<id>/context.md`，后续角色只读这一个文件 + 按需源码：

```bash
node agent/scripts/context-pack.mjs --task P1-003
# 输出：agent/runs/P1-003/context.md
# 估算：约 1.5k tokens · specRefs 2 · scope 文件 6
```

内容固定为：任务字段、验收（可带 `acceptanceChecks` 证据线索）、verify、`specRefs` 精确章节、模块现状、scope 文件清单、git 现场。它是**确定性抽取**，不改写规格原文；超出 `--max-tokens` 时告警，`--strict` 直接失败。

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
  "status": "in_progress",
  "priority": 1,
  "risk": "normal",
  "dependsOn": ["P1-002"],
  "specRefs": ["docs/项目规格.md#功能模块"],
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
  "acceptanceChecks": [
    "test: story.create",
    "test: story.status-machine",
    "test: story.version",
    "e2e: story-list-filter",
    "test: story.illegal-transitions"
  ],
  "verify": ["npm run test:unit"],
  "estimate": "2d",
  "owner": "builder-1",
  "attempts": 0,
  "claimedAt": "2026-01-01T00:10:00Z",
  "history": [
    { "status": "backlog", "at": "2026-01-01T00:00:00Z" },
    { "status": "ready", "at": "2026-01-01T00:05:00Z" },
    { "status": "in_progress", "at": "2026-01-01T00:10:00Z" }
  ],
  "approvals": {},
  "notes": ""
}
```

> `risk`：`low`（纯文档/≤2 文件/无高风险路径）、`normal`（默认）、`high`（schema/权限/CI/infra/依赖/跨模块）；`low` 触碰高风险路径或依赖清单会被 gate 拒绝。`acceptanceChecks` 可选，与 `acceptance` 等长，给 verifier 提供测试名/命令线索。
> 变更依赖需 `allowDependencyChanges: true` + `approvals.dependencies`；改动迁移/schema/CI/infra 需 `approvals.security`；超 8 文件/400 行需 `budgetOverride`。这些字段由 `gate --task` 强制执行。

### 4.3 状态机

```mermaid
stateDiagram-v2
  [*] --> backlog
  backlog --> ready: DoR 通过
  ready --> in_progress: 领取（WIP=1）
  in_progress --> verify: 自检通过 / verifier 跑门禁
  verify --> review: 门禁全绿
  review --> done: 评审通过 + 合并 + push
  verify --> in_progress: 门禁失败（≤2 次）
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
- [ ] 不超过粒度上限（超限已有 budgetOverride 与批准）
- [ ] 风险改动已有 `approvals.security` / `approvals.dependencies`
- [ ] `risk` lane 已判定（low/normal/high），high 已安排人工批准

### 4.5 领取协议

1. 选 `status=ready` 且依赖全部 `done` 的最高优先级任务。
2. 将 `status` 改为 `in_progress`，写 `owner`、`claimedAt`，`attempts` 保留，向 `history` 追加记录。
3. 运行 `context-pack.mjs --task <id>` 生成 `agent/runs/<id>/context.md`。
4. 建分支/工作树：`task/<id>`。
5. 同一 builder 同时只能有 1 个 `in_progress`；board 默认强制 WIP=1。
6. 心跳：`claimedAt` 超过 90 分钟无进展 → 追加 history 回到 `ready`，在 notes 记录原因。

---

## 5. 执行循环

```mermaid
flowchart TD
  A[/status 读看板 --json/] --> B{有 ready?}
  B -- 否 --> Z[等待/请求人类]
  B -- 是 --> C[领取任务 + 建 worktree]
  C --> D[context-pack 生成上下文包]
  D --> L{risk lane}
  L -- low --> E[先写失败测试]
  L -- normal/high --> E
  E --> F[最小实现 + 更新模块文档/CHANGELOG]
  F --> G[gate --fast]
  G -- 失败 --> F
  G -- 通过 --> H[提交]
  H --> I{normal/high?}
  I -- 是 --> V[verifier 一次 gate --task]
  I -- 否 --> W[reviewer 核对验收证据]
  V -- 失败 --> J{attempts < 2?}
  J -- 是 --> F
  J -- 否 --> K[blocked + 失败报告]
  V -- 通过 --> R[reviewer 评审]
  W --> R
  R -- 打回 --> J
  R -- 通过 --> M{high / 高风险?}
  M -- 是 --> N[人类批准]
  M -- 否 --> O[squash merge + push（人类批准）]
  N --> O
  O --> Q[更新任务 done + completedAt]
  Q --> A
```

> `planner` 不再参与例行文档回写：模块文档与 CHANGELOG 由 builder 在实现阶段写入最终树；planner 只在拆新任务、改规格、写 ADR 或 `/sync-docs` 巡检时启动。

### 5.1 每步的硬规则

| 步骤 | 硬规则 |
|---|---|
| 领取 | 只领一个；先跑 `context-pack` 再动代码；写 `claimedAt` 与 `history` |
| 测试先行 | 领域规则必须先有失败测试（红灯） |
| 实现 | 小步提交，每个 commit 可编译；文档与代码同分支 |
| 快检 | `gate --fast`（密钥 + lint + typecheck + unit）≤ 3 分钟；默认摘要输出 |
| 全量门禁 | normal/high 由 verifier 对最终树只跑一次 `gate --task <id>`：scope/预算/密钥/审批 + G0–G4 + verify |
| 评审 | 先 `git diff --stat`，再按文件看 `-U3` diff；不读未改动文件 |
| 文档 | builder 在任务分支更新模块文档与 CHANGELOG，先于全量门禁 |
| 合并 | orchestrator 执行 squash merge，提交信息含任务 ID |
| 推送 | orchestrator 发起 push，人类批准后执行（每次任务完成必推） |
| 回写 | 合并后追加 `done` + `completedAt`，跑 `board --check --strict` |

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
| git commit | ✅（merge commit） | ❌ | ✅（任务分支） | ❌ | ❌ |
| git merge | ✅（squash，ask） | ❌ | ❌ | ❌ | ❌ |
| git push | ✅（ask，人类批准） | ❌ | ❌ | ❌ | ❌ |
| 改迁移 | ❌ | ❌ | ❌（需人工） | ❌ | ❌ |
| 加依赖 | ❌ | ❌ | ❌（需人工） | ❌ | ❌ |
| 派发子 Agent | ✅ | ❌ | ❌ | ❌ | ❌ |

### 6.2 必须 deny 的命令

```text
git push --force *
git rebase *
git reset --hard *
git clean -fd *
rm -rf *
sudo *
chmod 777 *
curl * | sh
```

补充：builder/verifier/reviewer/planner 的 `git push`/`git merge` 必须 deny；orchestrator 的 `git push`/`git merge` 必须 ask（人类批准）。`scope.deny` 由 `gate --task` 强制，不依赖权限配置。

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
| 小任务 + worktree | 默认单线；并行是进阶能力，需显式 `--max-wip` 与人类确认无依赖/无同文件 |
| 任务 DAG | 无依赖任务先并行，关键路径优先 |
| 快检/全检分离 | 内循环 3 分钟，外循环才跑 E2E；每任务只跑一次全量 gate |
| 门禁摘要 + 日志落盘 | stdout 只留状态与失败摘要，全量输出进 `agent/runs/<id>/logs/`；降 50–90% 门禁噪声 |
| Context Pack | `context-pack.mjs` 只抽取 specRefs 章节，避免每角色重读整篇 docs；降 10–25% |
| 角色只读清单 | orchestrator 不读代码/diff；reviewer 只看改动 hunk；输出有行数上限 |
| 风险 lane | low 走 builder + reviewer；normal/high 才起 verifier；高风险始终完整流程 |
| 模型分级 | 架构/评审用强模型，verifier/planner 用快模型；按工具支持配置 |
| 批处理与缓存 | 批量读/改；稳定提示前缀启用 prompt caching；避免重复读同一文件 |
| 依赖与构建缓存 | pnpm store + Turborepo remote cache |
| 预置环境 | Docker Compose 一键起 PG/Redis/MinIO |
| 批量评审 | 同类小任务合并评审，减少等待 |

**不要用"加大并发"解决任务定义不清。** 任务不清，并行只会制造更多冲突。

**模型与工具分级**：不在适配层写死模型 ID（各工具/环境不同），按工具支持配置——orchestrator/reviewer 用强模型，builder 用中/强模型，verifier/planner 用快模型；verifier/reviewer 限制为只读工具（Read/Grep/Glob/Bash），planner 限制为 Read/Write/Edit/Bash。保持 `AGENTS.md`、角色、命令等静态前缀稳定，把任务动态内容放后面，便于 prompt caching。

---

## 9. 测试与验收门禁

### 9.1 门禁分层

| 门禁 | 内容 | 时限 | 失败处理 |
|---|---|---|---|
| G0 密钥/范围 | `secret-scan` + `scope-check`（内置，不可跳过） | 1 min | 立即修 |
| G0 静态 | lint、typecheck、格式 | 1 min | 立即修 |
| G1 单元 | 领域规则、工具函数 | 2 min | 立即修 |
| G2 集成 | API + 真库（Testcontainers） | 5 min | 修或 blocked |
| G3 契约/架构 | `test:contract`（可选）：OpenAPI diff、dependency-cruiser | 1 min | 人工确认 |
| G4 E2E | `test:e2e`（可选）：关键链路（Playwright） | 10 min | 修或 blocked |
| G5 验收 | 对照 acceptance 逐条 | - | 人工/评审 |

gate 默认每步超时 600 秒，可用 `--timeout` 调整；检测到 skip/零测试直接失败。
gate 默认摘要模式：stdout 只打印步骤状态、耗时与失败摘要，全量 stdout/stderr 写入 `agent/runs/<id>/logs/<step>.log`；需要看全量时加 `--verbose`。`usage.json` 记录 context 与 gate 日志的 token 估算。

### 9.2 Definition of Done

- [ ] `gate --task <id>` 通过（含密钥/范围/预算/审批）
- [ ] 已定义的 G0–G4 全绿；未定义的 G3/G4 在任务 notes 登记为未接入（不算通过）
- [ ] acceptance 逐条有证据（测试名/截图/接口返回）
- [ ] 证据已落盘 `agent/runs/<id>/gate-latest.json` 并与最终 diff 对应；全量日志在 `agent/runs/<id>/logs/`
- [ ] 新增/修改的领域规则有单测
- [ ] 权限在服务端校验
- [ ] 写操作有 `action` 审计
- [ ] 无新增 `any`/`ts-ignore`/`eslint-disable`，无 skip/零测试
- [ ] 文档与 CHANGELOG 已由 builder 在任务分支更新
- [ ] diff ≤ 400 行，文件 ≤ 8 个（超出有 budgetOverride 与批准）

### 9.3 测试数据

- 固定 seed：1 租户、3 用户、2 产品、1 项目、1 执行。
- 每个测试自建数据、自清理；禁止依赖执行顺序。
- E2E 用独立数据库，跑前 migrate + seed。

---

## 10. 人工介入点（Human-in-the-loop）

只在七个地方需要人：

1. **阶段计划**：确认本阶段任务清单与优先级。
2. **Schema/迁移**：任何表结构变更（任务需 `approvals.security`）。
3. **依赖变更**：新增/升级依赖（任务需 `allowDependencyChanges` + `approvals.dependencies`）。
4. **权限与安全**：认证、授权、加密、审计、CI/infra 相关。
5. **高风险合并**：跨模块、核心状态机、支付/计费类。
6. **推送批准**：每次 `git push origin main` 经人类批准后执行。
7. **发布**：staging → prod。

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

`node agent/scripts/metrics.mjs` 从任务 `history` 计算周期、一次通过率、返工率与阻塞率；`--json` 供看板/CI 使用。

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

### 第 4 周：并行（可选）

- 默认保持 WIP=1；确需并行时用 `board --max-wip N` 显式放宽。
- 只对无依赖、且不会改同一文件的任务并行；schema 任务串行。
- 并行前先补认领锁、worktree 生命周期与合并队列，否则不要开。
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
├─ tasks/*.json                    # 任务工单（README.md + TEMPLATE.md）
├─ runs/<id>/                      # 本地证据：gate-latest.json · logs/ · usage.json
└─ scripts/
   ├─ board.mjs                    # 看板/状态机校验
   ├─ gate.mjs                     # 门禁（secret/scope/超时/skip/摘要/日志/证据）
   ├─ context-pack.mjs             # 上下文包（specRefs 精确抽取）
   ├─ secret-scan.mjs              # 独立密钥扫描
   ├─ metrics.mjs                  # 流程度量 + token 估算
   ├─ lib/                         # glob/anchors/git/tasks/scope/secrets/context/tokens/usage
   └─ tests/                       # node:test 回归测试
docs/
├─ adr/ADR-002-范围与密钥检查入门禁.md
├─ adr/ADR-003-Git集成所有权.md
└─ modules/framework.md
```

### 13.2 使用方式

```text
/status          # 看哪些任务 ready / blocked
/next            # 领取并执行下一个任务
/verify          # 独立跑门禁（子会话）
/review          # 独立评审 diff（子会话）
/sync-docs       # 按需巡检/补写模块文档与 CHANGELOG（例行文档由 builder 完成）
```

### 13.3 权限要点

- 全局：`shell *` 为 `ask`，不设通配 `allow`；危险命令 `deny`，`.env` 读取 `ask`。
- builder：允许 `node/pnpm/npm` 及项目语言的构建/测试 CLI（python/cargo/go/mvn/gradle/dotnet/make 等），依赖安装类命令 `ask`；`git push`/`git merge` 为 `deny`。
- verifier/reviewer：`edit` 全 deny，只读 + 跑测试；证据由 gate 写入 `agent/runs/`。
- orchestrator：`edit` 仅限 `agent/tasks/**`；`git merge`/`git push` 为 `ask`，可派发子 Agent。
- 子 Agent 使用自己的权限，不继承父级。
- 注意：权限配置不是 OS 沙箱；范围/密钥由 `gate --task` 事后强制，真正的隔离需容器/独立工作区。

### 13.4 工作树

```jsonc
{
  "worktree": { "directory": ".worktrees" }
}
```

每个任务一个 worktree，合并后删除。默认 WIP=1（与 AGENTS 一致）；确需并行时显式 `board --max-wip N`，并由人类确认任务互不依赖、不会改同一文件。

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
领任务 → context-pack → 写失败测试 → 最小实现 + 文档
      → gate --fast → 提交 → verifier 一次 gate --task（low 由 builder）
      → reviewer 评审 → squash merge → push（人类批准）→ done
```

**三句话**

1. 任务不超过 2 天、8 个文件、400 行；超限必须审批。
2. 完成不由 Agent 说，由门禁说；范围、密钥、预算也是门禁说。
3. 上下文最小化：`context-pack` + 按需读取 + 摘要门禁；危险动作靠 deny/ask 与 gate 强制。
