<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { StoryVersionView, StoryView } from '@tianshu/contracts'

import { storyApi } from '@/api/story'

const route = useRoute()
const storyId = Number(route.params.storyId)

const story = ref<StoryView | null>(null)
const versions = ref<StoryVersionView[]>([])
const compareFrom = ref<number>(1)
const compareTo = ref<number>(2)
const diffRows = ref<Array<{ field: string; from: unknown; to: unknown }>>([])
const errorMessage = ref('')

const STATUS_TAG: Record<string, 'info' | 'warning' | 'success' | 'danger'> = {
  draft: 'info',
  reviewing: 'warning',
  active: 'success',
  changed: 'warning',
  closed: 'danger',
}

const statusTag = computed(() => STATUS_TAG[story.value?.status ?? 'draft'] ?? 'info')

async function load(): Promise<void> {
  errorMessage.value = ''
  try {
    story.value = await storyApi.get(storyId)
    versions.value = (await storyApi.versions(storyId)).list
    compareFrom.value = versions.value[0]?.version ?? 1
    compareTo.value = versions.value[versions.value.length - 1]?.version ?? 1
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '加载失败'
  }
}

/** 版本对比（验收 [web]）：选中两个版本做字段级 diff。 */
async function compare(): Promise<void> {
  if (compareFrom.value === compareTo.value) {
    ElMessage.info('请选择不同版本')
    return
  }
  try {
    const res = await storyApi.diff(storyId, compareFrom.value, compareTo.value)
    diffRows.value = res.list
  } catch (err) {
    ElMessage.error(err instanceof Error ? err.message : '对比失败')
  }
}

/** 历史时间线：版本演进 + 状态流转（版本 reason 即变更轨迹）。 */
const timeline = computed(() =>
  versions.value.map((v) => ({
    version: v.version,
    title: `v${v.version} · ${v.reason}`,
    time: v.changedAt,
    by: `用户 #${v.changedBy}`,
  })),
)

onMounted(load)
</script>

<template>
  <section class="zt-story-detail">
    <el-alert
      v-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
    />

    <div
      v-if="story"
      class="zt-story-detail__head"
    >
      <span class="zt-story-detail__code">{{ story.code }}</span>
      <h2 class="zt-story-detail__title">
        {{ story.title }}
      </h2>
      <el-tag :type="statusTag">
        {{ story.status }}
      </el-tag>
      <span class="zt-story-detail__meta">P{{ story.pri }} · v{{ story.version }}</span>
    </div>

    <el-row :gutter="16">
      <el-col :span="14">
        <el-card header="版本对比">
          <div class="zt-story-detail__compare-bar">
            <el-select
              v-model="compareFrom"
              placeholder="从版本"
              style="width: 120px"
            >
              <el-option
                v-for="v in versions"
                :key="v.version"
                :label="`v${v.version}`"
                :value="v.version"
              />
            </el-select>
            <span>→</span>
            <el-select
              v-model="compareTo"
              placeholder="到版本"
              style="width: 120px"
            >
              <el-option
                v-for="v in versions"
                :key="v.version"
                :label="`v${v.version}`"
                :value="v.version"
              />
            </el-select>
            <el-button
              type="primary"
              @click="compare"
            >
              对比
            </el-button>
          </div>
          <el-table
            v-if="diffRows.length"
            :data="diffRows"
            size="small"
          >
            <el-table-column
              prop="field"
              label="字段"
              width="120"
            />
            <el-table-column label="变更前">
              <template #default="{ row }">
                <code>{{ JSON.stringify(row.from) }}</code>
              </template>
            </el-table-column>
            <el-table-column label="变更后">
              <template #default="{ row }">
                <code>{{ JSON.stringify(row.to) }}</code>
              </template>
            </el-table-column>
          </el-table>
          <el-empty
            v-else
            description="选择两个版本后对比"
            :image-size="60"
          />
        </el-card>
      </el-col>

      <el-col :span="10">
        <el-card header="历史时间线">
          <el-timeline>
            <el-timeline-item
              v-for="item in timeline"
              :key="item.version"
              :timestamp="`${item.time} · ${item.by}`"
              :type="item.version === versions.length ? 'primary' : undefined"
            >
              {{ item.title }}
            </el-timeline-item>
          </el-timeline>
        </el-card>
      </el-col>
    </el-row>
  </section>
</template>

<style scoped>
.zt-story-detail__head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.zt-story-detail__code {
  color: var(--zt-color-primary);
  font-weight: 600;
}

.zt-story-detail__meta {
  color: var(--zt-color-text-secondary);
}

.zt-story-detail__compare-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
</style>
