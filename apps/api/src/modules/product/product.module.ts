import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'

import { APP_CONFIG } from '../../config/constants'
import type { AppConfig } from '../../config/configuration'
import { IdentityModule } from '../identity/identity.module'
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard'
import { ProductController } from './api/product.controller'
import { ProductModuleController } from './api/product.module.controller'
import { ProductService } from './application/product.service'
import {
  InMemoryProductMemberRepository,
  InMemoryProductModuleRepository,
  InMemoryProductRepository,
} from './infrastructure/in-memory-product.repository'
import { PRODUCT_MEMBER_REPO, PRODUCT_MODULE_REPO, PRODUCT_REPO } from './product.tokens'

/**
 * 产品域（docs/04 §4.3）。仓储为内存骨架（工单 deny prisma/migrations）；
 * 复用 identity 导出的审计存储（跨模块只调对方导出服务）。
 */
@Module({
  imports: [
    // identity 未导出 JwtModule（其工单 deny 本任务改动），此处按同参数自注册
    JwtModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        secret: config.jwtAccessSecret,
        signOptions: { expiresIn: '15m' },
      }),
    }),
    IdentityModule,
  ],
  controllers: [ProductController, ProductModuleController],
  providers: [
    { provide: PRODUCT_REPO, useClass: InMemoryProductRepository },
    { provide: PRODUCT_MEMBER_REPO, useClass: InMemoryProductMemberRepository },
    { provide: PRODUCT_MODULE_REPO, useClass: InMemoryProductModuleRepository },
    ProductService,
    JwtAuthGuard,
  ],
  exports: [PRODUCT_REPO, PRODUCT_MEMBER_REPO, PRODUCT_MODULE_REPO],
})
export class ProductModule {}
