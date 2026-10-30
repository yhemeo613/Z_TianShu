import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { Test } from '@nestjs/testing'
import type { INestApplication } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'

import { AUTH_ERRORS } from '@tianshu/contracts'

import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { AUTH_AUDIT_STORE, AUTH_SESSION_STORE, AUTH_USER_REPO } from '../src/modules/identity/identity.tokens'
import { InMemoryAuditStore, InMemoryUserRepository, InMemorySessionStore } from '../src/modules/identity/infrastructure/in-memory-identity.repository'
import { AUTH_AUDIT } from '../src/modules/identity/domain/auth.session'

describe('auth 骨架（登录/刷新/登出/菜单/审计/锁定）', () => {
  let app: INestApplication
  let fastify: FastifyInstance
  let users: InMemoryUserRepository
  let audit: InMemoryAuditStore

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication(new FastifyAdapter())
    configureApp(app)
    await app.init()
    fastify = app.getHttpAdapter().getInstance() as FastifyInstance
    users = app.get<InMemoryUserRepository>(AUTH_USER_REPO) as InMemoryUserRepository
    audit = app.get<InMemoryAuditStore>(AUTH_AUDIT_STORE) as InMemoryAuditStore
  })

  afterAll(async () => {
    await app.close()
  })

  type InjectResult = { statusCode: number; json: () => Record<string, unknown> }

  const post = (url: string, payload?: Record<string, unknown>, token?: string): Promise<InjectResult> =>
    fastify
      .inject({
        method: 'POST',
        url: `/api/v1/auth${url}`,
        payload,
        headers: token ? { authorization: `Bearer ${token}` } : {},
      })
      .then((res) => res as unknown as InjectResult)

  const get = (url: string, token?: string): Promise<InjectResult> =>
    fastify
      .inject({
        method: 'GET',
        url: `/api/v1/auth${url}`,
        headers: token ? { authorization: `Bearer ${token}` } : {},
      })
      .then((res) => res as unknown as InjectResult)

  const login = (account: string, password: string) => post('/login', { account, password })

  it('正确账号登录返回 accessToken + refreshToken（验收 1）', async () => {
    const res = await login('admin', 'admin123')

    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(typeof body.accessToken).toBe('string')
    expect((body.accessToken as string).split('.').length).toBe(3)
    expect(typeof body.refreshToken).toBe('string')
    expect((body.refreshToken as string).length).toBeGreaterThan(32)
    expect(Number(body.expiresIn)).toBeGreaterThan(0)
  })

  it('错误密码返回 401，连续 5 次失败锁定 10 分钟（验收 2）', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await login('dev', 'wrong-password')
      expect(res.statusCode).toBe(401)
    }

    const locked = await login('dev', 'dev123456')
    expect(locked.statusCode).toBe(401)
    expect(locked.json().message).toBe(AUTH_ERRORS.LOGIN_LOCKED)

    // 锁定窗口近似断言：lockedUntil - now ≈ 10 分钟（允许 2s 误差）
    const dev = await users.get('dev')
    expect(dev?.lockedUntil).not.toBeNull()
    const windowMs = (dev?.lockedUntil ?? 0) - Date.now()
    expect(windowMs).toBeGreaterThan(10 * 60 * 1000 - 2000)
    expect(windowMs).toBeLessThanOrEqual(10 * 60 * 1000)

    const failedAudits = await audit.listByAction(AUTH_AUDIT.LOGIN_FAILED)
    expect(failedAudits.length).toBeGreaterThanOrEqual(5)
  })

  it('垃圾 token 返回 TOKEN_INVALID 而非 TOKEN_EXPIRED', async () => {
    const res = await get('/menus', 'not-a-jwt')
    expect(res.statusCode).toBe(401)
    expect(res.json().message).toBe(AUTH_ERRORS.TOKEN_INVALID)
  })

  it('refresh 轮换：旧 refresh 立即失效（验收 3）', async () => {
    const first = await login('admin', 'admin123')
    const oldRefresh = first.json().refreshToken as string

    const rotated = await post('/refresh', { refreshToken: oldRefresh })
    expect(rotated.statusCode).toBe(200)
    const newRefresh = rotated.json().refreshToken as string
    expect(newRefresh).not.toBe(oldRefresh)

    const reuse = await post('/refresh', { refreshToken: oldRefresh })
    expect(reuse.statusCode).toBe(401)
    expect(reuse.json().message).toBe(AUTH_ERRORS.SESSION_REVOKED)

    // 重放已撤销的 refresh 会触发会话族撤销：轮换出的新 token 也一并失效（防盗用）
    const afterReplay = await post('/refresh', { refreshToken: newRefresh })
    expect(afterReplay.statusCode).toBe(401)
  })

  it('logout 撤销当前会话（验收 4）', async () => {
    const login1 = await login('admin', 'admin123')
    const refreshToken = login1.json().refreshToken as string

    const out = await post('/logout', { refreshToken })
    expect(out.statusCode).toBe(200)
    expect(out.json().ok).toBe(true)

    const after = await post('/refresh', { refreshToken })
    expect(after.statusCode).toBe(401)

    const loggedOutAudits = await audit.listByAction(AUTH_AUDIT.LOGGED_OUT)
    expect(loggedOutAudits.length).toBeGreaterThanOrEqual(1)
  })

  it('menus 需认证，返回菜单树（验收 5）', async () => {
    const anonymous = await get('/menus')
    expect(anonymous.statusCode).toBe(401)

    const loginRes = await login('admin', 'admin123')
    const menus = await get('/menus', loginRes.json().accessToken as string)
    expect(menus.statusCode).toBe(200)
    const list = menus.json().list as Array<{ key: string; title: string; path: string }>
    expect(Array.isArray(list)).toBe(true)
    expect(list.length).toBeGreaterThan(0)
    expect(list[0]).toMatchObject({ key: 'dashboard', title: '地盘', path: '/' })
  })

  it('登录成功写入 action 审计（验收 6）', async () => {
    const before = (await audit.listByAction(AUTH_AUDIT.LOGIN_SUCCEEDED)).length
    await login('admin', 'admin123')
    const after = (await audit.listByAction(AUTH_AUDIT.LOGIN_SUCCEEDED)).length
    expect(after).toBe(before + 1)
  })

  it('密码为 argon2 哈希，存储无明文（验收 8）', async () => {
    const admin = await users.get('admin')
    expect(admin).not.toBeNull()
    expect(admin?.passwordHash.startsWith('$argon2')).toBe(true)
    expect(admin?.passwordHash.includes('admin123')).toBe(false)
  })

  it('refresh store 只保存 sha256 摘要，不存明文', async () => {
    const store = app.get<InMemorySessionStore>(AUTH_SESSION_STORE) as InMemorySessionStore
    const loginRes = await login('admin', 'admin123')
    const refreshToken = loginRes.json().refreshToken as string
    const { createHash } = await import('node:crypto')
    const found = await store.findByRefreshHash(createHash('sha256').update(refreshToken).digest('hex'))
    expect(found).not.toBeNull()
    expect(found?.refreshHash.includes(refreshToken)).toBe(false)
  })
})
