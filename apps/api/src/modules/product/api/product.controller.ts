import { Body, Controller, Get, HttpCode, Inject, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'

import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard'
import { AuthedUser, CurrentUser } from '../../../common/decorators/current-user.decorator'
import { RequirePermission } from '../../../common/decorators/permission.decorator'
import { ProductService } from '../application/product.service'
import {
  parseAddMember,
  parseCreateModule,
  parseCreateProduct,
  parseProductQuery,
  parseUpdateProduct,
  listModulesQuerySchema,
  parseBody,
} from '../api/product.dto'

@UseGuards(JwtAuthGuard)
@Controller('products')
export class ProductController {
  constructor(@Inject(ProductService) private readonly productService: ProductService) {}

  @Post()
  @RequirePermission('product.create')
  async create(@CurrentUser() user: AuthedUser, @Body() body: unknown) {
    return this.productService.create(user, parseCreateProduct(body))
  }

  @Get()
  async list(@CurrentUser() user: AuthedUser, @Query() query: unknown) {
    return this.productService.list(user, parseProductQuery(query))
  }

  @Get(':productId')
  async get(@CurrentUser() user: AuthedUser, @Param('productId', ParseIntPipe) productId: number) {
    return this.productService.get(user, productId)
  }

  @Patch(':productId')
  @RequirePermission('product.edit')
  async update(
    @CurrentUser() user: AuthedUser,
    @Param('productId', ParseIntPipe) productId: number,
    @Body() body: unknown,
  ) {
    return this.productService.update(user, productId, parseUpdateProduct(body))
  }

  @Post(':productId/close')
  @RequirePermission('product.close')
  @HttpCode(200)
  async close(@CurrentUser() user: AuthedUser, @Param('productId', ParseIntPipe) productId: number) {
    return this.productService.close(user, productId)
  }

  @Get(':productId/modules')
  async listModules(
    @CurrentUser() user: AuthedUser,
    @Param('productId', ParseIntPipe) productId: number,
    @Query() query: unknown,
  ) {
    const { type } = parseBody(listModulesQuerySchema, query)
    return { list: await this.productService.listModules(user, productId, type) }
  }

  @Post(':productId/modules')
  @RequirePermission('product.edit')
  async addModule(
    @CurrentUser() user: AuthedUser,
    @Param('productId', ParseIntPipe) productId: number,
    @Body() body: unknown,
  ) {
    return this.productService.addModule(user, productId, parseCreateModule(body))
  }

  @Post(':productId/members')
  @RequirePermission('product.edit')
  async addMember(
    @CurrentUser() user: AuthedUser,
    @Param('productId', ParseIntPipe) productId: number,
    @Body() body: unknown,
  ) {
    const input = parseAddMember(body)
    return this.productService.addMember(user, productId, input.userId, input.role)
  }

  @Get(':productId/members')
  async listMembers(@CurrentUser() user: AuthedUser, @Param('productId', ParseIntPipe) productId: number) {
    return { list: await this.productService.listMembers(user, productId) }
  }
}
