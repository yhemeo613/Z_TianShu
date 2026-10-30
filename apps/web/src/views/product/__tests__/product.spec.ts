import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { createMemoryHistory, createRouter } from 'vue-router'

import ProductList from '../ProductList.vue'
import ProductDetail from '../ProductDetail.vue'

const PRODUCTS = [
  { id: 1, name: '天枢平台', code: 'tianshu-core', status: 'normal', ownerId: 1, type: 'normal', productlineId: null, desc: '', createdAt: '2026-10-30T00:00:00Z' },
  { id: 2, name: '移动端', code: 'mobile-app', status: 'closed', ownerId: 1, type: 'normal', productlineId: null, desc: '', createdAt: '2026-10-30T00:00:00Z' },
]

const MODULES = {
  list: [
    { id: 1, productId: 1, parentId: null, path: '/1', name: '用户域', type: 'story' },
    { id: 2, productId: 1, parentId: 1, path: '/1/2', name: '登录', type: 'story' },
  ],
}

function stubProductFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/auth/')) {
        return { ok: true, status: 200, json: async () => ({ list: [] }) }
      }
      if (url.includes('/modules')) return { ok: true, status: 200, json: async () => MODULES }
      if (/\/products\/\d+$/.test(url)) {
        return { ok: true, status: 200, json: async () => PRODUCTS[0] }
      }
      return { ok: true, status: 200, json: async () => ({ list: PRODUCTS, total: PRODUCTS.length, page: 1, pageSize: 50 }) }
    }),
  )
}

function buildRouter(): ReturnType<typeof createRouter> {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/products', name: 'products', component: ProductList },
      { path: '/products/:productId', name: 'product-detail', component: ProductDetail },
    ],
  })
}

describe('ProductList（验收 [web]：表格与卡片切换）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('默认表格渲染产品，切卡片后渲染卡片', async () => {
    stubProductFetch()
    const router = buildRouter()
    await router.push('/products')
    await router.isReady()

    const wrapper = mount(ProductList, { global: { plugins: [ElementPlus, router] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('天枢平台'))
    expect(wrapper.find('.el-table').exists()).toBe(true)

    await wrapper.findAll('.el-radio-button__original-radio')[1]!.setValue('card')
    await vi.waitFor(() => expect(wrapper.find('.zt-product-card').exists()).toBe(true))
    expect(wrapper.findAll('.zt-product-card').length).toBe(2)
  })
})

describe('ProductDetail（验收 [web]：详情页含模块树）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('渲染产品信息与模块树节点', async () => {
    stubProductFetch()
    const router = buildRouter()
    await router.push('/products/1')
    await router.isReady()

    const wrapper = mount(ProductDetail, { global: { plugins: [ElementPlus, router] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('天枢平台'))
    expect(wrapper.text()).toContain('用户域')
    expect(wrapper.text()).toContain('登录')
  })
})
