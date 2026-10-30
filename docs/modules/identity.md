# identity 模块 · 实现状态

> 最后更新：2026-10-30 · 会议纪要见 agent/tasks/P0-002.json

## 1. 领域定位

组织与权限域（docs/04 §4.16）：认证（登录/刷新/登出）、会话管理、功能权限守卫、前端菜单来源。本期为**骨架**：仓储为内存实现（工单禁迁移），后续任务替换 Prisma。

## 2. 已实现能力

| 能力 | 任务 | 状态 | 备注 |
|---|---|---|---|
| POST /auth/login | P0-002 | done | argon2 验证；失败 5 次锁 10 分钟；返回双 token |
| POST /auth/refresh | P0-002 | done | 轮换；旧 token 重放→撤销整个会话族（防盗用） |
| POST /auth/logout | P0-002 | done | 撤销当前会话并审计 |
| GET /auth/menus | P0-002 | done | JwtAuthGuard 保护；按分组合并菜单树 |
| action 审计 | P0-002 | done | auth.login_succeeded / login_failed / logged_out |
| JwtAuthGuard + @RequirePermission/@Public/@CurrentUser | P0-002 | done | 骨架：非 admin 命中权限装饰器一律 403，待接 group_privilege |
| Web 登录页 + 会话 store + 路由守卫 | P0-002 | done | 未登录跳登录页带 redirect，登录后回原地址 |

## 3. 接口清单

| 方法 | 路径 | 权限码 | 说明 |
|---|---|---|---|
| POST | /api/v1/auth/login | 公开 | `{account, password}` → `{accessToken, refreshToken, expiresIn}` |
| POST | /api/v1/auth/refresh | 公开（凭 refreshToken） | 轮换；请求体 `{refreshToken}` |
| POST | /api/v1/auth/logout | 公开（凭 refreshToken） | 请求体 `{refreshToken?}` → `{ok}` |
| GET | /api/v1/auth/menus | 已登录 | → `{list: MenuNode[]}` |

契约以 `packages/contracts/src/auth` 为准。种子账号（内存）：admin/admin123、dev/dev123456，生产替换前必须接入真实用户存储。

## 4. 状态机

会话：`active → revoked`（登出或轮换）→ 重放检测触发 `family-revoked`（同 sid 全撤销）。
用户锁定：`正常 → failedAttempts 1..4 → 失败第 5 次 → lockedUntil=now+10min → 到期自动解锁`。

## 5. 已知限制

- **内存仓储**：重启即失；`DATABASE_URL`/`REDIS_URL` 尚未接入（接 Prisma 时 env 必须改必填）。
- token 存 localStorage（XSS 面）；后续转 httpOnly cookie；web 侧尚无 access 过期→自动 refresh 联动。
- 登录无 dummy-hash 时序抹平（账号可枚举）；锁定计数在 Prisma 化时必须改原子 UPDATE（port 注释已标注）。
- @RequirePermission 非 admin 一律 403：PermissionService/group_privilege 待后续任务。
- JWT_ACCESS_SECRET 在 NODE_ENV=production 时强制显式注入（zod 校验），开发默认值仅供本地/CI。
- vite dev 未代理 /api/v1（Login 实际联调需在 vite.config 加 proxy 或启用 API CORS），后续接线任务处理。

## 6. 设计决策

- refresh token 用 opaque 随机串 + sha256 存储（对应 user_token.refresh_hash），不用 JWT；access 用 JWT（15m，含 sid 联动撤销）。
- 依赖经人工批准（2026-10-30）：@nestjs/jwt、@node-rs/argon2（NAPI 预编译，规避 pnpm 10 postinstall 限制）。
- vitest(esbuild) 不产出 design:paramtypes，构造注入一律显式 @Inject；接口类型参数必须 @Inject token。

## 7. 变更记录

| 日期 | 任务 | 变更 |
|---|---|---|
| 2026-10-30 | P0-002 | 初始版本：登录/刷新/登出/菜单/审计/守卫骨架（内存仓储） |
