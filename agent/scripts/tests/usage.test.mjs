import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readAllUsage, readUsage, summarizeUsage, updateUsage } from '../lib/usage.mjs'

function makeRoot() {
  return mkdtempSync(join(tmpdir(), 'tianshu-usage-'))
}

test('usage: 深合并保留 context 与 gate 字段', () => {
  const root = makeRoot()
  try {
    updateUsage(root, 'P0-001', { context: { tokensEstimate: 120, chars: 300 } })
    updateUsage(root, 'P0-001', { gate: { runs: 1, logTokensEstimate: 40 } })
    updateUsage(root, 'P0-001', { gate: { runs: 2 } })
    const usage = readUsage(root, 'P0-001')
    assert.equal(usage.context.tokensEstimate, 120)
    assert.equal(usage.context.chars, 300)
    assert.equal(usage.gate.runs, 2)
    assert.equal(usage.gate.logTokensEstimate, 40)
    assert.equal(usage.taskId, 'P0-001')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('usage: 汇总 context 与 gate 日志 token 估算', () => {
  const rows = [
    { context: { tokensEstimate: 100 }, gate: { logTokensEstimate: 50 } },
    { context: { tokensEstimate: 200 }, gate: { logTokensEstimate: 25 } },
    { context: {}, gate: {} },
  ]
  assert.deepEqual(summarizeUsage(rows), {
    tasks: 3,
    contextTasks: 2,
    gateTasks: 2,
    contextTokens: 300,
    gateLogTokens: 75,
    totalTokens: 375,
  })
})

test('usage: readAllUsage 忽略 _local 目录并按 taskId 排序', () => {
  const root = makeRoot()
  try {
    updateUsage(root, 'P0-002', { context: { tokensEstimate: 2 } })
    updateUsage(root, 'P0-001', { context: { tokensEstimate: 1 } })
    updateUsage(root, '_local', { context: { tokensEstimate: 99 } })
    const rows = readAllUsage(root)
    assert.deepEqual(rows.map((row) => row.taskId), ['P0-001', 'P0-002'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})