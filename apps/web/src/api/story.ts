import type { StoryQuery, StoryVersionView, StoryView } from '@tianshu/contracts'

import { useSessionStore } from '@/stores/session'

function base(): string {
  return (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api/v1'
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const session = useSessionStore()
  const res = await fetch(`${base()}${url}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${session.accessToken}` },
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

/** 需求域 API：页面统一走本层（docs/06 §3）。 */
export const storyApi = {
  list: (productId: number, q: Partial<StoryQuery>) =>
    request<{ list: StoryView[] }>('GET', `/products/${productId}/stories${query(q)}`),
  get: (id: number) => request<StoryView>('GET', `/stories/${id}`),
  versions: (id: number) => request<{ list: StoryVersionView[] }>('GET', `/stories/${id}/versions`),
  diff: (id: number, vFrom: number, vTo: number) =>
    request<{ list: Array<{ field: string; from: unknown; to: unknown }> }>(
      'GET',
      `/stories/${id}/versions/${vTo}/diff${vFrom ? `?vs=${vFrom}` : ''}`,
    ),
  transition: (id: number, event: 'submit-review' | 'activate', body?: unknown) =>
    request<StoryView>('POST', `/stories/${id}/${event}`, body ?? {}),
  review: (id: number, result: 'approve' | 'reject', opinion?: string) =>
    request<StoryView>('POST', `/stories/${id}/review`, { result, opinion }),
  close: (id: number, reason: string) => request<StoryView>('POST', `/stories/${id}/close`, { reason }),
}
