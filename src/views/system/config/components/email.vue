<script setup lang="ts">
  import { onMounted, ref } from 'vue'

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
        fieldName: 'Host',
        label: $t('system.config.email.host'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.email.placeholder.host')
        }
      },
      {
        fieldName: 'Port',
        label: $t('system.config.email.port'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.email.placeholder.port')
        }
      },
      {
        fieldName: 'Username',
        label: $t('system.config.email.username'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.email.placeholder.username')
        }
      },
      {
        fieldName: 'Password',
        label: $t('system.config.email.password'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.email.placeholder.password')
        }
      },
      {
        fieldName: 'SMTPSecure',
        label: $t('system.config.email.smtp_secure'),
        component: 'Select',
        defaultValue: 'ssl',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          options: [
            { label: 'ssl', value: 'ssl' },
            { label: 'tsl', value: 'tsl' }
          ]
        }
      },
      {
        fieldName: 'From',
        label: $t('system.config.email.from'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.email.placeholder.from')
        }
      },
      {
        fieldName: 'FromName',
        label: $t('system.config.email.from_name'),
        component: 'Input',
        rules: 'required',
        formItemClass: 'col-span-1 w-full lg:col-span-2 lg:w-1/2',
        componentProps: {
          placeholder: $t('system.config.email.placeholder.from_name')
        }
      }
    ]
  })

  const SYSTEM_DEFAULT_TEMPLATE = '__system_default__'

  interface EmailTemplateOption {
    label: string
    value: string
  }

  const savedConfig = ref<Record<string, any>>({})
  const testDialogVisible = ref(false)
  const testTarget = ref('')
  const testTemplateKey = ref('')
  const templateOptions = ref<EmailTemplateOption[]>([])
  const testing = ref(false)
  const testResult = ref('')

  async function onSubmit() {
    const { valid } = await formApi.validate()
    if (!valid) return
    const content = { ...savedConfig.value, ...(await formApi.getValues()) }
    await ConfigService.update('email', {
      group_code: 'default',
      code: 'email',
      name: $t('system.config.email.title'),
      content
    })
    ElMessage.success($t('system.config.save_success'))
    retrieveData()
  }

  function normalizeEmail(value: string): string {
    return value
      .replaceAll(/[\u200B-\u200D\uFEFF]/g, '')
      .replaceAll('＠', '@')
      .replaceAll('。', '.')
      .trim()
  }

  async function loadEmailTemplates() {
    const options: EmailTemplateOption[] = [
      { label: $t('system.config.email.test_template_default'), value: SYSTEM_DEFAULT_TEMPLATE }
    ]
    try {
      const [listRes, registeredRes] = await Promise.all([
        TemplateService.list({ EQ_type: 'email', EQ_enabled: 1, limit: 100 }),
        TemplateService.registered()
      ])
      const items: any[] = Array.isArray((listRes as any)?.items) ? (listRes as any).items : []
      const registered: any[] = Array.isArray(registeredRes) ? registeredRes : []
      const seen = new Set<string>()

      for (const item of items) {
        if (item.enabled !== 1 || !item.key) continue
        const key = String(item.key)
        if (seen.has(key)) continue
        seen.add(key)
        options.push({
          label: `${item.title || key}${item.subject ? `（${item.subject}）` : ''}`,
          value: key
        })
      }

      for (const item of registered) {
        if (item.type !== 'email' || !item.key) continue
        const key = String(item.key)
        if (seen.has(key)) continue
        seen.add(key)
        options.push({ label: `${item.title || key}（${item.source || 'email'}）`, value: key })
      }
    } catch {
      // 模板加载失败时仍保留系统默认选项
    }

    templateOptions.value = options
  }

  async function openTestDialog() {
    testTarget.value = String(savedConfig.value.Username || '')
    testTemplateKey.value = SYSTEM_DEFAULT_TEMPLATE
    testResult.value = ''
    testDialogVisible.value = true
    await loadEmailTemplates()
  }

  async function handleTest() {
    if (testing.value) return

    ElMessage.closeAll()
    testResult.value = ''

    const email = normalizeEmail(testTarget.value)
    if (!email) {
      ElMessage.closeAll()
      ElMessage.warning($t('system.config.email.test_please_email'))
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      ElMessage.closeAll()
      ElMessage.warning($t('system.config.email.test_invalid_email'))
      return
    }
    testTarget.value = email

    testing.value = true
    try {
      const template =
        testTemplateKey.value === SYSTEM_DEFAULT_TEMPLATE ? '' : testTemplateKey.value
      const result: any = await ConfigService.testEmail(email, template)
      testResult.value = result?.message || $t('system.config.email.test_success')
      ElMessage.success(testResult.value)
    } catch {
      // 请求层已统一提示错误
    } finally {
      testing.value = false
    }
  }

  const retrieveData = async () => {
    const record = (await ConfigService.getByCode('email', {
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
        {{ $t('system.config.email.test') }}
      </ElButton>
      <ElButton type="primary" @click="onSubmit">
        {{ $t('system.config.save') }}
      </ElButton>
    </div>

    <ElDialog
      v-model="testDialogVisible"
      :title="$t('system.config.email.test_dialog_title')"
      width="500px"
      destroy-on-close
    >
      <div class="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
        {{ $t('system.config.email.test_notice') }}
      </div>

      <div class="mb-4 rounded-md border border-border px-3 py-2 text-sm">
        <div class="font-medium">{{ $t('system.config.email.test_current') }}</div>
        <div class="mt-1 text-muted-foreground">
          {{ $t('system.config.email.test_smtp') }}： {{ savedConfig.Host || '-' }}:{{
            savedConfig.Port || '-'
          }}
        </div>
        <div class="text-muted-foreground">
          {{ $t('system.config.email.test_from') }}：{{ savedConfig.From || '-' }}
        </div>
      </div>

      <div class="mb-2 text-sm font-medium">
        {{ $t('system.config.email.test_template_select') }}
      </div>
      <ElSelect
        v-model="testTemplateKey"
        :placeholder="$t('system.config.email.test_template_placeholder')"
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
        {{ $t('system.config.email.test_target') }}
      </div>
      <ElInput
        v-model="testTarget"
        :placeholder="$t('system.config.email.test_target_placeholder')"
      />

      <div
        v-if="testResult"
        class="mt-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
      >
        {{ $t('system.config.email.test_result') }}：{{ testResult }}
      </div>

      <template #footer>
        <ElButton @click="testDialogVisible = false">
          {{ $t('system.config.cancel') }}
        </ElButton>
        <ElButton type="primary" :loading="testing" @click="handleTest">
          {{ $t('system.config.email.test_send') }}
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>
