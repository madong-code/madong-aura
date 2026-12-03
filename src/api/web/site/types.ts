/**
 * 站点设置（sys_config web_site_setting 的本页 14 键，存储键名）
 *
 * 该行专供 web 前台门户使用，与 ERP 自身的 site_setting 行分离；
 * 多租户下每租户各自一份（后端 TenantScope 隔离），保存时白名单 merge，
 * 不会覆盖同行的 membership_enabled（portal 插件独占写）。
 */
export interface WebSiteConfig {
  /** web 前台站点开关：0 关闭（前台展示「站点已关闭」） 1 开启 */
  site_open: 0 | 1
  /** web 前台站点URL：留空自动取当前访问域名 */
  site_url: string
  site_name: string
  site_logo: string
  /** 赞助/合作联系邮箱（前台「成为赞助商」页展示） */
  contact_email: string
  /** 版权文案：留空前台按 © {year} {site} · 版权所有 拼装 */
  site_copyright: string
  site_record_no: string
  site_icp_url: string
  site_network_security: string
  site_network_security_url: string
  /** 申请友链入口 */
  show_apply: boolean
  /** 技术支持入口 */
  show_powered: boolean
  tongji_enabled: boolean
  tongji_key: string
}

/** 第三方登录平台配置（密钥字段永远为空，仅用 has_* 标记是否已配置） */
export interface ThirdPartyPlatformConfig {
  key: string
  platform: number
  name: string
  enabled: 0 | 1
  app_id: string
  app_secret: string
  redirect_uri: string
  /** 前台展示标题 */
  title: string
  /** Iconify 图标名 */
  icon: string
  /** 按钮颜色 */
  color: string
  /** 排序值，越小越靠前 */
  sort: number
  /** 0=隐藏，1=展示，2=仅微信浏览器 */
  web_display: 0 | 1 | 2
  token: string
  aes_key: string
  has_app_secret: boolean
  has_token: boolean
  has_aes_key: boolean
  is_default: boolean
}

/** 展示场景中的单个按钮渲染项 */
export interface ThirdPartySceneItem {
  platform: number
  name: string
  enabled: 0 | 1
  title: string
  icon: string
  color: string
  sort: number
  /** 0=隐藏，1=展示，2=仅微信浏览器 */
  visible: 0 | 1 | 2
}

/** 展示场景 */
export interface ThirdPartyRenderScene {
  code: string
  name: string
  builtin: 0 | 1
  enabled: 0 | 1
  /** 是否允许该场景发起第三方绑定；后台新增场景默认开启 */
  support_bind: 0 | 1
  items: ThirdPartySceneItem[]
}

/** 第三方登录配置详情 */
export interface ThirdPartyConfig {
  global_enabled: 0 | 1
  register_verify_method: 'email' | 'mobile'
  platforms: ThirdPartyPlatformConfig[]
  render_scenes: ThirdPartyRenderScene[]
}

/** 第三方登录配置保存载荷；平台键为 qq/wechat/weibo/douyin/wechat_oa/weapp/gitee/github */
export interface ThirdPartyConfigSavePayload {
  global_enabled?: 0 | 1
  register_verify_method?: 'email' | 'mobile'
  platforms?: Record<string, Partial<ThirdPartyPlatformConfig>>
  render_scenes?: Record<
    string,
    Partial<ThirdPartyRenderScene> & { items?: Record<string, Partial<ThirdPartySceneItem>> }
  >
  reset?: string[]
}
