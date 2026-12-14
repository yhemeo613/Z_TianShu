#!/usr/bin/env node
/** 跨平台运行框架测试：避免依赖 shell 的 glob 展开（Windows/Node 20 兼容）。 */

import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const testsDir = resolve(ROOT, 'agent', 'scripts', 'tests')
const files = readdirSync(testsDir)
  .filter((file) => file.endsWith('.test.mjs'))
  .sort()
  .map((file) => join(testsDir, file))

if (files.length === 0) {
  console.error(`✖ 未找到测试文件：${testsDir}`)
  process.exit(1)
}

const result = spawnSync(process.execPath, ['--test', ...files], { cwd: ROOT, stdio: 'inherit' })
process.exit(result.status ?? 1)