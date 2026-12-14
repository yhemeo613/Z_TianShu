# Agent 自主开发工程架子（工具无关）

一个可挂载到任何项目的 **Agent 自主开发体系**：任务工单驱动、门禁强制、角色分工、跨工具通用。

本仓库当前是**纯流程编排架子**，未挂载具体项目。挂载项目时，把代码放到仓库根（或 `apps/`、`packages/` 等任意形态），补上规格文档与任务工单，Agent 即可按流程自主交付。

## 一、架子结构

```
AGENTS.md                        # 项目宪法：每个会话自动加载（多数工具原生读取）
agent/                           # ── 中立核心：唯一事实源 ──
├─ roles/                        # 角色定义：orchestrator / builder / verifier / reviewer / planner
├─ commands/                     # 命令流程：status / next / verify / review / sync-docs
├─ tasks/                        # 任务工单 JSON（协议 README.md · 模板 TEMPLATE.md）
└─ scripts/                      # board.mjs 看板校验 · gate.mjs 质量门禁

docs/
├─ 08-Agent自主开发体系.md        # 体系设计说明
├─ 09-多语言挂载指南.md           # 任意语言接入门禁的接线示例
├─ adr/ADR-001-语言无关门禁.md    # 首个架构决策记录
├─ adr/_template.md              # 架构决策记录模板
└─ modules/_template.md          # 模块状态文档模板

# ── 各工具适配层：只放指针与权限配置 ──
.opencode/  .claude/  .zcode/  .cursor/  GEMINI.md  .github/copilot-instructions.md
.github/workflows/ci.yml         # CI：任务看板校验（board.mjs --check）
```

## 二、快速开始

```bash
node agent/scripts/board.mjs --check   # 校验工单：字段 / 依赖 / 环 / specRefs
node agent/scripts/board.mjs           # 完整看板：可领取 / 待提升 / 阻塞
node agent/scripts/gate.mjs --list     # 查看当前 package.json 暴露的门禁脚本
node agent/scripts/gate.mjs            # 运行门禁（G0–G4）
```

未挂载项目时 `gate.mjs` 会以退出码 2 提示"未执行任何门禁"——这是设计信号，不是故障：先按 `docs/09` 把项目工具链接到 `package.json` scripts。

## 三、挂载项目（三步）

1. **接门禁**：在根 `package.json` 的 `lint / typecheck / test:unit / test:integration / build` scripts 里调项目语言的工具链。任意语言均可（Python/Go/Rust/Java/C#/Node/…），示例见 [`docs/09-多语言挂载指南.md`](./docs/09-多语言挂载指南.md)。
2. **写规格**：项目规格放 `docs/`，模块现状回写 `docs/modules/<module>.md`；工单的 `specRefs` 指向规格章节。
3. **开工单**：按 [`agent/tasks/README.md`](./agent/tasks/README.md) 协议、从 [`agent/tasks/TEMPLATE.md`](./agent/tasks/TEMPLATE.md) 复制工单 JSON。

然后在其支持的任意工具里跑循环：`/status` → `/next` → `/verify` → `/review` → `/sync-docs`。不支持斜杠命令的工具（如 Codex CLI）说"按 `agent/commands/next.md` 执行"即可。

## 四、运行循环

```
/status → /next → 写失败测试 → 最小实现 → gate → 提交 → /verify → /review → 合并 → push → /sync-docs
```

角色定义唯一事实源在 `agent/roles/`，命令流程唯一事实源在 `agent/commands/`；各工具目录只放指针与权限配置，改一处全工具生效。

## 五、设计原则

- **知识中立**：宪法（AGENTS.md）、角色、命令流程全部放在工具无关位置，各工具目录只放指针。
- **语言中立**：架子只要求 Node（脚本自身运行时）；语言专属知识全部留在项目的 `package.json` scripts 与 `docs/` 规格里。
- **门禁强制**：完成 = 门禁全绿，不是"Agent 觉得完成了"；验收必须可观察（测试名 / 接口返回 / 浏览器走查）。
- **人工介入点**：阶段规划、schema/迁移、新增依赖、权限与安全、高风险合并、发布。