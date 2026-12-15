---
description: 独立跑门禁，输出 PASS/FAIL 与逐条验收证据
roles: verifier
---

> 工具无关的命令流程（唯一事实源）。各工具的斜杠命令只是指向本文件的薄适配层。

验证任务 `$ARGUMENTS`（不支持该占位符的工具，把任务 ID 写在指令参数里；为空则验证当前 `in_progress` 任务）。

1. 读取 `agent/tasks/<id>.json` 的 `acceptance`、`verify` 与 `acceptanceChecks`；读 `agent/runs/<id>/context.md`，不通读源码。
2. 对**最终树**（代码 + 文档）只跑一次 `node agent/scripts/gate.mjs --task <id>`；默认摘要模式，强制 scope/预算/密钥/审批并执行 verify。gate 异常时按 G0–G4 逐项执行。
3. 读取 `agent/runs/<id>/gate-latest.json`，核对 branch/commit/scope 与本次最终 diff 一致；失败时从 `logs` 路径读相关片段，不粘贴全量日志。
4. 对每条 acceptance 给出证据：测试名、接口返回、E2E 名或截图。
5. 失败时给最小复现：命令、退出码、日志路径与 ≤30 行关键日志。
6. 结论只能是 `PASS` / `FAIL` / `BLOCKED`；输出 ≤20 行。

不修改任何文件（证据文件由 gate 写入）。发现测试被跳过、断言被放宽、验收被改简单、密钥泄漏，直接 `FAIL` 并指出位置。
