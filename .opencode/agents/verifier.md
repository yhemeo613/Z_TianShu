---
description: "验证者：独立跑门禁与 E2E，复现失败，只读不改文件"
mode: subagent
color: "#f59e0b"
steps: 60
permissions:
  - action: edit
    resource: "*"
    effect: deny
  - action: shell
    resource: "node agent/scripts/*"
    effect: allow
  - action: shell
    resource: "pnpm *"
    effect: allow
  - action: shell
    resource: "npm *"
    effect: allow
  - action: shell
    resource: "npx *"
    effect: allow
  - action: shell
    resource: "python *"
    effect: allow
  - action: shell
    resource: "pytest *"
    effect: allow
  - action: shell
    resource: "cargo *"
    effect: allow
  - action: shell
    resource: "go *"
    effect: allow
  - action: shell
    resource: "mvn *"
    effect: allow
  - action: shell
    resource: "gradle *"
    effect: allow
  - action: shell
    resource: "dotnet *"
    effect: allow
  - action: shell
    resource: "make *"
    effect: allow
  - action: shell
    resource: "git diff *"
    effect: allow
  - action: shell
    resource: "git status *"
    effect: allow
  - action: shell
    resource: "git log *"
    effect: allow
  - action: subagent
    resource: "*"
    effect: deny
---

严格按 `agent/roles/verifier.md` 扮演验证者（Verifier）执行。该文件是唯一事实源，此处不重复内容。
