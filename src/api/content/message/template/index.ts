import type {
  RegisteredTemplate,
  TemplatePreviewPayload,
  TemplatePreviewResult,
  TemplateRecord
} from './types'

import BaseService from '#/api/core/base'
import { requestClient } from '#/api/request'

const baseUrl = '/content/message/template'

export const TemplateService = {
  ...BaseService<TemplateRecord>({ baseUrl }),
  restore: (id: string) => requestClient.post(`${baseUrl}/${id}/restore`) as Promise<any>,
  registered: () => requestClient.get(`${baseUrl}/registered`) as Promise<RegisteredTemplate[]>,
  preview: (data: TemplatePreviewPayload) =>
    requestClient.post(`${baseUrl}/preview`, data) as Promise<TemplatePreviewResult>
}
