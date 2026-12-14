# Agent 自主开发体系（工具无关层）

本目录是**唯一事实源**，不绑定任何 Agent 工具。各工具目录（`.opencode/`、`.claude/`、`.zcode/` 等）只是指向这里的薄适配层——修改流程时只改本目录，所有工具同时生效。

```
agent/
├─ tasks/       任务工单 JSON（协议 README.md · 模板 TEMPLATE.md）
├─ scripts/     board.mjs 看板 · gate.mjs 门禁（纯 Node，任何工具可用 Bash 调用）
├─ roles/       5 个角色定义：orchestrator / builder / verifier / reviewer / planner
└─ commands/    5 个命令流程：status / next / verify / review / sync-docs
```

## 使用方式

- **有斜杠命令/技能的工具**（OpenCode、Claude Code、ZCode）：直接 `/status`、`/next`、`/verify`、`/review`、`/sync-docs`。
- **没有斜杠命令的工具**（Codex CLI 等）：对 Agent 说"按 `agent/commands/next.md` 执行"，效果相同。
- **有子 Agent 能力的工具**：按 `agent/roles/<name>.md` 注册或派发子 Agent。
- **没有子 Agent 能力的工具**：主 Agent 按角色文档顺序扮演，流程不变。

## 硬约束的层级

1. `AGENTS.md` 铁律 —— 所有主流工具都会自动加载，是第一道护栏。
2. `agent/scripts/gate.mjs` 门禁 —— 机器强制，谁执行都绕不过。
3. 各工具的权限配置（`opencode.jsonc`、`.claude/settings.json` 等）—— 第二道防线，有则配，无则靠前两层。
