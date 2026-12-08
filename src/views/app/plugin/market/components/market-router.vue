<script setup lang="ts">
  /** 模块市场路由：根据运行模式(SaaS多租户/单机版)显示对应分支 */
  import { computed, onMounted, ref } from 'vue'

  import { requestClient } from '#/api/request'

  import StandaloneModuleMarket from './standalone/standalone-module-market.vue'
  import TenantModuleMarket from './tenant/tenant-module-market.vue'

  defineOptions({ name: 'MarketRouter' })

  const emit = defineEmits<{
    viewModeChange: [mode: 'card' | 'table']
  }>()

  const mode = ref<string>('standalone')
  const loading = ref(true)

  onMounted(async () => {
    try {
      const res: any = await requestClient.get('/site/mode')
      mode.value = res?.mode || 'standalone'
    } catch {
      mode.value = 'standalone'
    } finally {
      loading.value = false
    }
  })

  const isSaasMode = computed(() => mode.value === 'saas')
</script>

<template>
  <div v-loading="loading" class="h-full flex flex-col">
    <TenantModuleMarket
      v-if="isSaasMode"
      class="flex-1"
      @view-mode-change="emit('viewModeChange', $event)"
    />
    <StandaloneModuleMarket
      v-else-if="!loading"
      class="flex-1"
      @view-mode-change="emit('viewModeChange', $event)"
    />
  </div>
</template>
