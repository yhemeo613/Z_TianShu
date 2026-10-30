import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import {
  changeStorySchema,
  closeStorySchema,
  createStorySchema,
  reviewStorySchema,
  storyQuerySchema,
  updateStorySchema,
} from '@tianshu/contracts'

import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard'
import { AuthedUser, CurrentUser } from '../../../common/decorators/current-user.decorator'
import { RequirePermission } from '../../../common/decorators/permission.decorator'
import { StoryService } from '../application/story.service'
import { parseBody } from '../api/story.dto'

@UseGuards(JwtAuthGuard)
@Controller()
export class StoryController {
  constructor(@Inject(StoryService) private readonly storyService: StoryService) {}

  @Get('products/:productId/stories')
  async list(
    @CurrentUser() user: AuthedUser,
    @Param('productId', ParseIntPipe) productId: number,
    @Query() query: unknown,
  ) {
    return { list: await this.storyService.list(user, productId, parseBody(storyQuerySchema, query)) }
  }

  @Post('products/:productId/stories')
  @RequirePermission('story.create')
  async create(
    @CurrentUser() user: AuthedUser,
    @Param('productId', ParseIntPipe) productId: number,
    @Body() body: unknown,
  ) {
    return this.storyService.create(user, productId, parseBody(createStorySchema, body))
  }

  @Get('stories/:id')
  async get(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number) {
    return this.storyService.get(user, id)
  }

  @Patch('stories/:id')
  @RequirePermission('story.edit')
  async update(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.storyService.update(user, id, parseBody(updateStorySchema, body))
  }

  @Delete('stories/:id')
  @RequirePermission('story.edit')
  async remove(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number) {
    return this.storyService.remove(user, id)
  }

  @Post('stories/:id/submit-review')
  @RequirePermission('story.edit')
  @HttpCode(200)
  async submitReview(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number) {
    return this.storyService.transitionByEvent(user, id, 'submit')
  }

  @Post('stories/:id/review')
  @RequirePermission('story.review')
  @HttpCode(200)
  async review(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const input = parseBody(reviewStorySchema, body)
    return this.storyService.transitionByEvent(user, id, input.result, { opinion: input.opinion })
  }

  @Post('stories/:id/change')
  @RequirePermission('story.edit')
  @HttpCode(200)
  async change(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const input = parseBody(changeStorySchema, body)
    return this.storyService.change(user, id, input.reason, input.patch)
  }

  @Post('stories/:id/close')
  @RequirePermission('story.close')
  @HttpCode(200)
  async close(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const input = parseBody(closeStorySchema, body)
    return this.storyService.transitionByEvent(user, id, 'close', { reason: input.reason })
  }

  @Post('stories/:id/activate')
  @RequirePermission('story.edit')
  @HttpCode(200)
  async activate(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number) {
    return this.storyService.transitionByEvent(user, id, 'activate')
  }

  @Get('stories/:id/versions')
  async versions(@CurrentUser() user: AuthedUser, @Param('id', ParseIntPipe) id: number) {
    return { list: await this.storyService.listVersions(user, id) }
  }

  @Get('stories/:id/versions/:v/diff')
  async diff(
    @CurrentUser() user: AuthedUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('v', ParseIntPipe) v: number,
    @Query('vs') vs?: string,
  ) {
    const vTo = v
    const vFrom = vs !== undefined ? Number(vs) : v - 1
    return { list: await this.storyService.diffVersions(user, id, vFrom, vTo) }
  }
}
