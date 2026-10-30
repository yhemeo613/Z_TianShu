import type { Router } from 'vue-router'

import { useSessionStore } from '@/stores/session'

/**
 * 全局路由守卫（验收 [web]）：未登录访问受保护路由跳转登录页并携带 redirect，
 * 登录后由登录页读 query.redirect 回原地址。
 * pinia 在 main.ts 先于 router 安装，beforeEach 内取 store 是安全的。
 */
export function setupRouterGuards(router: Router): void {
  router.beforeEach((to) => {
    const session = useSessionStore()
    session.restore()

    if (to.meta.public) {
      if (to.name === 'login' && session.isLoggedIn) return { path: '/' }
      return true
    }

    if (!session.isLoggedIn) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }
    return true
  })
}
