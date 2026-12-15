import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

function run(args, cwd = ROOT) {
  return spawnSync(process.execPath, args, { cwd, encoding: 'utf8' })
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
  assert.match(result.stdout, /默认摘要/)
})

test('CLI: 未挂载项目时 gate --fast --allow-empty 仍执行密钥扫描并退出 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tianshu-gate-'))
  try {
    const result = run([resolve(ROOT, 'agent', 'scripts', 'gate.mjs'), '--fast', '--allow-empty'], dir)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /G0 secret-scan/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('CLI: gate 拒绝路径穿越任务 ID', () => {
  const result = run(['agent/scripts/gate.mjs', '--task', '../../etc', '--allow-empty'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /非法任务 ID/)
})

test('CLI: context-pack 拒绝路径穿越任务 ID', () => {
  const result = run(['agent/scripts/context-pack.mjs', '--task', '../../etc'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /非法任务 ID/)
})