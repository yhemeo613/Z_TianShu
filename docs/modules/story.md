# story 模块 · 实现状态

> 最后更新：2026-10-30 · 会议纪要见 agent/tasks/P1-002.json

## 1. 领域定位

需求域（docs/04 §4.6）：需求/业务需求/用户需求（kind 区分）的 CRUD、评审、变更、状态机与版本快照。归属产品域，下游为任务/Bug/发布。

## 2. 已实现能力

| 能力 | 任务 | 状态 | 备注 |
|---|---|---|---|
| POST /products/{id}/stories | P1-002 | done | 编号 `{productCode}-S-{seq}`；关闭产品 409 PRODUCT_CLOSED |
| GET /products/{id}/stories | P1-002 | done | status/pri/assignedTo/moduleId 筛选；parentId 树形 |
| PATCH /stories/{id} | P1-002 | done | closed/reviewing 不可编辑 |
| submit-review → review(approve/reject) | P1-002 | done | 通过→active，拒绝→draft |
| change（变更） | P1-002 | done | reason 必填；story_version 快照 +1 |
| close / activate | P1-002 | done | 关闭原因枚举；激活恢复可编辑 |
| DELETE /stories/{id} | P1-002 | done | taskCount>0 时 409 STORY_HAS_TASKS（只能关闭） |
| versions + diff | P1-002 | done | 字段级对比 |
| action 审计 | P1-002 | done | created/updated/submitted/reviewed/changed/closed/activated/deleted |
| Web 需求列表 + 详情（版本对比/时间线） | P1-002 | done | views/product/story/** |

## 3. 接口清单

| 方法 | 路径 | 权限码 | 说明 |
|---|---|---|---|
| GET | /api/v1/products/{id}/stories | 已登录（产品成员） | 筛选列表 |
| POST | /api/v1/products/{id}/stories | story.create | 创建（draft，v1 快照） |
| GET | /api/v1/stories/{id} | 已登录（产品成员） | 详情 |
| PATCH | /api/v1/stories/{id} | story.edit | 编辑（closed 400 STORY_CLOSED_READONLY） |
| DELETE | /api/v1/stories/{id} | story.edit | 删除（有任务 409） |
| POST | /api/v1/stories/{id}/submit-review | story.edit | draft/changed → reviewing |
| POST | /api/v1/stories/{id}/review | story.review | approve→active / reject→draft |
| POST | /api/v1/stories/{id}/change | story.edit | active→changed，version+1 |
| POST | /api/v1/stories/{id}/close | story.close | active/changed → closed |
| POST | /api/v1/stories/{id}/activate | story.edit | closed → active |
| GET | /api/v1/stories/{id}/versions | 已登录 | 版本列表（时间线） |
| GET | /api/v1/stories/{id}/versions/{v}/diff?vs={w} | 已登录 | 字段级 diff |

契约以 `packages/contracts/src/story` 为准（BIZ 错误码 `STORY_*`）。

## 4. 状态机

`draft → reviewing → active → changed → closed`；`reviewing → draft`（拒绝）；`changed → reviewing`（重新评审）；`closed → active`（激活）。与 docs/03 §4.1 mermaid 一致，非法流转 400 STORY_STATUS_INVALID 且不落库。

## 5. 已知限制

- 内存仓储：重启即失；Prisma 化需迁移 story/story_version/sequence 表（人工批准）。
- **评审记录未持久化**：单次 review 即流转，多人评审（全部通过才 active）待 story_review 表。
- change 为两步写无事务边界；乐观锁未实施（Prisma 化补）。
- 空 patch `{}` 的 change 也会 +1 版本；active 状态 PATCH 直改字段不生成快照（设计留白，待 docs/04 补充定义）。
- 编号序列为内存 Map；Prisma 化改 sequence 表原子自增（docs/03 §6）。
- taskCount 由 task 模块维护（尚未实现）；HAS_TASKS 的 HTTP 409 断言待 task 接入后补。

## 6. 设计决策

- 状态机为纯函数表驱动（domain/story.status.ts）：事件 → 目标状态，先校验后写，非法流转不落库。
- 跨模块（工单 notes 记录）：注入 product 导出的 PRODUCT_REPO/PRODUCT_MEMBER_REPO/PRODUCT_MODULE_REPO token 与纯策略 assertStoryCreatable/assertCanView；产品模块未导出 application service，Prisma 化任务统一收敛。
- 版本快照存结构化 snapshot JSON（非全量 HTML），diff 做字段级（docs/04 §4.6 实现要点：正文 diff 二期）。

## 7. 变更记录

| 日期 | 任务 | 变更 |
|---|---|---|
| 2026-10-30 | P1-002 | 初始版本：需求 CRUD/评审/变更/状态机/版本快照 + Web 详情版本对比与时间线 |
