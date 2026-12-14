/** 极简 glob 匹配：支持 **、*、?，路径统一为 / 分隔。零依赖。 */

export function normalizePath(p) {
  return String(p).replace(/\\/g, '/').replace(/^\.\//, '')
}

const SPECIAL = new Set(['\\', '^', '$', '+', '.', '(', ')', '|', '{', '}', '[', ']'])

export function compileGlob(pattern) {
  const p = normalizePath(pattern)
  let re = '^'
  for (let i = 0; i < p.length; i++) {
    const c = p[i]
    if (c === '*') {
      if (p[i + 1] === '*') {
        i++
        if (p[i + 1] === '/') {
          i++
          re += '(?:.*/)?'
        } else {
          re += '.*'
        }
      } else {
        re += '[^/]*'
      }
    } else if (c === '?') {
      re += '[^/]'
    } else if (SPECIAL.has(c)) {
      re += '\\' + c
    } else {
      re += c
    }
  }
  return new RegExp(re + '$')
}

export function matchAny(file, patterns) {
  const target = normalizePath(file)
  return (patterns || []).some((pattern) => compileGlob(pattern).test(target))
}

export function isImplicitPath(file, taskId) {
  const target = normalizePath(file)
  return (
    target === `agent/tasks/${taskId}.json` ||
    target.startsWith(`agent/runs/${taskId}/`)
  )
}