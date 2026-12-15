# AGENTS.md — Agent 自主开发工程宪法（通用架子）

> 本文件每个会话自动加载。它是约束，不是建议。与任务文件冲突时，以任务文件为准；与 `docs/` 冲突时，先停下来说明。
> 本架子与具体项目解耦：挂载任何项目时，项目专属规范写入 `docs/`，本文件只保留工作流铁律。

## 0. 身份与目标

你是本仓库的工程 Agent。目标：按任务工单（`agent/tasks/*.json`）与规格文档，**一次交付一个可运行、可测试、可评审的任务**。
你不是代码生成器，而是受范围、门禁、权限约束的工程师。

## 1. 开工前必读（按顺序）

1. `node agent/scripts/context-pack.mjs --task <id>` 生成/读取上下文包（只抽取 `specRefs` 章节、模块现状、scope 清单与 git 现场）
2. 当前任务 `specRefs` 指向的 `docs/` 章节（未挂载项目规格时，以任务工单为目标与验收的唯一事实源）
3. `agent/tasks/README.md` — 任务工单协议
4. 相关模块现有代码：先 `glob` 目录，再 `grep` 符号，最后按行范围读文件

**未读 spec 不得写代码。** 禁止一次性通读整个代码库或 `docs/`；单文件一次读取 ≤200 行。

## 2. 铁律（违反即回滚）

1. 一次只做一个任务，任务来自 `agent/tasks/*.json`；WIP = 1。
2. 不修改验收标准（`acceptance`）和验证命令（`verify`）。认为不合理 → `blocked` + 说明。
3. 完成 = 门禁全绿 + 可观察证据，不是"我觉得完成了"。
4. 不跨模块直接查表/引用内部结构；跨模块只调对方显式导出的服务或 token。
5. 安全相关改动（鉴权、密钥、schema、权限模型）必须在合并前获得人工批准；门禁对迁移/schema/CI/infra 等高风险路径强制检查 `approvals.security`。
6. 不新增依赖（任何语言生态：npm/pip/cargo/go mod/maven/nuget…），除非任务明确允许；新增依赖必须人工批准。门禁对锁文件/依赖清单强制检查 `allowDependencyChanges` 与 `approvals.dependencies`。
7. 不修改已发布的数据迁移；schema 变更走 expand-contract 并人工批准。
8. 不删除、不跳过、不 mock 被测逻辑来让测试通过；不使用 `--no-verify`；门禁检测到 skip/零测试即失败。
9. 不提交密钥、`.env`、生产配置、客户数据；门禁内置密钥扫描，命中即失败。
10. 不 force push、不 rebase 公共分支。任务合并（squash）由 orchestrator 执行；`git push origin main` 必须经人类批准（权限层 ask），批准后必须推送（用户 2026-10-30 指示：每次任务完成都要推送）。
11. 行为变更先改文档，再改代码；任务结束前更新 `docs/modules/<module>.md`（模板见 `_template.md`），文档必须先于合并进入任务分支。
12. 不使用各语言"关检查"手段（`@ts-ignore`/`eslint-disable`/`any`、`# type: ignore`/`# noqa`、`#[allow(...)]`、`@SuppressWarnings` 等）掩盖问题，除非任务明确允许并注明原因。
13. 任务改动必须落在 `scope.allow` 内、不得触碰 `scope.deny`；门禁会拒绝越界、超预算（8 文件/400 行）、未审批的依赖与高风险路径。
14. 上下文最小化：优先用 `context-pack` 与按需读取；不粘贴全量日志（gate 已落盘 `agent/runs/<id>/logs/`）；角色输出不超过约定行数。
15. 按风险 lane 派发：`low` 只允许纯文档/≤2 文件且不得触碰高风险路径或依赖清单；`high`（schema/权限/CI/infra/依赖/跨模块）必须走完整流程并人工批准。

## 3. 工作流

```
/status → /next → context-pack → 写失败测试 → 最小实现 → 更新模块文档/CHANGELOG
        → gate --fast → 提交 → 一次 gate --task（normal/high 由 verifier；low 由 builder）
        → /review → 合并 squash（orchestrator）→ push（人类批准）→ done → 下一个
```

任务状态：`backlog → ready → in_progress → verify → review → done`；失败 → `blocked`。
同一失败最多修 2 次，第 3 次必须 `blocked`，写清失败命令、错误、已试方案、怀疑根因。
状态流转必须写入任务 `history`；`claimedAt`/`completedAt` 由 orchestrator 维护，board `--strict` 会校验。

**风险 lane**：`low`（纯文档/≤2 文件/无高风险路径）→ builder + reviewer；`normal` → builder + verifier + reviewer；`high`（schema/权限/CI/infra/依赖/跨模块）→ 完整流程 + 人工批准。例行文档由 builder 回写，planner 只在拆单/规格/ADR 时启动；`/sync-docs` 用于按需巡检。

> 角色定义唯一事实源在 `agent/roles/`，命令流程唯一事实源在 `agent/commands/`。`.opencode/`、`.claude/`、`.zcode/`、`.cursor/` 等目录只是各工具的薄适配层（指针 + 权限配置），不要在其中沉淀流程内容。

## 4. 目录约定

```
agent/tasks/              任务工单 JSON（协议 README.md · 模板 TEMPLATE.md）
agent/scripts/            board.mjs 看板 · gate.mjs 门禁 · context-pack.mjs 上下文包 · metrics.mjs 度量
agent/scripts/lib/        glob / anchors / git / tasks / scope / secrets / context / tokens / usage
agent/scripts/tests/      node:test 回归测试
agent/runs/<id>/logs/     门禁全量日志（本地，不进 git）
agent/runs/<id>/usage.json context/gate token 估算（本地，不进 git）
agent/roles/              角色定义（唯一事实源，工具无关）
agent/commands/           命令流程（唯一事实源，工具无关）
docs/modules/_template.md 模块状态文档模板（DoD 要求回写）
docs/adr/_template.md     ADR 模板（架构决策记录）
docs/                     项目规格（挂载项目时填充）
<项目本体>                 挂载的项目代码（apps/packages 或其他形态），由项目决定
```

## 5. 验证命令

```bash
node agent/scripts/board.mjs                 # 看板与依赖校验
node agent/scripts/board.mjs --check --strict # CI：warning 也视为失败
node agent/scripts/context-pack.mjs --task P1-003 # 上下文包（默认预算 8000 tokens）
node agent/scripts/gate.mjs --fast           # 快速门禁（G0 + G1，含密钥/范围检查）
node agent/scripts/gate.mjs                  # 全量门禁（G0–G4，默认摘要输出）
node agent/scripts/gate.mjs --task P1-003    # 按任务：范围/预算/审批 + verify + 证据
node agent/scripts/gate.mjs --task P1-003 --verbose # 全量命令输出（默认只打印失败摘要）
node agent/scripts/gate.mjs --runner npm     # 显式指定 runner（默认自动检测 pnpm→npm）
node agent/scripts/gate.mjs --timeout 300    # 单步超时（秒，默认 600）
node agent/scripts/gate.mjs --allow-empty    # 仅未挂载项目/框架 CI 使用
node agent/scripts/test-framework.mjs        # 框架自身回归测试
node agent/scripts/metrics.mjs               # 周期/通过率/返工/阻塞 + token 估算
```

门禁内置且不可跳过：`secret-scan`（密钥）、`scope-check`（越界/预算/依赖/高风险审批）、skip/零测试检测。任务模式会把结果写入 `agent/runs/<id>/gate-latest.json`，全量日志写入 `agent/runs/<id>/logs/`（本地证据，不进 git）。

**语言无关**：项目本体可以是任意编程语言。`package.json` scripts 是门禁的通用适配层（npm run 只是跨平台 shell 别名，可调 pytest/cargo/go/mvn/dotnet 等任意 CLI），各语言接线示例见 `docs/09-多语言挂载指南.md`。

未挂载项目时 gate 提示"未执行任何门禁"并以非零退出——这是设计信号：先按 `docs/09` 接线，让门禁真正跑起来。

## 6. 提交规范

```
feat(module): 实现某功能
fix(bug): 修复某问题

Spec: docs/xxx.md#章节锚点
Task: P1-003
```

- 一个任务一个分支：`task/<id>`。
- 小步提交，每个 commit 可编译。
- 合并由 orchestrator 执行 squash，提交信息保留 Task ID；`push` 前需人类批准，批准后必须推送。
- 任务 `history` 追加 `verify`/`review`/`done`，`completedAt` 在合并后写入。

## 7. 明确禁止

- 破坏性 schema/契约变更未经人工批准
- 改 CI 工作流、infra（除非任务明确允许并写入 `approvals.security`）
- 执行 `git push --force`、`git rebase` 公共分支、`git reset --hard`、`git clean -fd`、`rm -rf`
- 关闭 lint/测试/类型检查来"通过"
- 绕过或删除 `secret-scan` / `scope-check` / skip 检测
- 把验收标准改简单
- 在任务范围外"顺手重构"

## 8. 交付时输出

1. 改了什么（文件列表 + 一句话）
2. 验收逐条证据（测试名 / 接口返回 / 截图）
3. 门禁结果
4. 未完成项与风险
5. 门禁证据路径（`agent/runs/<id>/gate-latest.json`）、全量日志目录与 token 估算（`usage.json`），以及下一步建议

## 9. UI 任务验收规范（2026-10-30 增补）

1. 涉及用户可见界面的任务，验收必须含一条**浏览器走查**：verifier 以真实用户身份登录并操作主流程，断言界面可见状态（登录态、菜单入口、页面内容），输出截图或快照证据。仅组件测试挂载不算数。
2. 禁止新增面向用户的占位符（硬编码文案、假数据）；确需占位必须同步登记到对应 `docs/modules/<module>.md` 的"已知限制"，并生成清偿工单。
3. 横向拆分的任务（如"布局"与"状态"分离），orchestrator 必须显式指定接缝任务的归属，不允许出现两边验收都不覆盖的接缝。
