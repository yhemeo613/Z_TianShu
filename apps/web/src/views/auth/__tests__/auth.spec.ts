import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { createMemoryHistory, createRouter } from 'vue-router'

import { setupRouterGuards } from '@/router/guards'
import { useSessionStore } from '@/stores/session'
import LoginView from '../LoginView.vue'

function stubFetchOnce(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        url.includes('/auth/login')
          ? { accessToken: 'header.payload.sig', refreshToken: 'r'.repeat(48), expiresIn: 900 }
          : { list: [{ key: 'dashboard', title: '地盘', path: '/' }] },
    })),
  )
}

function buildRouter(): ReturnType<typeof createRouter> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: { template: '<div>login</div>' }, meta: { public: true } },
      { path: '/dashboard', name: 'dashboard', component: { template: '<div>dash</div>' } },
    ],
  })
  setupRouterGuards(router)
  return router
}

describe('router guards（验收 [web]）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('未登录访问受保护路由跳转登录页并携带 redirect', async () => {
    const router = buildRouter()
    await router.push('/dashboard')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/dashboard')
  })

  it('登录成功后回到原地址', async () => {
    stubFetchOnce()
    const router = buildRouter()
    await router.push('/dashboard')
    await router.isReady()
    expect(router.currentRoute.value.name).toBe('login')

    const session = useSessionStore()
    await session.login('admin', 'admin123')
    expect(session.isLoggedIn).toBe(true)

    const redirect = router.currentRoute.value.query.redirect as string
    await router.push(redirect)
    expect(router.currentRoute.value.name).toBe('dashboard')
  })

  it('已登录访问登录页跳回首页', async () => {
    stubFetchOnce()
    const session = useSessionStore()
    await session.login('admin', 'admin123')

    const router = buildRouter()
    await router.push('/login')
    await router.isReady()
    expect(router.currentRoute.value.path).toBe('/')
  })
})

describe('Login.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('渲染账号/密码表单与登录按钮', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/login', name: 'login', component: LoginView }],
    })
    const wrapper = mount(LoginView, {
      global: { plugins: [ElementPlus, router] },
    })

    expect(wrapper.find('input[name="account"]').exists()).toBe(true)
    expect(wrapper.find('input[name="password"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('登 录')
  })
})
