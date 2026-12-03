import type { CrudSchema } from '#/components/crud/components/types'

import { h } from 'vue'

import { ElMessage, ElMessageBox } from 'element-plus'

import { TemplateService } from '#/api/content/message/template'
import { requestClient } from '#/api/request'
import { DictEnum } from '#/enums'
import { $t } from '#/locales'

const ns = 'content.message.template'

function sourceLabel(source = 'user'): string {
  if (source === 'user') return $t(`${ns}.table.source_options.user`)
  if (source === 'system') return $t(`${ns}.table.source_options.system`)
  if (source.startsWith('plugin:')) {
    const label = $t(`${ns}.table.source_options.plugin`)
    const plugin = source.slice(7)
    return plugin ? `${label}（${plugin}）` : label
  }
  return source
}

async function previewTemplate(row: any) {
  try {
    const result = await TemplateService.preview({
      mode: 'database',
      type: row?.type,
      key: row?.key,
      source: row?.source || 'user'
    })
    const text = JSON.stringify(result?.rendered ?? {}, null, 2)
    await ElMessageBox.alert(
      text || $t(`${ns}.table.preview_empty`),
      $t(`${ns}.table.preview_title`)
    )
  } catch (error: any) {
    ElMessage.error(error?.msg || error?.message || $t(`${ns}.table.preview_failed`))
  }
}

export const useCrudSchema = (): CrudSchema => {
  return {
    crudApi: {
      list: TemplateService.list,
      add: TemplateService.create,
      edit: TemplateService.update as any,
      remove: TemplateService.delete,
      batchRemove: (params: { ids: any[] }) =>
        requestClient.delete('/content/message/template', {
          data: params
        }) as Promise<any>,
      view: TemplateService.get
    },
    rowKey: 'id',
    hasAdd: true,
    hasEdit: true,
    hasView: true,
    hasRemove: true,
    hasBatchRemove: true,
    checkable: true,
    border: 'none' as any,
    stripe: true,
    pagerConfig: { enabled: true, pageSize: 15 },
    permissions: {
      add: 'message:template:create',
      edit: 'message:template:update',
      remove: 'message:template:delete',
      view: 'message:template:read'
    },
    searchForm: {
      enabled: true,
      submitOnChange: true,
      schema: [
        {
          component: 'ApiDict',
          fieldName: 'EQ_type',
          label: $t(`${ns}.form.type`),
          componentProps: {
            code: DictEnum.MSG_TEMPLATE_TYPE,
            clearable: true
          }
        },
        {
          component: 'Input',
          fieldName: 'EQ_key',
          label: $t(`${ns}.form.key`),
          componentProps: { clearable: true }
        },
        {
          component: 'Input',
          fieldName: 'EQ_source',
          label: $t(`${ns}.form.source`),
          componentProps: { clearable: true }
        }
      ]
    },
    columns: () => [
      { type: 'checkbox', width: 60 },
      {
        field: 'type',
        title: $t(`${ns}.form.type`),
        width: 130,
        cellRender: {
          name: 'CellDictTag',
          attrs: { code: DictEnum.MSG_TEMPLATE_TYPE }
        }
      },
      {
        field: 'key',
        title: $t(`${ns}.form.key`),
        minWidth: 160,
        align: 'left'
      },
      {
        field: 'source',
        title: $t(`${ns}.form.source`),
        width: 150,
        align: 'left',
        slots: {
          default: ({ row }: { row: any }) => sourceLabel(row?.source ?? undefined)
        }
      },
      {
        field: 'title',
        title: $t(`${ns}.form.title`),
        minWidth: 150,
        align: 'left'
      },
      {
        field: 'is_modified',
        title: $t(`${ns}.table.columns.is_modified`),
        width: 100,
        slots: {
          default: ({ row }: { row: any }) =>
            row?.is_modified === 1
              ? h('span', { class: 'text-orange-500' }, $t(`${ns}.table.modified`))
              : null
        }
      },
      {
        field: 'enabled',
        title: $t(`${ns}.table.columns.enabled`),
        width: 80,
        cellRender: {
          name: 'CellDictTag',
          attrs: { code: DictEnum.SYS_ENABLED_STATUS }
        }
      },
      {
        field: 'push_rule',
        title: $t(`${ns}.form.push_rule`),
        width: 100,
        cellRender: {
          name: 'CellDictTag',
          attrs: { code: DictEnum.MSG_TEMPLATE_PUSH_RULE }
        }
      },
      {
        field: 'minute',
        title: $t(`${ns}.form.minute`),
        width: 140,
        align: 'right'
      },
      {
        field: 'created_at',
        title: $t(`${ns}.table.columns.created_at`),
        width: 170,
        visible: false,
        formatter: 'formatDateTime'
      },
      {
        field: 'updated_at',
        title: $t(`${ns}.table.columns.updated_at`),
        width: 170,
        formatter: 'formatDateTime'
      }
    ],
    tableActions: [
      {
        key: 'previewTemplate',
        label: $t(`${ns}.table.preview`),
        type: 'primary',
        link: true,
        auth: 'message:template:read',
        ifShow: (_action: any, record: any) => !!record?.key,
        onClick: (_e: any, record: any) => previewTemplate(record)
      },
      {
        key: 'restoreSeed',
        label: $t(`${ns}.table.restore`),
        type: 'warning',
        link: true,
        auth: 'message:template:update',
        ifShow: (_action: any, record: any) =>
          record?.is_modified === 1 && record?.source !== 'user',
        onClick: async (_e: any, record: any) => {
          await TemplateService.restore(record.id)
          window.location.reload()
        }
      }
    ],
    formDialog: {
      enabled: true,
      dialogType: 'drawer',
      title: $t(`${ns}.form.dialog_title`),
      width: 'w-[50%]',
      wrapperClass: 'grid-cols-2',
      commonConfig: { labelWidth: 120, labelAlign: 'right' },
      transformFormValues: (values: any) => {
        if (values?.type === 'sms') return values
        return { ...values, template_id: null }
      },
      schema: [
        {
          fieldName: 'id',
          component: 'Input',
          dependencies: {
            triggerFields: ['id'],
            show: false
          }
        },
        {
          fieldName: 'source',
          label: $t(`${ns}.form.source`),
          component: 'ApiSelect',
          defaultValue: 'user',
          formItemClass: 'col-span-2',
          componentProps: {
            disabled: true,
            labelField: 'label',
            valueField: 'value',
            options: [
              { label: sourceLabel('user'), value: 'user' },
              { label: sourceLabel('system'), value: 'system' }
            ],
            api: async () => {
              const registered = await TemplateService.registered()
              const sources = new Set(['system', 'user'])
              registered.forEach((item) => {
                if (item.source) sources.add(item.source)
              })
              return [...sources].map((source) => ({
                label: sourceLabel(source),
                value: source
              }))
            }
          }
        },
        {
          fieldName: 'key',
          label: $t(`${ns}.form.key`),
          component: 'Input',
          rules: 'required',
          formItemClass: 'col-span-2',
          dependencies: {
            triggerFields: ['source'],
            disabled: (values: any) => !!values?.source && values.source !== 'user'
          }
        },
        {
          fieldName: 'is_modified',
          label: $t(`${ns}.form.is_modified`),
          component: 'Input',
          componentProps: { disabled: true },
          dependencies: {
            triggerFields: ['source'],
            show: (form: any) => !!form?.source && form.source !== 'user'
          }
        },
        {
          fieldName: 'type',
          label: $t(`${ns}.form.type`),
          component: 'ApiDict',
          rules: 'required',
          defaultValue: 'system',
          formItemClass: 'col-span-2',
          componentProps: {
            code: DictEnum.MSG_TEMPLATE_TYPE
          },
          dependencies: {
            triggerFields: ['source'],
            disabled: (values: any) => !!values?.source && values.source !== 'user'
          }
        },
        {
          fieldName: 'template_id',
          label: $t(`${ns}.form.template_id`),
          component: 'Input',
          formItemClass: 'col-span-2',
          dependencies: {
            triggerFields: ['type'],
            show: (values: any) => values.type === 'sms'
          }
        },
        {
          fieldName: 'title',
          label: $t(`${ns}.form.title`),
          component: 'Input',
          formItemClass: 'col-span-2'
        },
        {
          fieldName: 'content_template',
          label: $t(`${ns}.form.content_template`),
          component: 'Editor',
          componentProps: {
            mode: 'simple',
            height: '320px',
            previewable: false,
            toolbarKeys: [
              'undo',
              'redo',
              'bold',
              'italic',
              'bulletedList',
              'numberedList',
              'blockquote',
              'code',
              'link'
            ]
          },
          formItemClass: 'col-span-2',
          dependencies: {
            triggerFields: ['type'],
            show: (values: any) => values.type === 'system' || values.type === 'email'
          }
        },
        {
          fieldName: 'payload_template',
          label: $t(`${ns}.form.payload_template`),
          component: 'Textarea',
          componentProps: {
            rows: 5,
            placeholder: $t(`${ns}.form.payload_template_placeholder`)
          },
          formItemClass: 'col-span-2',
          dependencies: {
            triggerFields: ['type'],
            show: (form: any) => form.type === 'webhook'
          }
        },
        {
          fieldName: 'button_template',
          label: $t(`${ns}.form.button_template`),
          component: 'Textarea',
          componentProps: { rows: 2 },
          formItemClass: 'col-span-2',
          dependencies: {
            triggerFields: ['type'],
            show: (form: any) => form.type === 'system'
          }
        },
        {
          fieldName: 'url',
          label: $t(`${ns}.form.url`),
          component: 'Input',
          formItemClass: 'col-span-2'
        },
        {
          fieldName: 'uni_url',
          label: $t(`${ns}.form.uni_url`),
          component: 'Input',
          formItemClass: 'col-span-2'
        },
        {
          fieldName: 'webhook_url',
          label: $t(`${ns}.form.webhook_url`),
          component: 'Input',
          formItemClass: 'col-span-2',
          dependencies: {
            triggerFields: ['type'],
            show: (values: any) => values.type === 'webhook'
          }
        },
        {
          fieldName: 'enabled',
          label: $t(`${ns}.form.enabled`),
          component: 'ApiDict',
          defaultValue: 1,
          formItemClass: 'col-span-2',
          componentProps: {
            code: DictEnum.SYS_ENABLED_STATUS,
            renderType: 'RadioGroup',
            isBtn: true
          }
        },
        {
          fieldName: 'push_rule',
          label: $t(`${ns}.form.push_rule`),
          component: 'ApiDict',
          defaultValue: 0,
          formItemClass: 'col-span-2',
          componentProps: {
            code: DictEnum.MSG_TEMPLATE_PUSH_RULE
          }
        },
        {
          fieldName: 'minute',
          label: $t(`${ns}.form.minute`),
          component: 'InputNumber',
          formItemClass: 'col-span-2',
          defaultValue: 0,
          dependencies: {
            triggerFields: ['push_rule'],
            show: (form: any) => form.push_rule === 1
          }
        }
      ]
    }
  }
}
