<script setup lang="ts">
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()

const entries = [
  { title: '产品管理', desc: '产品列表、模块树与详情', to: '/products', icon: '📦' },
  { title: '需求列表', desc: '从产品详情进入某产品的需求', to: '/products', icon: '📝' },
]
</script>

<template>
  <section class="zt-dashboard">
    <div class="zt-dashboard__welcome">
      <h2 class="zt-dashboard__hello">
        {{ session.isLoggedIn ? `你好，${session.account}` : '欢迎来到天枢' }}
      </h2>
      <p class="zt-dashboard__sub">当前已开通：产品域、需求域（任务 / Bug / 项目在后续迭代开放）</p>
    </div>

    <el-row :gutter="16">
      <el-col v-for="entry in entries" :key="entry.title" :span="12">
        <RouterLink :to="entry.to" class="zt-dashboard__entry">
          <el-card shadow="hover" class="zt-dashboard__card">
            <div class="zt-dashboard__card-icon">{{ entry.icon }}</div>
            <div class="zt-dashboard__card-title">{{ entry.title }}</div>
            <div class="zt-dashboard__card-desc">{{ entry.desc }}</div>
          </el-card>
        </RouterLink>
      </el-col>
    </el-row>
  </section>
</template>

<style scoped>
.zt-dashboard__welcome {
  margin-bottom: 20px;
}

.zt-dashboard__hello {
  margin: 0 0 6px;
  font-size: 20px;
}

.zt-dashboard__sub {
  margin: 0;
  color: var(--zt-color-text-secondary);
}

.zt-dashboard__entry {
  text-decoration: none;
}

.zt-dashboard__card {
  cursor: pointer;
}

.zt-dashboard__card-icon {
  font-size: 26px;
  margin-bottom: 8px;
}

.zt-dashboard__card-title {
  font-weight: 600;
  margin-bottom: 4px;
}

.zt-dashboard__card-desc {
  color: var(--zt-color-text-secondary);
  font-size: 13px;
}
</style>
