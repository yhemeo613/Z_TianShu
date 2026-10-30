import { SetMetadata } from '@nestjs/common'

/** 功能权限点（docs/02 §8：@RequirePermission('story.edit')）。 */
export const PERMISSION_KEY = 'requirePermission'
export const RequirePermission = (...codes: string[]): MethodDecorator & ClassDecorator =>
  SetMetadata(PERMISSION_KEY, codes)

/** 标记公开路由：全局守卫启用后跳过认证。 */
export const IS_PUBLIC_KEY = 'isPublic'
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true)
