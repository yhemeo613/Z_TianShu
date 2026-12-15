/** 上下文包：按 specRefs 锚点精确抽取规格，附模块现状、scope 文件与 git 现场。 */

import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { slugify } from './anchors.mjs'
import { git, resolveBaseRef } from './git.mjs'
import { isImplicitPath, matchAny } from './glob.mjs'
import { estimateTokens } from './tokens.mjs'

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/
const FENCE_RE = /^\s*(```|~~~)/
const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_SCOPE_FILES = 60

/** 按标题切分 Markdown；代码围栏内的 # 行不算标题。 */
export function splitSections(markdown) {
  const lines = String(markdown ?? '').split(/\r?\n/)
  const headings = []
  let inFence = false
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (FENCE_RE.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = HEADING_RE.exec(line)
    if (!match) continue
    headings.push({
      level: match[1].length,
      title: match[2].trim(),
      slug: slugify(match[2].trim()),
      start: index,
    })
  }

  return headings.map((heading, index) => {
    let end = lines.length
    for (let next = index + 1; next < headings.length; next++) {
      if (headings[next].level <= heading.level) {
        end = headings[next].start
        break
      }
    }
    return { ...heading, end, content: lines.slice(heading.start, end).join('\n').trimEnd() }
  })
}

function normalizeAnchor(anchor) {
  let value = String(anchor || '')
  if (value.startsWith('#')) value = value.slice(1)
  try {
    value = decodeURIComponent(value)
  } catch {
    // 保留原样，交给 slug 匹配
  }
  return value ? slugify(value) : ''
}

/** 抽取指定锚点的章节；anchor 为空时返回全文，找不到返回 null。 */
export function extractSection(markdown, anchor) {
  const target = normalizeAnchor(anchor)
  if (!target) return String(markdown ?? '')
  const section = splitSections(markdown).find((item) => item.slug === target)
  return section ? section.content : null
}

/** 按标题关键词抽取多个章节并拼接；用于模块文档的“实现状态/已知限制”。 */
export function extractSectionsByKeywords(markdown, keywords = []) {
  const patterns = keywords.map((keyword) => (keyword instanceof RegExp ? keyword : new RegExp(keyword)))
  const picked = []
  const seen = new Set()
  for (const section of splitSections(markdown)) {
    if (!patterns.some((pattern) => pattern.test(section.title))) continue
    if (seen.has(section.start)) continue
    seen.add(section.start)
    picked.push(section.content)
  }
  return picked.join('\n\n')
}

function countLines(path) {
  try {
    if (statSync(path).size > MAX_FILE_BYTES) return 0
    const text = readFileSync(path, 'utf8')
    if (text.includes('\0') || text === '') return 0
    return text.split(/\r?\n/).length - (text.endsWith('\n') ? 1 : 0)
  } catch {
    return 0
  }
}

function splitNul(output) {
  return String(output || '')
    .split('\0')
    .map((item) => item.trim())
    .filter(Boolean)
}

/** 列出 task.scope.allow 内、deny 外、且未被隐式排除的当前文件。 */
export function listScopeFiles(root, task) {
  const allow = Array.isArray(task?.scope?.allow) ? task.scope.allow : []
  const deny = Array.isArray(task?.scope?.deny) ? task.scope.deny : []
  const files = new Set()

  for (const args of [
    ['ls-files', '-z'],
    ['ls-files', '--others', '--exclude-standard', '-z'],
  ]) {
    const result = git(args, root)
    if (result.status !== 0) continue
    for (const file of splitNul(result.stdout)) files.add(file.replace(/\\/g, '/'))
  }

  const matched = [...files]
    .filter((file) => !isImplicitPath(file, task.id))
    .filter((file) => matchAny(file, allow) && !matchAny(file, deny))
    .sort()

  const entries = matched.map((file) => ({ path: file, lines: countLines(resolve(root, file)) }))
  const totalLines = entries.reduce((sum, entry) => sum + entry.lines, 0)
  return {
    entries: entries.slice(0, MAX_SCOPE_FILES),
    total: entries.length,
    totalLines,
    truncated: entries.length > MAX_SCOPE_FILES,
  }
}

function gitText(root, args) {
  const result = git(args, root)
  return result.status === 0 ? String(result.stdout || '').trim() : ''
}

function clipped(text, maxLines) {
  const lines = String(text || '').split(/\r?\n/)
  if (lines.length <= maxLines) return lines
  return [...lines.slice(0, maxLines), `…（已截断，共 ${lines.length} 行）`]
}

/**
 * 构建 Markdown 上下文包。只做确定性抽取，不改写规格原文。
 * @returns {{markdown: string, tokens: number, chars: number, warnings: string[], stats: object}}
 */
export function buildContextPack({ root, task, tasks = new Map() }) {
  const warnings = []
  const body = []

  body.push(`## 任务`)
  body.push(
    [
      `- ID：${task.id}`,
      `- 标题：${task.title}`,
      `- 状态：${task.status} · 模块：${task.module} · 阶段：${task.phase} · 优先级：${task.priority}`,
      `- 估算：${task.estimate} · owner：${task.owner || '（未写）'} · attempts：${task.attempts ?? 0}`,
      `- risk：${task.risk || 'normal（默认）'}`,
    ].join('\n'),
  )

  if (task.dependsOn?.length) {
    const deps = task.dependsOn
      .map((id) => `${id}（${tasks.get(id)?.status || '不存在'}）`)
      .join('、')
    body.push(`- 依赖：${deps}`)
  } else {
    body.push('- 依赖：无')
  }

  body.push('\n## 验收（acceptance）')
  task.acceptance.forEach((item, index) => {
    const check = task.acceptanceChecks?.[index]
    body.push(`${index + 1}. ${item}${check ? `\n   - 证据线索：${check}` : ''}`)
  })

  body.push('\n## 验证命令（verify）')
  body.push('```bash')
  body.push(...(task.verify || []).map((command) => command))
  body.push('```')

  body.push('\n## 规格摘录（仅 specRefs 章节）')
  for (const ref of task.specRefs || []) {
    const hashIndex = ref.indexOf('#')
    const path = hashIndex >= 0 ? ref.slice(0, hashIndex) : ref
    const anchor = hashIndex >= 0 ? ref.slice(hashIndex + 1) : ''
    const absolute = resolve(root, path)
    body.push(`\n### ${ref}`)
    if (!existsSync(absolute)) {
      warnings.push(`specRef 文件不存在：${path}`)
      body.push('（文件不存在，已跳过）')
      continue
    }
    const markdown = readFileSync(absolute, 'utf8')
    const section = extractSection(markdown, anchor)
    if (section === null) {
      warnings.push(`specRef 锚点未找到：${ref}（回退前 60 行）`)
      body.push(clipped(markdown, 60).join('\n'))
    } else {
      body.push(section)
    }
  }

  body.push('\n## 模块现状（docs/modules）')
  const moduleDoc = resolve(root, 'docs', 'modules', `${task.module}.md`)
  if (!existsSync(moduleDoc)) {
    warnings.push(`模块文档不存在：docs/modules/${task.module}.md`)
    body.push('（模块文档不存在）')
  } else {
    const markdown = readFileSync(moduleDoc, 'utf8')
    const picked = extractSectionsByKeywords(markdown, [
      /实现状态/,
      /已实现能力/,
      /接口清单/,
      /已知限制/,
      /设计决策/,
    ])
    body.push(picked || clipped(markdown, 120).join('\n'))
  }

  body.push('\n## 改动范围（scope）')
  body.push(`- allow：${(task.scope?.allow || []).join('、') || '（空）'}`)
  body.push(`- deny：${(task.scope?.deny || []).join('、') || '（空）'}`)
  const scopeFiles = listScopeFiles(root, task)
  body.push(
    `- 当前 scope 内文件：${scopeFiles.total} 个，合计约 ${scopeFiles.totalLines} 行` +
      (scopeFiles.truncated ? `（仅列前 ${MAX_SCOPE_FILES} 个）` : ''),
  )
  for (const entry of scopeFiles.entries) body.push(`  - ${entry.path}（${entry.lines} 行）`)

  body.push('\n## Git 现场')
  body.push(`- 分支：${gitText(root, ['rev-parse', '--abbrev-ref', 'HEAD']) || '（未知）'}`)
  const log = gitText(root, ['log', '-5', '--oneline'])
  body.push('- 最近提交：')
  body.push('```text')
  body.push(...(log ? clipped(log, 5) : ['（无）']))
  body.push('```')
  const base = resolveBaseRef(root)
  const stat = base ? gitText(root, ['diff', '--stat', base]) : gitText(root, ['status', '--short'])
  body.push(`- 相对 ${base || '工作区'} 的改动统计：`)
  body.push('```text')
  body.push(...(stat ? clipped(stat, 40) : ['（无改动）']))
  body.push('```')

  if (warnings.length) {
    body.push('\n## 生成警告')
    for (const warning of warnings) body.push(`- ${warning}`)
  }

  const content = body.join('\n').trim() + '\n'
  const header = [
    `# Context Pack · ${task.id}`,
    '',
    '> 估算 token：__TOKENS__ · 生成：' + new Date().toISOString(),
    '> 只读本文件 + 按需源码；禁止通读 docs/ 或整个仓库。',
    '',
  ].join('\n')

  const draft = header + content
  const tokens = estimateTokens(draft)
  const markdown = draft.replace('__TOKENS__', String(tokens))
  return {
    markdown,
    tokens: estimateTokens(markdown),
    chars: markdown.length,
    warnings,
    stats: {
      specRefs: task.specRefs?.length || 0,
      scopeFiles: scopeFiles.total,
      scopeLines: scopeFiles.totalLines,
    },
  }
}