/** 零依赖密钥扫描：只报告位置与类型，不输出密钥内容。 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { git } from './git.mjs'

const SKIP_DIRS = new Set(['.git', 'node_modules', '.mimosa', '.worktrees', 'data', 'dist', 'build', 'coverage'])
const SKIP_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.pdf', '.zip', '.gz', '.tar',
  '.rar', '.7z', '.woff', '.woff2', '.ttf', '.eot', '.mp3', '.mp4', '.mov', '.parquet',
  '.pyc', '.pyo', '.class', '.jar', '.exe', '.dll', '.so', '.dylib', '.bin',
])
const MAX_BYTES = 2 * 1024 * 1024

const PATTERNS = [
  { name: 'private-key', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { name: 'aws-access-key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'github-token', regex: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  { name: 'google-api-key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'slack-token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'stripe-key', regex: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/ },
  { name: 'npm-token', regex: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { name: 'telegram-bot-token', regex: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/ },
  { name: 'jwt', regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  {
    name: 'generic-secret',
    regex: /(?:api[_-]?key|secret|token|passwd|password|access[_-]?key)\s*[:=]\s*["']?([A-Za-z0-9_\-./+=]{24,})["']?/i,
    capture: 1,
  },
]

const PLACEHOLDER = /(example|sample|placeholder|change[_-]?me|your[_-]?|dummy|fake|redacted|xxx+|\*{3,}|\.{3,}|<[^>]+>|\$\{)/i

function shannonEntropy(value) {
  const counts = new Map()
  for (const ch of value) counts.set(ch, (counts.get(ch) || 0) + 1)
  let entropy = 0
  for (const count of counts.values()) {
    const p = count / value.length
    entropy -= p * Math.log2(p)
  }
  return entropy
}

function isLikelyPlaceholder(value) {
  return PLACEHOLDER.test(value) || /^(.)\1+$/.test(value)
}

/** 扫描单段文本，返回 {line, name} 列表。 */
export function scanText(text, filename = '<text>') {
  const findings = []
  const lines = String(text).split(/\r?\n/)
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (!line) continue
    for (const pattern of PATTERNS) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags)
      const match = regex.exec(line)
      if (!match) continue
      if (pattern.capture) {
        const value = match[pattern.capture]
        if (!value || isLikelyPlaceholder(value) || shannonEntropy(value) < 3.5) continue
      }
      findings.push({ file: filename, line: index + 1, name: pattern.name })
      break
    }
  }
  return findings
}

function listFiles(root) {
  const result = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root)
  if (result.status === 0) {
    return String(result.stdout || '')
      .split('\0')
      .map((s) => s.trim())
      .filter(Boolean)
  }

  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(resolve(dir, entry.name))
      } else {
        files.push(resolve(dir, entry.name))
      }
    }
  }
  walk(root)
  return files.map((file) => file.replace(/\\/g, '/').replace(root.replace(/\\/g, '/') + '/', ''))
}

function shouldSkip(file) {
  const normalized = file.replace(/\\/g, '/')
  const segments = normalized.split('/')
  if (segments.some((segment) => SKIP_DIRS.has(segment))) return true
  const dot = normalized.lastIndexOf('.')
  if (dot >= 0 && SKIP_EXTENSIONS.has(normalized.slice(dot).toLowerCase())) return true
  return false
}

/** 扫描仓库（git 跟踪 + 未跟踪且未被忽略的文件）。 */
export function scanRepository(root) {
  const findings = []
  const errors = []
  let filesScanned = 0

  for (const file of listFiles(root)) {
    if (shouldSkip(file)) continue
    const absolute = resolve(root, file)
    try {
      const stat = statSync(absolute)
      if (!stat.isFile() || stat.size > MAX_BYTES) continue
      const text = readFileSync(absolute, 'utf8')
      if (text.includes('\0')) continue
      filesScanned++
      findings.push(...scanText(text, file))
    } catch (error) {
      errors.push(`无法读取 ${file}：${error.message}`)
    }
  }

  return { filesScanned, findings, errors }
}