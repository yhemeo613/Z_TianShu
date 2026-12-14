# ADR-003 · Git 集成归 orchestrator，push 需人类批准

## 1. 背景

原流程存在三处冲突：`next.md` 同时写"合并后 push"和"不 push"；`orchestrator.md` 要求 push，但权限矩阵给所有角色 push ❌；"合并"没有任何角色、命令或权限覆盖。结果是合规 Agent 到集成阶段必然停住，或绕过权限。

## 2. 问题

任务分支由谁合并、谁推送，如何在满足"每次任务完成必须推送"的同时保留人工闸门？

## 3. 备选方案

| 方案 | 描述 | 优点 | 缺点 |
|---|---|---|---|
| A | 所有 Agent 禁止 merge/push，人类完成集成 | 最安全 | 与"每次任务完成必推送"冲突，自动化闭环断在最后一步 |
| B | orchestrator 负责 squash merge/commit/push，push 为 ask（人类批准） | 闭环完整，人工闸门保留，权限可表达 | push 仍需人点一次批准 |
| C | builder 自行合并推送 | 快 | 与"builder 不 push"、独立验证原则冲突 |

## 4. 决策

选 **B**：

1. builder 只提交任务分支，禁止 merge/push。
2. verifier + reviewer 通过后，orchestrator 执行 `git merge --squash` 与 merge commit。
3. `git push origin main` 在权限层为 `ask`；人类批准后 orchestrator 必须推送。
4. 合并与推送完成后，orchestrator 追加 `history` 到 `done` 并写 `completedAt`。
5. 文档回写（planner）在任务分支、合并前完成，保证 done 时文档已入库。

## 5. 影响

- 命令：`agent/commands/next.md` 重排为 verify → review → sync-docs → merge → push → done。
- 角色：orchestrator 增加 merge/commit/push(ask) 权限；builder 明令禁止 merge。
- 适配层：移除 opencode 通配 allow，push 从 deny 改为 ask，补齐 switch/checkout。
- 审计：任务 `history` 与 `agent/runs/<id>/gate-latest.json` 共同构成集成证据。

## 6. 验证

- `board.mjs --check --strict` 校验 `history` 末状态与 `status` 一致。
- 权限配置中 builder 的 `git push`/`git merge` 为 deny，orchestrator 为 ask。
- 一次完整 P0-005 循环按新顺序执行并推送。