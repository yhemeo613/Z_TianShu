import { BadRequestException } from '@nestjs/common'
import type { z, ZodType } from 'zod'

/** Zod 校验失败统一 400 + VALID_REQUIRED（docs/06 §10.1）。schema 均来自 @tianshu/contracts。 */
export function parseBody<S extends ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input)
  if (!result.success) throw new BadRequestException('VALID_REQUIRED')
  return result.data
}
