/** 用户状态（docs/03 §3.1 user 表）。 */
export type UserStatus = 'active' | 'disabled'

/** 权限分组（docs/03 §3.1 group 表的内存骨架）。 */
export interface UserGroup {
  key: string
  name: string
  /** 权限点 code 集合，'*' 表示超级管理员。 */
  privileges: string[]
}

export interface User {
  id: number
  account: string
  /** argon2 哈希，库中禁止明文（验收 [test]）。 */
  passwordHash: string
  realname: string
  status: UserStatus
  groups: UserGroup[]
  /** 登录失败计数与锁定截止时间（登录失败锁定 5 次锁 10 分钟）。 */
  failedAttempts: number
  lockedUntil: number | null
}

export function isLocked(user: Pick<User, 'lockedUntil'>, now: number): boolean {
  return user.lockedUntil !== null && user.lockedUntil > now
}
