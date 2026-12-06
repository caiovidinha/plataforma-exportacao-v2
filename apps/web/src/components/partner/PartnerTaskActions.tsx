'use client'
import { AlertTriangle, Check, X } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import type { ShipmentTaskDto } from '@amazon-trade/shared'
import { Field, Input, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/overlay'
import { Button } from '@/components/ui/primitives'
import { api } from '@/lib/api'
import { useT } from '@/lib/i18n'
import { useSend } from '@/lib/query'

const INVALIDATE = ['/partner-portal']

/** Ações do parceiro numa tarefa: aceitar, concluir (com referência/observação), recusar e relatar problema. */
export function PartnerTaskActions({ shipmentId, task, compact }: { shipmentId: string; task: ShipmentTaskDto; compact?: boolean }) {
  const t = useT()
  const [dialog, setDialog] = useState<null | 'DONE' | 'REJECT' | 'ISSUE'>(null)
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const close = () => {
    setDialog(null)
    setReference('')
    setNote('')
  }
  const act = useSend(
    (v: { action: 'ACCEPT' | 'REJECT' | 'UPDATE_STATUS'; taskStatus?: 'DONE' }) =>
      api(`/partner-portal/shipments/${shipmentId}/actions`, { method: 'POST', body: { ...v, taskKey: task.key, reference: reference || undefined, note: note || undefined } }),
    { invalidate: INVALIDATE, onSuccess: () => { toast.success(t('portal.sent')); close() } },
  )
  const issue = useSend(() => api(`/partner-portal/shipments/${shipmentId}/issue`, { method: 'POST', body: { taskKey: task.key, message: note } }), {
    invalidate: INVALIDATE,
    onSuccess: () => { toast.success(t('pp.issue.sent')); close() },
  })
  if (task.status === 'DONE' || task.status === 'SKIPPED') return null
  const accepted = task.status === 'IN_PROGRESS' && !!task.note

  return (
    <>
      <div className="flex flex-wrap gap-1.5" data-demo-task-actions={task.key}>
        {!accepted && task.status !== 'BLOCKED' && (
          <Button size="sm" variant="secondary" loading={act.isPending && !dialog} onClick={() => act.mutate({ action: 'ACCEPT' })}>{t('portal.accept')}</Button>
        )}
        <Button size="sm" onClick={() => setDialog('DONE')}><Check className="h-3.5 w-3.5" /> {t('portal.markDone')}</Button>
        {!compact && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setDialog('ISSUE')}><AlertTriangle className="h-3.5 w-3.5" /> {t('pp.issue')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setDialog('REJECT')}><X className="h-3.5 w-3.5" /> {t('portal.reject')}</Button>
          </>
        )}
      </div>
      <Modal
        open={!!dialog}
        onClose={close}
        size="sm"
        title={dialog === 'DONE' ? t('pp.done.title') : dialog === 'REJECT' ? t('pp.reject.title') : t('pp.issue.title')}
        footer={
          <>
            <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
            {dialog === 'ISSUE' ? (
              <Button variant="danger" loading={issue.isPending} disabled={note.trim().length < 5} onClick={() => issue.mutate()}>{t('pp.issue.submit')}</Button>
            ) : (
              <Button
                variant={dialog === 'REJECT' ? 'danger' : 'primary'}
                loading={act.isPending}
                disabled={dialog === 'REJECT' && note.trim().length < 5}
                onClick={() => act.mutate(dialog === 'DONE' ? { action: 'UPDATE_STATUS', taskStatus: 'DONE' } : { action: 'REJECT' })}
              >
                {t('common.confirm')}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-3">
          {dialog === 'DONE' && (
            <Field label={t('portal.reference')} help={t('portal.referenceHint')}><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
          )}
          <Field label={dialog === 'DONE' ? t('portal.note') : t('pp.reason')}>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={dialog === 'ISSUE' ? t('pp.issue.placeholder') : undefined} />
          </Field>
        </div>
      </Modal>
    </>
  )
}
