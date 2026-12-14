import test from 'node:test'
import assert from 'node:assert/strict'
import { extractAnchors, hasAnchor, slugify } from '../lib/anchors.mjs'

test('slugify: 标题转 GitHub 风格锚点', () => {
  assert.equal(slugify('4. 任务协议'), '4-任务协议')
  assert.equal(slugify('02 · 多语言挂载指南'), '02-多语言挂载指南')
  assert.equal(slugify('API / 契约（v2）'), 'api-契约v2')
})

test('extractAnchors: 只收集标题', () => {
  const anchors = extractAnchors('# 一\n正文\n## 2. 门禁接口契约\n### code()')
  assert.equal(anchors.has('一'), true)
  assert.equal(anchors.has('2-门禁接口契约'), true)
  assert.equal(anchors.has('code'), true)
})

test('hasAnchor: 支持 # 前缀与 URL 编码', () => {
  const markdown = '## 2. 门禁接口契约'
  assert.equal(hasAnchor(markdown, '#2-门禁接口契约'), true)
  assert.equal(hasAnchor(markdown, encodeURIComponent('2-门禁接口契约')), true)
  assert.equal(hasAnchor(markdown, '不存在'), false)
  assert.equal(hasAnchor(markdown, ''), true)
})