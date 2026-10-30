import { z } from 'zod'

/** 登录请求（docs/06 §5：查询参数 camelCase；错误码分段 AUTH 1000–1099）。 */
export const loginSchema = z.object({
  account: z.string().min(1).max(64),
  password: z.string().min(1).max(128),
})

export type LoginInput = z.infer<typeof loginSchema>

export const authTokensSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
})

export type AuthTokens = z.infer<typeof authTokensSchema>

export interface MenuNode {
  key: string
  title: string
  path: string
  icon?: string
  children?: MenuNode[]
}

/** 认证域错误码（AUTH 1000–1099，docs/06 §10.1）。 */
export const AUTH_ERRORS = {
  CREDENTIALS_INVALID: 'AUTH_CREDENTIALS_INVALID',
  TOKEN_EXPIRED: 'AUTH_TOKEN_EXPIRED',
  TOKEN_INVALID: 'AUTH_TOKEN_INVALID',
  LOGIN_LOCKED: 'AUTH_LOGIN_LOCKED',
  SESSION_REVOKED: 'AUTH_SESSION_REVOKED',
} as const
