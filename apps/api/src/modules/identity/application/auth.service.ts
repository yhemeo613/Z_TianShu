import { randomBytes, createHash } from 'node:crypto'

import { Inject, Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { verify as argon2Verify } from '@node-rs/argon2'
import type { MenuNode } from '@tianshu/contracts'

import { AUTH_ERRORS } from '@tianshu/contracts'

import {
  AUTH_AUDIT,
  type AuditStorePort,
  type SessionStorePort,
  type UserRepositoryPort,
} from '../domain/auth.session'
import { AUTH_AUDIT_STORE, AUTH_SESSION_STORE, AUTH_USER_REPO } from '../identity.tokens'
import { isLocked, type User } from '../domain/user.entity'

/** 登录失败锁定策略（docs/04 §4.16：可配置，骨架期常量）。 */
export const LOGIN_LOCK = {
  MAX_ATTEMPTS: 5,
  LOCK_MINUTES: 10,
} as const

const ACCESS_TTL_SECONDS = 15 * 60
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** 分组菜单树（骨架期静态定义，后续由权限分组配置生成）。 */
const MENUS_BY_GROUP: Record<string, MenuNode[]> = {
  admin: [{ key: 'dashboard', title: '地盘', path: '/', icon: 'Odometer' }],
  dev: [{ key: 'dashboard', title: '地盘', path: '/', icon: 'Odometer' }],
}

export interface AuthTokensPayload {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

export interface JwtPayload {
  sub: number
  account: string
  groups: string[]
  sid: string
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(AUTH_USER_REPO) private readonly users: UserRepositoryPort,
    @Inject(AUTH_SESSION_STORE) private readonly sessions: SessionStorePort,
    @Inject(AUTH_AUDIT_STORE) private readonly audit: AuditStorePort,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async login(account: string, password: string, ip: string | null): Promise<AuthTokensPayload> {
    const now = Date.now()
    const user = await this.users.findByAccount(account)

    if (!user || user.status !== 'active') {
      await this.audit.append({
        action: AUTH_AUDIT.LOGIN_FAILED,
        userId: user?.id ?? null,
        account,
        ip,
        at: now,
        detail: { reason: 'user_not_found_or_disabled' },
      })
      throw new UnauthorizedException(AUTH_ERRORS.CREDENTIALS_INVALID)
    }

    if (isLocked(user, now)) {
      throw new UnauthorizedException(AUTH_ERRORS.LOGIN_LOCKED)
    }

    const passwordOk = await argon2Verify(user.passwordHash, password).catch(() => false)
    if (!passwordOk) {
      user.failedAttempts += 1
      if (user.failedAttempts >= LOGIN_LOCK.MAX_ATTEMPTS) {
        user.lockedUntil = now + LOGIN_LOCK.LOCK_MINUTES * 60 * 1000
        user.failedAttempts = 0
      }
      await this.users.save(user)
      await this.audit.append({
        action: AUTH_AUDIT.LOGIN_FAILED,
        userId: user.id,
        account,
        ip,
        at: now,
        detail: { reason: 'wrong_password', failedAttempts: user.failedAttempts },
      })
      throw new UnauthorizedException(
        isLocked(user, now) ? AUTH_ERRORS.LOGIN_LOCKED : AUTH_ERRORS.CREDENTIALS_INVALID,
      )
    }

    user.failedAttempts = 0
    user.lockedUntil = null
    await this.users.save(user)

    const tokens = await this.issueTokens(user)
    await this.audit.append({
      action: AUTH_AUDIT.LOGIN_SUCCEEDED,
      userId: user.id,
      account,
      ip,
      at: now,
      detail: { sid: this.readSid(tokens.accessToken) },
    })
    return tokens
  }

  /** 轮换：旧 refresh 立即失效（验收 [api]）。 */
  async refresh(refreshToken: string): Promise<AuthTokensPayload> {
    const now = Date.now()
    const refreshHash = InMemoryCrypto.hashRefresh(refreshToken)
    const session = await this.sessions.findByRefreshHash(refreshHash)

    if (!session) throw new UnauthorizedException(AUTH_ERRORS.TOKEN_INVALID)
    if (this.sessions.isRevoked(session)) {
      // 已撤销的 refresh 被重放 = 疑似被盗：撤销同一会话族的全部 token（评审 P2：revokeAllBySid 接线）
      await this.sessions.revokeAllBySid(session.sid, now)
      throw new UnauthorizedException(AUTH_ERRORS.SESSION_REVOKED)
    }
    if (session.expiresAt <= now) throw new UnauthorizedException(AUTH_ERRORS.TOKEN_EXPIRED)

    const user = await this.users.findById(session.userId)
    if (!user || user.status !== 'active') throw new UnauthorizedException(AUTH_ERRORS.TOKEN_INVALID)

    await this.sessions.revoke(refreshHash, now)
    return this.issueTokens(user, session.sid)
  }

  async logout(refreshToken: string | null, ip: string | null): Promise<void> {
    const now = Date.now()
    let userId: number | null = null
    if (refreshToken) {
      const refreshHash = InMemoryCrypto.hashRefresh(refreshToken)
      const session = await this.sessions.findByRefreshHash(refreshHash)
      if (session && !this.sessions.isRevoked(session)) {
        await this.sessions.revoke(refreshHash, now)
        userId = session.userId
      }
    }
    await this.audit.append({
      action: AUTH_AUDIT.LOGGED_OUT,
      userId,
      account: userId === null ? '' : (await this.users.findById(userId))?.account ?? '',
      ip,
      at: now,
    })
  }

  async menus(userId: number): Promise<MenuNode[]> {
    const user = await this.users.findById(userId)
    if (!user) throw new UnauthorizedException(AUTH_ERRORS.TOKEN_INVALID)

    const merged = new Map<string, MenuNode>()
    for (const group of user.groups) {
      for (const menu of MENUS_BY_GROUP[group.key] ?? []) {
        if (!merged.has(menu.key)) merged.set(menu.key, menu)
      }
    }
    return [...merged.values()]
  }

  private async issueTokens(user: User, reuseSid?: string): Promise<AuthTokensPayload> {
    const sid = reuseSid ?? randomBytes(16).toString('hex')
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      account: user.account,
      groups: user.groups.map((group) => group.key),
      sid,
    })
    const refreshToken = InMemoryCrypto.newRefreshToken()
    await this.sessions.create({
      sid,
      userId: user.id,
      refreshHash: InMemoryCrypto.hashRefresh(refreshToken),
      expiresAt: Date.now() + REFRESH_TTL_MS,
      revokedAt: null,
    })
    return { accessToken, refreshToken, expiresIn: ACCESS_TTL_SECONDS }
  }

  private readSid(accessToken: string): string {
    try {
      const payload = this.jwt.decode(accessToken) as { sid?: string } | null
      return payload?.sid ?? ''
    } catch {
      return ''
    }
  }
}

/** 会话令牌工具：refresh 明文不落库，只存 sha256。 */
export const InMemoryCrypto = {
  hashRefresh: (token: string): string => createHash('sha256').update(token).digest('hex'),
  newRefreshToken: (): string => randomBytes(48).toString('hex'),
}
