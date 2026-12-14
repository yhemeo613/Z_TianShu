# Agent 自主开发工程架子（工具无关）

一个可挂载到任何项目的 **Agent 自主开发体系**：任务工单驱动、门禁强制、角色分工、跨工具通用。本项目本体即架子——把你的项目代码挂到仓库根（或 `apps/`、`packages/` 等任意形态），补上规格文档与任务工单，Agent 即可按流程自主交付。

## 一、架子结构

```
AGENTS.md                        # 项目宪法：每个会话自动加载（多数工具原生读取）
agent/                           # ── 中立核心：唯一事实源 ──
├─ roles/                        # 角色定义：orchestrator / builder / verifier / reviewer / planner
├─ commands/                     # 命令流程：status / next / verify / review / sync-docs
├─ tasks/                        # 任务工单 JSON（协议见 tasks/README.md）
└─ scripts/                      # board.mjs 看板校验 · gate.mjs 质量门禁
docs/
├─ 08-Agent自主开发体系.md        # 体系设计说明
├─ modules/_template.md          # 模块状态文档模板
└─ adr/_template.md              # 架构决策记录模板

# ── 各工具适配层：只放指针与权限配置 ──
.opencode/  .claude/  .zcode/  .cursor/  GEMINI.md  .github/copilot-instructions.md
.github/workflows/ci.yml         # CI：任务看板校验
```

## 二、使用方式

1. **挂载项目**：把项目代码放进仓库——**任意编程语言均可**（Python/Go/Rust/Java/C#/Node/…），在根 `package.json` 的 `lint / typecheck / test / build` scripts 里调该语言的工具链即可（npm scripts 是门禁的通用适配层）。各语言接线示例见 [`docs/09-多语言挂载指南.md`](./docs/09-多语言挂载指南.md)。
2. **写规格**：项目规格放 `docs/`；工单的 `specRefs` 指向规格章节。
3. **开工单**：按 `agent/tasks/README.md` 协议写任务 JSON，放 `agent/tasks/`。
4. **跑循环**：任意支持的工具里 `/status` → `/next` → `/verify` → `/review` → `/sync-docs`；不支持斜杠命令的工具（如 Codex CLI）说"按 `agent/commands/next.md` 执行"即可。
5. **验证**：`node agent/scripts/board.mjs`（看板）与 `node agent/scripts/gate.mjs`（门禁，runner 自动检测 pnpm→npm）。

详细的角色、门禁（G0–G4）、边界与循环设计见 [`docs/08-Agent自主开发体系.md`](./docs/08-Agent自主开发体系.md)。

## 三、设计原则

- **知识中立**：宪法（AGENTS.md）、角色、命令流程全部放在工具无关位置，各工具目录只放指针，改一处全工具生效。
- **语言中立**：架子只要求 Node（脚本自身运行时）；挂载项目的语言不限，语言专属知识全部留在项目的 `package.json` scripts 与 `docs/` 规格里。
- **门禁强制**：完成 = 门禁全绿，不是"Agent 觉得完成了"；验收必须可观察（测试名 / 接口返回 / 浏览器走查）。
- **人工介入点**：阶段规划、schema/迁移、新增依赖、权限与安全、高风险合并、发布。
