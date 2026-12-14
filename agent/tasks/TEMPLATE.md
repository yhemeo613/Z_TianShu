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
  "dependsOn": [],
  "specRefs": ["docs/项目规格.md#章节锚点"],
  "scope": {
    "allow": ["src/目标文件"],
    "deny": ["src/禁止改动目录/*"]
  },
  "acceptance": [
    "验收 1：可观察的结果（测试名 / 接口返回 / 界面状态）",
    "验收 2：边界或降级行为",
    "验收 3：文档或迁移回写"
  ],
  "verify": ["npm run test:unit"],
  "estimate": "0.5d"
}
```

## 填写检查

- [ ] `specRefs` 指向的文件真实存在，锚点能在文档中定位
- [ ] `scope.allow` 覆盖且只覆盖本任务要改的文件；`scope.deny` 写清不可越界区域
- [ ] 验收 3–8 条，每条都能用命令、测试名或界面状态证伪
- [ ] `verify` 是可直接执行的命令，不包含 `gate --task` 自身（避免递归）
- [ ] 粒度落在 0.5–2 人日、≤ 8 个文件、≤ 400 行 diff、只涉及 1 个模块
- [ ] 新增依赖、schema/迁移、鉴权与权限改动已在 `notes` 标注需人工批准