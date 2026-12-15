/** 任务范围、预算、依赖与高风险路径审批的机器校验。 */

import { isImplicitPath, matchAny, normalizePath } from './glob.mjs'

export const DEFAULT_MAX_FILES = 8
export const DEFAULT_MAX_LINES = 400

/** 依赖清单/锁文件：改动即视为依赖变更，需要任务显式审批。 */
export const DEPENDENCY_FILES = [
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'requirements.txt',
  'requirements-dev.txt',
  'poetry.lock',
  'Pipfile.lock',
  'uv.lock',
  'Cargo.lock',
  'go.sum',
  'packages.lock.json',
  'Directory.Packages.props',
]

/** 高风险路径：需要 approvals.security 才能改动。 */
export const RISKY_PATTERNS = [
  { name: '数据迁移', regex: /(^|\/)(migrations?|migrate)\//i },
  { name: '数据库 schema', regex: /(^|\/)schema\.(prisma|sql|graphql)$/i },
  { name: 'SQL 脚本', regex: /\.sql$/i },
  { name: 'CI 工作流', regex: /(^|\/)\.github\/workflows\//i },
  { name: '基础设施', regex: /(^|\/)(infra|terraform|k8s|helm)\//i },
  { name: '权限/密钥目录', regex: /(^|\/)(secrets?|auth|permissions?)\//i },
]

function isDependencyFile(file) {
  const name = normalizePath(file).split('/').pop()
  return DEPENDENCY_FILES.some((known) => known.toLowerCase() === name.toLowerCase())
}

function riskyHits(file) {
  const target = normalizePath(file)
  return RISKY_PATTERNS.filter((p) => p.regex.test(target)).map((p) => p.name)
}

function validBudgetOverride(override) {
  return (
    override &&
    Number.isInteger(override.files) &&
    override.files > 0 &&
    Number.isInteger(override.lines) &&
    override.lines > 0 &&
    typeof override.reason === 'string' &&
    override.reason.trim().length >= 10 &&
    typeof override.approvedBy === 'string' &&
    override.approvedBy.trim().length > 0
  )
}

/**
 * @param {{task: object, files: string[], diffLines: number}} input
 * @returns {{errors: string[], warnings: string[], subjectFiles: string[]}}
 */
export function checkScope({ task, files, diffLines }) {
  const errors = []
  const warnings = []
  const scope = task.scope || {}
  const allow = Array.isArray(scope.allow) ? scope.allow : []
  const deny = Array.isArray(scope.deny) ? scope.deny : []

  const subjectFiles = (files || [])
    .map(normalizePath)
    .filter((file) => !isImplicitPath(file, task.id))

  for (const file of subjectFiles) {
    if (matchAny(file, deny)) {
      errors.push(`改动命中 deny 区域：${file}`)
      continue
    }
    if (!matchAny(file, allow)) {
      errors.push(`改动不在 scope.allow 内：${file}`)
    }
  }

  if (subjectFiles.length === 0) {
    warnings.push('未检测到任务改动（可能已在 main 上或尚未提交），跳过预算判断。')
  }

  const override = task.budgetOverride
  if (override && !validBudgetOverride(override)) {
    errors.push('budgetOverride 不完整：需要 files/lines 正整数、reason ≥10 字、approvedBy。')
  }
  const maxFiles = validBudgetOverride(override) ? override.files : DEFAULT_MAX_FILES
  const maxLines = validBudgetOverride(override) ? override.lines : DEFAULT_MAX_LINES

  if (subjectFiles.length > maxFiles) {
    errors.push(`改动文件 ${subjectFiles.length} 个，超过预算 ${maxFiles} 个。`)
  }
  if ((diffLines || 0) > maxLines) {
    errors.push(`diff ${diffLines || 0} 行，超过预算 ${maxLines} 行。`)
  }

  const dependencyFiles = subjectFiles.filter(isDependencyFile)
  if (dependencyFiles.length > 0) {
    if (task.allowDependencyChanges !== true) {
      errors.push(`依赖清单被改动但任务未声明 allowDependencyChanges：${dependencyFiles.join(', ')}`)
    } else if (!task.approvals || !String(task.approvals.dependencies || '').trim()) {
      errors.push('依赖变更缺少 approvals.dependencies 审批记录。')
    }
  }

  const risky = [...new Set(subjectFiles.flatMap(riskyHits))]
  if (risky.length > 0) {
    if (!task.approvals || !String(task.approvals.security || '').trim()) {
      errors.push(`高风险路径被改动但缺少 approvals.security（命中：${risky.join('、')}）。`)
    }
  }

  if (task.risk === 'low') {
    if (risky.length > 0) {
      errors.push(`risk=low 任务不得改动高风险路径（命中：${risky.join('、')}）；请提升 risk 或拆任务。`)
    }
    if (dependencyFiles.length > 0) {
      errors.push(`risk=low 任务不得改动依赖清单：${dependencyFiles.join(', ')}；请提升 risk。`)
    }
    if (subjectFiles.length > 2) {
      warnings.push(`risk=low 任务改动 ${subjectFiles.length} 个文件（建议 ≤2），请确认是否应提升 risk。`)
    }
  }

  return { errors, warnings, subjectFiles }
}