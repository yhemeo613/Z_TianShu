<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { ProductView } from '@tianshu/contracts'

import { productApi } from '@/api/product'

const router = useRouter()

const mode = ref<'table' | 'card'>('table')
const loading = ref(false)
const errorMessage = ref('')
const keyword = ref('')
const status = ref<'normal' | 'closed' | ''>('')
const products = ref<ProductView[]>([])
const total = ref(0)
const createVisible = ref(false)
const creating = ref(false)
const form = ref({ name: '', code: '', desc: '' })

async function load(): Promise<void> {
  loading.value = true
  errorMessage.value = ''
  try {
    const page = await productApi.list({
      page: 1,
      pageSize: 50,
      keyword: keyword.value || undefined,
      status: status.value || undefined,
    })
    products.value = page.list
    total.value = page.total
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function create(): Promise<void> {
  if (!form.value.name || !form.value.code) {
    errorMessage.value = '名称与编码必填'
    return
  }
  creating.value = true
  errorMessage.value = ''
  try {
    await productApi.create({ name: form.value.name, code: form.value.code, desc: form.value.desc || undefined, type: 'normal' })
    createVisible.value = false
    form.value = { name: '', code: '', desc: '' }
    await load()
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '创建失败'
  } finally {
    creating.value = false
  }
}

function openDetail(id: number): void {
  void router.push(`/products/${id}`)
}

onMounted(load)
</script>

<template>
  <section class="zt-product-list">
    <div class="zt-product-list__toolbar">
      <el-input
        v-model="keyword"
        placeholder="按名称/编码搜索"
        clearable
        class="zt-product-list__search"
        @change="load"
      />
      <el-select
        v-model="status"
        placeholder="状态"
        clearable
        class="zt-product-list__status"
        @change="load"
      >
        <el-option
          label="正常"
          value="normal"
        />
        <el-option
          label="关闭"
          value="closed"
        />
      </el-select>
      <el-radio-group
        v-model="mode"
        class="zt-product-list__mode"
      >
        <el-radio-button value="table">
          表格
        </el-radio-button>
        <el-radio-button value="card">
          卡片
        </el-radio-button>
      </el-radio-group>
      <el-button
        type="primary"
        @click="createVisible = true"
      >
        新建产品
      </el-button>
    </div>

    <el-alert
      v-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
    />

    <el-dialog
      v-model="createVisible"
      title="新建产品"
      width="480px"
    >
      <el-form label-position="top">
        <el-form-item
          label="产品名称"
          required
        >
          <el-input
            v-model="form.name"
            placeholder="如：天枢平台"
          />
        </el-form-item>
        <el-form-item
          label="编码（全局唯一，创建后不可改）"
          required
        >
          <el-input
            v-model="form.code"
            placeholder="如：tianshu-core"
          />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="form.desc"
            type="textarea"
            :rows="3"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">
          取消
        </el-button>
        <el-button
          type="primary"
          :loading="creating"
          @click="create"
        >
          创建
        </el-button>
      </template>
    </el-dialog>

    <el-table
      v-if="mode === 'table'"
      v-loading="loading"
      :data="products"
      class="zt-product-list__body"
    >
      <el-table-column
        prop="name"
        label="产品名称"
      />
      <el-table-column
        prop="code"
        label="编码"
      />
      <el-table-column
        prop="status"
        label="状态"
        width="90"
      >
        <template #default="{ row }">
          <el-tag :type="row.status === 'normal' ? 'success' : 'info'">
            {{ row.status === 'normal' ? '正常' : '关闭' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column
        label="操作"
        width="90"
      >
        <template #default="{ row }">
          <el-button
            link
            type="primary"
            @click="openDetail(row.id)"
          >
            详情
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <div
      v-else
      v-loading="loading"
      class="zt-product-list__cards zt-product-list__body"
    >
      <el-card
        v-for="product in products"
        :key="product.id"
        shadow="hover"
        class="zt-product-card"
        @click="openDetail(product.id)"
      >
        <div class="zt-product-card__name">
          {{ product.name }}
        </div>
        <div class="zt-product-card__code">
          {{ product.code }}
        </div>
        <el-tag
          :type="product.status === 'normal' ? 'success' : 'info'"
          size="small"
        >
          {{ product.status === 'normal' ? '正常' : '关闭' }}
        </el-tag>
      </el-card>
      <el-empty
        v-if="products.length === 0 && !loading"
        description="暂无产品"
      />
    </div>
  </section>
</template>

<style scoped>
.zt-product-list__toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.zt-product-list__search {
  width: 240px;
}

.zt-product-list__status {
  width: 120px;
}

.zt-product-list__cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.zt-product-card {
  cursor: pointer;
}

.zt-product-card__name {
  font-weight: 600;
  margin-bottom: 4px;
}

.zt-product-card__code {
  color: var(--zt-color-text-secondary);
  font-size: 12px;
  margin-bottom: 8px;
}
</style>
