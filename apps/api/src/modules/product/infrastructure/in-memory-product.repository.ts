import type {
  ProductMemberRepositoryPort,
  ProductModuleRepositoryPort,
  ProductRepositoryPort,
} from '../domain/product.repository'
import type { Product, ProductMember, ProductModule } from '../domain/product.entity'

/** 内存实现：骨架期用（工单 deny prisma/migrations），接口不变替换 Prisma 仓储。 */

export class InMemoryProductRepository implements ProductRepositoryPort {
  private readonly products = new Map<number, Product>()
  private nextId = 1

  async create(product: Omit<Product, 'id'>): Promise<Product> {
    const created = { ...product, id: this.nextId++ }
    this.products.set(created.id, created)
    return created
  }

  async findById(id: number): Promise<Product | null> {
    return this.products.get(id) ?? null
  }

  async findByCode(code: string): Promise<Product | null> {
    for (const product of this.products.values()) {
      if (product.code === code) return product
    }
    return null
  }

  async update(product: Product): Promise<void> {
    this.products.set(product.id, product)
  }

  async list(filter: { status?: string; keyword?: string }): Promise<Product[]> {
    let list = [...this.products.values()]
    if (filter.status) list = list.filter((p) => p.status === filter.status)
    if (filter.keyword) {
      const kw = filter.keyword.toLowerCase()
      list = list.filter((p) => p.name.toLowerCase().includes(kw) || p.code.toLowerCase().includes(kw))
    }
    return list.sort((a, b) => a.id - b.id)
  }
}

export class InMemoryProductMemberRepository implements ProductMemberRepositoryPort {
  private readonly members: ProductMember[] = []

  async add(member: ProductMember): Promise<'added' | 'exists'> {
    const dup = this.members.find((m) => m.productId === member.productId && m.userId === member.userId)
    if (dup) return 'exists'
    this.members.push(member)
    return 'added'
  }

  async listByProduct(productId: number): Promise<ProductMember[]> {
    return this.members.filter((m) => m.productId === productId)
  }

  async listByUser(userId: number): Promise<ProductMember[]> {
    return this.members.filter((m) => m.userId === userId)
  }
}

export class InMemoryProductModuleRepository implements ProductModuleRepositoryPort {
  private readonly modules = new Map<number, ProductModule>()
  private nextId = 1

  async create(node: Omit<ProductModule, 'id'>): Promise<ProductModule> {
    const created = { ...node, id: this.nextId++ }
    this.modules.set(created.id, created)
    return created
  }

  async findById(id: number): Promise<ProductModule | null> {
    return this.modules.get(id) ?? null
  }

  async update(node: ProductModule): Promise<void> {
    this.modules.set(node.id, node)
  }

  async remove(id: number): Promise<void> {
    this.modules.delete(id)
  }

  async listByProduct(productId: number, type?: string): Promise<ProductModule[]> {
    let list = [...this.modules.values()].filter((m) => m.productId === productId)
    if (type) list = list.filter((m) => m.type === type)
    return list.sort((a, b) => a.path.localeCompare(b.path))
  }
}
