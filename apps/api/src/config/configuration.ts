import { parseEnv } from './env.schema'

export interface AppConfig {
  env: string
  port: number
  version: string
  databaseUrl: string
  redisUrl: string
  jwtAccessSecret: string
}

export const configuration: AppConfig = (() => {
  const env = parseEnv()
  return {
    env: env.NODE_ENV,
    port: env.PORT,
    version: env.APP_VERSION,
    databaseUrl: env.DATABASE_URL,
    redisUrl: env.REDIS_URL,
    jwtAccessSecret: env.JWT_ACCESS_SECRET,
  }
})()
