import { Global, Module } from '@nestjs/common'

import { APP_CONFIG } from './constants'
import { configuration } from './configuration'

/** 全局配置模块：任何模块无需显式 import 即可 @Inject(APP_CONFIG)。 */
@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useValue: configuration }],
  exports: [{ provide: APP_CONFIG, useValue: configuration }],
})
export class ConfigModule {}
