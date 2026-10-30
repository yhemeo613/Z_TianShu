import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { Test } from '@nestjs/testing'
import type { INestApplication } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'

import { PRODUCT_ERRORS } from '@tianshu/contracts'

import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { AUTH_AUDIT_STORE } from '../src/modules/identity/identity.tokens'
import { InMemoryAuditStore } from '../src/modules/identity/infrastructure/in-memory-identity.repository'

import { assertStoryCreatable, DomainError } from '../src/modules/product/domain/product.policy'
import { PRODUCT_REPO } from '../src/modules/product/product.tokens'
import type { ProductRepositoryPort } from '../src/modules/product/domain/product.repository'

describe('product 域（CRUD / 模块树 / 成员可见性 / 审计 / 关闭只读）', () => {
  let app: INestApplication
  let fastify: FastifyInstance
  let audit: InMemoryAuditStore

  const adminToken = { v: '' }
  const devToken = { v: '' }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication(new FastifyAdapter())
    configureApp(app)
    await app.init()
    fastify = app.getHttpAdapter().getInstance() as FastifyInstance
    audit = app.get<InMemoryAuditStore>(AUTH_AUDIT_STORE) as InMemoryAuditStore

    const login = async (account: string, password: string) => {
      const res = await fastify.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { account, password },
      })
      if (res.statusCode !== 200) throw new Error(`login failed: ${res.body}`)
      return (res.json() as { accessToken: string }).accessToken
    }
    adminToken.v = await login('admin', 'admin123')
    devToken.v = await login('dev', 'dev123456')
  })

  afterAll(async () => {
    await app.close()
  })

  type InjectResult = { statusCode: number; json: () => Record<string, unknown> }

  const req = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: Record<string, unknown>,
    token?: string,
  ): Promise<InjectResult> =>
    fastify
      .inject({
        method,
        url: `/api/v1${url}`,
        payload,
        headers: token ? { authorization: `Bearer ${token}` } : {},
      })
      .then((res) => res as unknown as InjectResult)

  it('创建产品成功；code 重复返回 409（验收 1）', async () => {
    const created = await req('POST', '/products', { name: '天枢平台', code: 'tianshu-core' }, adminToken.v)
    expect(created.statusCode).toBe(201)
    expect(created.json()).toMatchObject({ code: 'tianshu-core', status: 'normal', ownerId: 1 })

    const dup = await req('POST', '/products', { name: '重复', code: 'tianshu-core' }, adminToken.v)
    expect(dup.statusCode).toBe(409)
    expect(dup.json().message).toBe(PRODUCT_ERRORS.CODE_DUPLICATE)
  })

  it('列表支持分页、状态筛选、关键词搜索（验收 2）', async () => {
    await req('POST', '/products', { name: '移动端', code: 'mobile-app' }, adminToken.v)
    await req('POST', '/products', { name: '旧平台', code: 'legacy' }, adminToken.v)
    await req('POST', '/products/3/close', undefined, adminToken.v)

    const page1 = await req('GET', '/products?page=1&pageSize=2', undefined, adminToken.v)
    expect(page1.statusCode).toBe(200)
    const p1 = page1.json() as unknown as { total: number; list: unknown[] }
    expect(p1.total).toBe(3)
    expect(p1.list.length).toBe(2)

    const closed = await req('GET', '/products?status=closed', undefined, adminToken.v)
    expect((closed.json() as unknown as { total: number }).total).toBe(1)

    const search = await req('GET', '/products?keyword=移动', undefined, adminToken.v)
    const searchList = (search.json() as unknown as { list: Array<{ name: string }> }).list
    expect(searchList.length).toBe(1)
    expect(searchList[0].name).toBe('移动端')
  })

  it('模块树：新增、重命名、移动、删除（有子节点拒绝）（验收 3）', async () => {
    const root = await req('POST', '/products/1/modules', { name: '用户域', type: 'story', parentId: null }, adminToken.v)
    expect(root.statusCode).toBe(201)
    const rootNode = root.json() as unknown as { id: number; path: string }
    expect(rootNode.path).toBe(`/${rootNode.id}`)

    const child = await req(
      'POST',
      '/products/1/modules',
      { name: '登录', type: 'story', parentId: rootNode.id },
      adminToken.v,
    )
    const childNode = child.json() as unknown as { id: number; path: string }
    expect(child.statusCode).toBe(201)
    expect(childNode.path.startsWith(`${rootNode.path}/`)).toBe(true)

    const renamed = await req('PATCH', `/modules/${rootNode.id}`, { name: '账户域' }, adminToken.v)
    expect(renamed.json()).toMatchObject({ name: '账户域' })

    const moved = await req('POST', `/modules/${childNode.id}/move`, { newParentId: null }, adminToken.v)
    const movedNode = moved.json() as unknown as { parentId: number | null; path: string }
    expect(movedNode.parentId).toBeNull()
    expect(movedNode.path).toBe(`/${childNode.id}`)

    // 移回 root 之下，再创建孙节点，覆盖子树 path 重算
    await req('POST', `/modules/${childNode.id}/move`, { newParentId: rootNode.id }, adminToken.v)
    const grand = await req(
      'POST',
      '/products/1/modules',
      { name: '登录-表单', type: 'story', parentId: childNode.id },
      adminToken.v,
    )
    const grandNode = grand.json() as unknown as { id: number; path: string }
    expect(grandNode.path).toBe(`${childNode.path}/${grandNode.id}`)

    // 环检测：把 root 移到自己后代（孙节点）之下 → 409 MOVE_CYCLE
    const cycle = await req('POST', `/modules/${rootNode.id}/move`, { newParentId: grandNode.id }, adminToken.v)
    expect(cycle.statusCode).toBe(409)
    expect(cycle.json().message).toBe(PRODUCT_ERRORS.MODULE_MOVE_CYCLE)

    // 移动带孙节点的子树（child → 根级）：child 与 grand 的 path 全部重算
    const moveSubtree = await req('POST', `/modules/${childNode.id}/move`, { newParentId: null }, adminToken.v)
    const movedChild = moveSubtree.json() as unknown as { id: number; path: string }
    expect(movedChild.path).toBe(`/${childNode.id}`)
    const grandAfter = await req('GET', `/products/1/modules?type=story`, undefined, adminToken.v)
    const grandList = (grandAfter.json() as unknown as { list: Array<{ id: number; path: string }> }).list
    expect(grandList.find((m) => m.id === grandNode.id)?.path).toBe(`/${childNode.id}/${grandNode.id}`)

    // 移回 R 之下，恢复层级后再验证删除拒绝
    await req('POST', `/modules/${childNode.id}/move`, { newParentId: rootNode.id }, adminToken.v)
    const removeRoot = await req('DELETE', `/modules/${rootNode.id}`, undefined, adminToken.v)
    expect(removeRoot.statusCode).toBe(409)
    expect(removeRoot.json().message).toBe(PRODUCT_ERRORS.MODULE_HAS_CHILDREN)

    // 类型不匹配拒绝：story 节点不能挂到 case 节点下
    const caseNode = await req('POST', '/products/1/modules', { name: '用例根', type: 'case', parentId: null }, adminToken.v)
    const caseId = (caseNode.json() as unknown as { id: number }).id
    const mismatch = await req(
      'POST',
      '/products/1/modules',
      { name: '错挂', type: 'story', parentId: caseId },
      adminToken.v,
    )
    expect(mismatch.statusCode).toBe(409)
    expect(mismatch.json().message).toBe(PRODUCT_ERRORS.MODULE_TYPE_MISMATCH)

    // 删除叶子成功：先删孙，再删子
    const removeGrand = await req('DELETE', `/modules/${grandNode.id}`, undefined, adminToken.v)
    expect(removeGrand.statusCode).toBe(200)
    const removeChild = await req('DELETE', `/modules/${childNode.id}`, undefined, adminToken.v)
    expect(removeChild.statusCode).toBe(200)
  })

  it('成员授权后可见，未授权 403（验收 4）', async () => {
    const created = await req('POST', '/products', { name: '私有产品', code: 'private-one' }, adminToken.v)
    const productId = (created.json() as unknown as { id: number }).id

    const forbidden = await req('GET', `/products/${productId}`, undefined, devToken.v)
    expect(forbidden.statusCode).toBe(403)
    expect(forbidden.json().message).toBe(PRODUCT_ERRORS.NOT_MEMBER)

    const list = await req('GET', '/products', undefined, devToken.v)
    const listBody = list.json() as unknown as { list: Array<{ id: number }> }
    expect(listBody.list.some((p) => p.id === productId)).toBe(false)

    const grant = await req('POST', `/products/${productId}/members`, { userId: 2 }, adminToken.v)
    expect(grant.statusCode).toBe(201)

    const granted = await req('GET', `/products/${productId}`, undefined, devToken.v)
    expect(granted.statusCode).toBe(200)

    const listAfter = await req('GET', '/products', undefined, devToken.v)
    const listAfterBody = listAfter.json() as unknown as { list: Array<{ id: number }> }
    expect(listAfterBody.list.some((p) => p.id === productId)).toBe(true)

    const dupGrant = await req('POST', `/products/${productId}/members`, { userId: 2 }, adminToken.v)
    expect(dupGrant.statusCode).toBe(409)
  })

  it('创建/更新/关闭写入 action 审计（验收 5）', async () => {
    const created = await req('POST', '/products', { name: '审计产品', code: 'audit-probe' }, adminToken.v)
    const productId = (created.json() as unknown as { id: number }).id
    await req('PATCH', `/products/${productId}`, { desc: '更新描述' }, adminToken.v)
    await req('POST', `/products/${productId}/close`, undefined, adminToken.v)

    const createdList = await audit.listByAction('product.created')
    const updatedList = await audit.listByAction('product.updated')
    const closedList = await audit.listByAction('product.closed')
    expect(createdList.some((a) => a.detail?.['productId'] === productId)).toBe(true)
    expect(updatedList.some((a) => a.detail?.['productId'] === productId)).toBe(true)
    expect(closedList.some((a) => a.detail?.['productId'] === productId)).toBe(true)
  })

  it('产品关闭后新增需求返回业务错误（验收 7，域策略）', async () => {
    const repo = app.get<ProductRepositoryPort>(PRODUCT_REPO)
    const closed = await repo.findByCode('audit-probe')
    expect(closed?.status).toBe('closed')
    expect(() => assertStoryCreatable(closed!)).toThrow(DomainError)
    expect(() => assertStoryCreatable(closed!)).toThrow(PRODUCT_ERRORS.CLOSED)

    const open = await repo.findByCode('tianshu-core')
    expect(() => assertStoryCreatable(open!)).not.toThrow()
  })

  it('非管理成员不可管理产品（owner/admin 才可）', async () => {
    const created = await req('POST', '/products', { name: '管理边界', code: 'manage-line' }, adminToken.v)
    const productId = (created.json() as unknown as { id: number }).id
    await req('POST', `/products/${productId}/members`, { userId: 2, role: 'member' }, adminToken.v)

    const updateByMember = await req('PATCH', `/products/${productId}`, { desc: 'x' }, devToken.v)
    // 骨架期权限装饰器 fail-closed：非 admin 在守卫层即被拒（PERM_DENIED），
    // 域内 PRODUCT_FORBIDDEN_MANAGE 待 PermissionService 接入后可达
    expect(updateByMember.statusCode).toBe(403)
    expect(updateByMember.json().message).toBe('PERM_DENIED')
  })
})
