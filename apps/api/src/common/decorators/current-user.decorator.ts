import type { FastifyRequest } from 'fastify'
import type { ExecutionContext } from '@nestjs/common'
import { createParamDecorator } from '@nestjs/common'
import { UnauthorizedException } from '@nestjs/common'

import { AUTH_ERRORS } from '@tianshu/contracts'

/** 守卫写入 req.user 的已认证用户（来自 access token payload）。 */
export interface AuthedUser {
  userId: number
  account: string
  groups: string[]
  sid: string
}

export type AuthedRequest = FastifyRequest & { user?: AuthedUser }

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthedUser => {
  const request = ctx.switchToHttp().getRequest<AuthedRequest>()
  if (!request.user) throw new UnauthorizedException(AUTH_ERRORS.TOKEN_INVALID)
  return request.user
})
