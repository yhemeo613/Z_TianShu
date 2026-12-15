# Agent 自主开发工程架子（工具无关）

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

一个可挂载到任何项目的 **Agent 自主开发体系**：任务工单驱动、门禁强制、角色分工、跨工具通用。

本仓库当前是**纯流程编排架子**，未挂载具体项目。挂载项目时，把代码放到仓库根（或 `apps/`、`packages/` 等任意形态），补上规格文档与任务工单，Agent 即可按流程自主交付。

## 一、架子结构

```
AGENTS.md                        # 项目宪法：每个会话自动加载（多数工具原生读取）
agent/                           # ── 中立核心：唯一事实源 ──
├─ roles/                        # 角色定义：orchestrator / builder / verifier / reviewer / planner
├─ commands/                     # 命令流程：status / next / verify / review / sync-docs
├─ tasks/                        # 任务工单 JSON（协议 README.md · 模板 TEMPLATE.md）
└─ scripts/
   ├─ board.mjs                  # 看板：结构/依赖/状态机/WIP/锚点
   ├─ gate.mjs                   # 门禁：密钥 + 范围 + G0–G4 + 摘要/日志/证据
   ├─ context-pack.mjs           # 上下文包：只抽取 specRefs 章节，控制 token
   ├─ secret-scan.mjs            # 独立密钥扫描
   ├─ metrics.mjs                # 周期/一次通过率/返工率/阻塞率 + token 估算
   ├─ lib/                       # glob / anchors / git / tasks / scope / secrets / context / tokens / usage
   └─ tests/                     # node:test 回归测试

docs/
├─ 08-Agent自主开发体系.md        # 体系设计说明
├─ 09-多语言挂载指南.md           # 任意语言接入门禁的接线示例
├─ adr/ADR-001-语言无关门禁.md    # 门禁以 npm scripts 为适配层
├─ adr/ADR-002-范围与密钥检查入门禁.md
├─ adr/ADR-003-Git集成所有权.md
├─ adr/_template.md              # 架构决策记录模板
└─ modules/                      # 模块状态文档（模板 `_template.md`）

# ── 各工具适配层：只放指针与权限配置 ──
.opencode/  .claude/  .zcode/  .cursor/  GEMINI.md  .github/copilot-instructions.md
.github/workflows/ci.yml         # CI：board strict + 框架测试 + gate 自检
```

## 二、快速开始

```bash
node agent/scripts/board.mjs --check          # 校验工单：字段/依赖/环/锚点
node agent/scripts/board.mjs --check --strict # warning 也视为失败（CI 使用）
node agent/scripts/board.mjs                  # 完整看板：进行中/可领取/待提升/阻塞
node agent/scripts/context-pack.mjs --task <id> # 上下文包（默认 8000 tokens）
node agent/scripts/gate.mjs --list            # 查看门禁脚本映射
node agent/scripts/gate.mjs --task <id>       # 任务门禁：密钥 + 范围/预算/审批 + verify
node agent/scripts/gate.mjs --task <id> --verbose # 全量输出（默认只打印失败摘要）
node agent/scripts/test-framework.mjs         # 框架自身回归测试
node agent/scripts/metrics.mjs                # 流程度量 + token 估算
```

未挂载项目时 `gate.mjs` 会以退出码 2 提示"未执行任何门禁"——这是设计信号，不是故障：先按 `docs/09` 把项目工具链接到 `package.json` scripts。仅框架自身 CI 使用 `--allow-empty`。

门禁内置且不可跳过：`secret-scan`、`scope-check`（越界/8 文件/400 行/依赖与高风险审批）、skip/零测试检测、单步超时。任务模式会把结果写入 `agent/runs/<id>/gate-latest.json`，全量日志写入 `agent/runs/<id>/logs/`，token 估算写入 `usage.json`（本地证据，不入 git）。默认摘要输出，`--verbose` 查看全量。

## 三、挂载项目（三步）

1. **接门禁**：在根 `package.json` 的 `lint / typecheck / test:unit / test:integration / build` scripts 里调项目语言的工具链；需要时再加 `test:contract`（G3）与 `test:e2e`（G4）。任意语言均可（Python/Go/Rust/Java/C#/Node/…），示例见 [`docs/09-多语言挂载指南.md`](./docs/09-多语言挂载指南.md)。
2. **写规格**：项目规格放 `docs/`，模块现状回写 `docs/modules/<module>.md`；工单的 `specRefs` 指向规格章节。
3. **开工单**：按 [`agent/tasks/README.md`](./agent/tasks/README.md) 协议、从 [`agent/tasks/TEMPLATE.md`](./agent/tasks/TEMPLATE.md) 复制工单 JSON。

然后在其支持的任意工具里跑循环：`/status` → `/next` → `/review`；需要独立验证或文档巡检时再用 `/verify`、`/sync-docs`。不支持斜杠命令的工具（如 Codex CLI）说"按 `agent/commands/next.md` 执行"即可。

## 四、运行循环

```
/status → /next → context-pack → 写失败测试 → 最小实现 + 模块文档/CHANGELOG
        → gate --fast → 提交 → 一次 gate --task（normal/high 由 verifier；low 由 builder）
        → /review → 合并 squash（orchestrator）→ push（人类批准）→ done → 下一个
```

- 状态机：`backlog → ready → in_progress → verify → review → done`，失败回 `in_progress`，2 次后 `blocked`。
- 风险 lane：`low` 走 builder + reviewer；`normal` 加 verifier；`high`（schema/权限/CI/infra/依赖/跨模块）走完整流程 + 人工批准。
- 合并由 orchestrator 执行 squash；`push` 在权限层为 `ask`，人类批准后必须推送。
- 文档由 builder 在任务分支、合并前回写；planner 只在拆单/规格/ADR 时启动。

角色定义唯一事实源在 `agent/roles/`，命令流程唯一事实源在 `agent/commands/`；各工具目录只放指针与权限配置，改一处全工具生效。

## 五、设计原则

- **知识中立**：宪法（AGENTS.md）、角色、命令流程全部放在工具无关位置，各工具目录只放指针。
- **语言中立**：架子只要求 Node ≥ 20（脚本自身运行时）；语言专属知识全部留在项目的 `package.json` scripts 与 `docs/` 规格里。
- **门禁强制**：完成 = 门禁全绿，不是"Agent 觉得完成了"；验收必须可观察（测试名 / 接口返回 / 浏览器走查）。
- **边界可执行**：scope/预算/依赖审批/密钥扫描由 `gate --task` 机器强制，不靠提示词；权限层不是沙箱，另行说明。
- **Token 效率**：context-pack 精确抽取规格；gate 默认摘要 + 日志落盘；角色只读清单与输出上限；按风险 lane 裁剪角色。
- **证据可审计**：状态流转写入 `history`，门禁结果落盘 `agent/runs/`，token 估算写入 `usage.json`，度量可从 `history` 复算。
- **人工介入点**：阶段规划、schema/迁移、新增依赖、权限与安全、高风险合并、push 批准、发布。

## 六、许可证

本项目以 [Apache License 2.0](LICENSE) 开源，版权声明见 [NOTICE](NOTICE)。

- 允许商用、修改、再分发，需保留版权、许可证与 NOTICE 声明；
- 包含明确的专利授权，并禁止使用项目商标暗示背书；
- 按"现状"提供，不附带任何明示或暗示担保。

欢迎通过 Issue / Pull Request 参与共建；提交贡献即表示同意以同一许可证授权。