
import { z } from 'zod'
import { BadRequestException } from '@nestjs/common'

import type {
  CreateModuleInput,
  CreateProductInput,
  ProductQuery,
  UpdateProductInput,
} from '@tianshu/contracts'
import {
  createModuleSchema,
  createProductSchema,
  moveModuleSchema,
  productQuerySchema,
  renameModuleSchema,
  updateProductSchema,
} from '@tianshu/contracts'

export type { CreateModuleInput, CreateProductInput, ProductQuery, UpdateProductInput }

export const addMemberSchema = z.object({
  userId: z.number().int().positive(),
  role: z.enum(['owner', 'member']).default('member'),
})

export const listModulesQuerySchema = z.object({
  type: z.enum(['story', 'task', 'bug', 'case']).optional(),
})

/** Zod 校验失败统一 400 + VALID_REQUIRED（docs/06 §10.1）。 */
export function parseBody<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input)
  if (!result.success) throw new BadRequestException('VALID_REQUIRED')
  return result.data
}

export const parseCreateProduct = (b: unknown): CreateProductInput => parseBody(createProductSchema, b)
export const parseUpdateProduct = (b: unknown): UpdateProductInput => parseBody(updateProductSchema, b)
export const parseProductQuery = (q: unknown): ProductQuery => parseBody(productQuerySchema, q)
export const parseCreateModule = (b: unknown): CreateModuleInput => parseBody(createModuleSchema, b)
export const parseRenameModule = (b: unknown): { name: string } => parseBody(renameModuleSchema, b)
export const parseMoveModule = (b: unknown): { newParentId: number | null } => parseBody(moveModuleSchema, b)
export const parseAddMember = (b: unknown): { userId: number; role: 'owner' | 'member' } => parseBody(addMemberSchema, b)
