import type { MenuBadgeData, MenuBadgeMap } from '#/store/modules/menu-badge'

import { watch } from 'vue'

import { useMenuStore } from '@/store/modules/menu'

import { useMenuBadgeStore } from '#/store/modules/menu-badge'

/** 设置节点徽标（art 菜单通过 meta.showBadge / meta.showTextBadge 渲染） */
function setBadge(menu: any, data: MenuBadgeData): void {
  if (!menu.meta) menu.meta = {}

  const hasCount = data.badge !== undefined && data.badge !== null && data.badge !== ''
  const isDot = data.badgeType === 'dot' || !hasCount

  menu.meta.showBadge = isDot
  menu.meta.showTextBadge = hasCount && !isDot ? String(data.badge) : ''
}

/** 清除节点徽标 */
function clearBadge(menu: any): void {
  if (!menu.meta) return
  menu.meta.showBadge = false
  menu.meta.showTextBadge = ''
}

/**
 * 将徽标写回 aura 菜单 store（真实菜单树），子级有徽标时父级冒泡红点。
 * 注意不能按 path 前缀推断父级：art 的真实菜单树与 path 层级可能不一致。
 */
export function applyBadgesToMenuList(badges: MenuBadgeMap): void {
  const menuStore = useMenuStore()

  const walk = (menus: any[]): boolean => {
    let hasBadgeInSubtree = false
    for (const menu of menus || []) {
      const childHasBadge = menu.children?.length ? walk(menu.children) : false
      const explicit = badges[menu.path]

      if (explicit) {
        setBadge(menu, explicit)
        hasBadgeInSubtree = true
      } else if (childHasBadge) {
        setBadge(menu, {
          badge: '',
          badgeType: 'dot',
          badgeVariants: 'destructive'
        })
        hasBadgeInSubtree = true
      } else {
        clearBadge(menu)
      }
    }
    return hasBadgeInSubtree
  }

  walk(menuStore.menuList)
}

let stopHandle: (() => void) | null = null

/** 启动徽标应用器：监听 badge store，实时写回菜单树（幂等） */
export function startBadgeApplier(): void {
  if (stopHandle) return

  const badgeStore = useMenuBadgeStore()
  stopHandle = watch(
    () => badgeStore.badges,
    (badges) => applyBadgesToMenuList(badges),
    { deep: true, immediate: true }
  )
}

/** 停止徽标应用器（登出时调用） */
export function stopBadgeApplier(): void {
  if (stopHandle) {
    stopHandle()
    stopHandle = null
  }
}
