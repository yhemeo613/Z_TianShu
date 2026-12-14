# CHANGELOG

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