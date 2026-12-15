# 工单模板

复制下方 JSON，改名为 `<id>.json`（如 `P1-001.json`）放入本目录，再按项目实际改写。
字段含义与粒度红线见 [`README.md`](./README.md)。

```json
{
  "id": "P1-001",
  "title": "动词开头的一句话目标",
  "phase": "P1",
  "module": "模块名",
  "status": "backlog",
  "priority": 1,
  "risk": "normal",
  "dependsOn": [],
  "specRefs": ["docs/项目规格.md#章节锚点"],
  "scope": {
    "allow": ["src/目标文件"],
    "deny": ["src/禁止改动目录/**"]
  },
  "acceptance": [
    "验收 1：可观察的结果（测试名 / 接口返回 / 界面状态）",
    "验收 2：边界或降级行为",
    "验收 3：文档或迁移回写"
  ],
  "acceptanceChecks": [
    "test: 对应单测名",
    "test: 边界用例名",
    "docs/modules/<module>.md 已更新"
  ],
  "verify": ["npm run test:unit"],
  "estimate": "0.5d",
  "history": [{ "status": "backlog", "at": "2026-01-01T00:00:00Z" }]
}
```

领取时追加（由 orchestrator 维护）：

```json
{
  "status": "in_progress",
  "owner": "builder-1",
  "claimedAt": "2026-01-01T00:10:00Z",
  "attempts": 0,
  "history": [
    { "status": "backlog", "at": "2026-01-01T00:00:00Z" },
    { "status": "ready", "at": "2026-01-01T00:05:00Z" },
    { "status": "in_progress", "at": "2026-01-01T00:10:00Z" }
  ]
}
```

需要放宽边界时追加（必须有人类批准）：

```json
{
  "approvals": {
    "dependencies": "人类批准：新增 X 依赖，原因……",
    "security": "人类批准：修改 CI/迁移/schema，原因……"
  },
  "allowDependencyChanges": true,
  "budgetOverride": {
    "files": 20,
    "lines": 900,
    "reason": "跨层重构，已拆分仍超默认预算",
    "approvedBy": "human"
  }
}
```

## 填写检查

- [ ] `id` 与文件名一致，`phase` 在 P0–P5，`estimate` 形如 `0.5d`
- [ ] `specRefs` 指向的文件真实存在，锚点能在文档中定位
- [ ] `scope.allow` 覆盖且只覆盖本任务要改的文件；`scope.deny` 写清不可越界区域
- [ ] 验收 3–8 条，每条都能用命令、测试名或界面状态证伪
- [ ] `acceptanceChecks`（可选）与 `acceptance` 等长，给 verifier 证据线索
- [ ] `risk` 已标注：low/normal/high；low 不碰高风险路径与依赖清单
- [ ] `verify` 是可直接执行的命令，不包含 `gate --task` 自身（避免递归）
- [ ] 粒度落在 0.5–2 人日、≤ 8 个文件、≤ 400 行 diff、只涉及 1 个模块
- [ ] 新增依赖写 `allowDependencyChanges` + `approvals.dependencies`
- [ ] schema/迁移/CI/infra 改动写 `approvals.security`
- [ ] 超预算写 `budgetOverride`（含 reason 与 approvedBy）
- [ ] 非 backlog 任务有 `owner`、`claimedAt` 与完整 `history`
- [ ] 仅框架内部任务写 `framework: true`；普通项目任务必须有 `test:unit` 或 `test` 脚本