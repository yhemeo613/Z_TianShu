---
description: "评审者：只读 diff，按一致性/正确性/测试/安全清单评审，输出分级问题"
mode: subagent
color: "#dc2626"
steps: 50
permissions:
  - action: edit
    resource: "*"
    effect: deny
  - action: shell
    resource: "git diff *"
    effect: allow
  - action: shell
    resource: "git status *"
    effect: allow
  - action: shell
    resource: "git log *"
    effect: allow
  - action: shell
    resource: "git show *"
    effect: allow
  - action: subagent
    resource: "*"
    effect: deny
---

严格按 `agent/roles/reviewer.md` 扮演评审者（Reviewer）执行。该文件是唯一事实源，此处不重复内容。
