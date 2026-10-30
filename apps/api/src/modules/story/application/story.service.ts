import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { PRODUCT_ERRORS, STORY_ERRORS } from '@tianshu/contracts'
import type { StoryView, StoryVersionView } from '@tianshu/contracts'
import type { CreateStoryInput, StoryCloseReason, StoryQuery, UpdateStoryInput } from '@tianshu/contracts'

import { AUTH_AUDIT_STORE } from '../../identity/identity.tokens'
import type { AuditStorePort } from '../../identity/domain/auth.session'
import type { AuthedUser } from '../../../common/decorators/current-user.decorator'
import { PRODUCT_MEMBER_REPO, PRODUCT_MODULE_REPO, PRODUCT_REPO } from '../../product/product.tokens'
import type { ProductMemberRepositoryPort, ProductModuleRepositoryPort, ProductRepositoryPort } from '../../product/domain/product.repository'
import { DomainError, assertCanView, assertStoryCreatable } from '../../product/domain/product.policy'
import { StoryPolicyError, assertDeletable, assertModuleBelongsTo, assertParentValid } from '../domain/story.policy'
import { StoryTransitionError, transition } from '../domain/story.status'
import type { StoryEvent } from '../domain/story.status'
import type { StoryRepositoryPort, StoryVersionRepositoryPort } from '../domain/story.repository'
import { snapshotOf, type Story } from '../domain/story.entity'
import { STORY_REPO, STORY_VERSION_REPO } from '../story.tokens'

const STORY_AUDIT = {
  CREATED: 'story.created',
  UPDATED: 'story.updated',
  SUBMITTED: 'story.submitted_for_review',
  REVIEWED: 'story.reviewed',
  CHANGED: 'story.changed',
  CLOSED: 'story.closed',
  ACTIVATED: 'story.activated',
  DELETED: 'story.deleted',
} as const

/** 跨模块复用（工单 notes 已记录）：注入产品域导出的仓储 token + 纯策略函数。 */
@Injectable()
export class StoryService {
  constructor(
    @Inject(STORY_REPO) private readonly stories: StoryRepositoryPort,
    @Inject(STORY_VERSION_REPO) private readonly versions: StoryVersionRepositoryPort,
    @Inject(PRODUCT_REPO) private readonly products: ProductRepositoryPort,
    @Inject(PRODUCT_MEMBER_REPO) private readonly productMembers: ProductMemberRepositoryPort,
    @Inject(PRODUCT_MODULE_REPO) private readonly modules: ProductModuleRepositoryPort,
    @Inject(AUTH_AUDIT_STORE) private readonly audit: AuditStorePort,
  ) {}

  async create(user: AuthedUser, productId: number, input: CreateStoryInput): Promise<StoryView> {
    const product = await this.products.findById(productId)
    if (!product) throw new NotFoundException(PRODUCT_ERRORS.NOT_FOUND)
    // 关闭后只读：不可新增需求（docs/04 §4.6 核心规则）
    try {
      assertStoryCreatable(product)
    } catch (err) {
      if (err instanceof DomainError) throw new ConflictException(err.code)
      throw err
    }

    if (input.parentId !== null) {
      const parent = await this.stories.findById(input.parentId)
      if (!parent) throw new NotFoundException(STORY_ERRORS.NOT_FOUND)
      try {
        assertParentValid(parent, productId, input.kind)
      } catch (err) {
        if (err instanceof StoryPolicyError) throw new BadRequestException(err.code)
        throw err
      }
    }

    if (input.moduleId !== null) {
      const node = await this.modules.findById(input.moduleId)
      try {
        assertModuleBelongsTo(input.moduleId, node?.productId ?? null, productId)
      } catch (err) {
        if (err instanceof StoryPolicyError) throw new BadRequestException(err.code)
        throw err
      }
    }

    const seq = await this.stories.nextSeq(productId)
    const now = Date.now()
    const story = await this.stories.create({
      code: `${product.code.toUpperCase()}-S-${seq}`,
      productId,
      kind: input.kind,
      title: input.title,
      desc: input.desc ?? '',
      pri: input.pri,
      status: 'draft',
      moduleId: input.moduleId,
      parentId: input.parentId,
      estimate: input.estimate ?? null,
      assignedTo: input.assignedTo,
      taskCount: 0,
      version: 1,
      closedReason: null,
      createdAt: now,
      updatedAt: now,
    })
    await this.versions.create({
      storyId: story.id,
      version: 1,
      reason: 'created',
      changedBy: user.userId,
      changedAt: now,
      snapshot: snapshotOf(story),
    })
    await this.audit.append({
      action: STORY_AUDIT.CREATED,
      userId: user.userId,
      account: user.account,
      ip: null,
      at: now,
      detail: { storyId: story.id, code: story.code },
    })
    return this.toView(story)
  }

  /** 列表：状态/优先级/负责人/模块筛选，返回含 parentId 的平铺（树形由前端组装）（验收 7）。 */
  async list(user: AuthedUser, productId: number, query: StoryQuery): Promise<StoryView[]> {
    await this.assertProductVisible(user, productId)
    const list = await this.stories.listByProduct(productId, query)
    return list.map((s) => this.toView(s))
  }

  async get(user: AuthedUser, id: number): Promise<StoryView> {
    return this.toView(await this.getVisible(user, id))
  }

  /** 编辑（验收 5）：关闭后不可编辑（400），激活后恢复；父子/模块归属校验复用域策略。 */
  async update(user: AuthedUser, id: number, input: UpdateStoryInput): Promise<StoryView> {
    const story = await this.getVisible(user, id)
    try {
      assertEditableOf(story.status)
    } catch (err) {
      if (err instanceof StoryTransitionError) throw new BadRequestException(err.code)
      throw err
    }
    if (input.parentId !== undefined && input.parentId !== null) {
      const parent = await this.stories.findById(input.parentId)
      if (!parent) throw new NotFoundException(STORY_ERRORS.NOT_FOUND)
      try {
        assertParentValid(parent, story.productId, story.kind)
      } catch (err) {
        if (err instanceof StoryPolicyError) throw new BadRequestException(err.code)
        throw err
      }
    }
    if (input.moduleId !== undefined && input.moduleId !== null) {
      const node = await this.modules.findById(input.moduleId)
      try {
        assertModuleBelongsTo(input.moduleId, node?.productId ?? null, story.productId)
      } catch (err) {
        if (err instanceof StoryPolicyError) throw new BadRequestException(err.code)
        throw err
      }
    }
    Object.assign(story, input, { updatedAt: Date.now() })
    await this.stories.update(story)
    await this.audit.append({
      action: STORY_AUDIT.UPDATED,
      userId: user.userId,
      account: user.account,
      ip: null,
      at: Date.now(),
      detail: { storyId: id, code: story.code, fields: Object.keys(input) },
    })
    return this.toView(story)
  }

  /** 状态流转（验收 2/3）：非法流转 400 且不落库（先校验后写）。 */
  async transitionByEvent(
    user: AuthedUser,
    id: number,
    event: StoryEvent,
    extra?: { result?: 'approve' | 'reject'; opinion?: string; reason?: string },
  ): Promise<StoryView> {
    const story = await this.getVisible(user, id)
    let next: Story['status']
    try {
      next = transition(story.status, event)
    } catch (err) {
      if (err instanceof StoryTransitionError) throw new BadRequestException(err.code)
      throw err
    }
    story.status = next
    if (event === 'close') story.closedReason = (extra?.reason ?? 'done') as StoryCloseReason
    if (event === 'activate') story.closedReason = null
    story.updatedAt = Date.now()
    await this.stories.update(story)

    const action =
      event === 'submit' ? STORY_AUDIT.SUBMITTED
      : event === 'approve' || event === 'reject' ? STORY_AUDIT.REVIEWED
      : event === 'close' ? STORY_AUDIT.CLOSED
      : event === 'activate' ? STORY_AUDIT.ACTIVATED
      : STORY_AUDIT.UPDATED
    await this.audit.append({
      action,
      userId: user.userId,
      account: user.account,
      ip: null,
      at: Date.now(),
      detail: { storyId: id, code: story.code, to: next, opinion: extra?.opinion, closeReason: extra?.reason },
    })
    return this.toView(story)
  }

  /** 变更（验收 4）：必须填原因，生成 story_version 快照且版本号 +1。 */
  async change(user: AuthedUser, id: number, reason: string, patch: UpdateStoryInput): Promise<StoryView> {
    const story = await this.getVisible(user, id)
    const next = transition(story.status, 'change')
    story.status = next
    Object.assign(story, patch, { updatedAt: Date.now() })
    story.version += 1
    await this.stories.update(story)
    await this.versions.create({
      storyId: story.id,
      version: story.version,
      reason,
      changedBy: user.userId,
      changedAt: Date.now(),
      snapshot: snapshotOf(story),
    })
    await this.audit.append({
      action: STORY_AUDIT.CHANGED,
      userId: user.userId,
      account: user.account,
      ip: null,
      at: Date.now(),
      detail: { storyId: id, code: story.code, version: story.version, reason },
    })
    return this.toView(story)
  }

  /** 删除限制（验收 6）：已关联任务返回业务错误，只能关闭。 */
  async remove(user: AuthedUser, id: number): Promise<{ ok: boolean }> {
    const story = await this.getVisible(user, id)
    try {
      assertDeletable(story)
    } catch (err) {
      if (err instanceof StoryPolicyError) throw new ConflictException(err.code)
      throw err
    }
    await this.stories.remove(id)
    await this.audit.append({
      action: STORY_AUDIT.DELETED,
      userId: user.userId,
      account: user.account,
      ip: null,
      at: Date.now(),
      detail: { storyId: id, code: story.code },
    })
    return { ok: true }
  }

  async listVersions(user: AuthedUser, id: number): Promise<StoryVersionView[]> {
    await this.getVisible(user, id)
    const list = await this.versions.listByStory(id)
    return list.map((v) => ({
      storyId: v.storyId,
      version: v.version,
      reason: v.reason,
      changedBy: v.changedBy,
      changedAt: new Date(v.changedAt).toISOString(),
      snapshot: v.snapshot as unknown as Record<string, unknown>,
    }))
  }

  /** 字段级 diff（验收 8）：vFrom → vTo 逐字段对比。 */
  async diffVersions(
    user: AuthedUser,
    id: number,
    vFrom: number,
    vTo: number,
  ): Promise<Array<{ field: string; from: unknown; to: unknown }>> {
    await this.getVisible(user, id)
    const a = await this.versions.findByVersion(id, vFrom)
    const b = await this.versions.findByVersion(id, vTo)
    if (!a || !b) throw new NotFoundException(STORY_ERRORS.VERSION_NOT_FOUND)

    const fields = Object.keys(a.snapshot)
    return fields
      .filter(
        (field) =>
          JSON.stringify(a.snapshot[field as keyof typeof a.snapshot]) !==
          JSON.stringify(b.snapshot[field as keyof typeof b.snapshot]),
      )
      .map((field) => ({ field, from: a.snapshot[field as keyof typeof a.snapshot], to: b.snapshot[field as keyof typeof b.snapshot] }))
  }

  // ---- 内部 ----

  private async assertProductVisible(user: AuthedUser, productId: number): Promise<void> {
    const product = await this.products.findById(productId)
    if (!product) throw new NotFoundException(PRODUCT_ERRORS.NOT_FOUND)
    try {
      assertCanView(user, await this.productMembers.listByProduct(productId))
    } catch (err) {
      if (err instanceof DomainError && err.httpStatus === 403) {
        throw new ForbiddenException(PRODUCT_ERRORS.NOT_MEMBER)
      }
      throw err
    }
  }

  private async getVisible(user: AuthedUser, id: number): Promise<Story> {
    const story = await this.stories.findById(id)
    if (!story) throw new NotFoundException(STORY_ERRORS.NOT_FOUND)
    await this.assertProductVisible(user, story.productId)
    return story
  }

  private toView(story: Story): StoryView {
    return {
      ...story,
      createdAt: new Date(story.createdAt).toISOString(),
      updatedAt: new Date(story.updatedAt).toISOString(),
    }
  }
}

/** 可编辑状态：draft/active/changed；reviewing 评审中、closed 关闭只读（docs/03 §4.1）。 */
function assertEditableOf(status: Story['status']): void {
  if (status === 'closed') throw new StoryTransitionError(STORY_ERRORS.CLOSED_READONLY)
  if (status === 'reviewing') throw new StoryTransitionError(STORY_ERRORS.STATUS_INVALID)
}
