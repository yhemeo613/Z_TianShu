import { Module } from '@nestjs/common'

import { ConfigModule } from './config/config.module'
import { HealthModule } from './health/health.module'
import { IdentityModule } from './modules/identity/identity.module'

@Module({
  imports: [ConfigModule, HealthModule, IdentityModule],
})
export class AppModule {}
