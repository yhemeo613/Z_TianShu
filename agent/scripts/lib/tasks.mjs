/** 任务工单加载、结构与状态机校验。零依赖，可被 board 与测试复用。 */

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { hasAnchor } from './anchors.mjs'

export const STATUSES = ['backlog', 'ready', 'in_progress', 'verify', 'review', 'done', 'blocked']

export const RISKS = ['low', 'normal', 'high']

export const TRANSITIONS = {
  backlog: ['ready'],
  ready: ['in_progress', 'backlog', 'blocked'],
  in_progress: ['verify', 'blocked'],
  verify: ['review', 'in_progress', 'blocked'],
  review: ['done', 'in_progress', 'blocked'],
  blocked: ['ready'],
  done: [],
}

const REQUIRED = [
  'id', 'title', 'phase', 'module', 'status', 'priority',
  'dependsOn', 'specRefs', 'scope', 'acceptance', 'verify', 'estimate',
]

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const ACTIVE_STATUSES = new Set(['in_progress', 'verify', 'review', 'done'])
const HEARTBEAT_MS = 90 * 60 * 1000

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim())
}

function isIso(value) {
  return typeof value === 'string' && ISO_RE.test(value) && !Number.isNaN(Date.parse(value))
}

/**
 * 读取任务文件。返回 {entries, tasks, errors}；entries 保留解析失败的文件。
 */
export function loadTasks(root) {
  const tasksDir = join(root, 'agent', 'tasks')
  const entries = []
  const errors = []

  if (!existsSync(tasksDir)) {
    errors.push(`任务目录不存在：${tasksDir}`)
    return { entries, tasks: new Map(), errors }
  }

  const files = readdirSync(tasksDir).filter((file) => file.endsWith('.json')).sort()
  for (const file of files) {
    try {
      entries.push({ file, data: JSON.parse(readFileSync(join(tasksDir, file), 'utf8')) })
    } catch (error) {
      errors.push(`${file}: JSON 解析失败 - ${error.message}`)
    }
  }

  const tasks = new Map()
  for (const entry of entries) {
    const id = entry.data?.id
    if (typeof id !== 'string' || !id) continue
    if (tasks.has(id)) {
      errors.push(`${entry.file}: 任务 ID 重复 "${id}"（已存在于 ${tasks.get(id).file}）`)
      continue
    }
    tasks.set(id, { ...entry.data, file: entry.file })
  }

  return { entries, tasks, errors }
}

function validateSpecRefs(task, file, root, errors, warnings) {
  if (!Array.isArray(task.specRefs) || task.specRefs.length === 0) {
    const message = `${file}: specRefs 为空`
    if (task.status === 'backlog') warnings.push(message)
    else errors.push(message)
    return
  }

  for (const ref of task.specRefs) {
    if (typeof ref !== 'string' || !ref.trim()) {
      errors.push(`${file}: specRefs 含非法项`)
      continue
    }
    const [path, anchor] = ref.split('#')
    if (!path.endsWith('.md')) {
      warnings.push(`${file}: specRef 不是 Markdown 文件 "${ref}"`)
      continue
    }
    const absolute = resolve(root, path)
    if (!existsSync(absolute)) {
      errors.push(`${file}: specRef 指向的文件不存在 "${path}"`)
      continue
    }
    if (anchor) {
      const markdown = readFileSync(absolute, 'utf8')
      if (!hasAnchor(markdown, anchor)) {
        warnings.push(`${file}: specRef 锚点未找到 "${ref}"`)
      }
    }
  }
}

function validateHistory(task, file, errors, warnings) {
  const history = task.history
  if (history === undefined) {
    if (task.status !== 'backlog') {
      warnings.push(`${file}: 非 backlog 任务缺少 history，状态流转不可审计`)
    }
    return
  }

  if (!Array.isArray(history) || history.length === 0) {
    errors.push(`${file}: history 必须是非空数组`)
    return
  }

  for (let index = 0; index < history.length; index++) {
    const entry = history[index]
    if (!entry || typeof entry !== 'object') {
      errors.push(`${file}: history[${index}] 必须是对象`)
      continue
    }
    if (!STATUSES.includes(entry.status)) {
      errors.push(`${file}: history[${index}] 非法状态 "${entry.status}"`)
    }
    if (!isIso(entry.at)) {
      errors.push(`${file}: history[${index}].at 必须是 UTC ISO 时间`)
    }
    if (index === 0) {
      if (entry.status !== 'backlog') warnings.push(`${file}: history 应从 backlog 开始`)
      continue
    }
    const previous = history[index - 1]?.status
    const allowed = TRANSITIONS[previous] || []
    if (STATUSES.includes(entry.status) && !allowed.includes(entry.status)) {
      errors.push(`${file}: 非法状态流转 ${previous} → ${entry.status}`)
    }
    if (isIso(history[index - 1]?.at) && isIso(entry.at) && entry.at < history[index - 1].at) {
      errors.push(`${file}: history 时间倒序（${history[index - 1].at} → ${entry.at}）`)
    }
  }

  const last = history[history.length - 1]
  if (last && last.status !== task.status) {
    errors.push(`${file}: history 末状态 ${last.status} 与 status ${task.status} 不一致`)
  }
}

function validateTaskShape(task, file, root, errors, warnings) {
  for (const key of REQUIRED) {
    if (task[key] === undefined) errors.push(`${file}: 缺少字段 "${key}"`)
  }

  if (task.status && !STATUSES.includes(task.status)) {
    errors.push(`${file}: 非法状态 "${task.status}"，允许：${STATUSES.join(' / ')}`)
  }

  if (typeof task.id === 'string') {
    const valid = /^P\d-\d{3}$/.test(task.id)
    if (!valid) {
      const message = `${file}: 任务 ID 应为 P<阶段>-<三位序号>，当前为 "${task.id}"`
      if (task.status === 'backlog') warnings.push(message)
      else errors.push(message)
    }
    if (task.id && file !== `${task.id}.json`) {
      errors.push(`${file}: 文件名应与 id 一致（${task.id}.json）`)
    }
  }

  if (typeof task.phase !== 'string' || !/^P[0-5]$/.test(task.phase)) {
    errors.push(`${file}: phase 必须是 P0–P5`)
  }
  if (typeof task.title !== 'string' || !task.title.trim()) {
    errors.push(`${file}: title 不能为空`)
  }
  if (typeof task.module !== 'string' || !task.module.trim()) {
    errors.push(`${file}: module 不能为空`)
  }
  if (!Number.isInteger(task.priority) || task.priority < 1 || task.priority > 9) {
    errors.push(`${file}: priority 必须是 1–9 的整数`)
  }
  if (typeof task.estimate !== 'string' || !/^\d+(\.\d+)?d$/.test(task.estimate)) {
    errors.push(`${file}: estimate 必须形如 "0.5d" / "2d"`)
  }

  if (!Array.isArray(task.dependsOn) || task.dependsOn.some((id) => typeof id !== 'string')) {
    errors.push(`${file}: dependsOn 必须是字符串数组`)
  } else if (task.dependsOn.includes(task.id)) {
    errors.push(`${file}: dependsOn 不能依赖自身`)
  }

  if (!task.scope || typeof task.scope !== 'object') {
    errors.push(`${file}: scope 必须是对象`)
  } else {
    if (!Array.isArray(task.scope.allow)) errors.push(`${file}: scope.allow 必须是数组`)
    if (!Array.isArray(task.scope.deny)) errors.push(`${file}: scope.deny 必须是数组`)
    if (task.status !== 'backlog' && Array.isArray(task.scope.allow) && task.scope.allow.length === 0) {
      errors.push(`${file}: 非 backlog 任务的 scope.allow 不能为空`)
    }
  }

  if (!Array.isArray(task.acceptance)) {
    errors.push(`${file}: acceptance 必须是数组`)
  } else {
    if (task.acceptance.some((item) => typeof item !== 'string' || !item.trim())) {
      errors.push(`${file}: acceptance 必须是非空字符串数组`)
    }
    const outOfRange = task.acceptance.length < 3 || task.acceptance.length > 8
    if (outOfRange) {
      const message = `${file}: acceptance 应为 3–8 条，当前 ${task.acceptance.length} 条`
      if (task.status === 'backlog') warnings.push(message)
      else errors.push(message)
    }
  }

  if (!Array.isArray(task.verify)) {
    errors.push(`${file}: verify 必须是数组`)
  } else {
    if (task.verify.some((item) => typeof item !== 'string' || !item.trim())) {
      errors.push(`${file}: verify 必须是非空字符串数组`)
    }
    if (task.status !== 'backlog' && task.verify.length === 0) {
      errors.push(`${file}: 非 backlog 任务的 verify 不能为空`)
    }
  }

  validateSpecRefs(task, file, root, errors, warnings)
  validateHistory(task, file, errors, warnings)

  if (task.owner !== undefined && (typeof task.owner !== 'string' || !task.owner.trim())) {
    errors.push(`${file}: owner 必须是非空字符串`)
  }
  if (task.attempts !== undefined && (!Number.isInteger(task.attempts) || task.attempts < 0)) {
    errors.push(`${file}: attempts 必须是非负整数`)
  }

  if (ACTIVE_STATUSES.has(task.status)) {
    if (typeof task.owner !== 'string' || !task.owner.trim()) {
      errors.push(`${file}: status=${task.status} 必须有 owner`)
    }
  }
  if (['in_progress', 'verify', 'review', 'done'].includes(task.status)) {
    if (!isIso(task.claimedAt)) {
      errors.push(`${file}: status=${task.status} 必须有合法 claimedAt（UTC ISO）`)
    }
  }
  if (task.status === 'done' && !isIso(task.completedAt)) {
    errors.push(`${file}: status=done 必须有合法 completedAt（UTC ISO）`)
  }

  if (task.status === 'blocked') {
    if (typeof task.notes !== 'string' || task.notes.trim().length < 20) {
      errors.push(`${file}: blocked 必须在 notes 写清失败命令/错误/已试方案/根因`)
    }
    if (!Number.isInteger(task.attempts) || task.attempts < 2) {
      warnings.push(`${file}: blocked 任务 attempts < 2，请确认是否已按失败处理规则重试`)
    }
  }

  if (task.approvals !== undefined && (typeof task.approvals !== 'object' || task.approvals === null)) {
    errors.push(`${file}: approvals 必须是对象`)
  }
  if (task.allowDependencyChanges !== undefined && typeof task.allowDependencyChanges !== 'boolean') {
    errors.push(`${file}: allowDependencyChanges 必须是布尔值`)
  }
  if (task.framework !== undefined && typeof task.framework !== 'boolean') {
    errors.push(`${file}: framework 必须是布尔值`)
  }
  if (task.risk !== undefined && !RISKS.includes(task.risk)) {
    errors.push(`${file}: risk 必须是 ${RISKS.join(' / ')}`)
  }
  if (task.acceptanceChecks !== undefined) {
    const checks = task.acceptanceChecks
    if (!Array.isArray(checks) || checks.length !== (Array.isArray(task.acceptance) ? task.acceptance.length : 0)) {
      errors.push(`${file}: acceptanceChecks 必须是数组且与 acceptance 等长`)
    } else if (checks.some((item) => typeof item !== 'string' || !item.trim())) {
      errors.push(`${file}: acceptanceChecks 必须是非空字符串数组`)
    }
  }
  if (task.budgetOverride !== undefined) {
    const override = task.budgetOverride
    const valid =
      override &&
      Number.isInteger(override.files) &&
      override.files > 0 &&
      Number.isInteger(override.lines) &&
      override.lines > 0 &&
      typeof override.reason === 'string' &&
      override.reason.trim().length >= 10 &&
      typeof override.approvedBy === 'string' &&
      override.approvedBy.trim().length > 0
    if (!valid) {
      errors.push(`${file}: budgetOverride 需要 files/lines 正整数、reason ≥10 字、approvedBy`)
    }
  }

  if (
    typeof task.status === 'string' &&
    task.status !== 'backlog' &&
    typeof task.module === 'string' &&
    task.module.trim() &&
    !existsSync(resolve(root, 'docs', 'modules', `${task.module}.md`))
  ) {
    warnings.push(`${file}: 模块文档 docs/modules/${task.module}.md 不存在`)
  }
}

function checkCycles(tasks, errors) {
  const color = new Map()

  function visit(id, stack) {
    color.set(id, 'gray')
    for (const dep of tasks.get(id)?.dependsOn || []) {
      if (!tasks.has(dep)) continue
      if (color.get(dep) === 'gray') {
        errors.push(`依赖环：${[...stack, id, dep].join(' → ')}`)
        continue
      }
      if (!color.has(dep)) visit(dep, [...stack, id])
    }
    color.set(id, 'black')
  }

  for (const id of tasks.keys()) {
    if (!color.has(id)) visit(id, [])
  }
}

export function depsDone(task, tasks) {
  return (task.dependsOn || []).every((id) => tasks.get(id)?.status === 'done')
}

export function isReady(task, tasks) {
  return task.status === 'ready' && depsDone(task, tasks)
}

/**
 * 全量校验。strict=true 时 warning 升级为 error（softWarnings 除外，例如心跳超时）。
 */
export function validateAll(tasks, { root, strict = false, maxWip = 1, now = Date.now() } = {}) {
  const errors = []
  const warnings = []
  const softWarnings = []

  for (const task of tasks.values()) {
    validateTaskShape(task, task.file, root, errors, warnings)
  }

  for (const task of tasks.values()) {
    for (const dep of task.dependsOn || []) {
      if (!tasks.has(dep)) {
        errors.push(`${task.file}: 依赖的任务不存在 "${dep}"`)
      }
    }
  }
  checkCycles(tasks, errors)

  for (const task of tasks.values()) {
    if (task.status && task.status !== 'backlog' && !depsDone(task, tasks)) {
      errors.push(`${task.file}: status=${task.status} 但依赖未全部 done`)
    }
  }

  const active = [...tasks.values()].filter((task) => task.status === 'in_progress')
  if (active.length > maxWip) {
    errors.push(`WIP 超限：${active.length} 个 in_progress（上限 ${maxWip}）：${active.map((t) => t.id).join(', ')}`)
  }

  for (const task of active) {
    if (isIso(task.claimedAt)) {
      const elapsed = now - Date.parse(task.claimedAt)
      if (elapsed > HEARTBEAT_MS) {
        softWarnings.push(
          `${task.file}: in_progress 已超过 ${Math.floor(elapsed / 60000)} 分钟，请确认是否释放任务`,
        )
      }
    }
  }

  if (strict && warnings.length > 0) {
    errors.push(...warnings.splice(0, warnings.length).map((warning) => `[strict] ${warning}`))
  }

  return { errors, warnings, softWarnings }
}