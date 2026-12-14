/** git 只读辅助：解析基线、收集改动文件与 diff 行数。 */

import { spawnSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { normalizePath } from './glob.mjs'

export function git(args, cwd) {
  return spawnSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

function splitNul(output) {
  return String(output || '')
    .split('\0')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function resolveBaseRef(cwd) {
  for (const ref of ['origin/main', 'main']) {
    const result = git(['rev-parse', '--verify', '--quiet', ref], cwd)
    if (result.status === 0) return ref
  }
  return null
}

function countFileLines(path) {
  try {
    if (statSync(path).size > 2 * 1024 * 1024) return 0
    const text = readFileSync(path, 'utf8')
    if (text.includes('\0')) return 0
    if (text === '') return 0
    return text.split(/\r?\n/).length - (text.endsWith('\n') ? 1 : 0)
  } catch {
    return 0
  }
}

/**
 * 收集相对 base 的全部改动：已提交 + 暂存 + 工作区 + 未跟踪。
 * base 为空（无 main）时只统计未跟踪文件。
 */
export function collectChanges(cwd, base) {
  const files = new Set()
  let diffLines = 0
  const warnings = []

  if (base) {
    const names = git(['diff', '--name-only', '-z', base, '--'], cwd)
    if (names.status === 0) {
      for (const file of splitNul(names.stdout)) files.add(normalizePath(file))
    } else {
      warnings.push(`无法读取 git diff（${base}）：${names.stderr.trim()}`)
    }

    const numstat = git(['diff', '--numstat', base, '--'], cwd)
    if (numstat.status === 0) {
      for (const line of String(numstat.stdout || '').split(/\r?\n/)) {
        const [added, deleted] = line.split('\t')
        if (!added || !deleted) continue
        if (added === '-' || deleted === '-') continue
        diffLines += Number(added) + Number(deleted)
      }
    }
  } else {
    warnings.push('未找到 origin/main 或 main，跳过已提交差异，只检查未跟踪文件。')
  }

  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z'], cwd)
  if (untracked.status === 0) {
    for (const file of splitNul(untracked.stdout)) {
      const normalized = normalizePath(file)
      files.add(normalized)
      diffLines += countFileLines(resolve(cwd, normalized))
    }
  }

  return { base, files: [...files].sort(), diffLines, warnings }
}