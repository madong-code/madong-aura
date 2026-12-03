import type { Ctx, RouteDef } from './types'

import {
  BLACKLISTS,
  CRONTABS,
  LOGIN_LOGS,
  MEMBER_LEVELS,
  MEMBER_POINTS,
  MEMBER_SIGNS,
  MEMBER_TAGS,
  MEMBER_USERS,
  OPERATE_LOGS,
  RATE_LIMITERS,
  REDIS_INFO,
  SERVER_INFO,
  SYS_ADMIN_TYPES,
  WEB_LINKS,
  WEB_MENUS
} from '../utils/admin/datasets'
import { crud, daysAgo, nextId, now, toIds } from '../utils/admin/store'
import { crudRoutes } from './system'
import { route } from './types'

// ==================== 本地运行时状态 ====================

/** 标签-前端菜单授权（tag_id -> web menu ids） */
const TAG_MENU_IDS = new Map<number, number[]>([
  [1, [1, 2]],
  [2, []],
  [3, [1]]
])

/** 定时任务日志 */
const CRONTAB_LOGS: Record<string, any>[] = Array.from({ length: 8 }, (_, i) => ({
  id: i + 1,
  crontab_id: (i % 3) + 1,
  crontab_title: ['数据库备份', '缓存清理', '日报生成'][i % 3],
  status: i === 5 ? 0 : 1,
  output: i === 5 ? '执行失败：连接超时' : '执行成功',
  exec_time: daysAgo(i, 3),
  exec_duration: `${(i % 9) + 1}.${i}s`,
  created_at: daysAgo(i, 3),
  updated_at: daysAgo(i, 3)
}))

/** 积分规则 */
const POINT_RULES: Record<string, any> = {
  signin: 5,
  register: 100,
  consumption: 1
}

// ==================== 会员用户 ====================

const memberUserRoutes: RouteDef[] = [
  {
    method: 'PUT',
    pattern: '/member/user/enable',
    handler: ({ body }: Ctx) => {
      for (const id of toIds(body.ids ?? body.id)) {
        const u = crud.find(MEMBER_USERS, id)
        if (u) u.status = 1
      }
      return null
    }
  },
  {
    method: 'PUT',
    pattern: '/member/user/disable',
    handler: ({ body }: Ctx) => {
      for (const id of toIds(body.ids ?? body.id)) {
        const u = crud.find(MEMBER_USERS, id)
        if (u) u.status = 0
      }
      return null
    }
  },
  {
    method: 'PUT',
    pattern: '/member/user/:id/reset-password',
    handler: ({ body, params }: Ctx) => {
      const u = crud.find(MEMBER_USERS, params[0])
      if (u) (u as any).password = body.password ?? '123456'
      return u ?? null
    }
  },
  {
    method: 'PUT',
    pattern: '/member/user/:id/assign-tags',
    handler: ({ body, params }: Ctx) => {
      const u = crud.find(MEMBER_USERS, params[0])
      if (u) (u as any).tag_ids = (body.tag_ids ?? body.tag_id ?? []).map(Number)
      return u ?? null
    }
  },
  {
    method: 'PUT',
    pattern: '/member/user/:id/adjust-points',
    handler: ({ body, params }: Ctx) => {
      const u = crud.find(MEMBER_USERS, params[0])
      if (!u) return null
      const delta = Number(body.points ?? 0)
      ;(u as any).points += delta
      MEMBER_POINTS.unshift({
        id: nextId(),
        member_id: u.id,
        username: (u as any).username,
        nickname: (u as any).nickname,
        type: delta >= 0 ? 1 : 2,
        points: Math.abs(delta),
        points_before: (u as any).points - delta,
        points_after: (u as any).points,
        source: 'admin_adjust',
        remark: body.remark ?? '',
        operator: 'admin',
        create_time: now()
      })
      return u
    }
  },
  {
    method: 'GET',
    pattern: '/member/user/statistics',
    handler: () => ({
      total: MEMBER_USERS.length,
      enabled: MEMBER_USERS.filter((u) => u.status === 1).length,
      disabled: MEMBER_USERS.filter((u) => u.status === 0).length,
      today_new: 2,
      week_new: 5,
      month_new: 9
    })
  },
  {
    method: 'POST',
    pattern: '/member/user/batch',
    handler: ({ body }: Ctx) => {
      const ids = toIds(body.ids)
      const action = String(body.action ?? body.type ?? '')
      for (const id of ids) {
        const u = crud.find(MEMBER_USERS, id)
        if (!u) continue
        if (action === 'enable' || action === '1') u.status = 1
        if (action === 'disable' || action === '0') u.status = 0
        if (action === 'delete') crud.remove(MEMBER_USERS, [id])
      }
      return null
    }
  },
  ...crudRoutes('/member/user', MEMBER_USERS, {
    searchFields: ['username', 'nickname', 'phone', 'email'],
    filterFields: ['status', 'level_id']
  })
]

// ==================== 会员认证/标签授权 ====================

function memberBrief(u: Record<string, any>) {
  return {
    id: u.id,
    username: u.username,
    nickname: u.nickname,
    phone: u.phone,
    avatar: u.avatar
  }
}

const memberAuthRoutes: RouteDef[] = [
  {
    method: 'GET',
    pattern: '/member/auth/permissions',
    handler: () => WEB_MENUS
  },
  {
    method: 'GET',
    pattern: '/member/auth/tag-menu-ids',
    handler: ({ query }: Ctx) => TAG_MENU_IDS.get(Number(query.tag_id)) ?? []
  },
  {
    method: 'POST',
    pattern: '/member/auth/save-tag-menu',
    handler: ({ body }: Ctx) => {
      TAG_MENU_IDS.set(Number(body.tag_id), (body.menu_id ?? []).map(Number))
      return null
    }
  },
  {
    method: 'GET',
    pattern: '/member/auth/user-list-by-tag-id',
    handler: ({ query }: Ctx) => {
      const tagId = Number(query.tag_id)
      const list = MEMBER_USERS.filter((u) => (u.tag_ids ?? []).includes(tagId))
      return { items: list.map(memberBrief), total: list.length }
    }
  },
  {
    method: 'GET',
    pattern: '/member/auth/user-list-exclude-tag-id',
    handler: ({ query }: Ctx) => {
      const tagId = Number(query.tag_id)
      const list = MEMBER_USERS.filter((u) => !(u.tag_ids ?? []).includes(tagId))
      return { items: list.map(memberBrief), total: list.length }
    }
  },
  {
    method: 'POST',
    pattern: '/member/auth/save-user-tag',
    handler: ({ body }: Ctx) => {
      for (const row of body ?? []) {
        const u = crud.find(MEMBER_USERS, row.member_id)
        if (u && !(u.tag_ids ?? []).includes(Number(row.tag_id))) {
          u.tag_ids = [...(u.tag_ids ?? []), Number(row.tag_id)]
        }
      }
      return null
    }
  },
  {
    method: 'POST',
    pattern: '/member/auth/remove-user-tag',
    handler: ({ body }: Ctx) => {
      for (const row of body ?? []) {
        const u = crud.find(MEMBER_USERS, row.member_id)
        if (u) {
          u.tag_ids = (u.tag_ids ?? []).filter((t) => t !== Number(row.tag_id))
        }
      }
      return null
    }
  }
]

// ==================== 会员等级 ====================

const memberLevelRoutes: RouteDef[] = [
  {
    method: 'GET',
    pattern: '/member/level/enabled',
    handler: () => MEMBER_LEVELS.filter((l) => l.status === 1)
  },
  {
    method: 'PUT',
    pattern: '/member/level/update-sort',
    handler: ({ body }: Ctx) => {
      for (const row of body.rows ?? body ?? []) {
        const l = crud.find(MEMBER_LEVELS, row.id)
        if (l) l.sort = Number(row.sort ?? l.sort)
      }
      return null
    }
  },
  {
    method: 'GET',
    pattern: '/member/level/check-delete/:id',
    handler: ({ params }: Ctx) => ({
      can: !MEMBER_USERS.some((u) => u.level_id === Number(params[0])),
      count: MEMBER_USERS.filter((u) => u.level_id === Number(params[0])).length
    })
  },
  {
    method: 'GET',
    pattern: '/member/level/:levelId/members',
    handler: ({ params, query }: Ctx) => {
      const list = MEMBER_USERS.filter((u) => u.level_id === Number(params[0]))
      return { items: list.map(memberBrief), total: list.length }
    }
  },
  ...crudRoutes('/member/level', MEMBER_LEVELS, {
    searchFields: ['name'],
    filterFields: ['status'],
    newRow: (data) => ({
      id: nextId(),
      name: data.name ?? '',
      icon: data.icon ?? '',
      min_points: Number(data.min_points ?? 0),
      discount: Number(data.discount ?? 100),
      description: data.description ?? '',
      member_count: 0,
      sort: Number(data.sort ?? 0),
      status: Number(data.status ?? 1),
      create_time: now()
    })
  })
]

// ==================== 积分 ====================

const memberPointsRoutes: RouteDef[] = [
  {
    method: 'GET',
    pattern: '/member/points/statistics',
    handler: () => ({
      total_income: MEMBER_POINTS.filter((p) => p.type === 1).reduce((s, p) => s + p.points, 0),
      total_expense: MEMBER_POINTS.filter((p) => p.type === 2).reduce((s, p) => s + p.points, 0),
      log_count: MEMBER_POINTS.length
    })
  },
  {
    method: 'POST',
    pattern: '/member/points/operate',
    handler: ({ body }: Ctx) => {
      const u = crud.find(MEMBER_USERS, body.member_id)
      if (!u) return null
      const delta = Number(body.points ?? 0)
      ;(u as any).points += delta
      MEMBER_POINTS.unshift({
        id: nextId(),
        member_id: u.id,
        username: (u as any).username,
        nickname: (u as any).nickname,
        type: delta >= 0 ? 1 : 2,
        points: Math.abs(delta),
        points_before: (u as any).points - delta,
        points_after: (u as any).points,
        source: body.source ?? 'admin_adjust',
        remark: body.remark ?? '',
        operator: 'admin',
        create_time: now()
      })
      return u
    }
  },
  {
    method: 'POST',
    pattern: '/member/points/batch-operate',
    handler: ({ body }: Ctx) => {
      for (const id of toIds(body.member_ids ?? body.ids)) {
        const u = crud.find(MEMBER_USERS, id)
        if (!u) continue
        const delta = Number(body.points ?? 0)
        ;(u as any).points += delta
        MEMBER_POINTS.unshift({
          id: nextId(),
          member_id: u.id,
          username: (u as any).username,
          nickname: (u as any).nickname,
          type: delta >= 0 ? 1 : 2,
          points: Math.abs(delta),
          points_before: (u as any).points - delta,
          points_after: (u as any).points,
          source: 'admin_adjust',
          remark: body.remark ?? '',
          operator: 'admin',
          create_time: now()
        })
      }
      return null
    }
  },
  {
    method: 'GET',
    pattern: '/member/points/rules',
    handler: () => POINT_RULES
  },
  {
    method: 'POST',
    pattern: '/member/points/rules',
    handler: ({ body }: Ctx) => {
      Object.assign(POINT_RULES, body)
      return POINT_RULES
    }
  },
  ...crudRoutes('/member/points', MEMBER_POINTS, {
    searchFields: ['username', 'nickname'],
    filterFields: ['type', 'member_id', 'source']
  })
]

// ==================== 会员标签 ====================

const memberTagRoutes: RouteDef[] = [
  {
    method: 'GET',
    pattern: '/member/tag/enabled',
    handler: () => MEMBER_TAGS.filter((t) => t.status === 1)
  },
  {
    method: 'PUT',
    pattern: '/member/tag/update-sort',
    handler: ({ body }: Ctx) => {
      for (const row of body.rows ?? body ?? []) {
        const t = crud.find(MEMBER_TAGS, row.id)
        if (t) t.sort = Number(row.sort ?? t.sort)
      }
      return null
    }
  },
  {
    method: 'GET',
    pattern: '/member/tag/:tagId/menu-ids',
    handler: ({ params }: Ctx) => TAG_MENU_IDS.get(Number(params[0])) ?? []
  },
  {
    method: 'GET',
    pattern: '/member/tag/:tagId/excluded-members',
    handler: ({ params }: Ctx) => {
      const tagId = Number(params[0])
      const list = MEMBER_USERS.filter((u) => !(u.tag_ids ?? []).includes(tagId))
      return { items: list.map(memberBrief), total: list.length }
    }
  },
  {
    method: 'GET',
    pattern: '/member/tag/:tagId/members',
    handler: ({ params }: Ctx) => {
      const tagId = Number(params[0])
      const list = MEMBER_USERS.filter((u) => (u.tag_ids ?? []).includes(tagId))
      return { items: list.map(memberBrief), total: list.length }
    }
  },
  {
    method: 'POST',
    pattern: '/member/tag/batch-assign',
    handler: ({ body }: Ctx) => {
      const tagId = Number(body.tag_id)
      const add = toIds(body.member_ids ?? body.add_member_ids)
      const remove = toIds(body.remove_member_ids)
      for (const id of add) {
        const u = crud.find(MEMBER_USERS, id)
        if (u && !(u.tag_ids ?? []).includes(tagId)) {
          u.tag_ids = [...(u.tag_ids ?? []), tagId]
        }
      }
      for (const id of remove) {
        const u = crud.find(MEMBER_USERS, id)
        if (u) u.tag_ids = (u.tag_ids ?? []).filter((t) => t !== tagId)
      }
      for (const t of MEMBER_TAGS) {
        if (t.id === tagId)
          t.member_count = MEMBER_USERS.filter((u) => (u.tag_ids ?? []).includes(tagId)).length
      }
      return null
    }
  },
  {
    method: 'PUT',
    pattern: '/member/:tagId/permissions',
    handler: ({ body, params }: Ctx) => {
      TAG_MENU_IDS.set(Number(params[0]), (body.menu_ids ?? []).map(Number))
      return null
    }
  },
  ...crudRoutes('/member/tag', MEMBER_TAGS, {
    searchFields: ['name'],
    filterFields: ['status'],
    newRow: (data) => ({
      id: nextId(),
      name: data.name ?? '',
      color: data.color ?? 'blue',
      description: data.description ?? '',
      member_count: 0,
      sort: Number(data.sort ?? 0),
      status: Number(data.status ?? 1),
      create_time: now()
    })
  })
]

// ==================== 定时任务 ====================

const crontabRoutes: RouteDef[] = [
  {
    method: 'PUT',
    pattern: '/ops/crontab/:id/resume',
    handler: ({ params }: Ctx) => {
      const c = crud.find(CRONTABS, params[0])
      if (c) c.enabled = 1
      return c ?? null
    }
  },
  {
    method: 'PUT',
    pattern: '/ops/crontab/:id/pause',
    handler: ({ params }: Ctx) => {
      const c = crud.find(CRONTABS, params[0])
      if (c) c.enabled = 0
      return c ?? null
    }
  },
  {
    method: 'PUT',
    pattern: '/ops/crontab/:id/execute',
    handler: ({ params }: Ctx) => {
      const c = crud.find(CRONTABS, params[0])
      if (!c) return null
      c.running_times += 1
      c.last_running_time = now()
      CRONTAB_LOGS.unshift({
        id: nextId(),
        crontab_id: c.id,
        crontab_title: c.title,
        status: 1,
        output: '手动执行成功（mock）',
        exec_time: now(),
        exec_duration: '0.8s',
        created_at: now(),
        updated_at: now()
      })
      return c
    }
  },
  ...crudRoutes('/ops/crontab', CRONTABS, {
    searchFields: ['title', 'biz_id'],
    filterFields: ['enabled', 'type']
  }),
  ...crudRoutes('/ops/crontab-log', CRONTAB_LOGS, {
    searchFields: ['crontab_title'],
    filterFields: ['status', 'crontab_id']
  })
]

// ==================== 网关（限流/黑名单） ====================

const gatewayRoutes: RouteDef[] = [
  ...crudRoutes('/ops/rate-limiter', RATE_LIMITERS, {
    searchFields: ['name', 'path'],
    filterFields: ['enabled']
  }),
  ...crudRoutes('/ops/rate-restrictions', BLACKLISTS, {
    searchFields: ['name', 'ip'],
    filterFields: ['enabled']
  })
]

// ==================== 日志 ====================

const logRoutes: RouteDef[] = [
  ...crudRoutes('/ops/login-log', LOGIN_LOGS, {
    searchFields: ['user_name', 'ip'],
    filterFields: ['status']
  }),
  ...crudRoutes('/ops/operate-log', OPERATE_LOGS, {
    searchFields: ['name', 'user_name', 'url'],
    filterFields: ['app', 'method']
  })
]

// ==================== 监控 ====================

const monitorRoutes: RouteDef[] = [
  route('GET', '/ops/server', () => SERVER_INFO),
  route('GET', '/ops/redis', () => REDIS_INFO)
]

// ==================== Web 站点 ====================

/** 站点设置（sys_config web_site_setting 行的 14 键；白名单 merge，不影响同行的 membership_enabled） */
const WEB_SITE_CONFIG: Record<string, any> = {
  site_open: 1,
  site_url: '',
  site_name: 'Madong',
  site_logo: '',
  contact_email: '',
  site_copyright: '',
  site_record_no: '',
  site_icp_url: 'https://beian.miit.gov.cn/',
  site_network_security: '',
  site_network_security_url: '',
  show_apply: true,
  show_powered: true,
  tongji_enabled: false,
  tongji_key: ''
}

/** 第三方站点登录配置：平台凭据 + 展示场景 */
const THIRD_PARTY_CONFIG: Record<string, any> = {
  global_enabled: 1,
  register_verify_method: 'email',
  platforms: [
    {
      key: 'qq',
      platform: 1,
      name: 'QQ',
      enabled: 1,
      app_id: '190658866',
      app_secret: '',
      redirect_uri: '',
      title: 'QQ 登录',
      icon: 'ant-design:qq-outlined',
      color: '#12b7f5',
      sort: 10,
      web_display: 1,
      token: '',
      aes_key: '',
      has_app_secret: true,
      has_token: false,
      has_aes_key: false,
      is_default: true
    },
    {
      key: 'wechat',
      platform: 2,
      name: '微信',
      enabled: 1,
      app_id: '',
      app_secret: '',
      redirect_uri: '',
      title: '微信登录',
      icon: 'ant-design:wechat-outlined',
      color: '#07c160',
      sort: 20,
      web_display: 1,
      token: '',
      aes_key: '',
      has_app_secret: false,
      has_token: false,
      has_aes_key: false,
      is_default: true
    },
    {
      key: 'weibo',
      platform: 3,
      name: '微博',
      enabled: 1,
      app_id: '',
      app_secret: '',
      redirect_uri: '',
      title: '微博登录',
      icon: 'ant-design:weibo-outlined',
      color: '#e6162d',
      sort: 30,
      web_display: 1,
      token: '',
      aes_key: '',
      has_app_secret: false,
      has_token: false,
      has_aes_key: false,
      is_default: true
    },
    {
      key: 'douyin',
      platform: 4,
      name: '抖音',
      enabled: 1,
      app_id: '',
      app_secret: '',
      redirect_uri: '',
      title: '抖音登录',
      icon: 'ri:douyin-fill',
      color: '#000000',
      sort: 40,
      web_display: 1,
      token: '',
      aes_key: '',
      has_app_secret: false,
      has_token: false,
      has_aes_key: false,
      is_default: true
    },
    {
      key: 'wechat_oa',
      platform: 5,
      name: '微信公众号',
      enabled: 1,
      app_id: '',
      app_secret: '',
      redirect_uri: '',
      title: '微信公众号登录',
      icon: 'ant-design:wechat-outlined',
      color: '#07c160',
      sort: 50,
      web_display: 1,
      token: '',
      aes_key: '',
      has_app_secret: false,
      has_token: false,
      has_aes_key: false,
      is_default: true
    },
    {
      key: 'weapp',
      platform: 6,
      name: '微信小程序',
      enabled: 1,
      app_id: '',
      app_secret: '',
      redirect_uri: '',
      title: '微信小程序登录',
      icon: 'ant-design:wechat-outlined',
      color: '#07c160',
      sort: 60,
      web_display: 1,
      token: '',
      aes_key: '',
      has_app_secret: false,
      has_token: false,
      has_aes_key: false,
      is_default: true
    },
    {
      key: 'gitee',
      platform: 7,
      name: 'Gitee',
      enabled: 1,
      app_id: 'd41ef6fed1a7e97bf49206870e5e78ec85aa8bcc8d8a1',
      app_secret: '',
      redirect_uri: '',
      title: 'Gitee 登录',
      icon: 'ant-design:github-outlined',
      color: '#c71d23',
      sort: 70,
      web_display: 1,
      token: '',
      aes_key: '',
      has_app_secret: true,
      has_token: false,
      has_aes_key: false,
      is_default: true
    },
    {
      key: 'github',
      platform: 8,
      name: 'GitHub',
      enabled: 1,
      app_id: '',
      app_secret: '',
      redirect_uri: '',
      title: 'GitHub 登录',
      icon: 'ant-design:github-outlined',
      color: '#24292f',
      sort: 80,
      web_display: 1,
      token: '',
      aes_key: '',
      has_app_secret: false,
      has_token: false,
      has_aes_key: false,
      is_default: true
    }
  ],
  render_scenes: [
    {
      code: 'web_login',
      name: '登录弹窗',
      builtin: 1,
      enabled: 1,
      support_bind: 1,
      items: [
        {
          platform: 1,
          name: 'QQ',
          enabled: 1,
          title: 'QQ 登录',
          icon: 'ant-design:qq-outlined',
          color: '#12b7f5',
          sort: 10,
          visible: 1
        },
        {
          platform: 2,
          name: '微信',
          enabled: 1,
          title: '微信登录',
          icon: 'ant-design:wechat-outlined',
          color: '#07c160',
          sort: 20,
          visible: 1
        },
        {
          platform: 3,
          name: '微博',
          enabled: 1,
          title: '微博登录',
          icon: 'ant-design:weibo-outlined',
          color: '#e6162d',
          sort: 30,
          visible: 1
        },
        {
          platform: 4,
          name: '抖音',
          enabled: 1,
          title: '抖音登录',
          icon: 'ri:douyin-fill',
          color: '#000000',
          sort: 40,
          visible: 1
        },
        {
          platform: 5,
          name: '微信公众号',
          enabled: 1,
          title: '微信公众号登录',
          icon: 'ant-design:wechat-outlined',
          color: '#07c160',
          sort: 50,
          visible: 1
        },
        {
          platform: 6,
          name: '微信小程序',
          enabled: 1,
          title: '微信小程序登录',
          icon: 'ant-design:wechat-outlined',
          color: '#07c160',
          sort: 60,
          visible: 2
        },
        {
          platform: 7,
          name: 'Gitee',
          enabled: 1,
          title: 'Gitee 登录',
          icon: 'ant-design:github-outlined',
          color: '#c71d23',
          sort: 70,
          visible: 1
        },
        {
          platform: 8,
          name: 'GitHub',
          enabled: 1,
          title: 'GitHub 登录',
          icon: 'ant-design:github-outlined',
          color: '#24292f',
          sort: 80,
          visible: 1
        }
      ]
    },
    {
      code: 'member_bind',
      name: '会员中心绑定',
      builtin: 1,
      enabled: 1,
      support_bind: 1,
      items: [
        {
          platform: 1,
          name: 'QQ',
          enabled: 1,
          title: '绑定 QQ',
          icon: 'ant-design:qq-outlined',
          color: '#12b7f5',
          sort: 10,
          visible: 1
        },
        {
          platform: 2,
          name: '微信',
          enabled: 1,
          title: '绑定微信',
          icon: 'ant-design:wechat-outlined',
          color: '#07c160',
          sort: 20,
          visible: 1
        },
        {
          platform: 3,
          name: '微博',
          enabled: 1,
          title: '绑定微博',
          icon: 'ant-design:weibo-outlined',
          color: '#e6162d',
          sort: 30,
          visible: 1
        },
        {
          platform: 4,
          name: '抖音',
          enabled: 1,
          title: '绑定抖音',
          icon: 'ri:douyin-fill',
          color: '#000000',
          sort: 40,
          visible: 1
        },
        {
          platform: 5,
          name: '微信公众号',
          enabled: 1,
          title: '绑定微信公众号',
          icon: 'ant-design:wechat-outlined',
          color: '#07c160',
          sort: 50,
          visible: 1
        },
        {
          platform: 6,
          name: '微信小程序',
          enabled: 1,
          title: '绑定微信小程序',
          icon: 'ant-design:wechat-outlined',
          color: '#07c160',
          sort: 60,
          visible: 2
        },
        {
          platform: 7,
          name: 'Gitee',
          enabled: 1,
          title: '绑定 Gitee',
          icon: 'ant-design:github-outlined',
          color: '#c71d23',
          sort: 70,
          visible: 1
        },
        {
          platform: 8,
          name: 'GitHub',
          enabled: 1,
          title: '绑定 GitHub',
          icon: 'ant-design:github-outlined',
          color: '#24292f',
          sort: 80,
          visible: 1
        }
      ]
    }
  ]
}

const webRoutes: RouteDef[] = [
  {
    method: 'GET',
    pattern: '/web/site-config',
    handler: () => ({ ...WEB_SITE_CONFIG })
  },
  {
    method: 'POST',
    pattern: '/web/site-config',
    handler: ({ body }: Ctx) => {
      // 白名单 merge：仅合并本页 14 键，模拟后端不影响同行的 membership_enabled
      for (const key of Object.keys(WEB_SITE_CONFIG)) {
        if (key in body) WEB_SITE_CONFIG[key] = body[key]
      }
      return { ...WEB_SITE_CONFIG }
    }
  },
  {
    method: 'GET',
    pattern: '/web/site-config/third-party',
    handler: () => structuredClone(THIRD_PARTY_CONFIG)
  },
  {
    method: 'POST',
    pattern: '/web/site-config/third-party',
    handler: ({ body }: Ctx) => {
      if (body.global_enabled !== undefined) {
        THIRD_PARTY_CONFIG.global_enabled = body.global_enabled
      }
      if (body.register_verify_method) {
        THIRD_PARTY_CONFIG.register_verify_method = body.register_verify_method
      }
      for (const [key, patch] of Object.entries(body.platforms ?? {})) {
        const row = THIRD_PARTY_CONFIG.platforms.find((item: any) => item.key === key)
        if (row) Object.assign(row, patch)
      }
      for (const [code, patch] of Object.entries(body.render_scenes ?? {})) {
        const scene = THIRD_PARTY_CONFIG.render_scenes.find((item: any) => item.code === code)
        if (!scene) continue
        const itemPatches = (patch as any).items ?? {}
        Object.assign(scene, patch, { items: scene.items })
        for (const [platform, itemPatch] of Object.entries(itemPatches)) {
          const item = scene.items.find((entry: any) => String(entry.platform) === String(platform))
          if (item) Object.assign(item, itemPatch)
        }
      }
      for (const key of body.reset ?? []) {
        const row = THIRD_PARTY_CONFIG.platforms.find((item: any) => item.key === key)
        if (row) {
          row.app_secret = ''
          row.token = ''
          row.aes_key = ''
          row.has_app_secret = false
          row.has_token = false
          row.has_aes_key = false
        }
      }
      return structuredClone(THIRD_PARTY_CONFIG)
    }
  },
  ...crudRoutes('/web/link', WEB_LINKS, {
    searchFields: ['name'],
    filterFields: ['status']
  }),
  ...crudRoutes('/web/menu', WEB_MENUS, {
    searchFields: ['name', 'title'],
    filterFields: ['type']
  })
]

// ==================== 会员签到 / 系统管理员类型 ====================

const miscRoutes: RouteDef[] = [
  ...crudRoutes('/member-sign/membersign', MEMBER_SIGNS, {
    searchFields: ['sign_date'],
    filterFields: ['member_id']
  }),
  ...crudRoutes('/sys-admin-type/sysadmintype', SYS_ADMIN_TYPES, {
    searchFields: ['name', 'code']
  })
]

export default [
  ...memberUserRoutes,
  ...memberAuthRoutes,
  ...memberLevelRoutes,
  ...memberPointsRoutes,
  ...memberTagRoutes,
  ...crontabRoutes,
  ...gatewayRoutes,
  ...logRoutes,
  ...monitorRoutes,
  ...webRoutes,
  ...miscRoutes
] as RouteDef[]
