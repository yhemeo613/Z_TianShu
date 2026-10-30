# platform 模块 · 实现状态

> 最后更新：2026-10-30 · 会议纪要见 agent/tasks/P0-001.json

## 1. 领域定位

平台基座（非业务域）：Monorepo 工程结构、构建/门禁体系、本地开发环境（Docker PG/Redis）、健康检查端点。为所有业务模块提供运行与交付骨架。

## 2. 已实现能力

| 能力 | 任务 | 状态 | 备注 |
|---|---|---|---|
| pnpm workspace + Turborepo 四包 | P0-001 | done | @tianshu/api、@tianshu/web、@tianshu/contracts、@tianshu/ui |
| 根门禁脚本（lint/typecheck/test:unit/build） | P0-001 | done | 对接 agent/scripts/gate.mjs G0–G4 |
| API 健康检查 GET /api/v1/health | P0-001 | done | Fastify 适配器，Zod 校验环境变量 |
| Web DefaultLayout（顶栏+侧栏+内容区） | P0-001 | done | Element Plus + 设计令牌 --zt-* |
| docker compose（PG16 + Redis7） | P0-001 | done | infra/docker/docker-compose.yml，含 healthcheck |
| 登录/刷新/登出与权限守卫骨架 | P0-002 | ready | 下一任务 |

## 3. 接口清单

| 方法 | 路径 | 权限码 | 说明 |
|---|---|---|---|
| GET | /api/v1/health | 公开 | 返回 `{status, version, timestamp}` |

接口以 `packages/contracts` 与 OpenAPI 为准，此处只列"对外承诺"。

## 4. 状态机

不适用（基座模块）。

## 5. 已知限制

- Element Plus 全量引入，首包 JS ≈ 1MB（gzip 348KB），后续任务改按需引入。
- `DATABASE_URL`/`REDIS_URL` 在 env.schema.ts 带默认值；接 Prisma（P0-002 起）必须改为必填（docs/06 §8.1 缺失即启动失败）。
- `configuration.ts` 为 import 期 IIFE 求值，测试无法替换环境；接 `@nestjs/config` 时改惰性工厂。
- `app.setup.ts` 待归位至 `bootstrap/fastify.ts`（docs/06 §2 目录约定）。
- API 测试位于 `test/` 根，未按 `test/e2e/` 子目录组织。
- 设计令牌 `--zt-*` 在 web/styles、ui/styles、ui/tokens.ts 三处重复，待单一事实源。
- ~~gate.mjs 对 `pnpm --filter <无匹配包>` 的 verify 命令按退出码 0 判通过~~ 已修复（P0-003）：静默失败模式判 FAIL。
- P0-001 verify 命令的 vitest 未按 "health" 过滤而执行全量测试（多执行、方向安全），后续任务修正过滤参数。
- gate 静默失败检测暂无自动化回归（建议后续加 `--selftest` 自检模式）。

## 6. 设计决策

- API 测试用 Fastify 原生 `inject()`（light-my-request）而非 supertest 真实 socket：本机环境 supertest 路径触发 Fastify hooks 异常导致请求挂起；inject 进程内完成、更快更稳。
- Prisma 依赖推迟到 P0-002 引入：脚手架阶段无数据访问需求，避免 `prisma generate` 的 postinstall 复杂度。
- ESLint 采用根级 flat config（typescript-eslint + eslint-plugin-vue），`packages/config` 共享配置包推迟到多包配置重复时再抽。

## 7. 变更记录

| 日期 | 任务 | 变更 |
|---|---|---|
| 2026-10-30 | P0-001 | 初始版本：Monorepo 四包、健康检查、DefaultLayout、门禁接入、compose |
| 2026-10-30 | P0-003 | gate.mjs 任务 verify 静默失败防护（No projects matched → FAIL） |
