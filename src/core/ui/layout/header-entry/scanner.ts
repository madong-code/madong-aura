import { loadHeaderEntryModules } from 'virtual:madong-header-entries'

import { headerEntryRegistry } from './registry'
import type { HeaderEntry } from './types'

/**
 * 扫描插件右上角入口。
 * 开发期由 Vite 虚拟模块实时读取 src/plugin/** /header-entries.ts，
 * 在线安装插件后刷新页面即可生效，无需重启 dev server / 清缓存。
 */
export async function scanHeaderEntries(): Promise<void> {
  const modules = await loadHeaderEntryModules()
  // 重扫前清空，避免插件卸载或热更新后的旧入口残留
  headerEntryRegistry.clear()

  if (modules.length === 0) return

  let registered = 0

  for (const { pluginName, mod } of modules) {
    try {
      const list: HeaderEntry[] | undefined = Array.isArray(mod?.default)
        ? mod.default
        : Array.isArray(mod?.entries)
          ? mod.entries
          : undefined

      if (!list?.length) continue

      list.forEach((entry) => {
        const id = entry.id.startsWith('plugin:') ? entry.id : `plugin:${pluginName}:${entry.id}`

        headerEntryRegistry.register({ ...entry, id, __plugin: pluginName })
        registered++
      })
    } catch (err) {
      console.error(`[HeaderEntryScanner] scan failed: ${pluginName}`, err)
    }
  }

  if (registered > 0) {
    console.warn(
      `[HeaderEntryScanner] registered ${registered} entries from ${modules.length} plugins`
    )
  }
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => headerEntryRegistry.clear())
}
