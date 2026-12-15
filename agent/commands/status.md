---
description: 查看任务看板：就绪、进行中、阻塞、依赖状态
roles: orchestrator
---

> 工具无关的命令流程（唯一事实源）。各工具的斜杠命令（`.opencode/commands/`、`.claude/commands/`、`.zcode/skills/` 等）只是指向本文件的薄适配层。

运行 `node agent/scripts/board.mjs --json`（机器可读，避免解析大段文本），然后用不超过 15 行汇总：

1. 各状态任务数量
2. 当前 `in_progress`（含 owner、已进行时长）
3. 可领取的 `ready` 任务（按优先级）
4. `blocked` 任务及原因
5. 依赖未满足、暂时不能开始的任务

不要修改任何文件。若看板脚本报错，原样贴出错误并停止。
