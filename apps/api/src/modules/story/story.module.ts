import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'

import { APP_CONFIG } from '../../config/constants'
import type { AppConfig } from '../../config/configuration'
import { IdentityModule } from '../identity/identity.module'
import { ProductModule } from '../product/product.module'
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard'
import { StoryController } from './api/story.controller'
import { StoryService } from './application/story.service'
import {
  InMemoryStoryRepository,
  InMemoryStoryVersionRepository,
} from './infrastructure/in-memory-story.repository'
import { STORY_REPO, STORY_VERSION_REPO } from './story.tokens'

/**
 * 需求域（docs/04 §4.6）。仓储为内存骨架（工单 deny prisma/migrations）。
 * 跨模块：注入 product 导出的仓储 token（编号取 product.code、可见性走成员仓储），
 * 并复用产品域纯策略函数 assertStoryCreatable（关闭只读）与 assertCanView。
 */
@Module({
  imports: [
    // identity 未导出 JwtModule（deny 约束），按同参数自注册（与 product 模块一致）
    JwtModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        secret: config.jwtAccessSecret,
        signOptions: { expiresIn: '15m' },
      }),
    }),
    IdentityModule,
    ProductModule,
  ],
  controllers: [StoryController],
  providers: [
    { provide: STORY_REPO, useClass: InMemoryStoryRepository },
    { provide: STORY_VERSION_REPO, useClass: InMemoryStoryVersionRepository },
    StoryService,
    JwtAuthGuard,
  ],
  exports: [STORY_REPO, STORY_VERSION_REPO],
})
export class StoryModule {}
