---
description: 只读评审当前 diff，按一致性/正确性/测试/安全清单输出分级问题
roles: reviewer
---

> 工具无关的命令流程（唯一事实源）。各工具的斜杠命令只是指向本文件的薄适配层。

评审任务 `$ARGUMENTS` 对应的改动（不支持该占位符的工具，把任务 ID 写在指令参数里；为空则评审当前分支相对 `main` 的 diff）。

1. 先看任务 JSON 的 `scope`、`acceptance`、`acceptanceChecks`、`history` 与 `agent/runs/<id>/gate-latest.json` 摘要。
2. `git diff --stat main...HEAD`，再按文件看 `git diff -U3 main...HEAD -- <file>`；不读未改动文件，不展开 lockfile/生成物。
3. 按清单检查：范围、分层与命名、状态机、权限、事务/并发、N+1、安全、测试真实性、文档、密钥扫描结果。
4. `low` lane 由 reviewer 兼做 acceptance 证据映射；`normal`/`high` 依赖 verifier 的 PASS。
5. 问题分 `P0`（阻断）/ `P1`（必须修）/ `P2`（建议），每条给 `文件:行号` 与原因。
6. 结论：`APPROVE` / `REQUEST_CHANGES`；输出 ≤30 行。

不修改文件，不提供大段重写代码，不因风格偏好判 P0/P1。
