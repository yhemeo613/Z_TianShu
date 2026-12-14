---
description: "调度者：读看板、选任务、派发 builder/verifier/reviewer，维护状态机与受控合并/push，不写业务代码"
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
  - action: shell
    resource: "git show *"
    effect: allow
  - action: shell
    resource: "git rev-parse *"
    effect: allow
  - action: shell
    resource: "git branch *"
    effect: allow
  - action: shell
    resource: "git switch *"
    effect: allow
  - action: shell
    resource: "git checkout *"
    effect: allow
  - action: shell
    resource: "git commit *"
    effect: allow
  - action: shell
    resource: "git merge *"
    effect: ask
  - action: shell
    resource: "git push --force *"
    effect: deny
  - action: shell
    resource: "git rebase *"
    effect: deny
  - action: shell
    resource: "git push *"
    effect: ask
---

严格按 `agent/roles/orchestrator.md` 扮演调度者（Orchestrator）执行。该文件是唯一事实源，此处不重复内容。
