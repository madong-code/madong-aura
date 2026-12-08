<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'

  import { ElButton, ElDialog, ElInput, ElMessage, ElOption, ElSelect } from 'element-plus'

  import { useVbenForm } from '#/adapter/form'
  import { TemplateService } from '#/api/content/message/template'
  import { ConfigService } from '#/api/system/config'
  import { $t } from '#/locales'

  const [BasicForm, formApi] = useVbenForm({
    showDefaultActions: false,
    commonConfig: { labelWidth: 120 },
    wrapperClass: 'grid-cols-1 gap-x-6 gap-y-1 lg:grid-cols-2',
    schema: [
      {
        fieldName: 'platform',
        label: $t('system.config.sms.platform'),
        component: 'Select',
        defaultValue: 'aliyun',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          options: [
            { label: $t('system.config.sms.platform_aliyun'), value: 'aliyun' },
            { label: $t('system.config.sms.platform_tencent'), value: 'tencent' }
          ]
        }
      },
      {
        fieldName: 'sdk_app_id',
        label: $t('system.config.sms.sdk_app_id'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.sms.placeholder.sdk_app_id')
        },
        dependencies: {
          triggerFields: ['platform'],
          show: (values: any) => values.platform === 'tencent'
        }
      },
      {
        fieldName: 'secret_id',
        label: $t('system.config.sms.secret_id'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.sms.placeholder.secret_id')
        },
        dependencies: {
          triggerFields: ['platform'],
          show: (values: any) => values.platform === 'tencent'
        }
      },
      {
        fieldName: 'secret_key',
        label: $t('system.config.sms.secret_key'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.sms.placeholder.secret_key')
        },
        dependencies: {
          triggerFields: ['platform'],
          show: (values: any) => values.platform === 'tencent'
        }
      },
      {
        fieldName: 'app_id',
        label: $t('system.config.sms.app_id'),
        component: 'Input',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.sms.placeholder.app_id')
        }
      },
      {
        fieldName: 'app_key',
        label: $t('system.config.sms.app_key'),
        component: 'Input',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.sms.placeholder.app_key')
        }
      },
      {
        fieldName: 'sign_name',
        label: $t('system.config.sms.sign_name'),
        component: 'Input',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.sms.placeholder.sign_name')
        }
      },
      {
        fieldName: 'template_code',
        label: $t('system.config.sms.template_code'),
        component: 'Input',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.sms.placeholder.template_code')
        }
      }
    ]
  })

  const SYSTEM_DEFAULT_TEMPLATE = '__system_default__'

  interface SmsTemplateOption {
    label: string
    value: string
  }

  const savedConfig = ref<Record<string, any>>({})
  const testDialogVisible = ref(false)
  const testTarget = ref('')
  const testTemplateKey = ref('')
  const templateOptions = ref<SmsTemplateOption[]>([])
  const testing = ref(false)
  const testResult = ref('')

  const currentPlatform = computed(() =>
    String(savedConfig.value.platform || 'aliyun').toLowerCase()
  )
  const currentRoute = computed(() => {
    if (currentPlatform.value === 'tencent') {
      return $t('system.config.sms.test_route_tencent')
    }
    const mode = String(savedConfig.value.mode || '').toLowerCase()
    const isDypns = mode === 'dypns' || mode === 'dypns_test'
    return isDypns
      ? $t('system.config.sms.test_route_dypns')
      : $t('system.config.sms.test_route_dysms')
  })
  async function onSubmit() {
    const { valid } = await formApi.validate()
    if (!valid) return
    const content = { ...savedConfig.value, ...(await formApi.getValues()) }
    await ConfigService.update('sms', {
      group_code: 'default',
      code: 'sms',
      name: $t('system.config.sms.title'),
      content
    })
    ElMessage.success($t('system.config.save_success'))
    retrieveData()
  }

  async function loadSmsTemplates() {
    try {
      const res: any = await TemplateService.list({
        EQ_type: 'sms',
        EQ_enabled: 1,
        limit: 100
      })
      const items: any[] = Array.isArray(res?.items) ? res.items : []
      templateOptions.value = [
        { label: $t('system.config.sms.test_template_default'), value: SYSTEM_DEFAULT_TEMPLATE },
        ...items
          .filter((item) => item.enabled === 1 && item.template_id)
          .map((item) => ({
            label: `${item.title || item.key}（${item.template_id}）`,
            value: String(item.key)
          }))
      ]
    } catch {
      templateOptions.value = [
        { label: $t('system.config.sms.test_template_default'), value: SYSTEM_DEFAULT_TEMPLATE }
      ]
    }
  }

  async function openTestDialog() {
    testTarget.value = ''
    testTemplateKey.value = SYSTEM_DEFAULT_TEMPLATE
    testResult.value = ''
    testDialogVisible.value = true
    await loadSmsTemplates()
  }

  async function handleTest() {
    ElMessage.closeAll()
    testResult.value = ''

    const mobile = testTarget.value.trim()
    if (!/^1[3-9]\d{9}$/.test(mobile)) {
      ElMessage.warning($t('system.config.sms.test_please_mobile'))
      return
    }

    testing.value = true
    try {
      const template =
        testTemplateKey.value === SYSTEM_DEFAULT_TEMPLATE ? '' : testTemplateKey.value
      const result: any = await ConfigService.testSms(mobile, template)
      testResult.value = result?.message || $t('system.config.sms.test_success')
      ElMessage.success(testResult.value)
    } catch {
      // 请求层已统一提示错误
    } finally {
      testing.value = false
    }
  }

  const retrieveData = async () => {
    const record = (await ConfigService.getByCode('sms', {
      group_code: 'default'
    })) as any
    savedConfig.value = { ...record }
    await formApi.setValues({ ...record })
  }

  onMounted(() => {
    retrieveData()
  })

  defineExpose({ BasicForm })
</script>

<template>
  <div class="min-w-0">
    <BasicForm />
    <div class="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
      <ElButton plain @click="openTestDialog">
        {{ $t('system.config.sms.test') }}
      </ElButton>
      <ElButton type="primary" @click="onSubmit">
        {{ $t('system.config.save') }}
      </ElButton>
    </div>

    <ElDialog
      v-model="testDialogVisible"
      :title="$t('system.config.sms.test_dialog_title')"
      width="500px"
      destroy-on-close
    >
      <div class="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
        {{ $t('system.config.sms.test_notice') }}
      </div>

      <div class="mb-4 rounded-md border border-border px-3 py-2 text-sm">
        <div class="font-medium">{{ $t('system.config.sms.test_current') }}</div>
        <div class="mt-1 text-muted-foreground">
          {{ $t('system.config.sms.test_route') }}：{{ currentRoute }}
        </div>
      </div>

      <div class="mb-2 text-sm font-medium">
        {{ $t('system.config.sms.test_template_select') }}
      </div>
      <ElSelect
        v-model="testTemplateKey"
        :placeholder="$t('system.config.sms.test_template_placeholder')"
        class="w-full"
      >
        <ElOption
          v-for="option in templateOptions"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </ElSelect>

      <div class="mb-2 mt-4 text-sm font-medium">
        {{ $t('system.config.sms.test_target') }}
      </div>
      <ElInput
        v-model="testTarget"
        :placeholder="$t('system.config.sms.test_target_placeholder')"
      />

      <div
        v-if="testResult"
        class="mt-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
      >
        {{ $t('system.config.sms.test_result') }}：{{ testResult }}
      </div>

      <template #footer>
        <ElButton @click="testDialogVisible = false">
          {{ $t('system.config.cancel') }}
        </ElButton>
        <ElButton type="primary" :loading="testing" @click="handleTest">
          {{ $t('system.config.sms.test_send') }}
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>
