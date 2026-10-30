import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { Test } from '@nestjs/testing'
import type { INestApplication } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'

import { STORY_ERRORS } from '@tianshu/contracts'

import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { AUTH_AUDIT_STORE } from '../src/modules/identity/identity.tokens'
import { InMemoryAuditStore } from '../src/modules/identity/infrastructure/in-memory-identity.repository'

import { assertDeletable } from '../src/modules/story/domain/story.policy'


describe('story 域（编号 / 状态机 / 评审 / 变更 / 关闭只读 / 删除限制 / 筛选审计）', () => {
  let app: INestApplication
  let fastify: FastifyInstance
  let audit: InMemoryAuditStore
  const adminToken = { v: '' }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication(new FastifyAdapter())
    configureApp(app)
    await app.init()
    fastify = app.getHttpAdapter().getInstance() as FastifyInstance
    audit = app.get<InMemoryAuditStore>(AUTH_AUDIT_STORE) as InMemoryAuditStore

    const res = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { account: 'admin', password: 'admin123' },
    })
    adminToken.v = (res.json() as { accessToken: string }).accessToken
  })

  afterAll(async () => {
    await app.close()
  })

  type InjectResult = { statusCode: number; json: () => Record<string, unknown> }

  const req = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: Record<string, unknown>,
  ): Promise<InjectResult> =>
    fastify
      .inject({
        method,
        url: `/api/v1${url}`,
        payload,
        headers: { authorization: `Bearer ${adminToken.v}` },
      })
      .then((res) => res as unknown as InjectResult)

  let productId = 0

  it('前置：准备产品与需求（验收 1 编号规则）', async () => {
    const product = await req('POST', '/products', { name: '编号产品', code: 'crm' })
    productId = product.json().id as number

    const s1 = await req('POST', `/products/${productId}/stories`, { title: '需求一' })
    expect(s1.statusCode).toBe(201)
    expect(s1.json()).toMatchObject({ code: 'CRM-S-1', status: 'draft', version: 1 })

    const s2 = await req('POST', `/products/${productId}/stories`, { title: '需求二', pri: 2 })
    expect((s2.json() as unknown as { code: string }).code).toBe('CRM-S-2')
  })

  it('非法状态流转返回 400 且不落库（验收 2）', async () => {
    // draft 只能 submit-review，直接 close 非法
    const bad = await req('POST', '/stories/1/close', { reason: 'done' })
    expect(bad.statusCode).toBe(400)
    expect(bad.json().message).toBe(STORY_ERRORS.STATUS_INVALID)

    const check = await req('GET', '/stories/1')
    expect((check.json() as unknown as { status: string }).status).toBe('draft')
  })

  it('提交评审 → 通过 → active；拒绝 → draft（验收 3）', async () => {
    const submit = await req('POST', '/stories/1/submit-review')
    expect((submit.json() as unknown as { status: string }).status).toBe('reviewing')

    const reject = await req('POST', '/stories/1/review', { result: 'reject', opinion: '描述不清' })
    expect((reject.json() as unknown as { status: string }).status).toBe('draft')

    await req('POST', '/stories/1/submit-review')
    const approve = await req('POST', '/stories/1/review', { result: 'approve' })
    expect((approve.json() as unknown as { status: string }).status).toBe('active')

    const reviewed = await audit.listByAction('story.reviewed')
    expect(reviewed.length).toBeGreaterThanOrEqual(2)
  })

  it('变更必须填原因，生成 story_version 且版本号 +1（验收 4）', async () => {
    const noReason = await req('POST', '/stories/1/change', { reason: '', patch: { pri: 1 } })
    expect(noReason.statusCode).toBe(400)

    const changed = await req('POST', '/stories/1/change', {
      reason: '评审意见调整优先级',
      patch: { pri: 1, title: '需求一（变更）' },
    })
    expect(changed.statusCode).toBe(200)
    expect((changed.json() as unknown as { version: number; status: string }).version).toBe(2)
    expect((changed.json() as unknown as { status: string }).status).toBe('changed')

    const versions = await req('GET', '/stories/1/versions')
    const list = (versions.json() as unknown as { list: Array<{ version: number; reason: string }> }).list
    expect(list.map((v) => v.version)).toEqual([1, 2])
    expect(list[1].reason).toBe('评审意见调整优先级')
  })

  it('关闭后不可编辑，激活后恢复（验收 5）', async () => {
    const closed = await req('POST', '/stories/1/close', { reason: 'done' })
    expect((closed.json() as unknown as { status: string }).status).toBe('closed')

    const edit = await req('PATCH', '/stories/1', { desc: '改描述' })
    expect(edit.statusCode).toBe(400)
    expect(edit.json().message).toBe(STORY_ERRORS.CLOSED_READONLY)

    const activated = await req('POST', '/stories/1/activate')
    expect((activated.json() as unknown as { status: string }).status).toBe('active')

    const editAgain = await req('PATCH', '/stories/1', { desc: '激活后可编辑' })
    expect(editAgain.statusCode).toBe(200)
  })

  it('已关联任务的需求删除返回业务错误；无关联可删（验收 6，域策略）', async () => {
    const created = await req('POST', `/products/${productId}/stories`, { title: '带任务的需求' })
    const storyId = created.json().id as number

    // task 模块未实现（工单 deny）：taskCount>0 分支以域策略直接断言
    expect(() => assertDeletable({ taskCount: 1 })).toThrow(STORY_ERRORS.HAS_TASKS)
    expect(() => assertDeletable({ taskCount: 0 })).not.toThrow()

    // taskCount=0 走 HTTP 删除成功
    const deleted = await req('DELETE', `/stories/${storyId}`)
    expect(deleted.statusCode).toBe(200)

    const gone = await req('GET', `/stories/${storyId}`)
    expect(gone.statusCode).toBe(404)
  })

  it('列表支持状态/优先级/负责人/模块筛选（验收 7）', async () => {
    const active = await req('GET', `/products/${productId}/stories?status=active`, undefined)
    const activeList = (active.json() as unknown as { list: Array<{ status: string; parentId: number | null }> }).list
    expect(activeList.every((s) => s.status === 'active')).toBe(true)

    const pri = await req('GET', `/products/${productId}/stories?pri=2`)
    const priList = (pri.json() as unknown as { list: Array<{ pri: number }> }).list
    expect(priList.every((s) => s.pri === 2)).toBe(true)

    // assignedTo / moduleId 筛选
    const moduleRoot = await req('POST', `/products/${productId}/modules`, {
      name: '需求模块',
      type: 'story',
      parentId: null,
    })
    const moduleId = moduleRoot.json().id as number
    const seeded = await req('POST', `/products/${productId}/stories`, {
      title: '指派给开发的需求',
      assignedTo: 2,
      moduleId,
    })
    expect(seeded.statusCode).toBe(201)

    const byAssignee = await req('GET', `/products/${productId}/stories?assignedTo=2`)
    const assigneeList = (byAssignee.json() as unknown as { list: Array<{ assignedTo: number | null }> }).list
    expect(assigneeList.length).toBeGreaterThanOrEqual(1)
    expect(assigneeList.every((s) => s.assignedTo === 2)).toBe(true)

    const byModule = await req('GET', `/products/${productId}/stories?moduleId=${moduleId}`)
    const moduleList = (byModule.json() as unknown as { list: Array<{ moduleId: number | null }> }).list
    expect(moduleList.length).toBe(1)
    expect(moduleList[0].moduleId).toBe(moduleId)

    const all = await req('GET', `/products/${productId}/stories`)
    const allList = (all.json() as unknown as { list: Array<{ id: number; parentId: number | null }> }).list
    // 树形父子：创建一条子需求并断言 parentId 链接
    const childStory = await req('POST', `/products/${productId}/stories`, {
      title: '子需求',
      kind: 'story',
      parentId: allList[0]?.id ?? 1,
    })
    expect(childStory.statusCode).toBe(201)
    const afterChild = await req('GET', `/products/${productId}/stories`)
    const afterList = (afterChild.json() as unknown as { list: Array<{ id: number; parentId: number | null }> }).list
    expect(afterList.some((s) => s.parentId !== null)).toBe(true)
  })

  it('写操作均有 action 审计（验收 7 后半，含删除）', async () => {
    // 补一次删除以产生 story.deleted 审计
    const created = await req('POST', `/products/${productId}/stories`, { title: '待删除需求' })
    await req('DELETE', `/stories/${created.json().id as number}`)

    for (const action of ['story.created', 'story.updated', 'story.submitted_for_review', 'story.reviewed', 'story.changed', 'story.closed', 'story.activated', 'story.deleted']) {
      const list = await audit.listByAction(action)
      expect(list.length, action).toBeGreaterThan(0)
    }
  })

  it('版本 diff 返回字段级差异（验收 8 数据源）', async () => {
    const diff = await req('GET', '/stories/1/versions/2/diff')
    expect(diff.statusCode).toBe(200)
    const list = diff.json().list as Array<{ field: string; from: unknown; to: unknown }>
    expect(list.some((d) => d.field === 'pri' && d.from === 3 && d.to === 1)).toBe(true)
    expect(list.some((d) => d.field === 'title')).toBe(true)

    const missing = await req('GET', '/stories/1/versions/9/diff')
    expect(missing.statusCode).toBe(404)
  })

  it('非成员产品可见性沿用产品域（story 走产品成员判定）', async () => {
    const product = await req('POST', '/products', { name: '故事私有产品', code: 'story-private' })
    const pid = product.json().id as number
    await req('POST', `/products/${pid}/stories`, { title: '私有需求' })

    // 登录 dev（非成员）
    const login = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { account: 'dev', password: 'dev123456' },
    })
    const devToken = (login.json() as { accessToken: string }).accessToken

    const list = await fastify.inject({
      method: 'GET',
      url: `/api/v1/products/${pid}/stories`,
      headers: { authorization: `Bearer ${devToken}` },
    })
    expect(list.statusCode).toBe(403)
  })
})
