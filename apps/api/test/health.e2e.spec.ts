import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { Test } from '@nestjs/testing'
import type { INestApplication } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'

describe('GET /api/v1/health', () => {
  let app: INestApplication
  let fastify: FastifyInstance

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication(new FastifyAdapter())
    configureApp(app)
    await app.init()
    fastify = app.getHttpAdapter().getInstance() as FastifyInstance
  })

  afterAll(async () => {
    await app.close()
  })

  it('返回 200、status=ok 且包含 version 字段', async () => {
    const res = await fastify.inject({ method: 'GET', url: '/api/v1/health' })

    expect(res.statusCode).toBe(200)
    const body = res.json() as { status?: string; version?: string }
    expect(body.status).toBe('ok')
    expect(typeof body.version).toBe('string')
    expect((body.version ?? '').length).toBeGreaterThan(0)
  })
})
