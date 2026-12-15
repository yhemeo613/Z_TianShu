import test from 'node:test'
import assert from 'node:assert/strict'
import { checkScope } from '../lib/scope.mjs'

function task(overrides = {}) {
  return {
    id: 'P1-001',
    scope: { allow: ['src/**'], deny: ['src/secret/**'] },
    ...overrides,
  }
}

test('scope: allow 内文件通过，allow 外文件失败', () => {
  const ok = checkScope({ task: task(), files: ['src/a.ts'], diffLines: 10 })
  assert.deepEqual(ok.errors, [])
  const bad = checkScope({ task: task(), files: ['src/a.ts', 'docs/a.md'], diffLines: 10 })
  assert.equal(bad.errors.length, 1)
  assert.match(bad.errors[0], /scope\.allow/)
})

test('scope: deny 优先于 allow', () => {
  const result = checkScope({ task: task(), files: ['src/secret/key.ts'], diffLines: 1 })
  assert.match(result.errors.join('\n'), /deny/)
})

test('scope: 默认 8 文件 / 400 行预算', () => {
  const files = Array.from({ length: 9 }, (_, index) => `src/f${index}.ts`)
  const result = checkScope({ task: task(), files, diffLines: 401 })
  assert.match(result.errors.join('\n'), /9 个/)
  assert.match(result.errors.join('\n'), /401 行/)
})

test('scope: 合规 budgetOverride 可放宽预算', () => {
  const override = task({
    budgetOverride: { files: 20, lines: 900, reason: '跨层重构，已拆分仍超默认预算', approvedBy: 'human' },
  })
  const files = Array.from({ length: 9 }, (_, index) => `src/f${index}.ts`)
  const result = checkScope({ task: override, files, diffLines: 500 })
  assert.deepEqual(result.errors, [])
})

test('scope: 不完整 budgetOverride 失败', () => {
  const result = checkScope({
    task: task({ budgetOverride: { files: 20, lines: 900 } }),
    files: ['src/a.ts'],
    diffLines: 1,
  })
  assert.match(result.errors.join('\n'), /budgetOverride/)
})

test('scope: 依赖文件需要显式开关与审批', () => {
  const without = checkScope({ task: task(), files: ['pnpm-lock.yaml'], diffLines: 1 })
  assert.match(without.errors.join('\n'), /allowDependencyChanges/)

  const withFlag = task({ allowDependencyChanges: true, approvals: {} })
  const missingApproval = checkScope({ task: withFlag, files: ['pnpm-lock.yaml'], diffLines: 1 })
  assert.match(missingApproval.errors.join('\n'), /approvals\.dependencies/)

  const approved = task({
    scope: { allow: ['pnpm-lock.yaml'], deny: [] },
    allowDependencyChanges: true,
    approvals: { dependencies: 'human approved' },
  })
  const pass = checkScope({ task: approved, files: ['pnpm-lock.yaml'], diffLines: 1 })
  assert.deepEqual(pass.errors, [])
})

test('scope: 高风险路径需要 security 审批', () => {
  const result = checkScope({ task: task({ scope: { allow: ['.github/**'], deny: [] } }), files: ['.github/workflows/ci.yml'], diffLines: 1 })
  assert.match(result.errors.join('\n'), /approvals\.security/)

  const approved = task({
    scope: { allow: ['.github/**'], deny: [] },
    approvals: { security: 'human approved' },
  })
  assert.deepEqual(checkScope({ task: approved, files: ['.github/workflows/ci.yml'], diffLines: 1 }).errors, [])
})

test('scope: 任务文件与证据目录不计入预算', () => {
  const result = checkScope({
    task: task({ scope: { allow: [], deny: [] } }),
    files: ['agent/tasks/P1-001.json', 'agent/runs/P1-001/gate-latest.json'],
    diffLines: 0,
  })
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.subjectFiles, [])
})

test('scope: risk=low 不得改动高风险路径或依赖清单', () => {
  const risky = task({
    risk: 'low',
    scope: { allow: ['.github/**'], deny: [] },
    approvals: { security: 'human approved' },
  })
  const riskyResult = checkScope({ task: risky, files: ['.github/workflows/ci.yml'], diffLines: 1 })
  assert.match(riskyResult.errors.join('\n'), /risk=low.*高风险路径/)

  const dependency = task({
    risk: 'low',
    scope: { allow: ['pnpm-lock.yaml'], deny: [] },
    allowDependencyChanges: true,
    approvals: { dependencies: 'human approved' },
  })
  const dependencyResult = checkScope({ task: dependency, files: ['pnpm-lock.yaml'], diffLines: 1 })
  assert.match(dependencyResult.errors.join('\n'), /risk=low.*依赖清单/)
})

test('scope: risk=low 超过 2 个文件给 warning', () => {
  const result = checkScope({
    task: task({ risk: 'low', scope: { allow: ['src/**'], deny: [] } }),
    files: ['src/a.ts', 'src/b.ts', 'src/c.ts'],
    diffLines: 3,
  })
  assert.match(result.warnings.join('\n'), /risk=low.*2/)
})