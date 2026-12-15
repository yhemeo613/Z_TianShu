#!/usr/bin/env node
/**
 * 门禁：内置密钥扫描 + 任务范围/预算/审批校验，再按 G0–G4 执行项目门禁。
 *
 * 语言无关：package.json scripts 是任意语言的门禁适配层（见 docs/09）。
 * 内置步骤：secret-scan（始终执行）；任务模式附加 scope-check 与证据落盘。
 *
 * 用法：
 *   node agent/scripts/gate.mjs --fast
 *   node agent/scripts/gate.mjs
 *   node agent/scripts/gate.mjs --task P1-003
 *   node agent/scripts/gate.mjs --list
 *   node agent/scripts/gate.mjs --runner npm
 *   node agent/scripts/gate.mjs --timeout 300
 *   node agent/scripts/gate.mjs --allow-empty   # 仅未挂载项目/框架 CI 使用
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, relative, resolve } from 'node:path'
import { collectChanges, git, resolveBaseRef } from './lib/git.mjs'
import { checkScope } from './lib/scope.mjs'
import { scanRepository } from './lib/secrets.mjs'
import { estimateTokens } from './lib/tokens.mjs'
import { updateUsage, readUsage } from './lib/usage.mjs'

const ROOT = process.cwd()
const argv = process.argv.slice(2)
const fast = argv.includes('--fast')
const listOnly = argv.includes('--list')
const allowEmpty = argv.includes('--allow-empty')
const verbose = argv.includes('--verbose')
const summary = argv.includes('--summary') || !verbose
const taskIndex = argv.indexOf('--task')
const taskId = taskIndex >= 0 ? argv[taskIndex + 1] : null
const runnerIndex = argv.indexOf('--runner')
const runnerOverride = runnerIndex >= 0 ? argv[runnerIndex + 1] : null
const timeoutIndex = argv.indexOf('--timeout')
const timeoutSec = timeoutIndex >= 0 ? Number(argv[timeoutIndex + 1]) : 600

if (taskId !== null && (typeof taskId !== 'string' || !/^[A-Za-z0-9._-]+$/.test(taskId))) {
  console.error(`✖ 非法任务 ID：${taskId}（只允许字母、数字、点、下划线、连字符）`)
  process.exit(1)
}

const STEPS = [
  { key: 'lint', label: 'G0 lint', script: 'lint' },
  { key: 'typecheck', label: 'G0 typecheck', script: 'typecheck' },
  { key: 'test:unit', label: 'G1 unit', script: 'test:unit', fallback: 'test', test: true },
  { key: 'test:integration', label: 'G2 integration', script: 'test:integration', test: true },
  { key: 'test:contract', label: 'G3 contract', script: 'test:contract', test: true },
  { key: 'test:e2e', label: 'G4 e2e', script: 'test:e2e', test: true },
  { key: 'build', label: 'build', script: 'build' },
]

const SKIP_IN_FAST = new Set(['test:integration', 'test:contract', 'test:e2e', 'build'])
const MAX_BUFFER = 32 * 1024 * 1024

const ZERO_TEST_PATTERNS = [
  /No tests ran/i,
  /collected 0 items/i,
  /0 tests? (?:passed|found|total|run)/i,
  /no test files found/i,
]
const SKIP_PATTERNS = [/(\d+)\s+skipped/i, /Skipped\s+(\d+)/i, /--- SKIP/]
const SILENT_FAIL_PATTERNS = [
  { name: 'pnpm 无匹配项目（--filter 落空）', regex: /No projects matched/i },
  ...ZERO_TEST_PATTERNS.map((regex) => ({ name: `零测试执行（${regex}）`, regex })),
]

const timeline = []
let startedAt = new Date().toISOString()

function print(message = '') {
  console.log(message)
}

function loadPackage() {
  const pkgPath = resolve(ROOT, 'package.json')
  if (!existsSync(pkgPath)) return { pkg: null, scripts: {}, error: null }
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    return { pkg, scripts: pkg.scripts || {}, error: null }
  } catch (error) {
    return { pkg: null, scripts: {}, error: error.message }
  }
}

function resolveScript(scripts, step) {
  if (scripts[step.script]) return step.script
  if (step.fallback && scripts[step.fallback]) return step.fallback
  return null
}

let detectedRunner = null
function resolveRunner() {
  if (runnerOverride) return runnerOverride
  if (detectedRunner) return detectedRunner
  const probe = spawnSync('pnpm --version', { cwd: ROOT, stdio: 'ignore', shell: true })
  detectedRunner = probe.status === 0 ? 'pnpm' : 'npm'
  return detectedRunner
}

function detectZeroTests(output) {
  return ZERO_TEST_PATTERNS.find((regex) => regex.test(output))
}

function detectSkips(output) {
  for (const regex of SKIP_PATTERNS) {
    const match = regex.exec(output)
    if (!match) continue
    if (match[1] === undefined) return { count: 1, matched: match[0] }
    const count = Number(match[1])
    if (count > 0) return { count, matched: match[0] }
  }
  return null
}

function logFilePath(key) {
  const safe = String(key || 'step').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'step'
  return resolve(ROOT, 'agent', 'runs', taskId || '_local', 'logs', `${safe}.log`)
}

function writeLog(key, label, command, output) {
  if (!output) return null
  const file = logFilePath(key)
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, `# ${label}\n$ ${command}\n\n${output}\n`, 'utf8')
    return {
      path: relative(ROOT, file).replace(/\\/g, '/'),
      bytes: Buffer.byteLength(output, 'utf8'),
      tokens: estimateTokens(output),
    }
  } catch (error) {
    print(`⚠ 日志写入失败：${error.message}`)
    return null
  }
}

function failureExcerpt(output, maxLines = 40) {
  const lines = String(output || '').replace(/\r\n/g, '\n').trimEnd().split('\n')
  return lines.slice(-maxLines).map((line) => (line.length > 400 ? `${line.slice(0, 400)}…` : line))
}

function printFailure(output, logInfo) {
  const tail = failureExcerpt(output)
  if (tail.length > 0 && !(tail.length === 1 && tail[0] === '')) {
    print(`  ── 失败摘要（最后 ${tail.length} 行）──`)
    for (const line of tail) print(`  ${line}`)
  }
  if (logInfo?.path) print(`  完整日志：${logInfo.path}`)
}

function testSummary(output) {
  const text = String(output || '')
  const failed = /(?:(\d+)\s+failed|FAILED\s*\((\d+)\)|(\d+)\s+failing|#\s*fail\s+(\d+))/i.exec(text)
  if (failed) {
    const count = Number(failed[1] || failed[2] || failed[3] || failed[4])
    if (count > 0) return ` · ${count} failed`
  }
  const passed = /(?:(\d+)\s+passed|Tests:\s+(\d+)\s+passed|(\d+)\s+tests?\s+passed|(\d+)\s+passing|#\s*pass\s+(\d+))/i.exec(text)
  if (passed) return ` · ${passed[1] || passed[2] || passed[3] || passed[4] || passed[5]} passed`
  return ''
}

function run(label, command, opts = {}) {
  const started = Date.now()
  print(`\n▶ ${label}`)
  print(`  $ ${command}`)

  const capture = Boolean(opts.capture || summary)
  const result = spawnSync(command, {
    cwd: ROOT,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    shell: true,
    env: process.env,
    timeout: timeoutSec * 1000,
    killSignal: 'SIGTERM',
    maxBuffer: MAX_BUFFER,
  })
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  const output = capture ? `${result.stdout ?? ''}${result.stderr ?? ''}` : ''
  const logInfo = summary ? writeLog(opts.key || label, label, command, output) : null
  if (!summary && opts.capture && output) process.stdout.write(output)

  const record = {
    label,
    command,
    ok: false,
    code: result.status,
    durationMs: Date.now() - started,
    ...(logInfo ? { log: logInfo.path, logBytes: logInfo.bytes, logTokens: logInfo.tokens } : {}),
  }

  if (result.error) {
    const timedOut = result.error.code === 'ETIMEDOUT' || result.signal === 'SIGTERM'
    print(timedOut
      ? `✖ ${label} 超时（>${timeoutSec}s，${seconds}s）`
      : `✖ ${label} 无法执行：${result.error.message}（${seconds}s）`)
    if (summary) printFailure(output, logInfo)
    timeline.push({ ...record, error: timedOut ? 'timeout' : result.error.message })
    return { ok: false, durationMs: record.durationMs }
  }

  if (result.status === 0 && opts.detectSilentFail) {
    const silent = SILENT_FAIL_PATTERNS.find((pattern) => pattern.regex.test(output))
    if (silent) {
      print(`❌ ${label}（退出码 0 但疑似静默失败：${silent.name}，${seconds}s）`)
      if (summary) printFailure(output, logInfo)
      timeline.push({ ...record, error: `silent-fail: ${silent.name}` })
      return { ok: false, durationMs: record.durationMs }
    }
    const zero = detectZeroTests(output)
    if (zero) {
      print(`❌ ${label}（退出码 0 但未执行测试：${zero}，${seconds}s）`)
      if (summary) printFailure(output, logInfo)
      timeline.push({ ...record, error: 'zero-tests' })
      return { ok: false, durationMs: record.durationMs }
    }
  }

  if (result.status === 0 && opts.test) {
    const skipped = detectSkips(output)
    if (skipped) {
      print(`❌ ${label}（检测到 ${skipped.count} 个跳过测试，违反"不跳过测试"铁律，${seconds}s）`)
      if (summary) printFailure(output, logInfo)
      timeline.push({ ...record, error: `skipped: ${skipped.count}` })
      return { ok: false, durationMs: record.durationMs }
    }
  }

  const ok = result.status === 0
  if (!ok && summary) printFailure(output, logInfo)
  const suffix = summary && opts.test && ok ? testSummary(output) : ''
  print(ok ? `✅ ${label}（${seconds}s${suffix}）` : `❌ ${label}（退出码 ${result.status}，${seconds}s）`)
  timeline.push({ ...record, ok })
  return { ok, durationMs: record.durationMs, output }
}

function writeUsage(data) {
  if (!taskId) return
  const steps = Array.isArray(data.steps) ? data.steps : []
  const logTokens = steps.reduce((sum, step) => sum + (Number(step.logTokens) || 0), 0)
  const logBytes = steps.reduce((sum, step) => sum + (Number(step.logBytes) || 0), 0)
  const existing = readUsage(ROOT, taskId)
  const prior = existing?.gate || {}
  updateUsage(ROOT, taskId, {
    gate: {
      runs: (Number(prior.runs) || 0) + 1,
      lastMode: data.mode,
      lastResult: data.result,
      lastReason: data.reason || null,
      lastRunLogTokens: logTokens,
      lastRunLogBytes: logBytes,
      logTokensEstimate: (Number(prior.logTokensEstimate) || 0) + logTokens,
      logBytes: (Number(prior.logBytes) || 0) + logBytes,
      updatedAt: new Date().toISOString(),
    },
  })
}

function writeEvidence(data) {
  if (!taskId) return
  const dir = resolve(ROOT, 'agent', 'runs', taskId)
  const file = resolve(dir, 'gate-latest.json')
  const steps = Array.isArray(data.steps) ? data.steps : []
  const evidence = {
    ...data,
    quiet: summary,
    logs: steps.filter((step) => step.log).map((step) => ({ label: step.label, path: step.log })),
  }
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(file, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8')
    writeUsage(evidence)
    print(`\n证据：${file}`)
    if (summary) print('输出：摘要模式（完整日志见 agent/runs/<id>/logs/；--verbose 看全量）')
  } catch (error) {
    print(`\n⚠ 证据写入失败：${error.message}`)
  }
}

function gitValue(args) {
  const result = git(args, ROOT)
  return result.status === 0 ? String(result.stdout || '').trim() : null
}

function gitDirty() {
  const status = gitValue(['status', '--porcelain'])
  return Boolean(status)
}

function loadTask() {
  if (!taskId) return { task: null, error: null }
  const path = resolve(ROOT, 'agent', 'tasks', `${taskId}.json`)
  if (!existsSync(path)) return { task: null, error: `任务不存在：${taskId}` }
  try {
    return { task: JSON.parse(readFileSync(path, 'utf8')), error: null }
  } catch (error) {
    return { task: null, error: `任务 JSON 解析失败：${error.message}` }
  }
}

function main() {
  if (!Number.isFinite(timeoutSec) || timeoutSec <= 0) {
    console.error(`✖ --timeout 必须是正数（秒），当前为 ${argv[timeoutIndex + 1]}`)
    process.exit(1)
  }

  const { pkg, scripts, error: pkgError } = loadPackage()

  if (pkgError) {
    print(`\n✖ package.json 解析失败：${pkgError}`)
    process.exit(1)
  }

  if (listOnly) {
    print('内置检查：')
    print('  - secret-scan：零依赖密钥扫描（始终执行）')
    print('  - scope-check：任务范围/预算/依赖/高风险审批（--task 时执行）')
    print('\n输出模式：')
    print('  - 默认摘要：只打印步骤状态与失败摘要，完整日志写 agent/runs/<id>/logs/')
    print('  - --verbose：打印全部命令输出')
    print('\n门禁脚本：')
    for (const step of STEPS) {
      const scriptName = resolveScript(scripts, step)
      print(`  - ${step.label}: ${scriptName || `（未定义 "${step.script}"，跳过）`}`)
    }
    process.exit(0)
  }

  print('工程门禁')
  print(`模式：${fast ? '快速（G0 + G1）' : '全量（G0–G4）'}${taskId ? ` · 任务 ${taskId}` : ''}`)
  print(`输出：${summary ? '摘要（--verbose 全量）' : '全量'}`)
  print(`超时：每步 ${timeoutSec}s`)

  let failed = 0
  let passed = 0
  let skipped = 0
  const startedTime = Date.now()
  startedAt = new Date().toISOString()

  // ---------- 内置：密钥扫描 ----------
  print('\n▶ G0 secret-scan')
  const secret = scanRepository(ROOT)
  if (secret.findings.length > 0) {
    for (const finding of secret.findings) {
      print(`❌ ${finding.file}:${finding.line} [${finding.name}]`)
    }
    print(`\n门禁未通过：发现 ${secret.findings.length} 处疑似密钥，请立即移除并轮换。`)
    writeEvidence({
      taskId, startedAt, finishedAt: new Date().toISOString(), mode: fast ? 'fast' : 'full',
      branch: gitValue(['rev-parse', '--abbrev-ref', 'HEAD']),
      commit: gitValue(['rev-parse', 'HEAD']),
      dirty: gitDirty(),
      secretScan: { filesScanned: secret.filesScanned, findings: secret.findings },
      steps: [{ label: 'G0 secret-scan', ok: false }], result: 'fail', reason: 'secret-scan',
    })
    process.exit(1)
  }
  print(`✅ G0 secret-scan（${secret.filesScanned} 个文件）`)
  if (secret.errors.length) {
    for (const error of secret.errors) print(`⚠ ${error}`)
  }

  // ---------- 任务范围校验 ----------
  const { task, error: taskError } = loadTask()
  let scopeEvidence = null
  if (taskError) {
    print(`\n✖ ${taskError}`)
    process.exit(1)
  }
  if (task) {
    print(`\n▶ 任务范围检查：${task.id}`)
    const base = resolveBaseRef(ROOT)
    const changes = collectChanges(ROOT, base)
    for (const warning of changes.warnings) print(`⚠ ${warning}`)
    const scope = checkScope({ task, files: changes.files, diffLines: changes.diffLines })
    scopeEvidence = {
      base: changes.base,
      files: scope.subjectFiles,
      diffLines: changes.diffLines,
      errors: scope.errors,
      warnings: scope.warnings,
    }
    print(`  基线：${changes.base || '（无）'} | 文件：${changes.files.length} | diff：${changes.diffLines} 行`)
    for (const warning of scope.warnings) print(`⚠ ${warning}`)
    if (scope.errors.length > 0) {
      for (const error of scope.errors) print(`❌ ${error}`)
      print('\n门禁未通过：任务改动越界或缺少审批。')
      writeEvidence({
        taskId, startedAt, finishedAt: new Date().toISOString(), mode: fast ? 'fast' : 'full',
        branch: gitValue(['rev-parse', '--abbrev-ref', 'HEAD']),
        commit: gitValue(['rev-parse', 'HEAD']),
        dirty: gitDirty(),
        secretScan: { filesScanned: secret.filesScanned, findings: [] },
        scope: scopeEvidence, steps: timeline, result: 'fail', reason: 'scope',
      })
      process.exit(1)
    }
    print('✅ 范围/预算/审批检查通过')
  }

  // ---------- 项目脚本 ----------
  if (!pkg) {
    print('\n⚠ 门禁未挂载：未找到 package.json。')
    print('  任何语言的项目都通过 package.json scripts 接入门禁，接线示例见 docs/09-多语言挂载指南.md。')
    writeEvidence({
      taskId, startedAt, finishedAt: new Date().toISOString(), mode: fast ? 'fast' : 'full',
      branch: gitValue(['rev-parse', '--abbrev-ref', 'HEAD']),
      commit: gitValue(['rev-parse', 'HEAD']),
      dirty: gitDirty(),
      secretScan: { filesScanned: secret.filesScanned, findings: [] },
      scope: scopeEvidence, steps: timeline, result: allowEmpty ? 'empty-pass' : 'not-mounted',
    })
    process.exit(allowEmpty ? 0 : 2)
  }

  if (task && task.framework !== true && !scripts['test:unit'] && !scripts.test) {
    print('\n✖ 本项目任务要求至少定义 test:unit 或 test 门禁脚本；框架内部任务需显式 framework: true。')
    process.exit(1)
  }

  const runner = resolveRunner()
  print(`runner：${runner}${runnerOverride ? '（--runner 指定）' : '（自动检测）'}`)

  for (const step of STEPS) {
    if (fast && SKIP_IN_FAST.has(step.key)) {
      print(`⏭ ${step.label}（快速模式跳过）`)
      timeline.push({ label: step.label, skipped: true, reason: 'fast' })
      skipped++
      continue
    }
    const scriptName = resolveScript(scripts, step)
    if (!scriptName) {
      print(`⏭ ${step.label}（未定义脚本 "${step.script}"）`)
      timeline.push({ label: step.label, skipped: true, reason: 'script-missing' })
      skipped++
      continue
    }
    const result = run(
      step.label,
      `${runner} run ${scriptName}`,
      {
        key: step.key,
        capture: Boolean(step.test),
        detectSilentFail: Boolean(step.test),
        test: Boolean(step.test),
      },
    )
    if (!result.ok) {
      failed++
      break
    }
    passed++
  }

  // ---------- 任务附加验证 ----------
  const taskVerify = []
  if (task && failed === 0) {
    print(`\n任务附加验证：${task.id} ${task.title}`)
    for (const command of task.verify || []) {
      if (/\bgate\b.*--task/.test(command)) {
        print(`⏭ 跳过递归命令：${command}`)
        skipped++
        continue
      }
      const result = run(`task ${task.id}`, command, {
        key: `task-verify-${taskVerify.length + 1}`,
        capture: true,
        detectSilentFail: true,
      })
      taskVerify.push({ command, ok: result.ok })
      if (!result.ok) {
        failed++
        break
      }
      passed++
    }
  }

  const finishedAt = new Date().toISOString()
  writeEvidence({
    taskId,
    taskTitle: task?.title || null,
    startedAt,
    finishedAt,
    durationSeconds: Math.round((Date.now() - startedTime) / 1000),
    mode: fast ? 'fast' : 'full',
    runner,
    branch: gitValue(['rev-parse', '--abbrev-ref', 'HEAD']),
    commit: gitValue(['rev-parse', 'HEAD']),
    dirty: gitDirty(),
    secretScan: { filesScanned: secret.filesScanned, findings: [] },
    scope: scopeEvidence,
    steps: timeline,
    taskVerify,
    passed,
    failed,
    skipped,
    result: failed > 0 ? 'fail' : 'pass',
  })

  print('\n' + '─'.repeat(56))
  print(`结果：✅ ${passed} 通过  ❌ ${failed} 失败  ⏭ ${skipped} 跳过`)

  if (failed > 0) {
    print('门禁未通过：修复后重跑，禁止跳过或放宽测试。')
    process.exit(1)
  }

  if (passed === 0) {
    print('⚠ 未执行任何门禁：package.json 中缺少 lint / typecheck / test / build 脚本。')
    print('  这不代表通过。请按 docs/09-多语言挂载指南.md 接线，让门禁真正跑起来。')
    process.exit(allowEmpty ? 0 : 2)
  }

  print('门禁通过。')
}

main()