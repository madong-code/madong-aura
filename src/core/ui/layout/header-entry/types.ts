import type { Component } from 'vue';
import type { Router } from 'vue-router';

/** 右上角插件入口 —— 类型定义 */
export interface HeaderEntry {
  /**
   * 唯一标识。推荐 `plugin:{pluginName}:{key}` 格式。
   * 运行时自动加 `plugin:{name}:` 前缀兜底，避免跨插件冲突。
   */
  id: string;

  /**
   * 渲染方式
   * - button: 快捷 icon 按钮
   * - dropdown: icon 按钮 + Element Plus ElDropdown
   * - component: 完全自定义组件
   */
  renderAs: 'button' | 'dropdown' | 'component';

  /** 排序值，越小越靠前。默认 500。 */
  order?: number;

  /** 权限码数组（OR 语义）。为空 = 所有登录用户可见。 */
  permissions?: string[];

  /** 动态可见性（覆盖 permissions，优先级更高） */
  visible?: () => boolean | Promise<boolean>;

  /** button 模式配置 */
  button?: {
    icon: string | Component;
    title?: string;
    /** 点击回调，renderer 注入 router 实例，插件无需手动 useRouter() */
    onClick?: (router: Router) => void;
    /** badge：数字显示或 true 显示红点 */
    badge?: () => number | boolean;
    class?: string;
  };

  /** dropdown 模式配置 */
  dropdown?: {
    icon: string | Component;
    title?: string;
    items: DropdownItem[];
  };

  /** component 模式配置 */
  component?: {
    is: Component | (() => Promise<Component>);
    props?: Record<string, any>;
  };

  /** 插件名（运行时由 scanner 自动注入，不要手动填） */
  __plugin?: string;
}

export interface DropdownItem {
  key: string;
  label: string;
  icon?: string | Component;
  /** 点击回调，renderer 注入 router 实例 */
  onClick?: (router: Router) => void;
  disabled?: boolean;
  divided?: boolean;
}
