/** 任务用量证据：context-pack 与 gate 写入 agent/runs/<id>/usage.json，metrics 聚合。 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export function usagePath(root, taskId) {
  return resolve(root, 'agent', 'runs', taskId, 'usage.json')
}

export function readUsage(root, taskId) {
  const file = usagePath(root, taskId)
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function merge(base, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return patch
  const next = base && typeof base === 'object' && !Array.isArray(base) ? { ...base } : {}
  for (const [key, value] of Object.entries(patch)) {
    next[key] = merge(next[key], value)
  }
  return next
}

/** 深合并写入；保留 context-pack 与 gate 各自写入的字段。 */
export function updateUsage(root, taskId, patch) {
  const file = usagePath(root, taskId)
  const existing = readUsage(root, taskId) || {}
  const next = merge(existing, patch)
  next.taskId = taskId
  next.updatedAt = new Date().toISOString()
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return next
}

/** 读取全部任务的 usage.json；没有 agent/runs 时返回空数组。 */
export function readAllUsage(root) {
  const runsDir = resolve(root, 'agent', 'runs')
  if (!existsSync(runsDir)) return []
  const rows = []
  for (const entry of readdirSync(runsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('_')) continue
    const usage = readUsage(root, entry.name)
    if (usage) rows.push({ ...usage, taskId: usage.taskId || entry.name })
  }
  return rows.sort((a, b) => String(a.taskId).localeCompare(String(b.taskId)))
}

/** 汇总 token 估算；只统计有数据的字段，避免把缺失当 0 误导。 */
export function summarizeUsage(rows = []) {
  let contextTokens = 0
  let gateLogTokens = 0
  let contextTasks = 0
  let gateTasks = 0
  for (const row of rows) {
    const context = Number(row?.context?.tokensEstimate)
    if (Number.isFinite(context) && context > 0) {
      contextTokens += context
      contextTasks++
    }
    const gate = Number(row?.gate?.logTokensEstimate)
    if (Number.isFinite(gate) && gate > 0) {
      gateLogTokens += gate
      gateTasks++
    }
  }
  return {
    tasks: rows.length,
    contextTasks,
    gateTasks,
    contextTokens,
    gateLogTokens,
    totalTokens: contextTokens + gateLogTokens,
  }
}

export function usageDir(root) {
  return join(root, 'agent', 'runs')
}