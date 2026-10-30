import { STORY_ERRORS } from '@tianshu/contracts'
import type { StoryStatus } from '@tianshu/contracts'

/** 状态机（docs/03 §4.1 mermaid）：唯一合法流转表。 */
const TRANSITIONS: Record<StoryStatus, StoryStatus[]> = {
  draft: ['reviewing'],
  reviewing: ['active', 'draft'],
  active: ['changed', 'closed'],
  changed: ['reviewing', 'closed'],
  closed: ['active'],
}

export type StoryEvent = 'submit' | 'approve' | 'reject' | 'change' | 'close' | 'activate'

/** 事件 → 目标状态（review 按 result 分流 approve/reject）。 */
const EVENT_TARGET: Record<StoryEvent, { to: StoryStatus; guard: (from: StoryStatus) => boolean }> = {
  submit: { to: 'reviewing', guard: (from) => TRANSITIONS[from].includes('reviewing') },
  approve: { to: 'active', guard: (from) => TRANSITIONS[from].includes('active') },
  reject: { to: 'draft', guard: (from) => TRANSITIONS[from].includes('draft') },
  change: { to: 'changed', guard: (from) => TRANSITIONS[from].includes('changed') },
  close: { to: 'closed', guard: (from) => TRANSITIONS[from].includes('closed') },
  activate: { to: 'active', guard: (from) => TRANSITIONS[from].includes('active') },
}

export class StoryTransitionError extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

/** 非法流转抛 STORY_STATUS_INVALID；调用方须保证失败不落库。 */
export function transition(from: StoryStatus, event: StoryEvent): StoryStatus {
  const rule = EVENT_TARGET[event]
  if (!rule.guard(from)) throw new StoryTransitionError(STORY_ERRORS.STATUS_INVALID)
  return rule.to
}

/** 可编辑状态：draft / active / changed（reviewing 评审中、closed 关闭只读）。 */
export function assertEditable(status: StoryStatus): void {
  if (status === 'closed') throw new StoryTransitionError(STORY_ERRORS.CLOSED_READONLY)
  if (status === 'reviewing') throw new StoryTransitionError(STORY_ERRORS.STATUS_INVALID)
}
