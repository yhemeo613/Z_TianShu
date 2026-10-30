import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'

beforeEach(() => setActivePinia(createPinia()))
import { createMemoryHistory, createRouter } from 'vue-router'

import DefaultLayout from '../DefaultLayout.vue'

describe('DefaultLayout', () => {
  it('渲染顶栏、侧栏与内容区', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div>content</div>' } }],
    })
    await router.push('/')
    await router.isReady()

    const wrapper = mount(DefaultLayout, {
      global: {
        plugins: [ElementPlus, router, createPinia()],
        stubs: { RouterView: true, RouterLink: true },
      },
    })

    expect(wrapper.find('header').exists()).toBe(true)
    expect(wrapper.find('header').text()).toContain('天枢')
    expect(wrapper.find('aside').exists()).toBe(true)
    expect(wrapper.find('main').exists()).toBe(true)
  })
})
