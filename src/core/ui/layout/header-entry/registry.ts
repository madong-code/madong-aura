import { computed, reactive } from 'vue'

import { useAccess } from '#/core/access'

import type { HeaderEntry } from './types'

/**
 * Header Entry Registry —— 右上角插件入口注册中心单例
 *
 * 职责：存储、排序、权限/可见性过滤、提供响应式的可见入口列表。
 */
class HeaderEntryRegistry {
  /** 按 id 存储，后注册覆盖先注册 */
  private entries = reactive<Map<string, HeaderEntry>>(new Map())

  /** 动态 visible 求值结果 */
  private visibility = reactive<Map<string, boolean>>(new Map())

  /** 注册一个入口 */
  register(entry: HeaderEntry): void {
    this.entries.set(entry.id, entry)
    this.evaluateVisible(entry)
  }

  /** 批量注册 */
  registerAll(list: HeaderEntry[]): void {
    list.forEach((e) => this.register(e))
  }

  /** 卸载（插件热卸载场景） */
  unregister(id: string): void {
    this.entries.delete(id)
    this.visibility.delete(id)
  }

  /** 清空（重扫 / 插件卸载 / reset） */
  clear(): void {
    this.entries.clear()
    this.visibility.clear()
  }

  /** 当前注册数量 */
  get size(): number {
    return this.entries.size
  }

  private evaluateVisible(entry: HeaderEntry): void {
    const result = entry.visible?.()
    if (result === undefined) {
      this.visibility.delete(entry.id)
    } else if (result instanceof Promise) {
      this.visibility.set(entry.id, false)
      result.then((visible) => {
        if (this.entries.get(entry.id) === entry) {
          this.visibility.set(entry.id, visible)
        }
      })
    } else {
      this.visibility.set(entry.id, result)
    }
  }

  /** 按 order 排序 + 权限/可见性过滤后的响应式列表，供 renderer 消费 */
  getVisibleEntries() {
    const { hasAccessByCodes } = useAccess()
    return computed(() => {
      return [...this.entries.values()]
        .filter((entry) => {
          if (this.visibility.get(entry.id) === false) return false
          if (!entry.permissions?.length) return true
          return hasAccessByCodes(entry.permissions)
        })
        .toSorted((a, b) => (a.order ?? 500) - (b.order ?? 500))
    })
  }
}

export const headerEntryRegistry = new HeaderEntryRegistry()
