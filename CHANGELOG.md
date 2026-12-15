# CHANGELOG

## 0.4.0 — 2026-12-15

### 新增

- `context-pack.mjs`：按 `specRefs` 锚点精确抽取规格章节，附模块现状、scope 文件清单与 git 现场；输出 `agent/runs/<id>/context.md`，默认 8000 tokens 预算，`--strict` 超预算失败。
- 门禁摘要模式：默认只打印步骤状态/耗时/失败摘要，全量 stdout/stderr 落盘 `agent/runs/<id>/logs/<step>.log`；`--verbose` 恢复全量输出。
- 任务 `risk` lane（low/normal/high）：low 不得改动高风险路径或依赖清单，gate 直接拒绝；normal/high 保留独立 verifier。
- 可选 `acceptanceChecks`：与 `acceptance` 等长，为 verifier 提供测试名/命令线索。
- token 用量估算：context-pack 与 gate 写入 `agent/runs/<id>/usage.json`，`metrics.mjs` 汇总 context/gate 日志 token。
- 框架自托管 scripts：`lint`（board strict）、`test:unit`（框架回归）、`context:pack`。

### 变更

- 以 Apache-2.0 许可开源：新增 `LICENSE`、`NOTICE`，`package.json` 增加 `license` 字段，README 补充许可证章节。
- 文档回写从 planner 并入 builder：代码、测试、模块文档与 CHANGELOG 一起进入最终树；例行任务只跑一次全量 gate。
- planner 改为按需启动（拆任务/改规格/ADR/`/sync-docs` 巡检）。
- 角色增加上下文预算与输出上限：orchestrator 不读代码/diff；reviewer 先 `diff --stat` 再按文件看 hunk；verifier 只读证据与失败日志尾部。
- `docs/09` 增加 quiet 测试脚本建议，降低测试输出噪声。
- 框架回归测试增至 48 个用例，覆盖 context 抽取、token 估算、usage 汇总、risk 校验与 gate 摘要 CLI。

### 修复

- CLI 测试的“未挂载项目”用例改在临时目录执行，避免 `test:unit` 与 `gate --fast` 形成递归。
- `agent/runs/` 下的日志与 usage 继续不入 git。

## 0.3.0 — 2026-12-14

### 新增

- 门禁内置零依赖密钥扫描（`secret-scan`），命中即失败，不输出密钥内容。
- 门禁任务模式强制 `scope.allow/deny`、8 文件/400 行预算、依赖变更审批、高风险路径安全审批。
- 门禁单步超时、skip/零测试检测、G3/G4 可选脚本（`test:contract` / `test:e2e`）与证据落盘 `agent/runs/<id>/gate-latest.json`。
- 看板校验 WIP=1、状态流转 `history`、`claimedAt/completedAt`、ready 依赖、blocked 报告、spec 锚点；新增 `--strict`。
- 框架回归测试（33 个 node:test 用例）与流程度量脚本 `metrics.mjs`。
- `docs/modules/framework.md`、ADR-002、ADR-003。

### 变更

- 状态机统一为 `in_progress → verify → review → done`。
- 合并归 orchestrator（squash），`push` 需人类批准；builder 禁止 merge/push。
- 权限适配层移除 opencode 通配 allow，解决 claude push deny/ask 冲突，补齐 switch/checkout/merge。
- CI 改为 board strict + 框架测试 + gate 自检，覆盖 Node 20/22。
- `.gitignore` 排除 `agent/runs/`，`.nvmrc` 固定 Node 22，`package.json` 声明 `engines >=20`。

### 修复

- 修复 `next.md` 同时要求 push 与"不 push"的矛盾。
- 修复文档承诺 G3/G4 但 gate 只跑 G0–G2 的漂移。
- 修复 `board.mjs --check` 被文档/CI 引用但未实现的问题（0.2.0 已补，本版加 strict）。

## 0.2.0 — 2026-12-14

### 变更

- 剥离挂载的 OKX 项目，回归纯流程编排架子。
- `package.json` 收敛为 board/gate 入口；新增工单模板；清理文档中的项目引用。
- 实现 `board.mjs --check`，CI 接入工单校验。