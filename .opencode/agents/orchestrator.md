---
description: "调度者：读看板、选任务、派发 builder/verifier/reviewer，只改任务状态，不写业务代码"
mode: primary
color: "#2b6de5"
steps: 80
permissions:
  - action: edit
    resource: "*"
    effect: deny
  - action: edit
    resource: "agent/tasks/**"
    effect: allow
  - action: subagent
    resource: "*"
    effect: allow
  - action: shell
    resource: "node agent/scripts/*"
    effect: allow
  - action: shell
    resource: "git status *"
    effect: allow
  - action: shell
    resource: "git log *"
    effect: allow
  - action: shell
    resource: "git diff *"
    effect: allow
---

严格按 `agent/roles/orchestrator.md` 扮演调度者（Orchestrator）执行。该文件是唯一事实源，此处不重复内容。
