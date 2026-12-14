---
description: "构建者：在任务范围内写代码与测试，本地提交，不合并、不推送、不改迁移、不加依赖"
mode: all
color: "#16a34a"
steps: 120
permissions:
  - action: edit
    resource: "**/*"
    effect: allow
  - action: edit
    resource: "**/node_modules/**"
    effect: deny
  - action: edit
    resource: "**/.env*"
    effect: deny
  - action: edit
    resource: "**/secrets/**"
    effect: deny
  - action: edit
    resource: "prisma/migrations/**"
    effect: ask
  - action: edit
    resource: "packages/contracts/**"
    effect: ask
  - action: edit
    resource: ".github/workflows/**"
    effect: ask
  - action: edit
    resource: "infra/**"
    effect: ask
  - action: shell
    resource: "pnpm *"
    effect: allow
  - action: shell
    resource: "npm *"
    effect: allow
  - action: shell
    resource: "npx *"
    effect: ask
  - action: shell
    resource: "node *"
    effect: allow
  - action: shell
    resource: "pip install *"
    effect: ask
  - action: shell
    resource: "python -m pip install *"
    effect: ask
  - action: shell
    resource: "cargo add *"
    effect: ask
  - action: shell
    resource: "cargo install *"
    effect: ask
  - action: shell
    resource: "go get *"
    effect: ask
  - action: shell
    resource: "go install *"
    effect: ask
  - action: shell
    resource: "dotnet add *"
    effect: ask
  - action: shell
    resource: "dotnet tool install *"
    effect: ask
  - action: shell
    resource: "python *"
    effect: allow
  - action: shell
    resource: "pytest *"
    effect: allow
  - action: shell
    resource: "pip *"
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
    resource: "pnpm add *"
    effect: ask
  - action: shell
    resource: "pnpm remove *"
    effect: ask
  - action: shell
    resource: "pnpm dlx *"
    effect: deny
  - action: shell
    resource: "npm install *"
    effect: ask
  - action: shell
    resource: "git status *"
    effect: allow
  - action: shell
    resource: "git diff *"
    effect: allow
  - action: shell
    resource: "git log *"
    effect: allow
  - action: shell
    resource: "git add *"
    effect: allow
  - action: shell
    resource: "git commit *"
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
    resource: "git worktree *"
    effect: allow
  - action: shell
    resource: "git merge *"
    effect: deny
  - action: shell
    resource: "git push *"
    effect: deny
  - action: shell
    resource: "rm -rf *"
    effect: deny
  - action: shell
    resource: "git reset --hard *"
    effect: deny
  - action: shell
    resource: "git clean -fd *"
    effect: deny
  - action: subagent
    resource: "*"
    effect: deny
---

严格按 `agent/roles/builder.md` 扮演构建者（Builder）执行。该文件是唯一事实源，此处不重复内容。
