# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本遵循语义化版本。

## [Unreleased]

### Added（P1-001 · 2026-10-30）

- 产品域骨架：产品 CRUD + 关闭、模块树（四类 type 隔离、path 物化、移动环检测）、成员授权与可见性（未授权 403）。
- 创建/更新/关闭 action 审计；关闭产品后新增需求返回 `PRODUCT_CLOSED` 业务错误（域策略）。
- Web：产品列表（表格/卡片切换、搜索、新建）与详情页模块树管理。
- 契约：product schema（create/update/query/module/member）与 `PRODUCT_*` BIZ 错误码。

### Fixed（P0-003 · 2026-10-30）

- gate.mjs：任务 verify 命令退出码为 0 但输出含静默失败模式（如 pnpm `No projects matched`）时判 FAIL；verify 输出在门禁日志完整可见。

### Added（P0-002 · 2026-10-30）

- 认证骨架：`POST /auth/login|refresh|logout`、`GET /auth/menus`；JWT access（15 分钟）+ refresh 轮换（重放撤销整个会话族）。
- 登录失败 5 次锁定 10 分钟；argon2 密码哈希；refresh 仅存 sha256 摘要；登录成败写 action 审计。
- `JwtAuthGuard` 与 `@RequirePermission` / `@Public` / `@CurrentUser` 装饰器（权限骨架，非 admin fail-closed）。
- Web：登录页、会话 store（localStorage 持久化）、全局路由守卫（未登录跳登录页并回跳原地址）。
- 契约：`loginSchema`、`authTokensSchema`、`MenuNode`、AUTH 错误码段（1000–1099）。

### Added（P0-001 · 2026-10-30）

- Monorepo 脚手架：pnpm workspace + Turborepo，`@tianshu/api`、`@tianshu/web`、`@tianshu/contracts`、`@tianshu/ui` 四包。
- API：NestJS 11 + Fastify，`GET /api/v1/health` 健康检查（status/version/timestamp），Zod 环境变量校验。
- Web：Vue 3.5 + Vite 6 + Element Plus，`DefaultLayout`（顶栏 + 侧栏 + 内容区）、地盘占位页、404 页。
- 工程：根级 `lint` / `typecheck` / `test:unit` / `build` 门禁脚本对接 `agent/scripts/gate.mjs`（G0–G4）。
- 基础设施：`infra/docker/docker-compose.yml`（PostgreSQL 16 + Redis 7，含 healthcheck）、`.env.example`。
