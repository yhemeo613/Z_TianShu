<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'

import { useSessionStore } from '@/stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const formRef = ref<FormInstance>()
const loading = ref(false)
const errorMessage = ref('')
const form = reactive({ account: '', password: '' })

const rules: FormRules = {
  account: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' },
  ],
}

async function submit(): Promise<void> {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  errorMessage.value = ''
  try {
    await session.login(form.account, form.password)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.push(redirect)
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '登录失败'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="zt-login-page">
    <div class="zt-login-card">
      <div class="zt-login-brand">
        <div class="zt-login-logo">天</div>
        <div>
          <h1 class="zt-login-title">天枢</h1>
          <p class="zt-login-subtitle">研发管理平台</p>
        </div>
      </div>

      <el-alert
        v-if="errorMessage"
        :title="errorMessage"
        type="error"
        show-icon
        :closable="false"
        class="zt-login-error"
      />

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        class="zt-login-form"
        @submit.prevent="submit"
      >
        <el-form-item label="账号" prop="account">
          <el-input v-model="form.account" name="account" autocomplete="username" placeholder="请输入账号" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            name="password"
            autocomplete="current-password"
            show-password
            placeholder="请输入密码"
          />
        </el-form-item>
        <el-button type="primary" native-type="submit" :loading="loading" class="zt-login-submit">登 录</el-button>
      </el-form>

      <p class="zt-login-hint">本地开发默认账号：admin / admin123</p>
    </div>
  </div>
</template>

<style scoped>
.zt-login-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background:
    radial-gradient(1200px 600px at 80% -10%, rgba(255, 255, 255, 0.14), transparent 60%),
    linear-gradient(135deg, var(--zt-color-primary) 0%, #1d4ed8 55%, #173ea8 100%);
}

.zt-login-card {
  width: 400px;
  padding: 40px 36px 24px;
  border-radius: 12px;
  background: var(--zt-color-bg-elevated);
  box-shadow: 0 18px 50px rgba(15, 35, 95, 0.35);
}

.zt-login-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 28px;
}

.zt-login-logo {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--zt-color-primary), #1d4ed8);
  color: #fff;
  font-size: 24px;
  font-weight: 600;
}

.zt-login-title {
  margin: 0;
  font-size: 22px;
  color: var(--zt-color-text);
}

.zt-login-subtitle {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--zt-color-text-secondary);
}

.zt-login-error {
  margin-bottom: 16px;
}

.zt-login-submit {
  width: 100%;
  margin-top: 4px;
}

.zt-login-hint {
  margin: 18px 0 0;
  text-align: center;
  font-size: 12px;
  color: var(--zt-color-text-secondary);
}
</style>
