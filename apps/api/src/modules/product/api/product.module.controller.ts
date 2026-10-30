import { Body, Controller, Delete, HttpCode, Inject, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common'

import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard'
import { AuthedUser, CurrentUser } from '../../../common/decorators/current-user.decorator'
import { RequirePermission } from '../../../common/decorators/permission.decorator'
import { ProductService } from '../application/product.service'
import { parseMoveModule, parseRenameModule } from '../api/product.dto'

/** 模块节点级操作（docs/04 §4.3 API：PATCH /modules/{id}、POST /modules/{id}/move）。 */
@UseGuards(JwtAuthGuard)
@Controller('modules')
export class ProductModuleController {
  constructor(@Inject(ProductService) private readonly productService: ProductService) {}

  @Patch(':moduleId')
  @RequirePermission('product.edit')
  async rename(@CurrentUser() user: AuthedUser, @Param('moduleId', ParseIntPipe) moduleId: number, @Body() body: unknown) {
    return this.productService.renameModule(user, moduleId, parseRenameModule(body).name)
  }

  @Post(':moduleId/move')
  @RequirePermission('product.edit')
  @HttpCode(200)
  async move(@CurrentUser() user: AuthedUser, @Param('moduleId', ParseIntPipe) moduleId: number, @Body() body: unknown) {
    return this.productService.moveModule(user, moduleId, parseMoveModule(body).newParentId)
  }

  @Delete(':moduleId')
  @RequirePermission('product.edit')
  async remove(@CurrentUser() user: AuthedUser, @Param('moduleId', ParseIntPipe) moduleId: number) {
    await this.productService.removeModule(user, moduleId)
    return { ok: true }
  }
}
