# product 模块 · 实现状态

> 最后更新：2026-10-30 · 会议纪要见 agent/tasks/P1-001.json

## 1. 领域定位

产品域（docs/04 §4.3）：产品 CRUD、模块树、成员授权。四层结构中的"产品"层，需求/计划/发布均归属产品。本期为**骨架**：内存仓储（工单禁迁移），Prisma 化另立任务。

## 2. 已实现能力

| 能力 | 任务 | 状态 | 备注 |
|---|---|---|---|
| POST/GET/PATCH /products | P1-001 | done | code 全局唯一 409；创建后 code 不可改 |
| POST /products/{id}/close | P1-001 | done | 关闭为终态；写审计 |
| 模块树（list/add/rename/move/remove） | P1-001 | done | type 四类隔离；path 物化；环检测 409；有子节点删除 409 |
| 成员授权（add/list） | P1-001 | done | admin 全量可见；普通用户仅成员产品；未授权 GET 403 |
| action 审计（创建/更新/关闭） | P1-001 | done | 复用 identity 导出的审计存储 |
| Web 产品列表（表格/卡片切换、搜索、新建） | P1-001 | done | views/product/ProductList.vue |
| Web 详情页模块树管理 | P1-001 | done | views/product/ProductDetail.vue |
| 关闭只读域策略 assertStoryCreatable | P1-001 | done | P1-002 需求模块跨模块调用 |

## 3. 接口清单

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /api/v1/products | product.create | 创建（创建者自动成为 owner） |
| GET | /api/v1/products | 已登录 | 分页 + status 筛选 + keyword 搜索（按成员过滤） |
| GET | /api/v1/products/{id} | 已登录/成员 | 非成员 403 PRODUCT_NOT_MEMBER |
| PATCH | /api/v1/products/{id} | product.edit | name/qaId/desc；code 不可改 |
| POST | /api/v1/products/{id}/close | product.close | 关闭 |
| GET/POST | /api/v1/products/{id}/modules | 已登录 / product.edit | `?type=story` 四类隔离 |
| PATCH/DELETE | /api/v1/modules/{id} | product.edit | 重命名 / 删除（有子 409） |
| POST | /api/v1/modules/{id}/move | product.edit | 环检测 + 子树 path 重算 |
| GET/POST | /api/v1/products/{id}/members | 已登录 / product.edit | 成员列表 / 授权（重复 409） |

契约以 `packages/contracts/src/product` 为准（BIZ 错误码 `PRODUCT_*`）。

## 4. 状态机

产品：`normal → closed`（终态，本期无激活回转）；closed 后 `assertStoryCreatable` 抛 `PRODUCT_CLOSED`（409）。
管理权：admin 组全量；非 admin 须为产品 `owner`（骨架期权限装饰器 fail-closed，非 admin 写操作在守卫层即 `PERM_DENIED`）。

## 5. 已知限制

- 内存仓储：重启即失；Prisma 化任务需补 productline/product/module/member 表迁移（人工批准）。
- `addMember` 不校验目标用户存在；`productlineId` 无引用校验（Prisma 化必须补外键）。
- Web 移动模块靠手输父 ID；列表固定 pageSize 50 无分页控件；错误码未透出（仅状态码文案）。
- 权限装饰器 fail-closed：非 admin 写操作守卫层即拒，域内 PRODUCT_FORBIDDEN_MANAGE 待 PermissionService。
- 审计 `ip` 未采集（identity 侧可取请求 IP，产品控制器暂未传）。
- e2e 依赖文件内顺序与自增 id，重排/并行执行会脆断。

## 6. 设计决策

- 关闭只读以域策略函数承载而非散落 if：`assertStoryCreatable(product)`，story 模块（P1-002）跨模块调用产品导出能力。
- 模块树 path 物化（`/{id}/{childId}`）：move 时前缀匹配重算子树；环检测 = 新父 path 以自身 path+"/" 开头。
- 跨模块审计：注入 identity 导出的 `AUTH_AUDIT_STORE` token（对方导出服务，未查对方表）；docs/06 §2.1 的"走 application service"字面要求以此例外执行，Prisma 化时收敛为 AuditService。

## 7. 变更记录

| 日期 | 任务 | 变更 |
|---|---|---|
| 2026-10-30 | P1-001 | 初始版本：产品 CRUD/模块树/成员授权/关闭只读策略 + Web 列表详情 |
