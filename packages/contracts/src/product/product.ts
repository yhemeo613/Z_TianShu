import { z } from 'zod'

/** 产品类型（docs/03 §3.2 product.type）。 */
export const productTypeEnum = z.enum(['normal', 'branch'])
export type ProductType = z.infer<typeof productTypeEnum>

/** 产品状态：正常 / 关闭（关闭后只读，docs/04 §4.3 核心规则）。 */
export const productStatusEnum = z.enum(['normal', 'closed'])
export type ProductStatus = z.infer<typeof productStatusEnum>

export const createProductSchema = z.object({
  name: z.string().min(1).max(64),
  /** 全局唯一，创建后默认不可改（docs/04 §4.3）。 */
  code: z.string().min(1).max(32).regex(/^[a-z][a-z0-9-]*$/, 'code 须为小写字母开头的 kebab-case'),
  productlineId: z.number().int().positive().optional(),
  type: productTypeEnum.default('normal'),
  desc: z.string().max(2000).optional(),
})

export type CreateProductInput = z.infer<typeof createProductSchema>

export const updateProductSchema = z.object({
  name: z.string().min(1).max(64).optional(),
  qaId: z.number().int().positive().optional(),
  desc: z.string().max(2000).optional(),
})

export type UpdateProductInput = z.infer<typeof updateProductSchema>

export const productQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: productStatusEnum.optional(),
  keyword: z.string().max(64).optional(),
})

export type ProductQuery = z.infer<typeof productQuerySchema>

export interface ProductView {
  id: number
  name: string
  code: string
  productlineId: number | null
  type: ProductType
  status: ProductStatus
  ownerId: number
  qaId: number | null
  desc: string
  createdAt: string
}

/** 模块树类型隔离（docs/03 §3.2 module.type）。 */
export const moduleTypeEnum = z.enum(['story', 'task', 'bug', 'case'])
export type ModuleType = z.infer<typeof moduleTypeEnum>

export const createModuleSchema = z.object({
  name: z.string().min(1).max(64),
  type: moduleTypeEnum,
  parentId: z.number().int().positive().nullable().default(null),
})

export type CreateModuleInput = z.infer<typeof createModuleSchema>

export const renameModuleSchema = z.object({
  name: z.string().min(1).max(64),
})

export const moveModuleSchema = z.object({
  newParentId: z.number().int().positive().nullable(),
})

export interface ModuleNodeView {
  id: number
  productId: number
  parentId: number | null
  path: string
  name: string
  type: ModuleType
}

/** 产品成员角色：owner 建者，member 被授权成员（docs/04 §4.3 权限）。 */
export const productMemberRoleEnum = z.enum(['owner', 'member'])

export interface ProductMemberView {
  productId: number
  userId: number
  role: z.infer<typeof productMemberRoleEnum>
}

/** 产品域错误码（BIZ 2000–2999，docs/06 §10.1）。 */
export const PRODUCT_ERRORS = {
  CODE_DUPLICATE: 'PRODUCT_CODE_DUPLICATE',
  NOT_FOUND: 'PRODUCT_NOT_FOUND',
  NOT_MEMBER: 'PRODUCT_NOT_MEMBER',
  CLOSED: 'PRODUCT_CLOSED',
  MODULE_HAS_CHILDREN: 'PRODUCT_MODULE_HAS_CHILDREN',
  MODULE_NOT_FOUND: 'PRODUCT_MODULE_NOT_FOUND',
  MODULE_TYPE_MISMATCH: 'PRODUCT_MODULE_TYPE_MISMATCH',
  MODULE_MOVE_CYCLE: 'PRODUCT_MODULE_MOVE_CYCLE',
  MEMBER_EXISTS: 'PRODUCT_MEMBER_EXISTS',
  FORBIDDEN_MANAGE: 'PRODUCT_FORBIDDEN_MANAGE',
} as const
