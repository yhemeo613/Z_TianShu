import { z } from 'zod'

/** 需求种类：epic/requirement/story 共用 story 表，kind 区分（docs/03 §3.2 实现建议）。 */
export const storyKindEnum = z.enum(['story', 'epic', 'requirement'])
export type StoryKind = z.infer<typeof storyKindEnum>

/** 状态机（docs/03 §4.1）：draft → reviewing → active → changed → closed，closed 可激活。 */
export const storyStatusEnum = z.enum(['draft', 'reviewing', 'active', 'changed', 'closed'])
export type StoryStatus = z.infer<typeof storyStatusEnum>

/** 关闭原因枚举（docs/04 §4.6 规则 6，可配置预留）。 */
export const storyCloseReasonEnum = z.enum(['done', 'duplicate', 'notnow', 'postpone', 'cancel'])
export type StoryCloseReason = z.infer<typeof storyCloseReasonEnum>

/** 优先级 1（最高）–4。 */
export const storyPriEnum = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])
export type StoryPri = z.infer<typeof storyPriEnum>

export const createStorySchema = z.object({
  kind: storyKindEnum.default('story'),
  title: z.string().min(1).max(128),
  desc: z.string().max(5000).optional(),
  pri: storyPriEnum.default(3),
  moduleId: z.number().int().positive().nullable().default(null),
  parentId: z.number().int().positive().nullable().default(null),
  estimate: z.number().min(0).max(999).optional(),
  assignedTo: z.number().int().positive().nullable().default(null),
})

export type CreateStoryInput = z.infer<typeof createStorySchema>

export const updateStorySchema = z.object({
  title: z.string().min(1).max(128).optional(),
  desc: z.string().max(5000).optional(),
  pri: storyPriEnum.optional(),
  moduleId: z.number().int().positive().nullable().optional(),
  parentId: z.number().int().positive().nullable().optional(),
  estimate: z.number().min(0).max(999).optional(),
  assignedTo: z.number().int().positive().nullable().optional(),
})

export type UpdateStoryInput = z.infer<typeof updateStorySchema>

export const storyQuerySchema = z.object({
  kind: storyKindEnum.optional(),
  status: storyStatusEnum.optional(),
  pri: z.coerce.number().int().min(1).max(4).optional(),
  assignedTo: z.coerce.number().int().positive().optional(),
  moduleId: z.coerce.number().int().positive().optional(),
})

export type StoryQuery = z.infer<typeof storyQuerySchema>

export const reviewStorySchema = z.object({
  result: z.enum(['approve', 'reject']),
  opinion: z.string().max(1000).optional(),
})

export const changeStorySchema = z.object({
  reason: z.string().min(1).max(500),
  patch: updateStorySchema,
})

export const closeStorySchema = z.object({
  reason: storyCloseReasonEnum,
})

export interface StoryView {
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
  taskCount: number
  version: number
  closedReason: StoryCloseReason | null
  createdAt: string
  updatedAt: string
}

export interface StoryVersionView {
  storyId: number
  version: number
  reason: string
  changedBy: number
  changedAt: string
  snapshot: Record<string, unknown>
}

/** 需求域错误码（BIZ 2000–2999，docs/06 §10.1）。 */
export const STORY_ERRORS = {
  NOT_FOUND: 'STORY_NOT_FOUND',
  STATUS_INVALID: 'STORY_STATUS_INVALID',
  CLOSED_READONLY: 'STORY_CLOSED_READONLY',
  HAS_TASKS: 'STORY_HAS_TASKS',
  MODULE_MISMATCH: 'STORY_MODULE_MISMATCH',
  VERSION_NOT_FOUND: 'STORY_VERSION_NOT_FOUND',
  PARENT_MISMATCH: 'STORY_PARENT_MISMATCH',
} as const
