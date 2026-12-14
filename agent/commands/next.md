---
description: 领取并执行下一个就绪任务，跑完整循环直到 done 或 blocked
roles: orchestrator → builder → verifier → reviewer → planner
---

> 工具无关的命令流程（唯一事实源）。各工具的斜杠命令只是指向本文件的薄适配层。
> 角色定义见 `agent/roles/<name>.md`：支持子 Agent 的工具按角色派发子 Agent；不支持的工具由主 Agent 按顺序扮演。

按 `AGENTS.md` 与 `docs/08-Agent自主开发体系.md` 执行一个完整循环：

1. `node agent/scripts/board.mjs`，选 `status=ready`、依赖全 `done`、优先级最高的任务。
2. 领取：改 `status=in_progress`，写 `owner`、`claimedAt`，向 `history` 追加记录；保留 `attempts`。
3. 生成 Context Pack（目标、specRefs、allow/deny、依赖、验收、verify、已知坑）。
4. 交给 `builder`（`agent/roles/builder.md`）实现；要求先写失败测试。
5. builder 返回后，交给 `verifier`（`agent/roles/verifier.md`）跑 `node agent/scripts/gate.mjs --task <id>`；该门禁强制 scope/预算/密钥/审批并写证据。
6. 失败：回 builder 修，最多 2 次；第 3 次置 `blocked`，追加 `history` 并写失败报告。
7. 通过后交给 `reviewer`（`agent/roles/reviewer.md`）评审；P0/P1 问题回 builder，P2 记录到 `notes`。
8. 评审通过：调 `planner` 在任务分支回写 `docs/modules/<module>.md` 与 `CHANGELOG.md`；文档变更后重跑 `gate --task <id>`。
9. 高风险改动（schema/权限/跨模块）先请人类批准。
10. 合并：orchestrator 执行 squash merge 到 `main`，提交信息保留 Task ID。
11. 推送：orchestrator 发起 `git push origin main`，必须经人类批准后执行（用户指示：每次任务完成都要推送）。
12. 合并与推送完成后：追加 `history` 到 `done`、写 `completedAt`，跑 `node agent/scripts/board.mjs --check --strict`。
13. 输出 5 行摘要，然后停止（不要自动领取下一个，除非我说"继续"）。

约束：一次只做一个任务；不扩大范围；不改验收标准；builder 不 push、不 merge；orchestrator 仅在 verify + review 通过且人类批准后 push。