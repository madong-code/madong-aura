import { ref } from 'vue'

// src/store/modules/site-config.ts
import { defineStore } from 'pinia'

import { getSiteInfoApi } from '#/api'
import { ConfigService } from '#/api/system/config'
import { getInitialPreferences, setPreferences } from '#/core/preferences'
import { buildStaticUrl } from '#/utils/url'
import { prefetchSignedUrls } from '#/utils/url/private-storage'

// 定义站点配置接口（平台配置 + 租户配置共用）
// 平台配置：GET /auth/site-info（登录前匿名可访问；标准版取 default 分组）
// 租户配置：GET /system/config/code/site_setting（登录后带 X-Tenant-Id）
// 两者字段一致，只是内容不同。
interface SystemConfig {
  logo?: string // 站点Logo（来自后端 site_logo）
  title?: string // 站点名称（来自后端 site_name）
  favicon?: string // 站点图标（来自后端 site_favicon）
  copyright?: string // 版权信息（来自后端 site_copyright）
  static_url?: string // 静态资源base URL（CDN配置）
  cdnUrl?: string // 兼容旧版CDN URL
  cdnUrlParams?: string // CDN URL参数
  site_open?: number
  site_url?: string
  site_description?: string
  site_record_no?: string
  site_icp_url?: string
  site_network_security?: string
  site_network_security_url?: string
  [key: string]: any // 保留后端原始字段
}

const DEFAULT_LOGO = '/logo.png'
const DEFAULT_FAVICON = '/favicon.ico'

/** 后端空配置可能是 null / [] / 非对象，统一归一化为普通对象 */
function normalizeSource(source: unknown): Record<string, any> {
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return {}
  }
  return source as Record<string, any>
}

/**
 * 站点配置映射函数
 * 将后端 snake_case 字段映射为前端 camelCase，平台和租户共用
 */
function mapSiteConfig(source: unknown): SystemConfig {
  const config = normalizeSource(source)
  return {
    logo: config.site_logo || '',
    title: config.site_name || '',
    favicon: config.site_favicon || '',
    copyright: config.site_copyright || '',
    site_open: config.site_open,
    site_url: config.site_url,
    site_description: config.site_description,
    site_record_no: config.site_record_no,
    site_icp_url: config.site_icp_url,
    site_network_security: config.site_network_security,
    site_network_security_url: config.site_network_security_url,
    // 保留其他所有字段（如 static_url、is_private、storage_prefix 等）
    ...config
  }
}

/**
 * 从 __site_config__ 缓存恢复平台品牌。
 * 已登录刷新时不会请求 /auth/site-info，缓存是登录页/loading 品牌的重要来源；
 * 这里只恢复品牌字段，存储运行时字段由后台请求校准。
 */
function readPlatformCache(): SystemConfig {
  try {
    const cached = JSON.parse(localStorage.getItem('__site_config__') || '{}')
    return {
      title: typeof cached?.title === 'string' ? cached.title : '',
      logo: typeof cached?.logo === 'string' ? cached.logo : '',
      favicon: typeof cached?.favicon === 'string' ? cached.favicon : ''
    }
  } catch {
    return {}
  }
}

/**
 * 站点配置状态管理
 *
 * 双状态设计：
 * - platformConfig：登录前获取的平台级配置（持久存在，退出不清空）
 * - tenantConfig：登录后获取的租户级配置（退出时清空）
 */
export const useSiteConfigStore = defineStore('siteConfig', () => {
  // 在首次 setPreferences 前锁定 env 兜底值：defu 初始化让 state.app/logo 与
  // initialPreferences 共享嵌套引用，后续写入动态品牌会污染 initial 值。
  const initialBrand = getInitialPreferences()
  const envTitle = initialBrand.app?.name || ''
  const envLogo = initialBrand.logo?.source || DEFAULT_LOGO
  const envLogoDark = initialBrand.logo?.sourceDark || envLogo

  // ==================== 状态 ====================

  // 登录前：平台级配置。初始化即读缓存，避免刷新后动态品牌直接回退静态资源。
  const platformConfig = ref<SystemConfig>(readPlatformCache())
  const platformLoading = ref(false)
  const platformIsLoaded = ref(false)
  const platformError = ref<null | string>(null)

  // 登录后：租户级配置。只允许在已登录（带租户上下文）时拉取。
  const tenantConfig = ref<SystemConfig>({})
  const tenantLoading = ref(false)
  const tenantIsLoaded = ref(false)
  const tenantError = ref<null | string>(null)

  // ==================== Actions ====================

  /**
   * 写入 index.html / loading.html 首屏脚本使用的品牌缓存。
   * 空响应/失败也要覆盖：写空字符串后首屏回退 env 标题与内置 favicon。
   */
  const writePlatformCache = (config: SystemConfig) => {
    try {
      const primaryColor = config.primaryColor || config.site_primary_color || config.primary_color
      const cacheData: Record<string, any> = {
        title: config.title || '',
        logo: config.logo || '',
        // favicon 未配置时回落动态 Logo，两者都没有则写空，由首屏脚本回退内置图标
        favicon: config.favicon || config.logo || ''
      }
      if (primaryColor) {
        cacheData.primaryColor = primaryColor
      }
      localStorage.setItem('__site_config__', JSON.stringify(cacheData))
    } catch {
      // 忽略缓存写入失败
    }
  }

  /**
   * 获取平台配置（登录前后统一入口，无需 Token）
   * GET /auth/site-info（两端同名匿名接口，登录前不会 401）
   *
   * @param force 为 true 时忽略已加载状态强制重新拉取（保存配置后刷新用）
   */
  const fetchPlatformConfig = async (force = false) => {
    if (platformLoading.value) return
    if (platformIsLoaded.value && !force) return
    platformLoading.value = true
    platformError.value = null

    try {
      // getSiteInfoApi 带 skipGlobalErrorHandler：本方法内部已 try/catch 优雅降级
      const response = (await getSiteInfoApi()) as any
      platformConfig.value = mapSiteConfig(response)
    } catch (error: any) {
      platformConfig.value = mapSiteConfig({})
      platformError.value = error?.message || '获取站点信息失败'
      console.warn('获取平台配置失败，按空配置处理（不影响登录）:', error)
    } finally {
      platformIsLoaded.value = true
      writePlatformCache(platformConfig.value)
      platformLoading.value = false
      void applyToPreferences().catch((error) => {
        console.warn('应用平台品牌配置失败:', error)
      })
    }
  }

  // 租户切换时可能有多个请求在飞，仅最后一次（序号最大）允许写入状态
  let tenantFetchSeq = 0

  /**
   * 获取租户级配置（登录后，带 X-Tenant-Id）
   * GET /system/config/code/site_setting → 后端追加 upload_mode / static_url /
   * is_private / storage_prefix 等存储运行时字段，不能被平台配置覆盖。
   */
  const fetchTenantConfig = async (code = 'site_setting') => {
    const seq = ++tenantFetchSeq
    tenantLoading.value = true
    tenantError.value = null

    try {
      const response = (await ConfigService.getByCode(code)) as any
      if (seq !== tenantFetchSeq) return
      tenantConfig.value = mapSiteConfig(response)
    } catch (error: any) {
      if (seq !== tenantFetchSeq) return
      tenantConfig.value = mapSiteConfig({})
      tenantError.value = error?.message || '获取系统配置失败'
      console.warn('获取租户配置失败，按空配置处理:', error)
    } finally {
      if (seq === tenantFetchSeq) {
        tenantIsLoaded.value = true
        tenantLoading.value = false
      }
    }
  }

  /**
   * 按「租户 → 平台 → 前端 env 默认」解析品牌并强制写入偏好设置与 DOM。
   * Logo / favicon 可能来自不同层级，签名预取与静态域名必须使用提供该值的配置本身。
   */
  const applyToPreferences = async () => {
    const tenant = tenantConfig.value
    const platform = platformConfig.value
    const title = tenant.title || platform.title || envTitle

    const logoProvider = tenant.logo ? tenant : platform.logo ? platform : null
    const faviconProvider = tenant.favicon ? tenant : platform.favicon ? platform : null

    try {
      if (logoProvider) {
        await prefetchSignedUrls([logoProvider.logo], logoProvider)
      }
      if (faviconProvider && faviconProvider !== logoProvider) {
        await prefetchSignedUrls([faviconProvider.favicon], faviconProvider)
      }
    } catch (error) {
      console.warn('换取品牌资源签名地址失败，回退普通地址:', error)
    }

    const logoUrl = logoProvider?.logo
      ? buildStaticUrl(logoProvider.logo, logoProvider.static_url, true, logoProvider)
      : envLogo
    const dynamicLogoUrl = logoProvider?.logo ? logoUrl : ''
    const faviconUrl = faviconProvider?.favicon
      ? buildStaticUrl(faviconProvider.favicon, faviconProvider.static_url, true, faviconProvider)
      : dynamicLogoUrl || DEFAULT_FAVICON

    // defu 会合并旧偏好，这里必须强制覆盖，避免旧租户品牌残留
    setPreferences({
      app: { name: title },
      logo: {
        source: logoUrl,
        sourceDark: dynamicLogoUrl || envLogoDark
      }
    })
    document.title = title

    // rel 含 icon token 的所有 link（icon / shortcut icon 等）一并替换，
    // 避免浏览器仍选中 index.html 里的默认 svg/ico 图标
    const iconLinks = document.querySelectorAll<HTMLLinkElement>(
      'link[rel~="icon"], link[rel="apple-touch-icon"]'
    )
    if (iconLinks.length > 0) {
      iconLinks.forEach((link) => {
        link.href = faviconUrl
        link.removeAttribute('type')
      })
    } else {
      const link = document.createElement('link')
      link.rel = 'icon'
      link.href = faviconUrl
      document.head.append(link)
    }
  }

  /** 清空租户配置（退出登录时调用），不影响平台品牌缓存 */
  const clearTenantConfig = () => {
    tenantConfig.value = {}
    tenantLoading.value = false
    tenantError.value = null
    tenantIsLoaded.value = false
    void applyToPreferences().catch((error) => {
      console.warn('恢复默认品牌失败:', error)
    })
  }

  /** 重置全部配置（手工清理场景） */
  const resetConfig = () => {
    clearTenantConfig()
    platformConfig.value = {}
    platformError.value = null
    platformIsLoaded.value = false
    tenantFetchSeq += 1
    try {
      localStorage.removeItem('__site_config__')
    } catch {
      // 忽略清理失败
    }
  }

  // resetAllStores() 依赖 $reset()；退出登录只清租户配置，平台品牌留给登录页复用
  const $reset = clearTenantConfig

  /**
   * 获取当前有效配置（品牌优先租户，回退平台）
   * 用于 App.vue 动态更新 document.title / favicon 与品牌展示。
   */
  const getCurrentConfig = (): SystemConfig => {
    if (tenantIsLoaded.value && tenantConfig.value.title) {
      return tenantConfig.value
    }
    if (platformIsLoaded.value && platformConfig.value.title) {
      return platformConfig.value
    }
    return tenantConfig.value
  }

  /**
   * 获取存储相关配置（upload_mode / cdn_url / static_url / is_private / storage_prefix）
   *
   * 与 getCurrentConfig() 的区别：后者带 title 兜底，租户未配置站点名称时会整体回退到
   * 平台配置；而存储字段只由租户的 site_setting 下发（后端 appendUploadInfo 追加），
   * 一旦回退就会丢失 is_private / static_url，导致私有模式与云存储前缀失效。
   */
  const getStorageConfig = (): SystemConfig =>
    tenantIsLoaded.value ? tenantConfig.value : platformConfig.value

  /**
   * 获取租户配置并同步到 preferences（logo/标题/favicon）
   * 供 settings 保存后、登录后、切换租户后统一调用。
   */
  const syncTenantPreferences = async () => {
    try {
      await fetchTenantConfig()
    } catch {
      console.warn('获取租户配置失败，使用平台配置作为回退')
    }
    try {
      // 即使配置为空也要应用一次：旧租户的品牌必须被 env 兜底值覆盖
      await applyToPreferences()
    } catch (error) {
      console.warn('应用站点品牌配置失败:', error)
    }
  }

  return {
    platformConfig,
    platformLoading,
    platformIsLoaded,
    platformError,
    tenantConfig,
    tenantLoading,
    tenantIsLoaded,
    tenantError,
    fetchPlatformConfig,
    fetchTenantConfig,
    clearTenantConfig,
    resetConfig,
    getCurrentConfig,
    getStorageConfig,
    applyToPreferences,
    syncTenantPreferences,
    // 语义化别名：拉取最新租户配置并同步到 preferences
    syncSitePreferences: syncTenantPreferences,
    // 语义化别名：登录前后统一使用平台配置入口
    fetchSiteConfig: fetchPlatformConfig,
    $reset
  }
})
