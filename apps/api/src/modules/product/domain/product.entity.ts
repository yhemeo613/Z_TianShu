import type { ModuleType, ProductStatus, ProductType } from '@tianshu/contracts'

export interface Product {
  id: number
  name: string
  code: string
  productlineId: number | null
  type: ProductType
  status: ProductStatus
  ownerId: number
  /** QA 负责人（docs/03 §3.2 product.qa_id）。 */
  qaId: number | null
  desc: string
  createdAt: number
}

export interface ProductMember {
  productId: number
  userId: number
  role: 'owner' | 'member'
}

export interface ProductModule {
  id: number
  productId: number
  parentId: number | null
  /** 物化路径，如 "/1/5"；根节点为 "/{id}"。 */
  path: string
  name: string
  type: ModuleType
}
