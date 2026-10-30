<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { ModuleNodeView, ProductView } from '@tianshu/contracts'

import { productApi } from '@/api/product'

const route = useRoute()
const router = useRouter()
const productId = Number(route.params.productId)

const product = ref<ProductView | null>(null)
const modules = ref<ModuleNodeView[]>([])
const moduleType = ref('story')
const errorMessage = ref('')

interface TreeItem extends ModuleNodeView {
  children: TreeItem[]
}

const treeData = computed<TreeItem[]>(() => {
  const byId = new Map<number, TreeItem>()
  for (const node of modules.value) byId.set(node.id, { ...node, children: [] })
  const roots: TreeItem[] = []
  for (const item of byId.values()) {
    if (item.parentId && byId.has(item.parentId)) byId.get(item.parentId)!.children.push(item)
    else roots.push(item)
  }
  return roots
})

async function load(): Promise<void> {
  errorMessage.value = ''
  try {
    product.value = await productApi.get(productId)
    modules.value = (await productApi.listModules(productId, moduleType.value)).list
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '加载失败'
  }
}

async function addModule(parent: TreeItem | null): Promise<void> {
  try {
    const { value } = await ElMessageBox.prompt('模块名称', parent ? `在「${parent.name}」下新增` : '新增根模块', {
      inputPattern: /\S+/,
      inputErrorMessage: '名称不能为空',
    })
    const created = await productApi.addModule(productId, { name: value, type: moduleType.value, parentId: parent?.id ?? null })
    modules.value.push(created)
    ElMessage.success('已新增')
  } catch {
    /* 取消输入 */
  }
}

async function renameModule(node: TreeItem): Promise<void> {
  try {
    const { value } = await ElMessageBox.prompt('新名称', '重命名', { inputValue: node.name })
    await productApi.renameModule(node.id, value)
    node.name = value
    ElMessage.success('已重命名')
  } catch {
    /* 取消输入 */
  }
}

async function moveModule(node: TreeItem): Promise<void> {
  try {
    const { value } = await ElMessageBox.prompt(
      '目标父节点 ID（留空移到根）',
      `移动「${node.name}」`,
      { inputValue: node.parentId === null ? '' : String(node.parentId) },
    )
    const target = value.trim() === '' ? null : Number(value)
    await productApi.moveModule(node.id, target)
    await load()
    ElMessage.success('已移动')
  } catch (err) {
    if (err instanceof Error && err.message !== 'cancel' && !err.message.includes('cancel')) {
      ElMessage.error(err.message)
    }
  }
}

async function removeModule(node: TreeItem): Promise<void> {
  try {
    await ElMessageBox.confirm(`确认删除「${node.name}」？`, '删除模块', { type: 'warning' })
    await productApi.removeModule(node.id)
    await load()
    ElMessage.success('已删除')
  } catch (err) {
    if (err instanceof Error && !err.message.includes('cancel')) ElMessage.error(err.message)
    /* 取消确认 */
  }
}

onMounted(load)
</script>

<template>
  <section class="zt-product-detail">
    <el-alert
      v-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
    />

    <div
      v-if="product"
      class="zt-product-detail__head"
    >
      <h2 class="zt-product-detail__name">
        {{ product.name }}
        <el-tag
          :type="product.status === 'normal' ? 'success' : 'info'"
          size="small"
        >
          {{ product.status === 'normal' ? '正常' : '关闭' }}
        </el-tag>
      </h2>
      <span class="zt-product-detail__code">{{ product.code }}</span>
    </div>

    <el-tabs class="zt-product-detail__tabs">
      <el-tab-pane label="概况" />
      <el-tab-pane>
        <template #label>
          <RouterLink
            :to="`/products/${productId}/stories`"
            class="zt-product-detail__tab-link"
          >需求</RouterLink>
        </template>
      </el-tab-pane>
      <el-tab-pane label="计划" />
    </el-tabs>

    <div class="zt-product-detail__body">
      <aside class="zt-product-detail__aside">
        <div class="zt-product-detail__aside-head">
          <span>模块树（{{ moduleType }}）</span>
          <el-button
            link
            type="primary"
            @click="addModule(null)"
          >
            新增根
          </el-button>
        </div>
        <el-tree
          :data="treeData"
          node-key="id"
          default-expand-all
          :expand-on-click-node="false"
        >
          <template #default="{ data }">
            <span class="zt-module-node">
              <span>{{ data.name }}</span>
              <span class="zt-module-node__ops">
                <el-button
                  link
                  type="primary"
                  size="small"
                  @click="addModule(data)"
                >加子</el-button>
                <el-button
                  link
                  size="small"
                  @click="renameModule(data)"
                >改名</el-button>
                <el-button
                  link
                  size="small"
                  @click="moveModule(data)"
                >移动</el-button>
                <el-button
                  link
                  type="danger"
                  size="small"
                  @click="removeModule(data)"
                >删除</el-button>
              </span>
            </span>
          </template>
        </el-tree>
      </aside>
      <main class="zt-product-detail__main">
        <el-empty description="右侧内容区（需求/计划等在后续任务实现）" />
      </main>
    </div>
  </section>
</template>

<style scoped>
.zt-product-detail__head {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.zt-product-detail__code {
  color: var(--zt-color-text-secondary);
}

.zt-product-detail__body {
  display: flex;
  gap: 16px;
}

.zt-product-detail__aside {
  width: 320px;
  border-right: 1px solid var(--zt-color-border);
  padding-right: 12px;
}

.zt-product-detail__aside-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.zt-module-node {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.zt-module-node__ops {
  visibility: hidden;
}

.zt-module-node:hover .zt-module-node__ops {
  visibility: visible;
}
</style>

<style scoped>
.zt-product-detail__tab-link {
  color: inherit;
  text-decoration: none;
}
</style>
