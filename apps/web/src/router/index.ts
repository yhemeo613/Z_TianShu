import { createRouter, createWebHistory } from 'vue-router'

import { setupRouterGuards } from './guards'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/auth/LoginView.vue'),
      meta: { title: '登录', public: true },
    },
    {
      path: '/',
      component: () => import('@/layouts/DefaultLayout.vue'),
      children: [
        {
          path: '',
          name: 'dashboard',
          component: () => import('@/views/dashboard/DashboardHome.vue'),
          meta: { title: '地盘' },
        },
        {
          path: 'products',
          name: 'products',
          component: () => import('@/views/product/ProductList.vue'),
          meta: { title: '产品' },
        },
        {
          path: 'products/:productId',
          name: 'product-detail',
          component: () => import('@/views/product/ProductDetail.vue'),
          meta: { title: '产品详情' },
        },
        {
          path: 'products/:productId/stories',
          name: 'story-list',
          component: () => import('@/views/product/story/StoryList.vue'),
          meta: { title: '需求列表' },
        },
        {
          path: 'stories/:storyId',
          name: 'story-detail',
          component: () => import('@/views/product/story/StoryDetail.vue'),
          meta: { title: '需求详情' },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/error/NotFound.vue'),
      meta: { title: '页面不存在' },
    },
  ],
})

setupRouterGuards(router)

router.afterEach((to) => {
  const title = to.meta.title as string | undefined
  document.title = title ? `${title} · 天枢` : '天枢 · 研发管理平台'
})

export default router
