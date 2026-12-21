import { computed, reactive } from 'vue';

import { useAccessStore } from '#/core/stores';

import type { HeaderEntry } from './types';

/**
 * Header Entry Registry —— 右上角插件入口注册中心单例
 *
 * 职责：存储、排序、权限过滤、提供响应式的可见入口列表。
 * 与 router ComponentLoader 的 import.meta.glob 同构：glob 扫描 → register → 业务层消费。
 */
class HeaderEntryRegistry {
  /** 按 id 存储，后注册覆盖先注册 */
  private entries = reactive<Map<string, HeaderEntry>>(new Map());

  /** 注册一个入口 */
  register(entry: HeaderEntry): void {
    this.entries.set(entry.id, entry);
  }

  /** 批量注册 */
  registerAll(list: HeaderEntry[]): void {
    list.forEach((e) => this.register(e));
  }

  /** 卸载（插件热卸载场景） */
  unregister(id: string): void {
    this.entries.delete(id);
  }

  /** 清空（登出 / 租户切换 / reset） */
  clear(): void {
    this.entries.clear();
  }

  /** 当前注册数量 */
  get size(): number {
    return this.entries.size;
  }

  /** 按 order 排序 + 权限过滤后的响应式列表，供 renderer 消费 */
  getVisibleEntries() {
    const accessStore = useAccessStore();
    return computed(() => {
      const userCodes: string[] = accessStore.accessCodes ?? [];
      return [...this.entries.values()]
        .filter((entry) => {
          if (!entry.permissions?.length) return true;
          return entry.permissions.some((p) => userCodes.includes(p));
        })
        .sort((a, b) => (a.order ?? 500) - (b.order ?? 500));
    });
  }
}

export const headerEntryRegistry = new HeaderEntryRegistry();
