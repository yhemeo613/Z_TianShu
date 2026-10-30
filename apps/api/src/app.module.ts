import { Module } from '@nestjs/common'

import { ConfigModule } from './config/config.module'
import { HealthModule } from './health/health.module'
import { IdentityModule } from './modules/identity/identity.module'
import { ProductModule } from './modules/product/product.module'

@Module({
  imports: [ConfigModule, HealthModule, IdentityModule, ProductModule],
})
export class AppModule {}
