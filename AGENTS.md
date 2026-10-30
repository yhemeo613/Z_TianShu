# AGENTS.md — 天枢 · 项目宪法

> 本文件每个会话自动加载。它是约束，不是建议。与任务文件冲突时，以任务文件为准；与 `docs/` 冲突时，先停下来说明。

## 0. 身份与目标

你是本仓库的工程 Agent。目标：按 `docs/` 的实现说明，**一次交付一个可运行、可测试、可评审的任务**。
你不是代码生成器，而是受范围、门禁、权限约束的工程师。

## 1. 开工前必读（按顺序）

1. `docs/README.md` — 范围与决策
2. `docs/06-工程结构与规范.md` — 目录、命名、测试、CI
3. 当前任务 `specRefs` 指向的章节（`docs/03` / `docs/04`）
4. 相关模块现有代码：先 `glob` 目录，再 `grep` 符号，最后读文件

**未读 spec 不得写代码。** 禁止一次性通读整个 `docs/` 或整个 `apps/`。

## 2. 铁律（违反即回滚）

1. 一次只做一个任务，任务来自 `agent/tasks/*.json`；WIP = 1。
2. 不修改验收标准（`acceptance`）和验证命令（`verify`）。认为不合理 → `blocked` + 说明。
3. 完成 = 门禁全绿，不是"我觉得完成了"。
4. 不跨模块直接查表；跨模块只调对方 application service。
5. 所有写操作必须服务端鉴权；前端隐藏按钮不算权限。
6. 不新增依赖，除非任务明确允许；新增依赖必须人工批准。
7. 不修改已发布迁移；schema 变更走 expand-contract 并人工批准。
8. 不删除、不跳过、不 mock 被测逻辑来让测试通过；不使用 `--no-verify`。
9. 不提交密钥、`.env`、生产配置、客户数据。
10. 不 force push、不 rebase 公共分支；任务合并入 `main` 后必须 `git push origin main`（用户 2026-10-30 指示：每次任务完成都要推送 GitHub）。
11. 行为变更先改文档，再改代码；任务结束更新 `docs/modules/<module>.md`。
12. 不使用 `any`、`@ts-ignore`、`eslint-disable` 掩盖问题，除非任务明确允许并注明原因。

## 3. 工作流

```
/status → /next → 写失败测试 → 最小实现 → gate --fast
        → 提交 → /verify → /review → 合并 → /sync-docs → 下一个
```

任务状态：`backlog → ready → in_progress → review → verify → done`；失败 → `blocked`。
同一失败最多修 2 次，第 3 次必须 `blocked`，写清失败命令、错误、已试方案、怀疑根因。

> 角色定义唯一事实源在 `agent/roles/`，命令流程唯一事实源在 `agent/commands/`。`.opencode/`、`.claude/`、`.zcode/`、`.cursor/` 等目录只是各工具的薄适配层（指针 + 权限配置），不要在其中沉淀流程内容。

## 4. 目录约定

```
apps/api/                 NestJS 后端，模块内 api/application/domain/infrastructure
apps/web/                 Vue 3 前端，views/components/api/stores
packages/contracts/       Zod schema、类型、错误码（API 唯一来源）
packages/ui/              设计系统与令牌
agent/tasks/              任务工单 JSON
agent/scripts/            看板与门禁脚本
agent/roles/              角色定义（唯一事实源，工具无关）
agent/commands/           命令流程（唯一事实源，工具无关）
docs/                     实现说明（事实源）
```

## 5. 验证命令

```bash
node agent/scripts/board.mjs          # 看板与依赖校验
pnpm gate --fast                      # lint + typecheck + unit
pnpm gate                             # 全量门禁
pnpm gate --task P1-003               # 按任务 verify 执行
```

没有 `package.json` 时，gate 会提示"脚手架未就绪"并以 0 退出。

## 6. 提交规范

```
feat(story): 实现需求创建与状态机
fix(bug): 修复解决版本为空时无法关闭

Spec: docs/04-功能模块实现.md#46-需求story--epic--requirement
Task: P1-003
```

- 一个任务一个分支：`task/<id>`。
- 小步提交，每个 commit 可编译。
- 合并用 squash，提交信息保留 Task ID。

## 7. 明确禁止

- 改 `prisma/migrations/**`、`packages/contracts/**` 的破坏性变更（需人工）
- 改 `.github/workflows/**`、`infra/**`、`opencode.jsonc`
- 执行 `git push`、`git reset --hard`、`git clean -fd`、`rm -rf`
- 关闭 lint/测试/类型检查来"通过"
- 把验收标准改简单
- 在任务范围外"顺手重构"

## 8. 交付时输出

1. 改了什么（文件列表 + 一句话）
2. 验收逐条证据（测试名 / 接口返回 / 截图）
3. 门禁结果
4. 未完成项与风险
5. 下一步建议

## 9. UI 任务验收规范（2026-10-30 增补，源于登录态贯通缺失）

1. 涉及用户可见界面的任务，验收必须含一条**浏览器走查**：verifier 以真实用户身份登录并操作主流程，断言界面可见状态（登录态、菜单入口、页面内容），输出截图或快照证据。仅组件测试挂载不算数。
2. 禁止新增面向用户的占位符（硬编码文案、假数据）；确需占位必须同步登记到对应 `docs/modules/<module>.md` 的"已知限制"，并生成清偿工单。
3. 横向拆分的任务（如"布局"与"状态"分离），orchestrator 必须显式指定接缝任务的归属，不允许出现两边验收都不覆盖的接缝。
