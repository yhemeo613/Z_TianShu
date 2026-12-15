# 别再让 AI "感觉完成了"：一套工具无关的 Agent 工程体系（开源）

> 开源仓库：https://github.com/yhemeo613/Z_TianShu
> 许可证：Apache-2.0 ｜ 版本：v0.4.0 ｜ 语言：零依赖 Node.js（≥ 20）

## 一、先说翻车现场

用 AI 写代码的人，大多经历过下面这些场面：

1. Agent 说"已完成"，但测试根本没跑，或者跑的是另一个目录；
2. 一口气改了 30 个文件，顺手升级了两个依赖、动了数据库迁移；
3. 同一个 bug 改到第 5 轮，越改越乱，没有重试上限，也没有升级机制；
4. 命名、分层、状态机慢慢偏离文档，三个月后没人记得当初为什么这么写；
5. Code Review 时发现，"验收标准"被悄悄改简单了。

这些很少是模型能力问题，更多是**流程问题**：我们让 Agent 直接面对整个代码库，却没有给它工程团队用了几十年的东西——任务边界、完成定义、评审、权限和追责。

我花了几个版本，把这套东西做成可执行的代码，开源为 **Z_TianShu**。它不绑定任何模型或编程工具，目标只有一句话：

> **不要让 Agent 自己说"完成了"，让门禁说。**

---

## 二、五类失败模式，五根柱子

先把失败模式摆清楚，才知道该约束什么。

| 失败模式 | 表现 | 根因 |
|---|---|---|
| 上下文漂移 | 命名、分层、状态机逐渐偏离文档 | 规范只在对话里，没有常驻契约 |
| 任务过大 | 一次改 30 个文件，改到一半失控 | 没有任务粒度与依赖管理 |
| 虚假完成 | 说"已完成"，实际跑不起来 | 完成由 Agent 自评，没有门禁 |
| 边界失控 | 删文件、改迁移、装依赖、推代码 | 权限靠提示词"请求"，没有硬约束 |
| 死循环 | 同一个错改 5 次，越改越乱 | 没有重试上限与升级机制 |

对应的解法就是五根柱子：

```text
文档契约 → 任务工单 → 验证门禁 → 权限边界 → 状态机循环
```

整套体系的设计原则也只有五条：

1. **文档是唯一事实源**：代码与文档冲突，先判定谁错；行为变更先改文档；
2. **任务是工单，不是提示词**：有 ID、范围、依赖、验收、验证命令、状态；
3. **完成由门禁定义**：lint / typecheck / test / contract / e2e 全绿才算完成；
4. **边界用权限表达**：能 deny 的绝不靠"请不要"；
5. **循环是状态机**：WIP 限制、重试上限、阻塞升级，不允许无限试错。

---

## 三、整体架构

![Z_TianShu 架构总览](assets/architecture.png)

> 配图源文件：`docs/blog/assets/architecture.png`，发布到掘金时上传该图。

架构分五层，从上到下：

### 1. 人类介入点

只在七个地方需要人：阶段规划、schema/迁移、依赖变更、权限与安全、高风险合并、push 批准、发布。其余环节由 Agent 自主完成。

人的角色是**定方向、批边界、验收结果**，不是写代码。

### 2. 项目宪法 `AGENTS.md`

每个会话自动加载，预算 ≤ 3k tokens。里面是角色边界、铁律、工作流、安全红线和交付规范。它不是"建议"，而是每次开工都必须遵守的约束。

### 3. 中立核心 `agent/`

这是整个仓库的唯一事实源，与工具无关：

- `roles/`：orchestrator、planner、builder、verifier、reviewer 五个角色；
- `commands/`：`/status`、`/next`、`/verify`、`/review`、`/sync-docs`；
- `tasks/`：JSON 工单协议与模板；
- `scripts/`：看板、门禁、上下文包、度量、密钥扫描。

### 4. 工具适配层

`.claude/`、`.opencode/`、`.zcode/`、`.cursor/`、`GEMINI.md`、`.github/copilot-instructions.md` 等目录**只放指针与权限配置**，不放流程内容。

这样换工具不用重写流程：改一次 `agent/roles/`，所有工具同时生效。

### 5. 项目本体

业务代码、规格文档、模块现状。可以是任何语言——Python、Go、Rust、Java、C#、Node 都行。门禁通过根目录 `package.json` 的 scripts 做适配层，`npm run` 只是跨平台别名，背后可以是 pytest、cargo、go test、mvn、dotnet。

---

## 四、任务不是提示词，是工单

每个任务是一份 JSON，核心字段长这样（截取）：

```json
{
  "id": "P1-003",
  "title": "需求 CRUD 与状态机",
  "status": "in_progress",
  "risk": "normal",
  "dependsOn": ["P1-002"],
  "specRefs": ["docs/项目规格.md#功能模块"],
  "scope": {
    "allow": ["apps/api/src/modules/story/**"],
    "deny": ["prisma/migrations/**", "packages/contracts/**"]
  },
  "acceptance": [
    "[api] POST /products/{id}/stories 创建成功并返回编号",
    "[api] 关闭后不可编辑，激活后恢复",
    "[test] 状态机单测覆盖 5 条非法流转"
  ],
  "acceptanceChecks": [
    "test: story.create",
    "test: story.status-machine",
    "test: story.illegal-transitions"
  ],
  "verify": ["npm run test:unit"],
  "attempts": 0,
  "history": [
    { "status": "backlog", "at": "2026-01-01T00:00:00Z" },
    { "status": "ready", "at": "2026-01-01T00:05:00Z" },
    { "status": "in_progress", "at": "2026-01-01T00:10:00Z" }
  ]
}
```

几个关键约束：

- **粒度上限**：0.5–2 人日、≤ 8 个文件、≤ 400 行 diff、1 个模块、3–8 条验收。超限就拆任务，而不是加大 prompt；
- **scope 是硬边界**：`allow` 之外不许动，`deny` 绝对不许碰，由门禁机器检查，不靠自觉；
- **acceptance 不许改**：Agent 认为验收不合理，只能把任务标记为 `blocked` 并说明原因；
- **history 是审计线索**：每次状态流转都追加记录，`claimedAt`、`completedAt` 可追溯；
- **risk lane**：`low` 只允许纯文档/≤2 文件；`normal` 加独立 verifier；`high`（schema/权限/CI/infra/依赖/跨模块）走完整流程 + 人工批准。

任务状态机：

```text
backlog → ready → in_progress → verify → review → done
                 ↑              │        │
                 └── 失败 ≤2 次 ─┘        └─ 评审打回
                                │
                                └─ 第 3 次失败 → blocked（人工解锁）
```

同一失败最多修 2 次，第 3 次必须 `blocked`，写清失败命令、错误摘要、已尝试方案和怀疑根因。**不允许无限试错**。

---

## 五、门禁：把"完成"变成可执行定义

整套体系里最重要的脚本是 `gate.mjs`。跑一个任务：

```bash
node agent/scripts/gate.mjs --task P1-003
```

它做三件事：

### 1. 不可跳过的内置检查

- `secret-scan`：零依赖密钥扫描，命中即失败；
- `scope-check`：越界、超预算（8 文件/400 行）、未批准的依赖变更、未批准的高风险路径，直接拒绝；
- skip / 零测试检测：测试被删除、跳过或一个都没跑，视为失败。

### 2. 按项目定义跑 G0–G4

| 门禁 | 内容 |
|---|---|
| G0 | 密钥/范围 + lint + typecheck |
| G1 | 单元测试 |
| G2 | 集成测试（真库/Testcontainers） |
| G3 | 契约/架构检查（OpenAPI diff、依赖方向） |
| G4 | 关键链路 E2E |

未接入的层会在任务里登记为"未接入"，不算通过——**不能把"没定义"当成"没问题"**。

### 3. 证据落盘

每次门禁输出三样东西：

```text
agent/runs/<task-id>/gate-latest.json   # 结果摘要
agent/runs/<task-id>/logs/<step>.log    # 全量 stdout/stderr
agent/runs/<task-id>/usage.json         # context / gate token 估算
```

默认是**摘要模式**：终端只打印步骤状态、耗时和失败摘要，全量日志落盘，需要时加 `--verbose`。设计上可把门禁噪声降低 50–90%，也避免把几万行日志塞回模型上下文。

---

## 六、上下文工程：不是塞得多，而是塞得准

Agent 的一致性，很大程度上取决于每个角色看到了什么。体系把上下文分成五层：

| 层 | 内容 | 预算 |
|---|---|---|
| L0 | `AGENTS.md` | ≤ 3k tokens |
| L1 | 工程规范与架构章节 | ≤ 8k |
| L2 | 任务 `specRefs` 指向的章节 | ≤ 10k |
| L3 | 任务 JSON（范围/验收/命令） | ≤ 2k |
| L4 | 相关代码切片（glob/grep 定位） | ≤ 15k |

开工前先跑：

```bash
node agent/scripts/context-pack.mjs --task P1-003
```

它只做**确定性抽取**，不改写规格原文：任务字段、验收、verify、`specRefs` 精确章节、模块现状、scope 清单、git 现场，输出到 `agent/runs/<id>/context.md`，默认预算 8000 tokens，超预算告警，`--strict` 直接失败。

配套的读取纪律：

- 禁止"把整个 `docs/` 读一遍"再开工；
- 禁止"把整个 `apps/` 读一遍"；先 glob 目录，再 grep 符号，再按行范围读文件（单文件一次 ≤ 200 行）；
- orchestrator 不读代码和 diff；
- reviewer 先 `git diff --stat`，再按文件看 `-U3` hunk；
- 上下文超预算 → 拆任务，而不是硬塞。

---

## 七、角色分工：让"自己检查自己"失效

五个角色，权限边界写死：

| 角色 | 能做什么 | 不能做什么 |
|---|---|---|
| orchestrator | 读看板、选任务、派发、squash merge、push（需批准） | 不改业务代码 |
| planner | 拆任务、补验收、写任务 JSON、按需同步文档 | 不改业务代码 |
| builder | 在 scope 内写代码、写测试、本地提交 | 不 push、不改迁移、不加依赖 |
| verifier | 独立跑门禁、复现失败、输出报告 | 不改任何文件 |
| reviewer | 读 diff、按清单评审、给分级意见 | 不改任何文件 |

核心思路是**职责分离**：写代码的人不负责宣布完成，跑门禁的人不改文件，评审的人不参与实现。

配套的防作弊规则：

- 禁止删除、跳过或标记 `skip` 测试；
- 禁止改 `verify` 命令、改 `acceptance`、改 CI 配置来"通过"；
- 禁止 mock 掉被测逻辑；
- 禁止用 `any` / `@ts-ignore` / `eslint-disable` / `# type: ignore` 掩盖问题；
- 评审者专门检查这五类作弊。

因为"完成"由门禁定义，Agent 想作弊就必须先骗过 `secret-scan`、`scope-check` 和 skip 检测——成本比老老实实做还高。

---

## 八、工具无关：一套流程，多个入口

适配层的文件只做一件事：指向中立核心。

```markdown
<!-- .claude/agents/builder.md -->
读取并遵循：agent/roles/builder.md
```

权限配置也放在各自工具目录里：builder 禁止 `git push` / `git merge` / `rm -rf`，orchestrator 的 `push` 和 `merge` 设为 `ask`，高风险命令直接 deny。

工具只是入口，流程只有一份。今天用 Claude Code，明天换 OpenCode 或 Cursor，`agent/` 下的角色、命令、工单、门禁都不用动。

---

## 九、数据：这套东西自己跑得怎么样

仓库本身是用这套流程开发的（自举）。当前状态：

- **48 个** `node:test` 框架回归测试全部通过（0 fail / 0 skip）；
- 约 **2000 行**零依赖 Node.js 脚本，`Node ≥ 20`，没有运行时不依赖；
- 最近两个框架任务的度量：一次通过率 **100%**、平均周期 **0.2h**、返工率 **0%**、阻塞率 **0%**；
- 单任务 token 估算：context **5.9k** + gate 日志 **8.7k** ≈ **14.5k**。

要诚实说明：样本只有 2 个任务，这些数字是**自举验证**，不是生产统计。度量脚本 `metrics.mjs` 会从任务 `history` 持续计算周期、一次通过率、返工率和阻塞率，样本大了才有统计意义。

---

## 十、它适合谁，不适合谁

**适合：**

- 长期维护、需要一致性和可审计性的项目；
- 已经有一定测试基础，愿意把"完成"交给门禁的团队；
- 多个 Agent / 多个人协作，需要明确边界和交接；
- 想换模型或换工具，但不想重写流程的团队。

**不适合：**

- 一次性脚本、探索性原型——流程成本高于收益；
- 完全没有测试基础设施的项目——先补测试，再谈门禁；
- 期待"一句话生成整个系统"的场景——这套体系约束的正是这种冲动。

---

## 十一、四周落地路线

| 周 | 目标 | 产出 |
|---|---|---|
| 第 1 周 | 立规矩 | `AGENTS.md`、任务目录、看板脚本，跑通一个完整循环 |
| 第 2 周 | 跑单线 | 单 builder 连续完成 5 个任务，记录周期与失败原因 |
| 第 3 周 | 加验证与评审 | 引入 verifier / reviewer，把 G0–G4 接进 CI |
| 第 4 周 | 可选并行 | 默认保持 WIP=1；只对无依赖且不改同一文件的任务并行 |

一个反直觉的结论：**不要用"加大并发"解决任务定义不清。** 任务不清，并行只会制造更多冲突。

---

## 十二、开源信息

- 仓库：https://github.com/yhemeo613/Z_TianShu
- 许可证：Apache-2.0（允许商用、修改、再分发，含专利授权）
- 依赖：仅 Node.js ≥ 20，脚本零第三方依赖

如果你也在被"AI 说完成了但跑不起来"折磨，欢迎直接 clone 下来，把 `docs/09-多语言挂载指南.md` 里的接线跑一遍。仓库还是纯流程架子，没有挂载具体项目——这正是它的用法：**带上你的项目，把这套纪律装进去。**

Issue / PR 都欢迎。如果这套思路对你有用，也欢迎点个 Star。

---

> 最后留一个问题：你的团队现在用什么标准判断"AI 写的代码可以合并"？如果答案还是"看起来没问题"，那这套门禁就是为你准备的。