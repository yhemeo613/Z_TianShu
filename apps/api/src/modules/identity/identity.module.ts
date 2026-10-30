import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { hash as argon2Hash } from '@node-rs/argon2'

import { APP_CONFIG } from '../../config/constants'
import type { AppConfig } from '../../config/configuration'
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard'
import { AuthController } from './api/auth.controller'
import { AuthService } from './application/auth.service'
import {
  InMemoryAuditStore,
  InMemorySessionStore,
  InMemoryUserRepository,
  seedUsers,
} from './infrastructure/in-memory-identity.repository'
import { AUTH_AUDIT_STORE, AUTH_SESSION_STORE, AUTH_USER_REPO } from './identity.tokens'
import type { UserRepositoryPort } from './domain/auth.session'

/**
 * 认证与权限骨架：仓储为内存实现（工单 deny prisma/migrations），
 * 后续任务引入 Prisma 时仅替换 provider，domain 与 application 不动。
 */
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        secret: config.jwtAccessSecret,
        signOptions: { expiresIn: '15m' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    {
      provide: AUTH_USER_REPO,
      useFactory: async (): Promise<UserRepositoryPort> => {
        const repository = new InMemoryUserRepository()
        await repository.seed(await seedUsers((plain) => argon2Hash(plain)))
        return repository
      },
    },
    { provide: AUTH_SESSION_STORE, useClass: InMemorySessionStore },
    { provide: AUTH_AUDIT_STORE, useClass: InMemoryAuditStore },
    AuthService,
    JwtAuthGuard,
  ],
  exports: [AUTH_USER_REPO, AUTH_SESSION_STORE, AUTH_AUDIT_STORE, JwtAuthGuard],
})
export class IdentityModule {}
