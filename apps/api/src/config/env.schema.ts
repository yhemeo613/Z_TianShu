import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_VERSION: z.string().min(1).default('0.0.0'),
  DATABASE_URL: z.string().url().default('postgresql://tianshu:tianshu_dev@localhost:5432/tianshu'),
  REDIS_URL: z.string().url().default('redis://localhost:6379/0'),
  // 开发默认值仅供本地/CI 测试启动；生产必须显式注入（docs/06 §8.1）
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-me'),
})

export type AppEnv = z.infer<typeof envSchema>

const DEV_JWT_SECRET = 'dev-access-secret-change-me'

/** 缺失或非法的环境变量直接抛错，禁止带病启动（docs/06 §8.1）。 */
export function parseEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.parse(raw)
  // 生产环境禁止以公开的开发默认密钥启动（评审 P1：否则任何人都可伪造 admin JWT）
  if (parsed.NODE_ENV === 'production' && (!raw.JWT_ACCESS_SECRET || raw.JWT_ACCESS_SECRET === DEV_JWT_SECRET)) {
    throw new Error('生产环境必须显式注入 JWT_ACCESS_SECRET（禁止使用开发默认值）')
  }
  return parsed
}
