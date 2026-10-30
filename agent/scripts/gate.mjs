#!/usr/bin/env node
/**
 * 门禁：按 G0–G4 执行 lint / typecheck / unit / integration / build，
 * 并可附加执行指定任务的 verify 命令。
 *
 * 用法：
 *   node agent/scripts/gate.mjs --fast
 *   node agent/scripts/gate.mjs
 *   node agent/scripts/gate.mjs --task P1-003
 *   node agent/scripts/gate.mjs --list
 */
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const argv = process.argv.slice(2)
const fast = argv.includes('--fast')
const listOnly = argv.includes('--list')
const taskIndex = argv.indexOf('--task')
const taskId = taskIndex >= 0 ? argv[taskIndex + 1] : null

const pkgPath = resolve(ROOT, 'package.json')
if (!existsSync(pkgPath)) {
  console.log('⚠ 脚手架未就绪：未找到 package.json，gate 跳过（退出码 0）。')
  console.log('  先完成 P0-001 初始化 Monorepo。')
  process.exit(0)
}

let pkg
try {
  pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
} catch (e) {
  console.error(`✖ package.json 解析失败：${e.message}`)
  process.exit(1)
}

const scripts = pkg.scripts || {}

const STEPS = [
  { key: 'lint', label: 'G0 lint', script: 'lint' },
  { key: 'typecheck', label: 'G0 typecheck', script: 'typecheck' },
  { key: 'test:unit', label: 'G1 unit', script: 'test:unit', fallback: 'test' },
  { key: 'test:integration', label: 'G2 integration', script: 'test:integration' },
  { key: 'build', label: 'G2 build', script: 'build' },
]

const SKIP_IN_FAST = new Set(['test:integration', 'build'])

/** 退出码为 0 但实际没干活的命令——门禁按失败处理（P0-003）。 */
const SILENT_FAIL_PATTERNS = [
  { name: 'pnpm 无匹配项目（--filter 落空）', regex: /No projects matched/i },
]

function resolveScript(step) {
  if (scripts[step.script]) return step.script
  if (step.fallback && scripts[step.fallback]) return step.fallback
  return null
}

function run(label, command, opts = {}) {
  const started = Date.now()
  console.log(`\n▶ ${label}`)
  console.log(`  $ ${command}`)

  const result = spawnSync(command, {
    cwd: ROOT,
    stdio: opts.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    shell: true,
    env: process.env,
  })
  const output = opts.capture ? `${result.stdout ?? ''}${result.stderr ?? ''}` : ''
  if (opts.capture) process.stdout.write(output)

  const seconds = ((Date.now() - started) / 1000).toFixed(1)

  if (result.error) {
    console.log(`✖ ${label} 无法执行：${result.error.message}（${seconds}s）`)
    return false
  }

  if (result.status === 0 && opts.detectSilentFail) {
    const hit = SILENT_FAIL_PATTERNS.find((p) => p.regex.test(output))
    if (hit) {
      console.log(`❌ ${label}（退出码 0 但疑似静默失败：${hit.name}，${seconds}s）`)
      return false
    }
  }

  const ok = result.status === 0
  console.log(ok ? `✅ ${label}（${seconds}s）` : `❌ ${label}（退出码 ${result.status}，${seconds}s）`)
  return ok
}

if (listOnly) {
  console.log('可用脚本：')
  for (const name of Object.keys(scripts)) console.log(`  - ${name}: ${scripts[name]}`)
  process.exit(0)
}

console.log('天枢 · 门禁')
console.log(`模式：${fast ? '快速（G0 + G1）' : '全量（G0–G4）'}${taskId ? ` · 任务 ${taskId}` : ''}`)

let passed = 0
let failed = 0
let skipped = 0

for (const step of STEPS) {
  if (fast && SKIP_IN_FAST.has(step.key)) {
    console.log(`⏭ ${step.label}（快速模式跳过）`)
    skipped++
    continue
  }

  const scriptName = resolveScript(step)
  if (!scriptName) {
    console.log(`⏭ ${step.label}（未定义脚本 "${step.script}"）`)
    skipped++
    continue
  }

  if (!run(step.label, `pnpm run ${scriptName}`)) {
    failed++
    break
  }
  passed++
}

if (taskId && failed === 0) {
  const taskPath = resolve(ROOT, 'agent', 'tasks', `${taskId}.json`)
  if (!existsSync(taskPath)) {
    console.error(`\n✖ 任务不存在：${taskId}`)
    failed++
  } else {
    const task = JSON.parse(readFileSync(taskPath, 'utf8'))
    console.log(`\n任务附加验证：${task.id} ${task.title}`)
    for (const command of task.verify || []) {
      if (/\bgate\b.*--task/.test(command)) {
        console.log(`⏭ 跳过递归命令：${command}`)
        skipped++
        continue
      }
      if (!run(`task ${task.id}`, command, { capture: true, detectSilentFail: true })) {
        failed++
        break
      }
      passed++
    }
  }
}

console.log('\n' + '─'.repeat(56))
console.log(`结果：✅ ${passed} 通过  ❌ ${failed} 失败  ⏭ ${skipped} 跳过`)

if (failed > 0) {
  console.log('门禁未通过：修复后重跑，禁止跳过或放宽测试。')
  process.exit(1)
}

if (passed === 0) {
  console.log('⚠ 未执行任何门禁：package.json 中缺少 lint / typecheck / test / build 脚本。')
  console.log('  这不代表通过。请先完成脚手架（P0-001），让门禁真正跑起来。')
  process.exit(2)
}

console.log('门禁通过。')
