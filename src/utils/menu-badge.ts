import type { MenuBadgeData, MenuBadgeMap } from '#/store/modules/menu-badge'

/** 后端 badge 数据结构（snake_case） */
interface RawBadgeData {
  badge?: number | string
  badge_type?: 'dot' | 'normal'
  badge_variants?: string
}

/** 将后端 snake_case 徽标数据映射为前端内部 camelCase 格式 */
function mapBadgeToInternal(raw: RawBadgeData): MenuBadgeData {
  return {
    badge: raw.badge,
    badgeType: raw.badge_type,
    badgeVariants: raw.badge_variants
  }
}

/**
 * 从后端菜单数据中提取徽标信息（兼容 snake_case / camelCase）
 * 用于登录后初始化 badge store。
 */
export function extractBadgesFromMenus(menus: any[]): MenuBadgeMap {
  const result: MenuBadgeMap = {}

  const walk = (items: any[]) => {
    for (const item of items) {
      // aura 的菜单转换会把后端 badge 落到 meta.showTextBadge / showBadge
      const meta = item.meta ?? {}
      const badge = item.badge ?? meta.showTextBadge
      const badgeType = item.badgeType ?? item.badge_type ?? (meta.showBadge ? 'dot' : undefined)
      const hasBadge = badge !== undefined && badge !== null

      if (hasBadge || badgeType) {
        result[item.path] = {
          badge,
          badgeType: badgeType ?? 'normal',
          badgeVariants: item.badgeVariants ?? item.badge_variants ?? 'primary'
        }
      }
      if (item.children && item.children.length > 0) {
        walk(item.children)
      }
    }
  }

  walk(menus || [])
  return result
}

/** 从 WebSocket 推送消息中提取徽标数据（snake_case → camelCase） */
export function mapPushBadgeDataToInternal(data: any): MenuBadgeData {
  return {
    badge: data.badge,
    badgeType: data.badge_type ?? data.badgeType ?? 'normal',
    badgeVariants: data.badge_variants ?? data.badgeVariants ?? 'primary'
  }
}

export { mapBadgeToInternal }
