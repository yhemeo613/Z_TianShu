#!/usr/bin/env node
/**
 * 生成任务上下文包：只抽取 specRefs 章节 + 模块现状 + scope 文件清单 + git 现场。
 *
 * 用法：
 *   node agent/scripts/context-pack.mjs --task P0-006
 *   node agent/scripts/context-pack.mjs --task P0-006 --strict --max-tokens 8000
 *   node agent/scripts/context-pack.mjs --task P0-006 --json
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildContextPack } from './lib/context.mjs'
import { git } from './lib/git.mjs'
import { loadTasks } from './lib/tasks.mjs'
import { formatTokens } from './lib/tokens.mjs'
import { updateUsage } from './lib/usage.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const argv = process.argv.slice(2)
const taskIndex = argv.indexOf('--task')
const taskId = taskIndex >= 0 ? argv[taskIndex + 1] : null
const outIndex = argv.indexOf('--out')
const outArg = outIndex >= 0 ? argv[outIndex + 1] : null
const maxTokensIndex = argv.indexOf('--max-tokens')
const maxTokens = maxTokensIndex >= 0 ? Number(argv[maxTokensIndex + 1]) : 8000
const strict = argv.includes('--strict')
const asJson = argv.includes('--json')

function fail(message) {
  if (asJson) console.log(JSON.stringify({ ok: false, error: message }, null, 2))
  else console.error(`✖ ${message}`)
  process.exit(1)
}

if (!taskId) fail('缺少 --task <id>')
if (!/^[A-Za-z0-9._-]+$/.test(taskId)) fail('非法任务 ID（只允许字母、数字、点、下划线、连字符）')
if (!Number.isFinite(maxTokens) || maxTokens <= 0) fail('--max-tokens 必须是正数')

const taskPath = resolve(ROOT, 'agent', 'tasks', `${taskId}.json`)
if (!existsSync(taskPath)) fail(`任务不存在：${taskId}`)

let task
try {
  task = JSON.parse(readFileSync(taskPath, 'utf8'))
} catch (error) {
  fail(`任务 JSON 解析失败：${error.message}`)
}

const { tasks, errors } = loadTasks(ROOT)
const result = buildContextPack({ root: ROOT, task, tasks })
const overBudget = result.tokens > maxTokens
const outPath = resolve(ROOT, outArg || `agent/runs/${taskId}/context.md`)
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, result.markdown, 'utf8')

const commit = git(['rev-parse', 'HEAD'], ROOT)
updateUsage(ROOT, taskId, {
  context: {
    tokensEstimate: result.tokens,
    chars: result.chars,
    specRefs: result.stats.specRefs,
    scopeFiles: result.stats.scopeFiles,
    scopeLines: result.stats.scopeLines,
    maxTokens,
    overBudget,
    generatedAt: new Date().toISOString(),
    commit: commit.status === 0 ? String(commit.stdout || '').trim() : null,
  },
})

const summary = {
  ok: !(strict && overBudget),
  taskId,
  path: relative(ROOT, outPath).replace(/\\/g, '/'),
  tokens: result.tokens,
  chars: result.chars,
  maxTokens,
  overBudget,
  ...result.stats,
  warnings: [...errors, ...result.warnings],
}

if (asJson) {
  console.log(JSON.stringify(summary, null, 2))
} else {
  console.log(`Context Pack：${summary.path}`)
  console.log(
    `估算：${formatTokens(summary.tokens)} tokens · ${summary.chars} 字符` +
      ` · specRefs ${summary.specRefs} · scope 文件 ${summary.scopeFiles}（约 ${summary.scopeLines} 行）`,
  )
  for (const warning of summary.warnings) console.log(`⚠ ${warning}`)
  if (overBudget) {
    console.log(`⚠ 超出上下文预算 ${maxTokens} tokens${strict ? '（--strict 失败）' : ''}`)
  } else {
    console.log(`✓ 上下文包在预算内（≤ ${maxTokens} tokens）`)
  }
}

if (strict && overBudget) process.exit(1)