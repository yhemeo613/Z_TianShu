import test from 'node:test'
import assert from 'node:assert/strict'
import { extractSection, extractSectionsByKeywords, splitSections } from '../lib/context.mjs'
import { estimateTokens } from '../lib/tokens.mjs'

const MARKDOWN = [
  '# 规格',
  '',
  '## 2. 门禁契约',
  '门禁正文',
  '### 2.1 子章节',
  '子章节正文',
  '## 3. 其他',
  '其他正文',
].join('\n')

test('context: 按锚点抽取章节，遇到同级标题停止', () => {
  const section = extractSection(MARKDOWN, '2-门禁契约')
  assert.ok(section.includes('门禁正文'))
  assert.ok(section.includes('子章节正文'))
  assert.equal(section.includes('其他正文'), false)
})

test('context: 锚点支持 # 前缀与 URL 编码，找不到返回 null', () => {
  assert.ok(extractSection(MARKDOWN, '#2-门禁契约')?.includes('门禁正文'))
  assert.ok(extractSection(MARKDOWN, encodeURIComponent('2-门禁契约'))?.includes('门禁正文'))
  assert.equal(extractSection(MARKDOWN, '不存在'), null)
  assert.equal(extractSection(MARKDOWN, ''), MARKDOWN)
})

test('context: 代码围栏内的 # 行不算标题', () => {
  const markdown = ['## A', '```md', '# 不是标题', '```', 'A 正文', '## B', 'B 正文'].join('\n')
  const sections = splitSections(markdown)
  assert.deepEqual(sections.map((section) => section.title), ['A', 'B'])
  const section = extractSection(markdown, 'a')
  assert.ok(section.includes('不是标题'))
  assert.equal(section.includes('B 正文'), false)
})

test('context: 关键词抽取模块文档章节', () => {
  const markdown = ['## 1. 定位', '定位正文', '## 2. 已实现能力', '能力正文', '## 5. 已知限制', '限制正文'].join('\n')
  const picked = extractSectionsByKeywords(markdown, [/已实现能力/, /已知限制/])
  assert.ok(picked.includes('能力正文'))
  assert.ok(picked.includes('限制正文'))
  assert.equal(picked.includes('定位正文'), false)
})

test('context: token 估算随内容增长，中文高于同长度英文', () => {
  assert.equal(estimateTokens(''), 0)
  assert.ok(estimateTokens('中文内容') > 0)
  assert.ok(estimateTokens('中文内容中文内容') > estimateTokens('中文内容'))
  assert.ok(estimateTokens('这是一个中文句子，包含更多中文内容') > estimateTokens('this is an english sentence'))
})