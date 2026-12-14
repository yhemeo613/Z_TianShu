#!/usr/bin/env node
/**
 * 任务看板：校验工单结构、状态机、依赖、WIP、时间戳与 spec 锚点，并列出可领取任务。
 *
 * 用法：
 *   node agent/scripts/board.mjs                 # 完整看板
 *   node agent/scripts/board.mjs --check         # 只校验（CI 用）
 *   node agent/scripts/board.mjs --check --strict # warning 也视为失败
 *   node agent/scripts/board.mjs --json          # 机器可读摘要
 *   node agent/scripts/board.mjs --active        # 只看未完成任务
 *   node agent/scripts/board.mjs --max-wip 2     # 临时放宽 WIP（默认 1）
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STATUSES, depsDone, loadTasks, validateAll } from './lib/tasks.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const argv = process.argv.slice(2)
const asJson = argv.includes('--json')
const checkOnly = argv.includes('--check')
const strict = argv.includes('--strict')
const activeOnly = argv.includes('--active')
const maxWipIndex = argv.indexOf('--max-wip')
const maxWip = maxWipIndex >= 0 ? Number(argv[maxWipIndex + 1]) : 1

function width(str) {
  let w = 0
  for (const ch of String(str)) w += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 2 : 1
  return w
}

function pad(str, n) {
  const s = String(str)
  return s + ' '.repeat(Math.max(0, n - width(s)))
}

function formatElapsed(iso, now) {
  if (!iso) return '-'
  const elapsed = now - Date.parse(iso)
  if (!Number.isFinite(elapsed) || elapsed < 0) return '-'
  const minutes = Math.floor(elapsed / 60000)
  if (minutes < 60) return `${minutes}m`
  return `${Math.floor(minutes / 60)}h${minutes % 60}m`
}

function main() {
  if (!Number.isInteger(maxWip) || maxWip < 1) {
    console.error(`✖ --max-wip 必须是正整数，当前为 ${argv[maxWipIndex + 1]}`)
    process.exit(1)
  }

  const { tasks, errors: loadErrors } = loadTasks(ROOT)
  const now = Date.now()
  const report = validateAll(tasks, { root: ROOT, strict, maxWip, now })
  const errors = [...loadErrors, ...report.errors]
  const warnings = report.warnings
  const softWarnings = report.softWarnings

  const all = [...tasks.values()]
  const byStatus = Object.fromEntries(STATUSES.map((status) => [status, all.filter((t) => t.status === status)]))
  const ready = all
    .filter((task) => task.status === 'ready' && depsDone(task, tasks))
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
  const promotable = all
    .filter((task) => task.status === 'backlog' && depsDone(task, tasks))
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
  const blocked = byStatus.blocked
  const inProgress = byStatus.in_progress

  if (asJson) {
    console.log(JSON.stringify({
      counts: Object.fromEntries(STATUSES.map((status) => [status, byStatus[status].length])),
      ready: ready.map((task) => task.id),
      promotable: promotable.map((task) => task.id),
      in_progress: inProgress.map((task) => ({
        id: task.id,
        owner: task.owner,
        claimedAt: task.claimedAt,
        elapsedMinutes: task.claimedAt ? Math.floor((now - Date.parse(task.claimedAt)) / 60000) : null,
      })),
      blocked: blocked.map((task) => ({ id: task.id, notes: task.notes })),
      errors,
      warnings,
      softWarnings,
    }, null, 2))
    process.exit(errors.length ? 1 : 0)
  }

  if (checkOnly) {
    for (const warning of warnings) console.log(`⚠ ${warning}`)
    for (const warning of softWarnings) console.log(`⚠ ${warning}`)
    if (errors.length) {
      for (const error of errors) console.log(`✖ ${error}`)
      process.exit(1)
    }
    console.log(`✓ 任务工单校验通过（${tasks.size} 个任务${strict ? '，strict' : ''}）`)
    return
  }

  console.log('\n任务看板')
  console.log('─'.repeat(72))
  console.log(STATUSES.map((status) => `${status}:${byStatus[status].length}`).join('  '))
  console.log('状态机：backlog → ready → in_progress → verify → review → done（失败 → blocked）')

  console.log('\n全部任务')
  console.log(`${pad('ID', 10)}${pad('状态', 14)}${pad('P', 4)}${pad('依赖', 18)}标题`)
  const listed = activeOnly ? all.filter((task) => task.status !== 'done') : all
  for (const task of listed.sort((a, b) => a.id.localeCompare(b.id))) {
    console.log(
      `${pad(task.id, 10)}${pad(task.status, 14)}${pad(task.priority, 4)}` +
      `${pad((task.dependsOn || []).join(',') || '-', 18)}${task.title}`,
    )
  }

  console.log('\n进行中')
  if (!inProgress.length) console.log('  （无）')
  for (const task of inProgress) {
    console.log(`  ${task.id}  ${task.owner || '（未写 owner）'}  已进行 ${formatElapsed(task.claimedAt, now)}`)
  }

  console.log('\n可领取（ready 且依赖已完成）')
  if (!ready.length) console.log('  （无）')
  for (const task of ready) console.log(`  ${task.id}  P${task.priority}  ${task.title}`)

  console.log('\n待提升（backlog 且依赖已完成，可改 ready）')
  if (!promotable.length) console.log('  （无）')
  for (const task of promotable) console.log(`  ${task.id}  P${task.priority}  ${task.title}`)

  console.log('\n阻塞')
  if (!blocked.length) console.log('  （无）')
  for (const task of blocked) console.log(`  ${task.id}  ${task.notes || '（未填写原因）'}`)

  if (warnings.length) {
    console.log('\n警告')
    for (const warning of warnings) console.log(`  ⚠ ${warning}`)
  }
  if (softWarnings.length) {
    console.log('\n提示')
    for (const warning of softWarnings) console.log(`  ⚠ ${warning}`)
  }

  if (errors.length) {
    console.log('\n错误')
    for (const error of errors) console.log(`  ✖ ${error}`)
    console.log('')
    process.exit(1)
  }

  console.log('\n✓ 校验通过\n')
}

main()