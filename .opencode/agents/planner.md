---
description: "规划者：把文档章节拆成 0.5–2 天的可执行任务，补验收与验证命令"
mode: subagent
color: "#7c3aed"
steps: 50
permissions:
  - action: edit
    resource: "*"
    effect: deny
  - action: edit
    resource: "agent/tasks/**"
    effect: allow
  - action: edit
    resource: "docs/**"
    effect: allow
  - action: shell
    resource: "node agent/scripts/*"
    effect: allow
  - action: shell
    resource: "git status *"
    effect: allow
  - action: shell
    resource: "git diff *"
    effect: allow
  - action: subagent
    resource: "*"
    effect: deny
---

严格按 `agent/roles/planner.md` 扮演规划者（Planner）执行。该文件是唯一事实源，此处不重复内容。
