import { PRODUCT_ERRORS } from '@tianshu/contracts'

import type { Product } from './product.entity'

export class DomainError extends Error {
  constructor(
    readonly code: string,
    readonly httpStatus: number,
  ) {
    super(code)
  }
}

/** 产品状态流转（docs/04 §4.3）：正常 → 关闭；关闭为终态（本期无激活回转）。 */
export function closeProduct(product: Product): void {
  product.status = 'closed'
}

/** 关闭后只读：可查询、可导出，不可新增需求（docs/04 §4.3 核心规则）。 */
export function assertStoryCreatable(product: Product): void {
  if (product.status === 'closed') {
    throw new DomainError(PRODUCT_ERRORS.CLOSED, 409)
  }
}

/** 管理权：超级管理员（groups 含 admin）或产品 owner。 */
export function assertCanManage(
  user: { userId: number; groups: string[] },
  product: Product,
  members: { userId: number; role: string }[],
): void {
  if (user.groups.includes('admin')) return
  const isOwner = members.some((m) => m.userId === user.userId && m.role === 'owner')
  if (!isOwner) throw new DomainError(PRODUCT_ERRORS.FORBIDDEN_MANAGE, 403)
}

/** 可见性：admin 全量；普通用户须为产品成员（docs/04 §4.3 权限：产品成员）。 */
export function assertCanView(
  user: { userId: number; groups: string[] },
  members: { userId: number }[],
): void {
  if (user.groups.includes('admin')) return
  if (!members.some((m) => m.userId === user.userId)) {
    throw new DomainError(PRODUCT_ERRORS.NOT_MEMBER, 403)
  }
}
