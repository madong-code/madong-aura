/** 消息模板 */
export interface TemplateRecord {
  id: string
  key: string
  source: string
  is_modified?: number
  type: string
  template_id?: string
  title?: string
  content_template?: string
  payload_template?: string
  button_template?: string
  url?: string
  uni_url?: string
  webhook_url?: string
  image?: string
  status?: number
  enabled: number
  push_rule: number
  minute: number
  definition_name?: string
  created_at: number
  updated_at: number
}

/** 查询参数 */
export interface RegisteredTemplate {
  source: string
  type: string
  key: string
  title: string
  origin: string
  managed: boolean
  value: string
  label: string
}

export interface TemplatePreviewPayload {
  mode: 'custom' | 'database' | 'inline'
  type?: string
  key?: string
  source?: string
  title?: string
  inline_template?: string
  payload_template?: string
  url?: string
  webhook_url?: string
  vars?: Record<string, unknown> | string
}

export interface TemplatePreviewResult {
  mode: string
  channel: string
  rendered: Record<string, unknown>
}

/** 查询参数 */
export interface TemplateQuery {
  type?: string
  key?: string
  source?: string
  page?: number
  limit?: number
}
