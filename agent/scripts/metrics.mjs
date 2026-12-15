#!/usr/bin/env node
/** 流程度量：从任务 history 计算周期、一次通过率、返工率与阻塞率。零依赖。 */

import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTasks } from './lib/tasks.mjs'
import { formatTokens } from './lib/tokens.mjs'
import { readAllUsage, summarizeUsage } from './lib/usage.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const asJson = process.argv.slice(2).includes('--json')

function hoursBetween(start, end) {
  const ms = Date.parse(end) - Date.parse(start)
  return Number.isFinite(ms) && ms >= 0 ? ms / 3600000 : null
}

export function computeMetrics(tasks, usageRows = []) {
  const all = [...tasks.values()]
  const done = all.filter((task) => task.status === 'done')
  const blocked = all.filter((task) => task.status === 'blocked')
  const cycles = done
    .map((task) => hoursBetween(task.claimedAt, task.completedAt))
    .filter((value) => value !== null)

  let reworked = 0
  let firstPass = 0
  for (const task of done) {
    const history = Array.isArray(task.history) ? task.history : []
    const visits = history.filter((entry) => entry.status === 'in_progress').length
    if (visits > 1) reworked++
    else firstPass++
  }

  return {
    total: all.length,
    done: done.length,
    blocked: blocked.length,
    in_progress: all.filter((task) => task.status === 'in_progress').length,
    avgCycleHours: cycles.length ? cycles.reduce((sum, value) => sum + value, 0) / cycles.length : null,
    firstPassRate: done.length ? firstPass / done.length : null,
    reworkRate: done.length ? reworked / done.length : null,
    blockedRate: all.length ? blocked.length / all.length : null,
    tokens: summarizeUsage(usageRows),
  }
}

function percent(value) {
  return value === null ? '-' : `${(value * 100).toFixed(0)}%`
}

function main() {
  const { tasks, errors } = loadTasks(ROOT)
  if (errors.length) {
    for (const error of errors) console.error(`✖ ${error}`)
    process.exit(1)
  }

  const metrics = computeMetrics(tasks, readAllUsage(ROOT))
  if (asJson) {
    console.log(JSON.stringify(metrics, null, 2))
    return
  }

  console.log('\n流程度量')
  console.log('─'.repeat(48))
  console.log(`任务总数：${metrics.total}  done：${metrics.done}  blocked：${metrics.blocked}  in_progress：${metrics.in_progress}`)
  console.log(`平均周期：${metrics.avgCycleHours === null ? '-' : `${metrics.avgCycleHours.toFixed(1)}h`}`)
  console.log(`一次通过率：${percent(metrics.firstPassRate)}`)
  console.log(`返工率：${percent(metrics.reworkRate)}`)
  console.log(`阻塞率：${percent(metrics.blockedRate)}`)
  const tokens = metrics.tokens
  if (tokens.tasks === 0) {
    console.log('Token 估算：-（无 usage 证据；运行 context-pack 或 gate --task 后生成）')
  } else {
    console.log(
      `Token 估算：context ${formatTokens(tokens.contextTokens)}` +
        ` · gate 日志 ${formatTokens(tokens.gateLogTokens)}` +
        ` · 合计 ${formatTokens(tokens.totalTokens)}` +
        `（${tokens.tasks} 个任务有 usage）`,
    )
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}