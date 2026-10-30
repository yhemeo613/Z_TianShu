import { z } from 'zod'
import type { ZodType } from 'zod'
import { BadRequestException } from '@nestjs/common'

import { loginSchema, type LoginInput } from '@tianshu/contracts'

export type { LoginInput }

export const refreshBodySchema = z.object({
  refreshToken: z.string().min(1),
})

export const logoutBodySchema = z.object({
  refreshToken: z.string().min(1).optional(),
})

/** Zod 校验失败统一 400 + VALID_REQUIRED（docs/06 §10.1 VALID 1200–1299）。 */
export function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body)
  if (!result.success) throw new BadRequestException('VALID_REQUIRED')
  return result.data
}

export function parseLogin(body: unknown): LoginInput {
  return parseBody(loginSchema, body)
}
