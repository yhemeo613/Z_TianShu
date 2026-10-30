<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { StoryView } from '@tianshu/contracts'

import { storyApi } from '@/api/story'

const route = useRoute()
const router = useRouter()
const productId = Number(route.params.productId)

const stories = ref<StoryView[]>([])
type StoryStatusFilter = 'draft' | 'reviewing' | 'active' | 'changed' | 'closed' | ''
const statusFilter = ref<StoryStatusFilter>('')
const errorMessage = ref('')

async function load(): Promise<void> {
  errorMessage.value = ''
  try {
    stories.value = (await storyApi.list(productId, { status: statusFilter.value || undefined })).list
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '加载失败'
  }
}

function openDetail(id: number): void {
  void router.push(`/stories/${id}`)
}

onMounted(load)
</script>

<template>
  <section class="zt-story-list">
    <div class="zt-story-list__toolbar">
      <el-select
        v-model="statusFilter"
        placeholder="状态"
        clearable
        style="width: 140px"
        @change="load"
      >
        <el-option
          label="草稿"
          value="draft"
        />
        <el-option
          label="评审中"
          value="reviewing"
        />
        <el-option
          label="激活"
          value="active"
        />
        <el-option
          label="已变更"
          value="changed"
        />
        <el-option
          label="已关闭"
          value="closed"
        />
      </el-select>
    </div>

    <el-alert
      v-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
    />

    <el-table
      v-loading="!errorMessage && stories.length === 0"
      :data="stories"
    >
      <el-table-column
        prop="code"
        label="编号"
        width="140"
      />
      <el-table-column
        prop="title"
        label="标题"
      />
      <el-table-column
        prop="pri"
        label="优先级"
        width="80"
      />
      <el-table-column
        prop="status"
        label="状态"
        width="100"
      />
      <el-table-column
        prop="version"
        label="版本"
        width="80"
      />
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
  </section>
</template>

<style scoped>
.zt-story-list__toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}
</style>
