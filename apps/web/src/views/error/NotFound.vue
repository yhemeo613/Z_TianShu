<script setup lang="ts">
</script>

<template>
  <el-result
    icon="warning"
    title="404"
    sub-title="页面不存在或已被移除"
  >
    <template #extra>
      <RouterLink to="/">
        <el-button type="primary">
          回到地盘
        </el-button>
      </RouterLink>
    </template>
  </el-result>
</template>
