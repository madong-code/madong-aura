/** 插件右上角入口虚拟模块（由 build/vite/plugins/header-entries.ts 提供） */
declare module 'virtual:madong-header-entries' {
  interface HeaderEntryModule {
    pluginName: string
    mod: {
      default?: any[]
      entries?: any[]
    }
  }

  export function loadHeaderEntryModules(): Promise<HeaderEntryModule[]>
}
