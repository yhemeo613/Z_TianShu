import { z } from 'zod'

/** 分页查询参数（docs/06 §5：查询参数 camelCase）。 */
export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
})

export type PageQuery = z.infer<typeof pageQuerySchema>

export interface PageResult<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}
