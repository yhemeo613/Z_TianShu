import { Body, Controller, Get, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'

import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard'
import { AuthedUser, CurrentUser } from '../../../common/decorators/current-user.decorator'
import { AuthService } from '../application/auth.service'
import { logoutBodySchema, parseBody, parseLogin, refreshBodySchema } from './auth.dto'

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Req() request: FastifyRequest) {
    const input = parseLogin(body)
    return this.auth.login(input.account, input.password, request.ip ?? null)
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: unknown) {
    const input = parseBody(refreshBodySchema, body)
    return this.auth.refresh(input.refreshToken)
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Body() body: unknown, @Req() request: FastifyRequest) {
    const input = parseBody(logoutBodySchema, body)
    await this.auth.logout(input.refreshToken ?? null, request.ip ?? null)
    return { ok: true }
  }

  @Get('menus')
  @UseGuards(JwtAuthGuard)
  async menus(@CurrentUser() user: AuthedUser) {
    return { list: await this.auth.menus(user.userId) }
  }
}
