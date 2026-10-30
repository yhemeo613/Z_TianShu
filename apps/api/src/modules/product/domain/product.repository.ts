import type { Product, ProductMember, ProductModule } from './product.entity'

export interface ProductRepositoryPort {
  create(product: Omit<Product, 'id'>): Promise<Product>
  findById(id: number): Promise<Product | null>
  findByCode(code: string): Promise<Product | null>
  update(product: Product): Promise<void>
  /** 列表 + 可选过滤（分页在 service 内存分页，Prisma 化后下推 SQL）。 */
  list(filter: { status?: string; keyword?: string }): Promise<Product[]>
}

export interface ProductMemberRepositoryPort {
  add(member: ProductMember): Promise<'added' | 'exists'>
  listByProduct(productId: number): Promise<ProductMember[]>
  listByUser(userId: number): Promise<ProductMember[]>
}

export interface ProductModuleRepositoryPort {
  create(node: Omit<ProductModule, 'id'>): Promise<ProductModule>
  findById(id: number): Promise<ProductModule | null>
  update(node: ProductModule): Promise<void>
  remove(id: number): Promise<void>
  listByProduct(productId: number, type?: string): Promise<ProductModule[]>
}
