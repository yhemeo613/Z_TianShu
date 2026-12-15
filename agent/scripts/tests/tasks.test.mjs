import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateAll } from '../lib/tasks.mjs'

function makeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'tianshu-tasks-'))
  mkdirSync(join(root, 'docs', 'modules'), { recursive: true })
  writeFileSync(join(root, 'docs', 'spec.md'), '# 规格\n\n## 1. 目标\n', 'utf8')
  writeFileSync(join(root, 'docs', 'modules', 'framework.md'), '# framework\n', 'utf8')
  return root
}

function baseTask(overrides = {}) {
  return {
    id: 'P1-001',
    title: '示例任务',
    phase: 'P1',
    module: 'framework',
    status: 'ready',
    priority: 1,
    dependsOn: [],
    specRefs: ['docs/spec.md#1-目标'],
    scope: { allow: ['src/**'], deny: [] },
    acceptance: ['a', 'b', 'c'],
    verify: ['node --test'],
    estimate: '1d',
    owner: 'agent',
    claimedAt: '2026-12-14T07:00:00Z',
    history: [
      { status: 'backlog', at: '2026-12-14T06:59:00Z' },
      { status: 'ready', at: '2026-12-14T07:00:00Z' },
    ],
    file: 'P1-001.json',
    ...overrides,
  }
}

function check(tasks, options = {}) {
  const root = makeRoot()
  try {
    return validateAll(new Map(tasks.map((task) => [task.id, task])), { root, ...options })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('tasks: 合法任务通过', () => {
  const report = check([baseTask()])
  assert.deepEqual(report.errors, [])
})

test('tasks: 非 backlog 缺 history 在 strict 下失败', () => {
  const report = check([baseTask({ history: undefined })], { strict: true })
  assert.match(report.errors.join('\n'), /history/)
})

test('tasks: WIP 超过 1 失败', () => {
  const first = baseTask({
    id: 'P1-001',
    status: 'in_progress',
    file: 'P1-001.json',
    history: [
      { status: 'backlog', at: '2026-12-14T06:58:00Z' },
      { status: 'ready', at: '2026-12-14T06:59:00Z' },
      { status: 'in_progress', at: '2026-12-14T07:00:00Z' },
    ],
  })
  const second = { ...first, id: 'P1-002', file: 'P1-002.json' }
  const report = check([first, second])
  assert.match(report.errors.join('\n'), /WIP 超限/)
})

test('tasks: 非法状态流转失败', () => {
  const task = baseTask({
    status: 'verify',
    history: [
      { status: 'backlog', at: '2026-12-14T06:58:00Z' },
      { status: 'ready', at: '2026-12-14T06:59:00Z' },
      { status: 'verify', at: '2026-12-14T07:00:00Z' },
    ],
  })
  const report = check([task])
  assert.match(report.errors.join('\n'), /非法状态流转 ready → verify/)
})

test('tasks: ready 依赖未完成失败', () => {
  const task = baseTask({ dependsOn: ['P9-999'] })
  const report = check([task])
  assert.match(report.errors.join('\n'), /依赖的任务不存在/)
})

test('tasks: blocked 必须有失败报告', () => {
  const task = baseTask({
    status: 'blocked',
    notes: '失败',
    attempts: 2,
    history: [
      { status: 'backlog', at: '2026-12-14T06:58:00Z' },
      { status: 'ready', at: '2026-12-14T06:59:00Z' },
      { status: 'blocked', at: '2026-12-14T07:00:00Z' },
    ],
  })
  const report = check([task])
  assert.match(report.errors.join('\n'), /blocked 必须在 notes/)
})

test('tasks: spec 锚点缺失在 strict 下失败', () => {
  const task = baseTask({ specRefs: ['docs/spec.md#不存在'] })
  const normal = check([task])
  assert.deepEqual(normal.errors, [])
  assert.match(normal.warnings.join('\n'), /锚点未找到/)

  const strict = check([task], { strict: true })
  assert.match(strict.errors.join('\n'), /\[strict\].*锚点未找到/)
})

test('tasks: 文件名与 id 不一致失败', () => {
  const report = check([baseTask({ file: 'wrong.json' })])
  assert.match(report.errors.join('\n'), /文件名应与 id 一致/)
})

test('tasks: risk 只允许 low/normal/high', () => {
  const ok = check([baseTask({ risk: 'low' })])
  assert.deepEqual(ok.errors, [])
  const bad = check([baseTask({ risk: 'urgent' })])
  assert.match(bad.errors.join('\n'), /risk 必须是 low \/ normal \/ high/)
})

test('tasks: acceptanceChecks 可选，但与 acceptance 等长', () => {
  const ok = check([baseTask({ acceptanceChecks: ['a', 'b', 'c'] })])
  assert.deepEqual(ok.errors, [])
  const bad = check([baseTask({ acceptanceChecks: ['a'] })])
  assert.match(bad.errors.join('\n'), /acceptanceChecks 必须是数组且与 acceptance 等长/)
})