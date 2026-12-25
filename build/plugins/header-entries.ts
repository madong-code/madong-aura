import type { Plugin } from 'vite'

import { existsSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const VIRTUAL_MODULE_ID = 'virtual:madong-header-entries'
const RESOLVED_VIRTUAL_MODULE_ID = `\0${VIRTUAL_MODULE_ID}.js`
const MANIFEST_URL = '/__madong_header_entries.json'

interface HeaderEntryModuleInfo {
  pluginName: string
  url: string
}

/**
 * 实时扫描 src/plugin/** /header-entries.ts。
 * 与 vite.config.ts 的 server.watch.ignored 配套：不依赖 chokidar 监听插件目录，
 * 在线安装/卸载插件后仅需刷新页面即可发现新的入口文件，无需重启 dev server。
 */
function scanHeaderEntryFiles(projectRoot: string, pluginRoot: string): HeaderEntryModuleInfo[] {
  if (!existsSync(pluginRoot)) return []

  const result: HeaderEntryModuleInfo[] = []

  for (const pluginDirEntry of readdirSync(pluginRoot, {
    withFileTypes: true
  })) {
    if (!pluginDirEntry.isDirectory()) continue
    const pluginDir = join(pluginRoot, pluginDirEntry.name)

    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name === 'dist') continue
          walk(join(dir, entry.name))
        } else if (entry.name === 'header-entries.ts') {
          const url = `/${relative(projectRoot, join(dir, entry.name)).replace(/\\/g, '/')}`
          result.push({ pluginName: pluginDirEntry.name, url })
        }
      }
    }

    walk(pluginDir)
  }

  return result.toSorted((a, b) => a.url.localeCompare(b.url))
}

function createVirtualModule(modules: HeaderEntryModuleInfo[], isDev: boolean): string {
  if (isDev) {
    return `export async function loadHeaderEntryModules() {
  const response = await fetch('${MANIFEST_URL}', { cache: 'no-store' });
  if (!response.ok) return [];
  const manifest = await response.json();
  return Promise.all(
    manifest.map(async (item) => ({
      pluginName: item.pluginName,
      mod: await import(/* @vite-ignore */ item.url),
    })),
  );
}
`
  }

  const imports = modules
    .map((item, index) => `import * as m${index} from '${item.url}';`)
    .join('\n')
  const entries = modules
    .map((item, index) => `    { pluginName: '${item.pluginName}', mod: m${index} },`)
    .join('\n')

  return `${imports}

export async function loadHeaderEntryModules() {
  return [
${entries}
  ];
}
`
}

function viteHeaderEntriesPlugin(root = process.cwd()): Plugin {
  const projectRoot = resolve(root)
  const pluginRoot = resolve(projectRoot, 'src/plugin')
  let isDev = true

  return {
    name: 'madong-header-entries',
    enforce: 'pre',
    configResolved(config) {
      isDev = config.command === 'serve'
    },
    resolveId(id) {
      if (id === VIRTUAL_MODULE_ID) return RESOLVED_VIRTUAL_MODULE_ID
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?')[0]
        if (pathname !== MANIFEST_URL) return next()
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify(scanHeaderEntryFiles(projectRoot, pluginRoot)))
      })
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_MODULE_ID) return
      // 开发期通过实时 manifest 动态 import，生产构建静态展开保证可打包
      return createVirtualModule(isDev ? [] : scanHeaderEntryFiles(projectRoot, pluginRoot), isDev)
    }
  }
}

export { viteHeaderEntriesPlugin }
