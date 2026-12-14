import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

function run(args) {
  return spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' })
}

test('CLI: board --check --strict 在当前仓库通过', () => {
  const result = run(['agent/scripts/board.mjs', '--check', '--strict'])
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test('CLI: gate --list 正常输出', () => {
  const result = run(['agent/scripts/gate.mjs', '--list'])
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout, /secret-scan/)
  assert.match(result.stdout, /scope-check/)
})

test('CLI: 未挂载项目时 gate --fast --allow-empty 仍执行密钥扫描并退出 0', () => {
  const result = run(['agent/scripts/gate.mjs', '--fast', '--allow-empty'])
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout, /G0 secret-scan/)
})