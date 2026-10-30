import type { INestApplication } from '@nestjs/common'

/**
 * 应用级统一配置：main.ts 与测试共用，保证测试路径与生产一致。
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api/v1')
  app.enableShutdownHooks()
}
