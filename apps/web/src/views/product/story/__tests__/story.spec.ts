import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { createMemoryHistory, createRouter } from 'vue-router'

import StoryDetail from '../StoryDetail.vue'

const STORY = {
  id: 1,
  code: 'CRM-S-1',
  productId: 1,
  kind: 'story',
  title: '需求一',
  desc: '',
  pri: 3,
  status: 'active',
  moduleId: null,
  parentId: null,
  estimate: null,
  assignedTo: null,
  taskCount: 0,
  version: 2,
  closedReason: null,
  createdAt: '2026-10-30T00:00:00Z',
  updatedAt: '2026-10-30T01:00:00Z',
}

const VERSIONS = {
  list: [
    { storyId: 1, version: 1, reason: 'created', changedBy: 1, changedAt: '2026-10-30T00:00:00Z', snapshot: { title: '需求一', pri: 3 } },
    { storyId: 1, version: 2, reason: '评审意见调整优先级', changedBy: 1, changedAt: '2026-10-30T01:00:00Z', snapshot: { title: '需求一', pri: 1 } },
  ],
}

describe('StoryDetail（验收 [web]：版本对比与历史时间线）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('渲染编号/状态、版本时间线，并可对比出字段差异', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/versions/') && url.includes('/diff')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ list: [{ field: 'pri', from: 3, to: 1 }, { field: 'title', from: '需求一', to: '需求一' }] }),
          }
        }
        if (url.includes('/versions')) return { ok: true, status: 200, json: async () => VERSIONS }
        if (url.includes('/stories/')) return { ok: true, status: 200, json: async () => STORY }
        return { ok: true, status: 200, json: async () => ({ list: [] }) }
      }),
    )

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/stories/:storyId', name: 'story-detail', component: StoryDetail }],
    })
    await router.push('/stories/1')
    await router.isReady()

    const wrapper = mount(StoryDetail, { global: { plugins: [ElementPlus, router] } })

    // 详情头
    await vi.waitFor(() => expect(wrapper.text()).toContain('CRM-S-1'))
    expect(wrapper.text()).toContain('需求一')

    // 历史时间线：两个版本 + 变更原因
    expect(wrapper.text()).toContain('评审意见调整优先级')

    // 版本对比：默认 v1 → v2，点击对比出字段差异表
    const compareButton = wrapper.findAll('button').find((b) => b.text() === '对比')
    expect(compareButton).toBeDefined()
    await compareButton!.trigger('click')
    await vi.waitFor(() => expect(wrapper.findAll('.el-table__row').length).toBeGreaterThan(0))
    expect(wrapper.text()).toContain('pri')
  })
})
