#!/usr/bin/env node
/**
 * 任务看板：校验任务 JSON、检查依赖与环、列出可领取任务。
 *
 * 用法：
 *   node agent/scripts/board.mjs            # 完整看板
 *   node agent/scripts/board.mjs --check    # 只校验工单（CI 用，静默输出）
 *   node agent/scripts/board.mjs --json     # 机器可读摘要
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const TASKS_DIR = join(ROOT, 'agent', 'tasks')
const STATUSES = ['backlog', 'ready', 'in_progress', 'review', 'verify', 'done', 'blocked']
const REQUIRED = [
  'id', 'title', 'phase', 'module', 'status', 'priority',
  'dependsOn', 'specRefs', 'scope', 'acceptance', 'verify', 'estimate',
]

const argv = process.argv.slice(2)
const asJson = argv.includes('--json')
const checkOnly = argv.includes('--check')

const errors = []
const warnings = []
const tasks = new Map()

function width(str) {
  let w = 0
  for (const ch of String(str)) w += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 2 : 1
  return w
}

function pad(str, n) {
  const s = String(str)
  return s + ' '.repeat(Math.max(0, n - width(s)))
}

function loadTasks() {
  if (!existsSync(TASKS_DIR)) {
    errors.push(`任务目录不存在：${TASKS_DIR}`)
    return
  }

  const files = readdirSync(TASKS_DIR).filter((f) => f.endsWith('.json'))
  for (const file of files) {
    const full = join(TASKS_DIR, file)
    let data
    try {
      data = JSON.parse(readFileSync(full, 'utf8'))
    } catch (e) {
      errors.push(`${file}: JSON 解析失败 - ${e.message}`)
      continue
    }

    for (const key of REQUIRED) {
      if (data[key] === undefined) errors.push(`${file}: 缺少字段 "${key}"`)
    }

    if (data.status && !STATUSES.includes(data.status)) {
      errors.push(`${file}: 非法状态 "${data.status}"，允许：${STATUSES.join(' / ')}`)
    }

    if (data.id && !/^P\d-\d{3}$/.test(data.id)) {
      warnings.push(`${file}: 任务 ID 建议使用 P<阶段>-<三位序号>，当前为 "${data.id}"`)
    }

    if (tasks.has(data.id)) {
      errors.push(`${file}: 任务 ID 重复 "${data.id}"（已存在于 ${tasks.get(data.id).file}）`)
      continue
    }

    if (data.scope && (!Array.isArray(data.scope.allow) || !Array.isArray(data.scope.deny))) {
      errors.push(`${file}: scope.allow / scope.deny 必须是数组`)
    }

    if (Array.isArray(data.acceptance)) {
      if (data.acceptance.length < 3) warnings.push(`${file}: 验收项少于 3 条，可能定义不清`)
      if (data.acceptance.length > 8) warnings.push(`${file}: 验收项多于 8 条，建议拆任务`)
    }

    for (const ref of data.specRefs || []) {
      const path = String(ref).split('#')[0]
      if (!path.endsWith('.md')) {
        warnings.push(`${file}: specRef 不是 Markdown 文件 "${ref}"`)
        continue
      }
      if (!existsSync(resolve(ROOT, path))) {
        errors.push(`${file}: specRef 指向的文件不存在 "${path}"`)
      }
    }

    tasks.set(data.id, { ...data, file })
  }
}

function checkDependencies() {
  for (const task of tasks.values()) {
    for (const dep of task.dependsOn || []) {
      if (!tasks.has(dep)) {
        errors.push(`${task.file}: 依赖的任务不存在 "${dep}"`)
      }
    }
  }
}

function checkCycles() {
  const color = new Map()

  function visit(id, stack) {
    color.set(id, 'gray')
    for (const dep of tasks.get(id)?.dependsOn || []) {
      if (!tasks.has(dep)) continue
      if (color.get(dep) === 'gray') {
        errors.push(`依赖环：${[...stack, id, dep].join(' → ')}`)
        continue
      }
      if (!color.has(dep)) visit(dep, [...stack, id])
    }
    color.set(id, 'black')
  }

  for (const id of tasks.keys()) {
    if (!color.has(id)) visit(id, [])
  }
}

function main() {
  loadTasks()
  checkDependencies()
  checkCycles()

  if (checkOnly) {
    for (const w of warnings) console.log(`⚠ ${w}`)
    if (errors.length) {
      for (const e of errors) console.log(`✖ ${e}`)
      process.exit(1)
    }
    console.log(`✓ 任务工单校验通过（${tasks.size} 个任务）`)
    return
  }

  const all = [...tasks.values()]
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, all.filter((t) => t.status === s)]))
  const isDone = (id) => tasks.get(id)?.status === 'done'
  const depsDone = (t) => (t.dependsOn || []).every(isDone)

  const ready = all
    .filter((t) => t.status === 'ready' && depsDone(t))
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))

  const promotable = all
    .filter((t) => t.status === 'backlog' && depsDone(t))
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))

  const blocked = all.filter((t) => t.status === 'blocked')

  if (asJson) {
    console.log(JSON.stringify({
      counts: Object.fromEntries(STATUSES.map((s) => [s, byStatus[s].length])),
      ready: ready.map((t) => t.id),
      promotable: promotable.map((t) => t.id),
      blocked: blocked.map((t) => ({ id: t.id, notes: t.notes })),
      errors,
      warnings,
    }, null, 2))
    process.exit(errors.length ? 1 : 0)
  }

  console.log('\n任务看板')
  console.log('─'.repeat(72))
  console.log(STATUSES.map((s) => `${s}:${byStatus[s].length}`).join('  '))

  console.log('\n全部任务')
  console.log(`${pad('ID', 10)}${pad('状态', 14)}${pad('P', 4)}${pad('依赖', 18)}标题`)
  for (const t of all.sort((a, b) => a.id.localeCompare(b.id))) {
    console.log(
      `${pad(t.id, 10)}${pad(t.status, 14)}${pad(t.priority, 4)}${pad((t.dependsOn || []).join(',') || '-', 18)}${t.title}`,
    )
  }

  console.log('\n可领取（ready 且依赖已完成）')
  if (!ready.length) console.log('  （无）')
  for (const t of ready) console.log(`  ${t.id}  P${t.priority}  ${t.title}`)

  console.log('\n待提升（backlog 且依赖已完成，可改 ready）')
  if (!promotable.length) console.log('  （无）')
  for (const t of promotable) console.log(`  ${t.id}  P${t.priority}  ${t.title}`)

  console.log('\n阻塞')
  if (!blocked.length) console.log('  （无）')
  for (const t of blocked) console.log(`  ${t.id}  ${t.notes || '（未填写原因）'}`)

  if (warnings.length) {
    console.log('\n警告')
    for (const w of warnings) console.log(`  ⚠ ${w}`)
  }

  if (errors.length) {
    console.log('\n错误')
    for (const e of errors) console.log(`  ✖ ${e}`)
    console.log('')
    process.exit(1)
  }

  console.log('\n✓ 校验通过\n')
}

main()
