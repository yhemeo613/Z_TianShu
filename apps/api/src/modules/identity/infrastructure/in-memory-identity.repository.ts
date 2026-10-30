import type {
  AuditEntry,
  AuditStorePort,
  AuthSession,
  SessionStorePort,
  UserRepositoryPort,
} from '../domain/auth.session'
import type { User } from '../domain/user.entity'

/** 内存实现：骨架期用，后续任务替换为 Prisma 仓储（接口不变）。 */

const SEED_GROUPS = {
  admin: { key: 'admin', name: '超级管理员', privileges: ['*'] },
  dev: { key: 'dev', name: '开发人员', privileges: ['dashboard.view'] },
}

export async function seedUsers(hashFn: (plain: string) => Promise<string>): Promise<User[]> {
  return [
    {
      id: 1,
      account: 'admin',
      passwordHash: await hashFn('admin123'),
      realname: '超级管理员',
      status: 'active',
      groups: [SEED_GROUPS.admin],
      failedAttempts: 0,
      lockedUntil: null,
    },
    {
      id: 2,
      account: 'dev',
      passwordHash: await hashFn('dev123456'),
      realname: '开发人员',
      status: 'active',
      groups: [SEED_GROUPS.dev],
      failedAttempts: 0,
      lockedUntil: null,
    },
  ]
}

export class InMemoryUserRepository implements UserRepositoryPort {
  private readonly users = new Map<string, User>()

  async seed(users: User[]): Promise<void> {
    for (const user of users) this.users.set(user.account, user)
  }

  async findByAccount(account: string): Promise<User | null> {
    return this.users.get(account) ?? null
  }

  async findById(id: number): Promise<User | null> {
    for (const user of this.users.values()) {
      if (user.id === id) return user
    }
    return null
  }

  async save(user: User): Promise<void> {
    this.users.set(user.account, user)
  }

  async get(account: string): Promise<User | null> {
    return this.users.get(account) ?? null
  }
}

export class InMemorySessionStore implements SessionStorePort {
  private readonly sessions = new Map<string, AuthSession>()

  async create(session: AuthSession): Promise<void> {
    this.sessions.set(session.refreshHash, session)
  }

  async findByRefreshHash(refreshHash: string): Promise<AuthSession | null> {
    return this.sessions.get(refreshHash) ?? null
  }

  async revoke(refreshHash: string, at: number): Promise<void> {
    const session = this.sessions.get(refreshHash)
    if (session && session.revokedAt === null) session.revokedAt = at
  }

  isRevoked(session: AuthSession): boolean {
    return session.revokedAt !== null
  }

  async revokeAllBySid(sid: string, at: number): Promise<void> {
    for (const session of this.sessions.values()) {
      if (session.sid === sid && session.revokedAt === null) session.revokedAt = at
    }
  }
}

export class InMemoryAuditStore implements AuditStorePort {
  private readonly entries: AuditEntry[] = []
  private nextId = 1

  async append(entry: Omit<AuditEntry, 'id'>): Promise<void> {
    this.entries.push({ ...entry, id: this.nextId++ })
  }

  async listByAction(action: string): Promise<AuditEntry[]> {
    return this.entries.filter((entry) => entry.action === action)
  }
}
