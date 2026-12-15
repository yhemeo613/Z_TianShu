---
description: 回写模块文档、ADR 与 CHANGELOG，保持文档与代码一致
roles: planner
---

> 工具无关的命令流程（唯一事实源）。各工具的斜杠命令只是指向本文件的薄适配层。

同步任务 `$ARGUMENTS` 的文档（不支持该占位符的工具，把任务 ID 写在指令参数里；为空则取当前 `verify`/`review` 任务，其次取最近完成的任务）。
本命令是**按需巡检/补写**：例行任务的模块文档与 CHANGELOG 已由 builder 在实现阶段完成。

1. 读取任务 JSON、`agent/runs/<id>/context.md` 与 `git diff --stat`；不读业务代码全文。
2. 更新 `docs/modules/<module>.md`：
   - 实现状态（已完成/部分/未开始）
   - 接口变更（新增/修改/废弃）
   - 已知限制与后续任务
3. 若有架构决策变化，新增 `docs/adr/ADR-xxx.md`（一事一议）。
4. 更新 `CHANGELOG.md`（存在则更新，不存在则创建）。
5. 校验 `specRefs` 是否仍指向正确章节；失效则修正。
6. 文档改动留在当前任务分支；若代码/文档再次变化，由 verifier 重跑 `gate --task <id>`；合并后再发现漂移，开新工单修复，不直接改 `main`。

只改文档与任务 notes，不改业务代码；输出 ≤10 行。