<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

async function logout(): Promise<void> {
  await session.logout()
  await router.push('/login')
}
</script>

<template>
  <el-container class="zt-layout">
    <el-header class="zt-layout__header" height="56px">
      <div class="zt-layout__brand">天枢</div>
      <div class="zt-layout__spacer" />
      <template v-if="session.isLoggedIn">
        <span class="zt-layout__user">{{ session.account }}</span>
        <el-button link @click="logout">退出</el-button>
      </template>
      <span v-else class="zt-layout__user">未登录</span>
    </el-header>
    <el-container class="zt-layout__body">
      <el-aside class="zt-layout__aside" width="220px">
        <el-menu router :default-active="route.path" class="zt-layout__menu">
          <el-menu-item index="/">地盘</el-menu-item>
          <el-menu-item index="/products">产品</el-menu-item>
        </el-menu>
      </el-aside>
      <el-main class="zt-layout__main">
        <RouterView />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.zt-layout {
  height: 100vh;
}

.zt-layout__header {
  display: flex;
  align-items: center;
  gap: 16px;
  border-bottom: 1px solid var(--zt-color-border);
  background: var(--zt-color-bg-elevated);
}

.zt-layout__brand {
  font-size: 18px;
  font-weight: 600;
  color: var(--zt-color-primary);
}

.zt-layout__spacer {
  flex: 1;
}

.zt-layout__user {
  color: var(--zt-color-text-secondary);
}

.zt-layout__aside {
  border-right: 1px solid var(--zt-color-border);
  background: var(--zt-color-bg-elevated);
}

.zt-layout__menu {
  border-right: none;
}

.zt-layout__main {
  background: var(--zt-color-bg-page);
}
</style>
