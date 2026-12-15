import test from 'node:test'
import assert from 'node:assert/strict'
import { computeMetrics } from '../metrics.mjs'

function task(overrides = {}) {
  return {
    id: 'P1-001',
    status: 'done',
    claimedAt: '2026-12-14T00:00:00Z',
    completedAt: '2026-12-14T02:00:00Z',
    history: [
      { status: 'backlog', at: '2026-12-13T23:00:00Z' },
      { status: 'ready', at: '2026-12-13T23:30:00Z' },
      { status: 'in_progress', at: '2026-12-14T00:00:00Z' },
      { status: 'verify', at: '2026-12-14T01:00:00Z' },
      { status: 'review', at: '2026-12-14T01:30:00Z' },
      { status: 'done', at: '2026-12-14T02:00:00Z' },
    ],
    ...overrides,
  }
}

test('metrics: 周期/一次通过/返工/阻塞率', () => {
  const metrics = computeMetrics(new Map([
    ['P1-001', task()],
    ['P1-002', task({
      id: 'P1-002',
      completedAt: '2026-12-14T02:30:00Z',
      history: [
        { status: 'backlog', at: '2026-12-13T23:00:00Z' },
        { status: 'ready', at: '2026-12-13T23:30:00Z' },
        { status: 'in_progress', at: '2026-12-14T00:00:00Z' },
        { status: 'verify', at: '2026-12-14T00:30:00Z' },
        { status: 'in_progress', at: '2026-12-14T01:00:00Z' },
        { status: 'verify', at: '2026-12-14T01:30:00Z' },
        { status: 'review', at: '2026-12-14T01:40:00Z' },
        { status: 'done', at: '2026-12-14T02:30:00Z' },
      ],
    })],
    ['P1-003', task({ id: 'P1-003', status: 'blocked', completedAt: undefined })],
  ]))

  assert.equal(metrics.total, 3)
  assert.equal(metrics.done, 2)
  assert.equal(metrics.blocked, 1)
  assert.equal(metrics.avgCycleHours, 2.25)
  assert.equal(metrics.firstPassRate, 0.5)
  assert.equal(metrics.reworkRate, 0.5)
  assert.equal(metrics.blockedRate, 1 / 3)
})

test('metrics: 无完成任务时比率返回 null', () => {
  const metrics = computeMetrics(new Map([['P1-001', task({ status: 'blocked', completedAt: undefined })]]))
  assert.equal(metrics.avgCycleHours, null)
  assert.equal(metrics.firstPassRate, null)
  assert.equal(metrics.reworkRate, null)
})

test('metrics: 汇总 usage token 估算', () => {
  const metrics = computeMetrics(
    new Map([['P1-001', task()]]),
    [{ context: { tokensEstimate: 100 }, gate: { logTokensEstimate: 20 } }],
  )
  assert.equal(metrics.tokens.contextTokens, 100)
  assert.equal(metrics.tokens.gateLogTokens, 20)
  assert.equal(metrics.tokens.totalTokens, 120)
})