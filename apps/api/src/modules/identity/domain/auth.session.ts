import type { User } from './user.entity'

/** 在线会话：refresh token 只存 sha256 摘要（docs/03 §3.1 user_token 表骨架）。 */
export interface AuthSession {
  /** 与 access token 的 jti 一致，用于撤销联动。 */
  sid: string
  userId: number
  refreshHash: string
  expiresAt: number
  revokedAt: number | null
}

/** action 审计（docs/06 §10.2；事件命名 object.past_tense）。 */
export const AUTH_AUDIT = {
  LOGIN_SUCCEEDED: 'auth.login_succeeded',
  LOGIN_FAILED: 'auth.login_failed',
  LOGGED_OUT: 'auth.logged_out',
} as const

export interface AuditEntry {
  id: number
  action: string
  userId: number | null
  account: string
  ip: string | null
  at: number
  detail?: Record<string, unknown>
}

export interface UserRepositoryPort {
  findByAccount(account: string): Promise<User | null>
  findById(id: number): Promise<User | null>
  save(user: User): Promise<void>
}

export interface SessionStorePort {
  create(session: AuthSession): Promise<void>
  findByRefreshHash(refreshHash: string): Promise<AuthSession | null>
  revoke(refreshHash: string, at: number): Promise<void>
  /** 撤销同一会话族（同 sid）的全部 token：refresh 重放（被盗）时调用。 */
  revokeAllBySid(sid: string, at: number): Promise<void>
  isRevoked(session: AuthSession): boolean
}

/**
 * 注意：锁定计数等读-改-写操作在内存单进程下安全（JS 单线程）；
 * 替换为 Prisma 时必须改原子 UPDATE（`UPDATE ... WHERE failed_attempts = ?`），
 * 否则并发登录会丢更新、绕过锁定（评审 P2）。
 */
export interface AuditStorePort {
  append(entry: Omit<AuditEntry, 'id'>): Promise<void>
  listByAction(action: string): Promise<AuditEntry[]>
}
