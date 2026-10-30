import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import type { ModuleNodeView, PageResult, ProductMemberView, ProductView } from '@tianshu/contracts'
import { PRODUCT_ERRORS } from '@tianshu/contracts'

import { AUTH_AUDIT_STORE } from '../../identity/identity.tokens'
import type { AuditStorePort } from '../../identity/domain/auth.session'
import type { AuthedUser } from '../../../common/decorators/current-user.decorator'
import { DomainError, assertCanManage, assertCanView } from '../domain/product.policy'
import { closeProduct } from '../domain/product.policy'
import type {
  ProductMemberRepositoryPort,
  ProductModuleRepositoryPort,
  ProductRepositoryPort,
} from '../domain/product.repository'
import type { Product, ProductModule } from '../domain/product.entity'
import { PRODUCT_MODULE_REPO, PRODUCT_REPO, PRODUCT_MEMBER_REPO } from '../product.tokens'

const PRODUCT_AUDIT = {
  CREATED: 'product.created',
  UPDATED: 'product.updated',
  CLOSED: 'product.closed',
} as const

function toConflict(code: string): never {
  throw new ConflictException(code)
}

function toForbidden(code: string): never {
  throw new ForbiddenException(code)
}

@Injectable()
export class ProductService {
  constructor(
    @Inject(PRODUCT_REPO) private readonly products: ProductRepositoryPort,
    @Inject(PRODUCT_MEMBER_REPO) private readonly members: ProductMemberRepositoryPort,
    @Inject(PRODUCT_MODULE_REPO) private readonly modules: ProductModuleRepositoryPort,
    @Inject(AUTH_AUDIT_STORE) private readonly audit: AuditStorePort,
  ) {}

  async create(user: AuthedUser, input: { name: string; code: string; productlineId?: number; type: string; desc?: string }): Promise<ProductView> {
    const dup = await this.products.findByCode(input.code)
    if (dup) toConflict(PRODUCT_ERRORS.CODE_DUPLICATE)

    const product = await this.products.create({
      name: input.name,
      code: input.code,
      productlineId: input.productlineId ?? null,
      type: input.type as Product['type'],
      status: 'normal',
      ownerId: user.userId,
      qaId: null,
      desc: input.desc ?? '',
      createdAt: Date.now(),
    })
    await this.members.add({ productId: product.id, userId: user.userId, role: 'owner' })
    await this.audit.append({
      action: PRODUCT_AUDIT.CREATED,
      userId: user.userId,
      account: user.account,
      ip: null,
      at: Date.now(),
      detail: { productId: product.id, code: product.code },
    })
    return this.toView(product)
  }

  async list(user: AuthedUser, query: { page: number; pageSize: number; status?: string; keyword?: string }): Promise<PageResult<ProductView>> {
    const all = await this.products.list({ status: query.status, keyword: query.keyword })

    // 数据权限：admin 全量；普通用户仅产品成员（docs/02 §8 数据范围）
    let visible = all
    if (!user.groups.includes('admin')) {
      const mine = new Set((await this.members.listByUser(user.userId)).map((m) => m.productId))
      visible = all.filter((p) => mine.has(p.id))
    }

    const start = (query.page - 1) * query.pageSize
    return {
      list: visible.slice(start, start + query.pageSize).map((p) => this.toView(p)),
      total: visible.length,
      page: query.page,
      pageSize: query.pageSize,
    }
  }

  async get(user: AuthedUser, id: number): Promise<ProductView> {
    const product = await this.products.findById(id)
    if (!product) throw new NotFoundException(PRODUCT_ERRORS.NOT_FOUND)
    try {
      await assertCanView(user, await this.members.listByProduct(id))
    } catch (err) {
      if (err instanceof DomainError) {
        if (err.httpStatus === 403) toForbidden(err.code)
        throw new NotFoundException(err.code)
      }
      throw err
    }
    return this.toView(product)
  }

  async update(user: AuthedUser, id: number, input: { name?: string; qaId?: number; desc?: string }): Promise<ProductView> {
    const product = await this.getManaged(user, id)
    if (input.name !== undefined) product.name = input.name
    if (input.qaId !== undefined) product.qaId = input.qaId
    if (input.desc !== undefined) product.desc = input.desc
    await this.products.update(product)
    await this.audit.append({
      action: PRODUCT_AUDIT.UPDATED,
      userId: user.userId,
      account: user.account,
      ip: null,
      at: Date.now(),
      detail: { productId: id, fields: Object.keys(input) },
    })
    return this.toView(product)
  }

  async close(user: AuthedUser, id: number): Promise<ProductView> {
    const product = await this.getManaged(user, id)
    closeProduct(product)
    await this.products.update(product)
    await this.audit.append({
      action: PRODUCT_AUDIT.CLOSED,
      userId: user.userId,
      account: user.account,
      ip: null,
      at: Date.now(),
      detail: { productId: id },
    })
    return this.toView(product)
  }

  // ---- 模块树 ----

  async listModules(user: AuthedUser, productId: number, type?: string): Promise<ModuleNodeView[]> {
    await this.get(user, productId)
    const list = await this.modules.listByProduct(productId, type)
    return list.map((m) => this.toModuleView(m))
  }

  async addModule(
    user: AuthedUser,
    productId: number,
    input: { name: string; type: string; parentId: number | null },
  ): Promise<ModuleNodeView> {
    await this.getManaged(user, productId)

    let path: string
    if (input.parentId === null) {
      path = ''
    } else {
      const parent = await this.modules.findById(input.parentId)
      if (!parent || parent.productId !== productId) throw new NotFoundException(PRODUCT_ERRORS.MODULE_NOT_FOUND)
      if (parent.type !== input.type) toConflict(PRODUCT_ERRORS.MODULE_TYPE_MISMATCH)
      path = parent.path
    }

    const created = await this.modules.create({
      productId,
      parentId: input.parentId,
      path: `${path}/${0}`,
      name: input.name,
      type: input.type as ProductModule['type'],
    })
    // 物化路径含自身 id：内存实现先占位再回填（Prisma 化后可用嵌套 create）
    created.path = `${path}/${created.id}`
    await this.modules.update(created)
    return this.toModuleView(created)
  }

  async renameModule(user: AuthedUser, moduleId: number, name: string): Promise<ModuleNodeView> {
    const node = await this.getManagedModule(user, moduleId)
    node.name = name
    await this.modules.update(node)
    return this.toModuleView(node)
  }

  async moveModule(user: AuthedUser, moduleId: number, newParentId: number | null): Promise<ModuleNodeView> {
    const node = await this.getManagedModule(user, moduleId)

    if (newParentId !== null) {
      if (newParentId === node.id) toConflict(PRODUCT_ERRORS.MODULE_MOVE_CYCLE)
      const parent = await this.modules.findById(newParentId)
      if (!parent || parent.productId !== node.productId) throw new NotFoundException(PRODUCT_ERRORS.MODULE_NOT_FOUND)
      if (parent.type !== node.type) toConflict(PRODUCT_ERRORS.MODULE_TYPE_MISMATCH)
      // 环检测：新父的 path 不得包含自身（把自己挂到自己的后代下）
      if (parent.path.startsWith(`${node.path}/`)) toConflict(PRODUCT_ERRORS.MODULE_MOVE_CYCLE)
    }

    const oldPath = node.path
    node.parentId = newParentId
    node.path = `${newParentId === null ? '' : (await this.modules.findById(newParentId))!.path}/${node.id}`
    await this.modules.update(node)

    // 重算子树物化路径
    const all = await this.modules.listByProduct(node.productId)
    for (const child of all.filter((m) => m.path.startsWith(`${oldPath}/`))) {
      child.path = `${node.path}${child.path.slice(oldPath.length)}`
      await this.modules.update(child)
    }
    return this.toModuleView(node)
  }

  async removeModule(user: AuthedUser, moduleId: number): Promise<void> {
    const node = await this.getManagedModule(user, moduleId)
    const all = await this.modules.listByProduct(node.productId)
    // 模块删除前必须迁移或清空其下对象（docs/04 §4.3）：有子节点即拒绝
    if (all.some((m) => m.path.startsWith(`${node.path}/`))) {
      toConflict(PRODUCT_ERRORS.MODULE_HAS_CHILDREN)
    }
    await this.modules.remove(moduleId)
  }

  // ---- 成员 ----

  async addMember(user: AuthedUser, productId: number, memberUserId: number, role: 'owner' | 'member' = 'member'): Promise<ProductMemberView> {
    await this.getManaged(user, productId)
    const result = await this.members.add({ productId, userId: memberUserId, role })
    if (result === 'exists') toConflict(PRODUCT_ERRORS.MEMBER_EXISTS)
    return { productId, userId: memberUserId, role }
  }

  async listMembers(user: AuthedUser, productId: number): Promise<ProductMemberView[]> {
    await this.get(user, productId)
    return this.members.listByProduct(productId)
  }

  // ---- 内部 ----

  private async getManaged(user: AuthedUser, productId: number): Promise<Product> {
    const product = await this.products.findById(productId)
    if (!product) throw new NotFoundException(PRODUCT_ERRORS.NOT_FOUND)
    try {
      assertCanManage(user, product, await this.members.listByProduct(productId))
    } catch (err) {
      if (err instanceof DomainError) toForbidden(err.code)
      throw err
    }
    return product
  }

  private async getManagedModule(user: AuthedUser, moduleId: number): Promise<ProductModule> {
    const node = await this.modules.findById(moduleId)
    if (!node) throw new NotFoundException(PRODUCT_ERRORS.MODULE_NOT_FOUND)
    await this.getManaged(user, node.productId)
    return node
  }

  private toView(product: Product): ProductView {
    return {
      id: product.id,
      name: product.name,
      code: product.code,
      productlineId: product.productlineId,
      type: product.type,
      status: product.status,
      ownerId: product.ownerId,
      qaId: product.qaId,
      desc: product.desc,
      createdAt: new Date(product.createdAt).toISOString(),
    }
  }

  private toModuleView(node: ProductModule) {
    return { id: node.id, productId: node.productId, parentId: node.parentId, path: node.path, name: node.name, type: node.type }
  }
}
