<script setup lang="ts">
import { markRaw, type Component } from 'vue';
import { useRouter } from 'vue-router';

import AppIconButton from '#/core/ui/layout/basic/app-icon-button/index.vue';

import { headerEntryRegistry } from './registry';
import type { DropdownItem, HeaderEntry } from './types';

defineOptions({ name: 'AuraHeaderEntryRenderer' });

const router = useRouter();
const entries = headerEntryRegistry.getVisibleEntries();

function resolveIcon(icon?: string | Component): string | undefined {
  if (!icon) return undefined;
  return typeof icon === 'string' ? icon : undefined;
}

function renderBadge(entry: HeaderEntry): number | boolean {
  const badge = entry.button?.badge;
  if (typeof badge === 'function') return badge();
  return false;
}

function badgeLabel(b: number): string {
  return b > 99 ? '99+' : String(b);
}

function handleDropdownCommand(item: DropdownItem): void {
  item.onClick?.(router);
}
</script>

<template>
  <template v-for="entry in entries" :key="entry.id">
    <!-- button 模式 -->
    <AppIconButton
      v-if="entry.renderAs === 'button' && entry.button"
      :icon="resolveIcon(entry.button.icon)!"
      :title="entry.button.title"
      :class="['relative plugin-entry-button', entry.button.class]"
      @click="entry.button.onClick?.(router)"
    >
      <!-- 红点 -->
      <span
        v-if="renderBadge(entry) === true"
        class="absolute -top-0.5 right-0 size-2 rounded-full bg-danger pointer-events-none"
      />
      <!-- 数字 -->
      <span
        v-else-if="typeof renderBadge(entry) === 'number' && (renderBadge(entry) as number) > 0"
        class="absolute -top-0.5 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-4 text-white pointer-events-none"
      >
        {{ badgeLabel(renderBadge(entry) as number) }}
      </span>
    </AppIconButton>

    <!-- dropdown 模式 -->
    <ElDropdown
      v-else-if="entry.renderAs === 'dropdown' && entry.dropdown"
      popper-class="plugin-entry-dropdown"
      trigger="click"
      @command="handleDropdownCommand"
    >
      <AppIconButton
        :icon="resolveIcon(entry.dropdown.icon)!"
        :title="entry.dropdown.title"
        class="relative plugin-entry-button"
      />
      <template #dropdown>
        <ElDropdownMenu>
          <template v-for="item in entry.dropdown.items" :key="item.key">
            <el-dropdown-item v-if="item.divided" divided />
            <el-dropdown-item
              v-else
              :command="item"
              :disabled="item.disabled"
            >
              <span class="flex items-center gap-2">
                <component
                  v-if="item.icon && typeof item.icon !== 'string'"
                  :is="markRaw(item.icon as Component)"
                  class="size-4"
                />
                <AppSvgIcon
                  v-else-if="item.icon && typeof item.icon === 'string'"
                  :icon="item.icon"
                  class="text-sm"
                />
                <span>{{ item.label }}</span>
              </span>
            </el-dropdown-item>
          </template>
        </ElDropdownMenu>
      </template>
    </ElDropdown>

    <!-- component 模式 -->
    <component
      v-else-if="entry.renderAs === 'component' && entry.component"
      :is="entry.component.is"
      v-bind="entry.component.props ?? {}"
    />
  </template>
</template>

<script lang="ts">
import AppSvgIcon from '#/core/ui/layout/basic/app-svg-icon/index.vue';
import { ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus';

export default {
  components: { ElDropdown, ElDropdownMenu, ElDropdownItem, AppSvgIcon },
};
</script>

<style lang="scss" scoped>
.plugin-entry-button {
  // 与 aura 其他 header 按钮保持一致的间距
}
</style>
