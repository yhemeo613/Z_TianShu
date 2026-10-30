import type { StoryCloseReason, StoryKind, StoryPri, StoryStatus } from '@tianshu/contracts'

export interface Story {
  id: number
  code: string
  productId: number
  kind: StoryKind
  title: string
  desc: string
  pri: StoryPri
  status: StoryStatus
  moduleId: number | null
  parentId: number | null
  estimate: number | null
  assignedTo: number | null
  /** 已关联任务数（task 模块接入后由对方维护；骨架期默认 0，测试可注入）。 */
  taskCount: number
  version: number
  closedReason: StoryCloseReason | null
  createdAt: number
  updatedAt: number
}

/** story_version 快照（docs/03 §3.2）：变更原因 + 字段快照，旧版本只读。 */
export interface StoryVersion {
  storyId: number
  version: number
  reason: string
  changedBy: number
  changedAt: number
  snapshot: StorySnapshot
}

export interface StorySnapshot {
  title: string
  desc: string
  pri: StoryPri
  moduleId: number | null
  parentId: number | null
  estimate: number | null
  assignedTo: number | null
}

export function snapshotOf(story: Story): StorySnapshot {
  return {
    title: story.title,
    desc: story.desc,
    pri: story.pri,
    moduleId: story.moduleId,
    parentId: story.parentId,
    estimate: story.estimate,
    assignedTo: story.assignedTo,
  }
}
