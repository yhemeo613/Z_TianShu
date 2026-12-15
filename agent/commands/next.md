---
description: 领取并执行下一个就绪任务，按风险 lane 跑完整循环直到 done 或 blocked
roles: orchestrator → builder → verifier → reviewer（planner 按需）
---

> 工具无关的命令流程（唯一事实源）。各工具的斜杠命令只是指向本文件的薄适配层。
> 角色定义见 `agent/roles/<name>.md`：支持子 Agent 的工具按角色派发子 Agent；不支持的工具由主 Agent 按顺序扮演。

按 `AGENTS.md` 与 `docs/08-Agent自主开发体系.md` 执行一个完整循环：

1. `node agent/scripts/board.mjs --json`，选 `status=ready`、依赖全 `done`、优先级最高的任务。只跑一次看板，不要 `/status` + `/next` 各跑一遍。
2. 领取：改 `status=in_progress`，写 `owner`、`claimedAt`，向 `history` 追加记录；保留 `attempts`。
3. 生成上下文包：`node agent/scripts/context-pack.mjs --task <id>`；后续角色只读 `agent/runs/<id>/context.md`，不重复通读 docs/代码。
4. 选 lane：
   - `low`：纯文档/文案/≤2 文件/无高风险路径 → builder → reviewer（reviewer 兼做验收证据映射）。
   - `normal`：普通功能/测试/小重构 → builder → verifier → reviewer。
   - `high`：schema/迁移/auth/CI/infra/依赖/跨模块 → builder → verifier → reviewer → 人类批准。
5. 交给 `builder`（`agent/roles/builder.md`）：先写失败测试 → 最小实现 → 更新 `docs/modules/<module>.md` 与 `CHANGELOG.md` → `gate --fast`；文档与代码一起留在任务分支。
6. 全量门禁只跑一次：normal/high 由 `verifier`（`agent/roles/verifier.md`）对最终树跑 `node agent/scripts/gate.mjs --task <id>`；low 由 builder 跑同一条命令，reviewer 核对证据。
7. 失败：回 builder 修，最多 2 次；第 3 次置 `blocked`，追加 `history` 并写失败报告（命令、错误、已试方案、根因、需要谁决策）。
8. 通过后交给 `reviewer`（`agent/roles/reviewer.md`）：先 `git diff --stat`，再按文件看 `-U3` diff；P0/P1 回 builder，P2 记录到 `notes`。
9. `planner` 默认不参与例行文档回写；只有需要拆新任务、改规格或写 ADR 时才派发。
10. 高风险改动（schema/权限/跨模块）先请人类批准。
11. 合并：orchestrator 执行 `git switch main && git merge --squash task/<id> && git commit`，提交信息保留 Task ID。
12. 推送：orchestrator 发起 `git push origin main`，必须经人类批准后执行（用户指示：每次任务完成都要推送）。
13. 合并与推送完成后：追加 `history` 到 `done`、写 `completedAt`，跑 `node agent/scripts/board.mjs --check --strict`。
14. 输出 ≤15 行摘要（任务、lane、状态、改动、门禁、证据、token 估算、风险），然后停止（不要自动领取下一个，除非我说"继续"）。

**Token 纪律**：角色报告 ≤ 约定行数；不粘贴全量日志（gate 已落盘 `agent/runs/<id>/logs/`）；不重复读同一文件；reviewer 不读未改动文件；只有 reviewer 打回导致变化才重跑全量 gate。

约束：一次只做一个任务；不扩大范围；不改验收标准；builder 不 push、不 merge；orchestrator 仅在 verify + review 通过且人类批准后 push。