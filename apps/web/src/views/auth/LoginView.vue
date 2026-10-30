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
  <el-card
    class="zt-login"
    shadow="always"
  >
    <template #header>
      <div class="zt-login__title">
        天枢 · 登录
      </div>
    </template>

    <el-alert
      v-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="zt-login__error"
    />

    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      @submit.prevent="submit"
    >
      <el-form-item
        label="账号"
        prop="account"
      >
        <el-input
          v-model="form.account"
          name="account"
          autocomplete="username"
          placeholder="账号"
        />
      </el-form-item>
      <el-form-item
        label="密码"
        prop="password"
      >
        <el-input
          v-model="form.password"
          type="password"
          name="password"
          autocomplete="current-password"
          show-password
          placeholder="密码"
        />
      </el-form-item>
      <el-button
        type="primary"
        native-type="submit"
        :loading="loading"
        class="zt-login__submit"
      >
        登录
      </el-button>
    </el-form>
  </el-card>
</template>

<style scoped>
.zt-login {
  width: 360px;
}

.zt-login__title {
  text-align: center;
  font-size: 18px;
  font-weight: 600;
  color: var(--zt-color-primary);
}

.zt-login__error {
  margin-bottom: 16px;
}

.zt-login__submit {
  width: 100%;
}
</style>
