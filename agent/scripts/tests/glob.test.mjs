import test from 'node:test'
import assert from 'node:assert/strict'
import { compileGlob, isImplicitPath, matchAny } from '../lib/glob.mjs'

test('glob: * 不跨目录', () => {
  assert.equal(compileGlob('src/*.js').test('src/a.js'), true)
  assert.equal(compileGlob('src/*.js').test('src/nested/a.js'), false)
})

test('glob: ** 跨任意层级，包括零层', () => {
  assert.equal(compileGlob('src/**').test('src/a/b.js'), true)
  assert.equal(compileGlob('**/*.md').test('README.md'), true)
  assert.equal(compileGlob('**/*.md').test('docs/a/b.md'), true)
  assert.equal(compileGlob('a/**/b').test('a/b'), true)
  assert.equal(compileGlob('a/**/b').test('a/x/y/b'), true)
})

test('glob: ? 与特殊字符转义', () => {
  assert.equal(compileGlob('a?.js').test('ab.js'), true)
  assert.equal(compileGlob('a?.js').test('abc.js'), false)
  assert.equal(compileGlob('a+b.js').test('a+b.js'), true)
})

test('matchAny: 多模式与路径归一化', () => {
  assert.equal(matchAny('src\\a.ts', ['tests/**', 'src/**/*.ts']), true)
  assert.equal(matchAny('src/a.js', ['src/**/*.ts']), false)
})

test('isImplicitPath: 任务文件与证据目录不计入范围预算', () => {
  assert.equal(isImplicitPath('agent/tasks/P1-001.json', 'P1-001'), true)
  assert.equal(isImplicitPath('agent/runs/P1-001/gate-latest.json', 'P1-001'), true)
  assert.equal(isImplicitPath('agent/tasks/P1-002.json', 'P1-001'), false)
})