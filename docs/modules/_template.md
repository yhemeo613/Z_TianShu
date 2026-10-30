# 模块文档模板

> 复制本文件为 `docs/modules/<module>.md`，任务完成后由 planner 或 builder 回写。
> 文档与代码必须一致；发现不一致，以代码为准并立即修正文档。

```md
# <module> 模块 · 实现状态

> 最后更新：<date> · 负责人：builder 会议纪要见 agent/tasks/<id>.json

## 1. 领域定位

一句话说明该模块在四层结构（项目集/产品/项目/执行）中的位置。

## 2. 已实现能力

| 能力 | 任务 | 状态 | 备注 |
|---|---|---|---|
| 产品 CRUD | P1-001 | done | - |
| 模块树 | P1-001 | in_progress | 待拖拽 |

## 3. 接口清单

| 方法 | 路径 | 权限码 | 说明 |
|---|---|---|---|
| GET | /products | product.view | 列表 |

接口以 `packages/contracts` 与 OpenAPI 为准，此处只列"对外承诺"。

## 4. 状态机

引用 `apps/api/src/<module>/domain/*.status.ts`，用 mermaid 或表格描述。

## 5. 已知限制

- ...

## 6. 设计决策

- ADR-XXX：...

## 7. 变更记录

| 日期 | 任务 | 变更 |
|---|---|---|
| 2026-xx-xx | P1-001 | 初始版本 |
```
