import { STORY_ERRORS } from '@tianshu/contracts'

export class StoryPolicyError extends Error {
  constructor(readonly code: string, readonly httpStatus: number) {
    super(code)
  }
}

/** 删除限制（docs/04 §4.6 规则 3）：已关联任务的需求不可删除，只能关闭。 */
export function assertDeletable(story: { taskCount: number }): void {
  if (story.taskCount > 0) {
    throw new StoryPolicyError(STORY_ERRORS.HAS_TASKS, 409)
  }
}

/** 需求必须归属一个产品且 moduleId 属于该产品（docs/04 §4.3 核心规则：需求必须归属一个产品）。 */
export function assertModuleBelongsTo(
  storyModuleId: number | null,
  moduleOwnerProductId: number | null,
  productId: number,
): void {
  if (storyModuleId === null) return
  if (moduleOwnerProductId !== productId) {
    throw new StoryPolicyError(STORY_ERRORS.MODULE_MISMATCH, 400)
  }
}

/** 父子需求必须同产品同 kind。 */
export function assertParentValid(
  parent: { productId: number; kind: string } | null,
  productId: number,
  kind: string,
): void {
  if (parent === null) return
  if (parent.productId !== productId || parent.kind !== kind) {
    throw new StoryPolicyError(STORY_ERRORS.PARENT_MISMATCH, 400)
  }
}
