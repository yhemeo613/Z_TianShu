# 天枢（TianShu）· 研发管理平台（NestJS + Vue 3）

本仓库分两层：**规范文档**（docs/）与 **Agent 自主开发体系**（AGENTS.md + .opencode/ + agent/）。

## 一、实现说明文档

完整说明见 [`docs/README.md`](./docs/README.md)。八个章节：技术选型、总体架构、领域模型、全功能拆解、前端 UI、工程规范、实施路线，以及项目的架构总决策。

| 文档 | 内容 |
|---|---|
| [docs/01-技术选型.md](./docs/01-技术选型.md) | NestJS / Vue / PostgreSQL / Redis 等选型与取舍 |
| [docs/02-总体架构.md](./docs/02-总体架构.md) | 分层、模块边界、权限、事件、部署、API 规范 |
| [docs/03-领域模型与数据设计.md](./docs/03-领域模型与数据设计.md) | ER 模型、表结构、状态机、自定义字段、索引 |
| [docs/04-功能模块实现.md](./docs/04-功能模块实现.md) | 18 个模块的功能点、规则、API、页面 |
| [docs/05-前端与UI设计.md](./docs/05-前端与UI设计.md) | 信息架构、布局、设计令牌、组件、交互 |
| [docs/06-工程结构与规范.md](./docs/06-工程结构与规范.md) | Monorepo 目录树、命名、CI/CD、测试 |
| [docs/07-实施路线图.md](./docs/07-实施路线图.md) | 阶段、里程碑、人力、风险 |
| [docs/08-Agent自主开发体系.md](./docs/08-Agent自主开发体系.md) | Agent 角色、任务协议、门禁、边界、循环 |

## 二、Agent 自主开发体系（已就绪）

### 2.1 目录（工具无关核心 + 各工具薄适配层）

```
AGENTS.md                        # 项目宪法：每个会话自动加载（多数工具原生读取）
docs/modules/_template.md        # 模块状态文档模板（DoD 要求回写）
docs/adr/_template.md            # ADR 模板（架构决策记录）

# ── 中立核心：唯一事实源，不绑定任何工具 ──
agent/roles/                     # 角色定义（唯一事实源）
├─ orchestrator.md               # 调度：读看板、派发、更新任务
├─ builder.md                    # 构建：范围内写代码 + 测试，本地提交
├─ verifier.md                   # 验证：只跑门禁，只读
├─ reviewer.md                   # 评审：只读 diff，分级问题
└─ planner.md                    # 规划：拆任务、回写文档
agent/commands/                  # 命令流程（唯一事实源）
├─ status.md  next.md  verify.md  review.md  sync-docs.md
agent/tasks/
├─ README.md                     # 任务工单协议
└─ *.json                        # 任务工单（含依赖与验收）
agent/scripts/
├─ board.mjs                     # 看板 + 工单校验（已可运行）
└─ gate.mjs                      # 门禁 G0–G4（0 门禁 = 退出码 2）

# ── 各工具适配层：只放指针与权限配置，不放流程内容 ──
.opencode/                       # OpenCode：agents/commands 指针 + opencode.jsonc 权限
.claude/                         # Claude Code：CLAUDE.md(@AGENTS.md) + agents + commands + settings.json
.zcode/                          # ZCode：agents + skills
GEMINI.md                        # Gemini CLI 入口指针
.github/copilot-instructions.md  # GitHub Copilot 入口指针
.cursor/rules/zentao.mdc         # Cursor 入口规则
.github/workflows/ci.yml         # CI 接入看板与门禁
```

### 2.2 操作方法

```text
/status                查看当前任务的 就绪 / 进行中 / 已阻塞 状态
/next                  领取下一个就绪任务（完整循环）
/verify                独立运行门禁，输出 PASS/FAIL
/review                只读评审 diff，划分 P0/P1/P2 问题
/sync-docs             回写模块文档、ADR、CHANGELOG
```

任务状态：`backlog → ready → in_progress → verify → done`；失败 → `blocked`。

**跨工具使用**：以上命令在 OpenCode / Claude Code / ZCode 中是原生斜杠命令；在 Codex CLI 等不支持斜杠命令的工具里，对 Agent 说"按 `agent/commands/next.md` 执行"即可，流程完全一致。有子 Agent 能力的工具按 `agent/roles/<name>.md` 派发子 Agent；没有的主 Agent 顺序扮演，流程不变。

### 2.3 人工介入点

只在六个地方需要人：阶段计划、schema/migration、新增依赖、权限与安全、高风险合并、发布。

### 2.4 首个任务 P0-001

已生成 4 张任务工单（`agent/tasks/*.json`），依赖链：`P0-001（脚手架）→ P0-002（登录）→ P1-001（产品）→ P1-002（需求）`。
新开一个会话执行 `/next` 即可开始第一条链路；脚手架就绪后 `pnpm gate` 才会真正跑起来。

### 2.5 技术基线

- 后端：NestJS 11 + Fastify + Prisma + PostgreSQL 16 + Redis 7 + BullMQ
- 前端：Vue 3.5 + Vite + TypeScript + Pinia + TanStack Query + Element Plus + vxe-table
- 工程：pnpm workspace + Turborepo + Vitest + Playwright + Docker
