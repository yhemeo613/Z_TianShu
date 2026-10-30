import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'

import { AUTH_ERRORS } from '@tianshu/contracts'

import { PERMISSION_KEY } from '../decorators/permission.decorator'
import type { AuthedRequest, AuthedUser } from '../decorators/current-user.decorator'
import type { JwtPayload } from '../../modules/identity/application/auth.service'

/**
 * JWT 认证守卫（docs/02 §8.2 判定流程第一层：已登录?）。
 * 骨架期按路由 @UseGuards 挂载；权限装饰器命中时做功能权限第二层校验（admin 组放行）。
 * 注：vitest(esbuild) 不产出 design:paramtypes，注入一律显式 @Inject。
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>()
    const header = request.headers.authorization

    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException(AUTH_ERRORS.TOKEN_INVALID)
    }

    let user: AuthedUser
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(header.slice(7))
      user = { userId: payload.sub, account: payload.account, groups: payload.groups, sid: payload.sid }
    } catch (err) {
      // 区分过期与无效：web 侧按 TOKEN_EXPIRED 触发刷新，垃圾 token 不能引发刷新循环
      const expired = (err as { name?: string })?.name === 'TokenExpiredError'
      throw new UnauthorizedException(expired ? AUTH_ERRORS.TOKEN_EXPIRED : AUTH_ERRORS.TOKEN_INVALID)
    }

    const required = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (required && required.length > 0 && !user.groups.includes('admin')) {
      // 骨架期：非 admin 缺少权限解析服务（PermissionService），一律拒绝；后续任务接入 group_privilege。
      throw new ForbiddenException('PERM_DENIED')
    }

    request.user = user
    return true
  }
}
