<script setup lang="ts">
  import type {
    ThirdPartyConfig,
    ThirdPartyPlatformConfig,
    ThirdPartyRenderScene,
    ThirdPartySceneItem
  } from '#/api/web/site'

  /**
   * Tab4：第三方登录配置。
   *
   * 平台层维护 OAuth 凭据与默认展示值；展示场景层只维护按钮渲染、排序与可见规则。
   * 视觉上采用概览卡 + 平台卡片 + 场景卡片 + 双栏抽屉预览的成熟后台配置范式。
   */
  import { computed, onMounted, ref, toRaw } from 'vue'

  import {
    ElButton,
    ElDrawer,
    ElForm,
    ElFormItem,
    ElInput,
    ElInputNumber,
    ElMessage,
    ElMessageBox,
    ElRadioButton,
    ElRadioGroup,
    ElTag
  } from 'element-plus'

  import { WebSiteService } from '#/api/web/site'
  import { Icon } from '#/components/icon'
  import { $t } from '#/locales'

  defineOptions({ name: 'WebSiteThirdPartyForm' })

  const loading = ref(false)
  const saving = ref(false)
  const config = ref<ThirdPartyConfig>({
    global_enabled: 0,
    register_verify_method: 'email',
    platforms: [],
    render_scenes: []
  })
  const resetKeys = ref<string[]>([])

  const platformDrawerVisible = ref(false)
  const platformDraftKey = ref('')
  const platformDraft = ref<null | ThirdPartyPlatformConfig>(null)

  const sceneDrawerVisible = ref(false)
  const sceneDraftIsNew = ref(false)
  const sceneDraft = ref<null | ThirdPartyRenderScene>(null)

  const enabledPlatformCount = computed(
    () => config.value.platforms.filter((item) => item.enabled === 1).length
  )
  const configuredPlatformCount = computed(
    () =>
      config.value.platforms.filter(
        (item) => !resetKeys.value.includes(item.key) && item.has_app_secret
      ).length
  )
  const enabledSceneCount = computed(
    () => config.value.render_scenes.filter((item) => item.enabled === 1).length
  )
  const globalStatusText = computed(() =>
    config.value.global_enabled
      ? $t('web.site.third_party.enabled')
      : $t('web.site.third_party.disabled')
  )

  const sortedSceneItems = computed<ThirdPartySceneItem[]>(() =>
    (sceneDraft.value?.items ?? []).toSorted((a, b) => a.sort - b.sort || a.platform - b.platform)
  )

  const previewItems = computed<ThirdPartySceneItem[]>(() =>
    sortedSceneItems.value.filter((item) => item.enabled === 1 && item.visible !== 0)
  )

  function clone<T>(value: T): T {
    return structuredClone(toRaw(value))
  }

  function sceneButtonCount(scene: ThirdPartyRenderScene): number {
    return scene.items.filter((item) => item.enabled === 1).length
  }

  function scenePreview(scene: ThirdPartyRenderScene): ThirdPartySceneItem[] {
    return scene.items
      .toSorted((a, b) => a.sort - b.sort || a.platform - b.platform)
      .filter((item) => item.enabled === 1 && item.visible !== 0)
      .slice(0, 6)
  }

  function platformReady(row: ThirdPartyPlatformConfig): boolean {
    return !resetKeys.value.includes(row.key) && row.has_app_secret
  }

  function platformStatusText(row: ThirdPartyPlatformConfig): string {
    if (resetKeys.value.includes(row.key)) {
      return $t('web.site.third_party.reset_selected')
    }
    if (!platformReady(row)) {
      return $t('web.site.third_party.pending')
    }
    return row.enabled === 1
      ? $t('web.site.third_party.ready')
      : $t('web.site.third_party.disabled')
  }

  async function loadConfig() {
    loading.value = true
    try {
      const data = await WebSiteService.getThirdPartyConfig()
      config.value = clone(data)
      resetKeys.value = []
    } finally {
      loading.value = false
    }
  }

  function openPlatform(row: ThirdPartyPlatformConfig) {
    platformDraftKey.value = row.key
    platformDraft.value = clone(row)
    platformDrawerVisible.value = true
  }

  function applyPlatform() {
    if (!platformDraft.value) return
    const index = config.value.platforms.findIndex((item) => item.key === platformDraftKey.value)
    if (index !== -1) {
      config.value.platforms[index] = clone(platformDraft.value)
    }
    platformDrawerVisible.value = false
  }

  function markPlatformReset(row: ThirdPartyPlatformConfig) {
    resetKeys.value = [...new Set([...resetKeys.value, row.key])]
    platformDrawerVisible.value = false
  }

  function cancelPlatformReset(row: ThirdPartyPlatformConfig) {
    resetKeys.value = resetKeys.value.filter((key) => key !== row.key)
  }

  function secretPlaceholder(
    row: ThirdPartyPlatformConfig,
    field: 'aes_key' | 'app_secret' | 'token'
  ) {
    const configured =
      field === 'app_secret'
        ? row.has_app_secret
        : field === 'token'
          ? row.has_token
          : row.has_aes_key
    return configured
      ? $t('web.site.third_party.configured')
      : $t('web.site.third_party.not_configured')
  }

  function openScene(row: ThirdPartyRenderScene) {
    sceneDraftIsNew.value = false
    sceneDraft.value = clone(row)
    sceneDrawerVisible.value = true
  }

  function openNewScene() {
    const preset = config.value.render_scenes[0]?.items ?? []
    sceneDraftIsNew.value = true
    sceneDraft.value = {
      code: `scene_${Date.now()}`,
      name: $t('web.site.third_party.new_scene'),
      builtin: 0,
      enabled: 1,
      support_bind: 1,
      items: clone(preset).map((item) => ({ ...item, sort: item.sort + 1 }))
    }
    sceneDrawerVisible.value = true
  }

  function applyScene() {
    const draft = sceneDraft.value
    if (!draft) return
    const code = draft.code.trim()
    if (!/^[a-z][a-z0-9_]{0,31}$/.test(code)) {
      ElMessage.warning($t('web.site.third_party.invalid_scene_code'))
      return
    }
    if (sceneDraftIsNew.value && config.value.render_scenes.some((scene) => scene.code === code)) {
      ElMessage.warning($t('web.site.third_party.duplicate_scene'))
      return
    }
    draft.code = code
    draft.name = draft.name.trim() || code
    const index = config.value.render_scenes.findIndex((scene) => scene.code === code)
    const next = clone(draft)
    if (index === -1) {
      config.value.render_scenes.push(next)
    } else {
      config.value.render_scenes[index] = next
    }
    sceneDrawerVisible.value = false
  }

  async function deleteScene(row: ThirdPartyRenderScene) {
    if (row.builtin === 1) return
    try {
      await ElMessageBox.confirm(
        $t('web.site.third_party.delete_confirm', { name: row.name }),
        $t('web.site.third_party.delete_scene')
      )
    } catch {
      return
    }
    config.value.render_scenes = config.value.render_scenes.filter(
      (scene) => scene.code !== row.code
    )
  }

  function moveItem(item: ThirdPartySceneItem, delta: number) {
    if (!sceneDraft.value) return
    const list = sortedSceneItems.value
    const from = list.indexOf(item)
    const to = from + delta
    if (from === -1 || to < 0 || to >= list.length) return
    const current = list[from]
    const target = list[to]
    if (!current || !target) return
    list[from] = target
    list[to] = current
    list.forEach((entry, index) => {
      entry.sort = (index + 1) * 10
    })
    sceneDraft.value.items = list
  }

  function buildPayload() {
    const platformMap: Record<string, Record<string, unknown>> = {}

    for (const platform of config.value.platforms) {
      if (resetKeys.value.includes(platform.key)) continue
      platformMap[platform.key] = {
        enabled: platform.enabled,
        app_id: platform.app_id,
        app_secret: platform.app_secret,
        redirect_uri: platform.redirect_uri,
        title: platform.title,
        icon: platform.icon,
        color: platform.color,
        sort: platform.sort,
        web_display: platform.web_display,
        ...(platform.key === 'wechat_oa'
          ? { token: platform.token, aes_key: platform.aes_key }
          : {})
      }
    }

    const renderScenes: Record<string, Record<string, unknown>> = {}
    for (const scene of config.value.render_scenes) {
      renderScenes[scene.code] = {
        name: scene.name,
        enabled: scene.enabled,
        support_bind: scene.support_bind ?? 1,
        items: Object.fromEntries(
          scene.items.map((item) => {
            const platform = config.value.platforms.find(
              (entry) => entry.platform === item.platform
            )
            return [
              platform?.key ?? String(item.platform),
              {
                enabled: item.enabled,
                title: item.title,
                icon: item.icon,
                color: item.color,
                sort: item.sort,
                visible: item.visible
              }
            ]
          })
        )
      }
    }

    return {
      global_enabled: config.value.global_enabled,
      register_verify_method: config.value.register_verify_method,
      platforms: platformMap,
      render_scenes: renderScenes,
      reset: resetKeys.value
    }
  }

  async function saveAll() {
    saving.value = true
    try {
      const data = await WebSiteService.saveThirdPartyConfig(buildPayload())
      config.value = clone(data)
      resetKeys.value = []
      ElMessage.success($t('web.site.third_party.save_success'))
    } finally {
      saving.value = false
    }
  }

  onMounted(loadConfig)
</script>

<template>
  <div v-loading="loading" class="third-party-settings min-w-0 space-y-5 pb-4">
    <section
      class="relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-sm"
    >
      <div
        class="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl"
      ></div>
      <div class="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex items-start gap-4">
          <div
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <Icon icon="ri:link-m" class="text-2xl" />
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-lg font-semibold">{{ $t('web.site.third_party.overview_title') }}</h2>
              <ElTag :type="config.global_enabled ? 'success' : 'info'" size="small" effect="light">
                {{ globalStatusText }}
              </ElTag>
            </div>
            <p class="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              {{ $t('web.site.third_party.global_help') }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-6">
          <div class="hidden items-center gap-6 sm:flex">
            <div class="text-center">
              <div class="text-2xl font-semibold leading-none">{{ enabledPlatformCount }}</div>
              <div class="mt-1 text-xs text-muted-foreground">
                {{ $t('web.site.third_party.enabled_platforms') }}
              </div>
            </div>
            <div class="border-l border-border pl-6 text-center">
              <div class="text-2xl font-semibold leading-none">{{ configuredPlatformCount }}</div>
              <div class="mt-1 text-xs text-muted-foreground">
                {{ $t('web.site.third_party.configured_platforms') }}
              </div>
            </div>
            <div class="border-l border-border pl-6 text-center">
              <div class="text-2xl font-semibold leading-none">{{ enabledSceneCount }}</div>
              <div class="mt-1 text-xs text-muted-foreground">
                {{ $t('web.site.third_party.enabled_scenes') }}
              </div>
            </div>
          </div>
          <ElRadioGroup v-model="config.global_enabled">
            <ElRadioButton :value="1">
              {{ $t('web.site.third_party.enabled') }}
            </ElRadioButton>
            <ElRadioButton :value="0">
              {{ $t('web.site.third_party.disabled') }}
            </ElRadioButton>
          </ElRadioGroup>
        </div>
      </div>
    </section>

    <section class="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 class="text-base font-semibold">{{
            $t('web.site.third_party.register_verify_title')
          }}</h3>
          <p class="mt-1 text-sm text-muted-foreground">
            {{ $t('web.site.third_party.register_verify_help') }}
          </p>
        </div>
        <ElRadioGroup v-model="config.register_verify_method">
          <ElRadioButton value="email">
            {{ $t('web.site.third_party.verify_email') }}
          </ElRadioButton>
          <ElRadioButton value="mobile">
            {{ $t('web.site.third_party.verify_mobile') }}
          </ElRadioButton>
        </ElRadioGroup>
      </div>
    </section>

    <section>
      <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 class="text-base font-semibold">{{
            $t('web.site.third_party.platform_credentials')
          }}</h3>
          <p class="mt-1 text-sm text-muted-foreground">
            {{ $t('web.site.third_party.credential_help') }}
          </p>
        </div>
        <div
          class="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground"
        >
          {{ enabledPlatformCount }} / {{ config.platforms.length }}
          {{ $t('web.site.third_party.enabled') }}
        </div>
      </div>

      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <article
          v-for="row in config.platforms"
          :key="row.key"
          class="rounded-xl border border-border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md"
        >
          <div class="flex items-start gap-3">
            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              :style="{ background: row.color || '#909399' }"
            >
              <Icon :icon="row.icon || 'ri:links-fill'" class="text-lg" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="truncate text-sm font-semibold">{{ row.title || row.name }}</h4>
                <ElTag
                  v-if="resetKeys.includes(row.key)"
                  type="warning"
                  size="small"
                  effect="plain"
                >
                  {{ $t('web.site.third_party.reset_selected') }}
                </ElTag>
                <ElTag v-else-if="!row.enabled" type="info" size="small" effect="plain">
                  {{ $t('web.site.third_party.disabled') }}
                </ElTag>
              </div>
              <p class="mt-1 truncate text-xs text-muted-foreground">
                {{ row.app_id || $t('web.site.third_party.not_configured') }}
              </p>
            </div>
          </div>

          <div class="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
            <div class="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                class="h-1.5 w-1.5 rounded-full"
                :class="platformReady(row) ? 'bg-emerald-500' : 'bg-muted-foreground/50'"
              ></span>
              {{ platformStatusText(row) }}
            </div>
            <div class="flex items-center gap-1">
              <ElButton
                v-if="resetKeys.includes(row.key)"
                link
                type="warning"
                size="small"
                @click="cancelPlatformReset(row)"
              >
                {{ $t('web.site.third_party.cancel_reset') }}
              </ElButton>
              <ElButton v-else link type="primary" size="small" @click="openPlatform(row)">
                {{ $t('web.site.third_party.edit_credentials') }}
                <Icon icon="ri:arrow-right-line" class="ml-1" />
              </ElButton>
            </div>
          </div>
        </article>
      </div>
    </section>

    <section>
      <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 class="text-base font-semibold">{{ $t('web.site.third_party.render_scenes') }}</h3>
          <p class="mt-1 text-sm text-muted-foreground">
            {{ $t('web.site.third_party.scene_help') }}
          </p>
        </div>
        <ElButton size="small" type="primary" plain @click="openNewScene">
          <Icon icon="ri:add-line" class="mr-1" />
          {{ $t('web.site.third_party.add_scene') }}
        </ElButton>
      </div>

      <div class="space-y-3">
        <article
          v-for="scene in config.render_scenes"
          :key="scene.code"
          class="rounded-xl border border-border bg-card p-4 shadow-sm transition hover:border-primary/30 hover:shadow-md"
        >
          <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
              >
                <Icon
                  :icon="scene.code === 'web_login' ? 'ri:login-circle-line' : 'ri:apps-line'"
                  class="text-lg"
                />
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h4 class="truncate text-sm font-semibold">{{ scene.name }}</h4>
                  <ElTag :type="scene.builtin ? 'info' : 'warning'" size="small" effect="plain">
                    {{
                      scene.builtin
                        ? $t('web.site.third_party.builtin')
                        : $t('web.site.third_party.custom')
                    }}
                  </ElTag>
                  <ElTag v-if="!scene.enabled" type="info" size="small" effect="plain">
                    {{ $t('web.site.third_party.disabled') }}
                  </ElTag>
                  <ElTag v-if="scene.support_bind === 0" type="warning" size="small" effect="plain">
                    {{ $t('web.site.third_party.bind_disabled') }}
                  </ElTag>
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <code class="rounded bg-muted px-1.5 py-0.5">{{ scene.code }}</code>
                  <span
                    >{{ sceneButtonCount(scene) }}
                    {{ $t('web.site.third_party.button_count') }}</span
                  >
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <div class="hidden items-center gap-2 sm:flex">
                <span
                  v-for="item in scenePreview(scene)"
                  :key="`scene-${scene.code}-${item.platform}`"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm"
                  :style="{ background: item.color || '#909399' }"
                  :title="item.title"
                >
                  <Icon :icon="item.icon || 'ri:links-fill'" class="text-xs" />
                </span>
                <span v-if="scenePreview(scene).length === 0" class="text-xs text-muted-foreground">
                  {{ $t('web.site.third_party.no_items') }}
                </span>
              </div>
              <ElRadioGroup v-model="scene.enabled" size="small">
                <ElRadioButton :value="1">
                  {{ $t('web.site.third_party.enabled') }}
                </ElRadioButton>
                <ElRadioButton :value="0">
                  {{ $t('web.site.third_party.disabled') }}
                </ElRadioButton>
              </ElRadioGroup>
              <ElButton size="small" type="primary" plain @click="openScene(scene)">
                {{ $t('web.site.third_party.edit_buttons') }}
              </ElButton>
              <ElButton
                v-if="!scene.builtin"
                size="small"
                type="danger"
                plain
                @click="deleteScene(scene)"
              >
                {{ $t('web.site.third_party.delete_scene') }}
              </ElButton>
            </div>
          </div>
        </article>
      </div>
    </section>

    <div
      class="sticky bottom-0 z-10 -mx-1 mt-1 flex justify-end border-t border-border bg-background/85 px-1 py-3 backdrop-blur"
    >
      <ElButton type="primary" :loading="saving" @click="saveAll">
        {{ $t('web.site.actions.save') }}
      </ElButton>
    </div>

    <ElDrawer v-model="platformDrawerVisible" size="520px">
      <template #header>
        <div class="flex items-center gap-3">
          <div
            class="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <Icon icon="ri:shield-keyhole-line" class="text-lg" />
          </div>
          <div>
            <div class="font-semibold">{{ $t('web.site.third_party.credential_drawer') }}</div>
            <div class="text-xs text-muted-foreground">{{ platformDraft?.key }}</div>
          </div>
        </div>
      </template>

      <ElForm v-if="platformDraft" label-position="left" label-width="100px">
        <div class="rounded-xl border border-border bg-muted/30 p-4">
          <div class="flex items-center gap-3">
            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              :style="{ background: platformDraft.color || '#909399' }"
            >
              <Icon :icon="platformDraft.icon || 'ri:links-fill'" class="text-lg" />
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-medium">{{ platformDraft.title || platformDraft.name }}</span>
                <ElTag
                  :type="platformDraft.enabled ? 'success' : 'info'"
                  size="small"
                  effect="plain"
                >
                  {{
                    platformDraft.enabled
                      ? $t('web.site.third_party.enabled')
                      : $t('web.site.third_party.disabled')
                  }}
                </ElTag>
              </div>
              <div class="mt-1 text-xs text-muted-foreground">
                {{ platformDraft.app_id || $t('web.site.third_party.not_configured') }}
              </div>
            </div>
          </div>
        </div>

        <div class="mb-2 mt-5 flex items-center gap-2 text-sm font-semibold">
          <Icon icon="ri:key-line" class="text-primary" />
          {{ $t('web.site.third_party.credentials_section') }}
        </div>
        <ElFormItem label="App ID">
          <ElInput v-model="platformDraft.app_id" maxlength="255" clearable />
        </ElFormItem>
        <ElFormItem :label="$t('web.site.third_party.app_secret')">
          <ElInput
            v-model="platformDraft.app_secret"
            type="password"
            show-password
            clearable
            :placeholder="secretPlaceholder(platformDraft, 'app_secret')"
          />
        </ElFormItem>
        <ElFormItem :label="$t('web.site.third_party.redirect_uri')">
          <ElInput
            v-model="platformDraft.redirect_uri"
            clearable
            :placeholder="$t('web.site.third_party.redirect_uri_help')"
          />
        </ElFormItem>
        <template v-if="platformDraft.key === 'wechat_oa'">
          <ElFormItem :label="$t('web.site.third_party.token')">
            <ElInput
              v-model="platformDraft.token"
              type="password"
              show-password
              clearable
              :placeholder="secretPlaceholder(platformDraft, 'token')"
            />
          </ElFormItem>
          <ElFormItem :label="$t('web.site.third_party.aes_key')">
            <ElInput
              v-model="platformDraft.aes_key"
              type="password"
              show-password
              clearable
              :placeholder="secretPlaceholder(platformDraft, 'aes_key')"
            />
          </ElFormItem>
        </template>

        <div class="my-5 border-t border-border"></div>

        <div class="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Icon icon="ri:palette-line" class="text-primary" />
          {{ $t('web.site.third_party.default_display') }}
        </div>
        <div class="grid grid-cols-1 gap-4">
          <ElFormItem :label="$t('web.site.third_party.enabled')">
            <ElRadioGroup v-model="platformDraft.enabled">
              <ElRadioButton :value="1">
                {{ $t('web.site.third_party.enabled') }}
              </ElRadioButton>
              <ElRadioButton :value="0">
                {{ $t('web.site.third_party.disabled') }}
              </ElRadioButton>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem :label="$t('web.site.third_party.web_display')">
            <ElRadioGroup v-model="platformDraft.web_display">
              <ElRadioButton :value="1">
                {{ $t('web.site.third_party.web_display_show') }}
              </ElRadioButton>
              <ElRadioButton :value="0">
                {{ $t('web.site.third_party.web_display_hide') }}
              </ElRadioButton>
              <ElRadioButton :value="2">
                {{ $t('web.site.third_party.web_display_wechat_only') }}
              </ElRadioButton>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem :label="$t('web.site.third_party.title')">
            <ElInput v-model="platformDraft.title" maxlength="50" clearable />
          </ElFormItem>
          <ElFormItem :label="$t('web.site.third_party.icon')">
            <ElInput
              v-model="platformDraft.icon"
              maxlength="100"
              clearable
              :placeholder="$t('web.site.third_party.icon_help')"
            />
          </ElFormItem>
          <ElFormItem :label="$t('web.site.third_party.color')">
            <ElInput
              v-model="platformDraft.color"
              maxlength="30"
              clearable
              :placeholder="$t('web.site.third_party.color_help')"
            />
          </ElFormItem>
          <ElFormItem :label="$t('web.site.third_party.sort')">
            <ElInputNumber v-model="platformDraft.sort" :min="0" :max="9999" class="w-full" />
          </ElFormItem>
        </div>
      </ElForm>

      <template #footer>
        <div class="flex justify-end gap-2">
          <ElButton
            v-if="platformDraft && !resetKeys.includes(platformDraft.key)"
            type="danger"
            plain
            @click="markPlatformReset(platformDraft)"
          >
            {{ $t('web.site.third_party.reset') }}
          </ElButton>
          <ElButton @click="platformDrawerVisible = false">{{
            $t('web.site.third_party.cancel')
          }}</ElButton>
          <ElButton type="primary" @click="applyPlatform">{{
            $t('web.site.actions.save')
          }}</ElButton>
        </div>
      </template>
    </ElDrawer>

    <ElDrawer v-model="sceneDrawerVisible" size="980px">
      <template #header>
        <div class="flex items-center gap-3">
          <div
            class="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <Icon icon="ri:apps-line" class="text-lg" />
          </div>
          <div>
            <div class="font-semibold">{{ $t('web.site.third_party.scene_drawer') }}</div>
            <div class="text-xs text-muted-foreground">{{ sceneDraft?.name }}</div>
          </div>
        </div>
      </template>

      <ElForm v-if="sceneDraft" label-position="left" label-width="90px">
        <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div>
            <section class="rounded-xl border border-border bg-card p-4">
              <div class="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Icon icon="ri:information-line" class="text-primary" />
                {{ $t('web.site.third_party.scene_basic') }}
              </div>
              <div class="grid grid-cols-1 gap-4">
                <ElFormItem :label="$t('web.site.third_party.scene_name')">
                  <ElInput v-model="sceneDraft.name" maxlength="50" />
                </ElFormItem>
                <ElFormItem :label="$t('web.site.third_party.scene_code')">
                  <ElInput
                    v-model="sceneDraft.code"
                    maxlength="64"
                    :disabled="sceneDraft.builtin === 1"
                  />
                </ElFormItem>
                <ElFormItem :label="$t('web.site.third_party.enabled_status')">
                  <ElRadioGroup v-model="sceneDraft.enabled">
                    <ElRadioButton :value="1">
                      {{ $t('web.site.third_party.enabled') }}
                    </ElRadioButton>
                    <ElRadioButton :value="0">
                      {{ $t('web.site.third_party.disabled') }}
                    </ElRadioButton>
                  </ElRadioGroup>
                </ElFormItem>
                <ElFormItem :label="$t('web.site.third_party.support_bind')">
                  <ElRadioGroup v-model="sceneDraft.support_bind">
                    <ElRadioButton :value="1">
                      {{ $t('web.site.third_party.enabled') }}
                    </ElRadioButton>
                    <ElRadioButton :value="0">
                      {{ $t('web.site.third_party.disabled') }}
                    </ElRadioButton>
                  </ElRadioGroup>
                </ElFormItem>
              </div>
            </section>

            <section class="mt-4 rounded-xl border border-border bg-card p-4">
              <div class="mb-3 flex items-center justify-between">
                <div class="flex items-center gap-2 text-sm font-semibold">
                  <Icon icon="ri:list-settings-line" class="text-primary" />
                  {{ $t('web.site.third_party.button_settings') }}
                </div>
                <span class="text-xs text-muted-foreground">
                  {{ sortedSceneItems.length }} {{ $t('web.site.third_party.button_count') }}
                </span>
              </div>

              <div class="space-y-3">
                <div
                  v-for="item in sortedSceneItems"
                  :key="item.platform"
                  class="rounded-lg border border-border bg-card p-4 transition hover:border-primary/30"
                >
                  <div class="mb-3 flex items-center justify-between gap-3">
                    <div class="flex min-w-0 items-center gap-3">
                      <div
                        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                        :style="{ background: item.color || '#909399' }"
                      >
                        <Icon :icon="item.icon || 'ri:links-fill'" class="text-sm" />
                      </div>
                      <div class="min-w-0">
                        <div class="truncate text-sm font-medium">{{ item.title }}</div>
                        <div class="text-xs text-muted-foreground">{{ item.platform }}</div>
                      </div>
                    </div>
                    <div class="flex shrink-0 items-center gap-1">
                      <ElButton
                        size="small"
                        :disabled="item.enabled === 0"
                        @click="moveItem(item, -1)"
                      >
                        ↑
                      </ElButton>
                      <ElButton
                        size="small"
                        :disabled="item.enabled === 0"
                        @click="moveItem(item, 1)"
                      >
                        ↓
                      </ElButton>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 gap-3">
                    <ElFormItem :label="$t('web.site.third_party.title')">
                      <ElInput v-model="item.title" maxlength="50" />
                    </ElFormItem>
                    <ElFormItem :label="$t('web.site.third_party.icon')">
                      <ElInput
                        v-model="item.icon"
                        maxlength="100"
                        :placeholder="$t('web.site.third_party.icon')"
                      />
                    </ElFormItem>
                    <ElFormItem :label="$t('web.site.third_party.color')">
                      <ElInput
                        v-model="item.color"
                        maxlength="30"
                        :placeholder="$t('web.site.third_party.color')"
                      />
                    </ElFormItem>
                    <ElFormItem :label="$t('web.site.third_party.sort')">
                      <ElInputNumber
                        v-model="item.sort"
                        :min="0"
                        :max="9999"
                        controls-position="right"
                        class="w-full"
                      />
                    </ElFormItem>
                    <ElFormItem :label="$t('web.site.third_party.enabled_status')">
                      <ElRadioGroup v-model="item.enabled">
                        <ElRadioButton :value="1">
                          {{ $t('web.site.third_party.enabled') }}
                        </ElRadioButton>
                        <ElRadioButton :value="0">
                          {{ $t('web.site.third_party.disabled') }}
                        </ElRadioButton>
                      </ElRadioGroup>
                    </ElFormItem>
                    <ElFormItem :label="$t('web.site.third_party.web_display')">
                      <ElRadioGroup v-model="item.visible">
                        <ElRadioButton :value="1">
                          {{ $t('web.site.third_party.web_display_show') }}
                        </ElRadioButton>
                        <ElRadioButton :value="0">
                          {{ $t('web.site.third_party.web_display_hide') }}
                        </ElRadioButton>
                        <ElRadioButton :value="2">
                          {{ $t('web.site.third_party.web_display_wechat_only') }}
                        </ElRadioButton>
                      </ElRadioGroup>
                    </ElFormItem>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <aside class="h-fit rounded-xl border border-border bg-muted/30 p-4 lg:sticky lg:top-0">
            <div class="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Icon icon="ri:eye-line" class="text-primary" />
              {{ $t('web.site.third_party.preview') }}
            </div>
            <div
              class="flex min-h-24 flex-wrap items-center justify-center gap-3 rounded-lg border border-border bg-card p-4"
            >
              <span
                v-for="item in previewItems"
                :key="`preview-${item.platform}`"
                class="inline-flex h-10 w-10 items-center justify-center rounded-full text-white shadow-sm"
                :style="{ background: item.color || '#909399' }"
                :title="item.title"
              >
                <Icon :icon="item.icon || 'ri:links-fill'" class="text-lg" />
              </span>
              <span v-if="previewItems.length === 0" class="text-sm text-muted-foreground">
                {{ $t('web.site.third_party.no_items') }}
              </span>
            </div>
            <p class="mt-3 text-xs leading-5 text-muted-foreground">
              {{ $t('web.site.third_party.preview_help') }}
            </p>
          </aside>
        </div>
      </ElForm>

      <template #footer>
        <div class="flex justify-end gap-2">
          <ElButton @click="sceneDrawerVisible = false">{{
            $t('web.site.third_party.cancel')
          }}</ElButton>
          <ElButton type="primary" @click="applyScene">{{ $t('web.site.actions.save') }}</ElButton>
        </div>
      </template>
    </ElDrawer>
  </div>
</template>
