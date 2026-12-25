import AntDesignIcons from '@iconify/json/json/ant-design.json'
import CarbonIcons from '@iconify/json/json/carbon.json'
import IcIcons from '@iconify/json/json/ic.json'
import LogosIcons from '@iconify/json/json/logos.json'
import LucideIcons from '@iconify/json/json/lucide.json'
import RemixIcons from '@iconify/json/json/ri.json'

import ExtraCollections from './extra-collections.json'

import { addCollection } from '#/core/design/icons'

/**
 * 离线图标集合（全量注册）
 *
 * 运行时图标不只来自前端模板静态代码，还大量来自后端菜单种子与数据库：
 * ant-design / lucide / ri / mdi / ep 等前缀均在实际使用。
 * 早期子集化仅保留 34 个 ant-design 图标，导致其余图标在公网图标 API
 * 不可达时全部渲染为空白，因此恢复 @iconify/json 全量集合离线注册。
 *
 * 代价：load-offline chunk 约 15MB（换取离线环境下图标零空白）。
 * extra-collections.json 仅补充 6 个全量集合之外的少量实际使用图标，
 * 避免为个别图标引入 mdi(3.4MB) / arcticons(12MB) 等超大集合。
 * 未注册的图标仍会自动 fetch https://api.iconify.design/{prefix}/{name}.svg。
 */
addCollection(AntDesignIcons)
addCollection(LucideIcons)
addCollection(CarbonIcons)
addCollection(IcIcons as any)
addCollection(LogosIcons as any)
addCollection(RemixIcons)

for (const collection of ExtraCollections) {
  addCollection(collection as any)
}
