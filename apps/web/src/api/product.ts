import type {
  CreateProductInput,
  ModuleNodeView,
  PageResult,
  ProductMemberView,
  ProductQuery,
  ProductView,
} from '@tianshu/contracts'

import { useSessionStore } from '@/stores/session'

function base(): string {
  return (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api/v1'
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const session = useSessionStore()
  const res = await fetch(`${base()}${url}`, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${session.accessToken}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`请求失败（${res.status}）`)
  return (await res.json()) as T
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const s = search.toString()
  return s ? `?${s}` : ''
}

/** 产品域 API：页面不直接 fetch，统一走本层（docs/06 §3）。 */
export const productApi = {
  list: (q: Partial<ProductQuery>) =>
    request<PageResult<ProductView>>('GET', `/products${query(q)}`),
  get: (id: number) => request<ProductView>('GET', `/products/${id}`),
  create: (input: CreateProductInput) => request<ProductView>('POST', '/products', input),
  update: (id: number, patch: { name?: string; desc?: string }) =>
    request<ProductView>('PATCH', `/products/${id}`, patch),
  close: (id: number) => request<ProductView>('POST', `/products/${id}/close`),
  listModules: (productId: number, type?: string) =>
    request<{ list: ModuleNodeView[] }>('GET', `/products/${productId}/modules${query({ type })}`),
  addModule: (productId: number, input: { name: string; type: string; parentId: number | null }) =>
    request<ModuleNodeView>('POST', `/products/${productId}/modules`, input),
  renameModule: (moduleId: number, name: string) =>
    request<ModuleNodeView>('PATCH', `/modules/${moduleId}`, { name }),
  moveModule: (moduleId: number, newParentId: number | null) =>
    request<ModuleNodeView>('POST', `/modules/${moduleId}/move`, { newParentId }),
  removeModule: (moduleId: number) => request<{ ok: boolean }>('DELETE', `/modules/${moduleId}`),
  addMember: (productId: number, userId: number) =>
    request<ProductMemberView>('POST', `/products/${productId}/members`, { userId }),
}
