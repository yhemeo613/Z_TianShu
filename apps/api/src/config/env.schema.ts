import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_VERSION: z.string().min(1).default('0.0.0'),
  DATABASE_URL: z.string().url().default('postgresql://tianshu:tianshu_dev@localhost:5432/tianshu'),
  REDIS_URL: z.string().url().default('redis://localhost:6379/0'),
})

export type AppEnv = z.infer<typeof envSchema>

/** 缺失或非法的环境变量直接抛错，禁止带病启动（docs/06 §8.1）。 */
export function parseEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(raw)
}
