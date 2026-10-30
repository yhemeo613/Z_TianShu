import { Controller, Get, Inject } from '@nestjs/common'

import { APP_CONFIG } from '../config/constants'
import type { AppConfig } from '../config/configuration'

@Controller('health')
export class HealthController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get()
  check(): { status: string; version: string; timestamp: string } {
    return {
      status: 'ok',
      version: this.config.version,
      timestamp: new Date().toISOString(),
    }
  }
}
