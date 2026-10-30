# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本遵循语义化版本。

## [Unreleased]

### Added（P0-001 · 2026-10-30）

- Monorepo 脚手架：pnpm workspace + Turborepo，`@tianshu/api`、`@tianshu/web`、`@tianshu/contracts`、`@tianshu/ui` 四包。
- API：NestJS 11 + Fastify，`GET /api/v1/health` 健康检查（status/version/timestamp），Zod 环境变量校验。
- Web：Vue 3.5 + Vite 6 + Element Plus，`DefaultLayout`（顶栏 + 侧栏 + 内容区）、地盘占位页、404 页。
- 工程：根级 `lint` / `typecheck` / `test:unit` / `build` 门禁脚本对接 `agent/scripts/gate.mjs`（G0–G4）。
- 基础设施：`infra/docker/docker-compose.yml`（PostgreSQL 16 + Redis 7，含 healthcheck）、`.env.example`。
