import { headerEntryRegistry } from './registry';
import type { HeaderEntry } from './types';

/**
 * 扫描插件 header-entries.ts 并注册到 HeaderEntryRegistry
 *
 * 与 router ComponentLoader 的 import.meta.glob 扫描范式完全同构：
 *   1. glob 匹配 src/plugin/{name}/header-entries.ts
 *   2. 从路径提取插件名
 *   3. 注入 id 前缀 plugin:{name}: 防冲突
 *   4. 单插件 try/catch 隔离，不影响全局
 */
export function scanHeaderEntries(): void {
  const modules = import.meta.glob<{
    default?: HeaderEntry[];
    entries?: HeaderEntry[];
  }>('../../../../plugin/**/header-entries.ts', { eager: true });

  if (Object.keys(modules).length === 0) return;

  let registered = 0;

  for (const [filePath, mod] of Object.entries(modules)) {
    const pluginName = filePath
      .replace(/^[.\/]+plugin\//, '')
      .split('/')[0];
    try {
      const list: HeaderEntry[] | undefined = Array.isArray(mod?.default)
        ? mod.default
        : Array.isArray(mod?.entries)
          ? mod.entries
          : undefined;

      if (!list?.length) continue;

      list.forEach((entry) => {
        const id = entry.id.startsWith('plugin:')
          ? entry.id
          : `plugin:${pluginName}:${entry.id}`;

        headerEntryRegistry.register({ ...entry, id, __plugin: pluginName });
        registered++;
      });
    } catch (err) {
      console.error(
        `[HeaderEntryScanner] scan failed: ${pluginName}`,
        err,
      );
    }
  }

  if (registered > 0) {
    console.warn(
      `[HeaderEntryScanner] registered ${registered} entries from ${Object.keys(modules).length} plugins`,
    );
  }
}
