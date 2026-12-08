'use client'
import { Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import type { PartnerUserDto } from '@amazon-trade/shared'
import { Field, Input } from '@/components/ui/form'
import { ConfirmDialog, Modal } from '@/components/ui/overlay'
import { Badge, Button } from '@/components/ui/primitives'
import { api } from '@/lib/api'
import { fmtRelative } from '@/lib/format'
import { useIntlLocale, useT } from '@/lib/i18n'
import { useGet, useSend } from '@/lib/query'

/** Acessos ao portal do parceiro (usuários com login vinculados a este parceiro). */
export function PartnerUsers({ partnerId, partnerName }: { partnerId: string; partnerName: string }) {
  const t = useT()
  const locale = useIntlLocale()
  const path = `/admin/partners/${partnerId}/users`
  const { data } = useGet<PartnerUserDto[]>(path)
  const [open, setOpen] = useState(false)
  const [removing, setRemoving] = useState<PartnerUserDto | null>(null)
  const [form, setForm] = useState({ fullName: '', email: '' })
  const invite = useSend(() => api<PartnerUserDto & { emailSent: boolean }>(path, { method: 'POST', body: form }), {
    invalidate: [path],
    onSuccess: (r) => {
      toast.success(r.emailSent ? t('admin.partnerUsers.invited') : t('admin.partnerUsers.invitedNoEmail'))
      setOpen(false)
      setForm({ fullName: '', email: '' })
    },
  })
  const remove = useSend((id: string) => api(`${path}/${id}`, { method: 'DELETE' }), { invalidate: [path], onSuccess: () => setRemoving(null) })
  const users = (data ?? []).filter((u) => !u.disabled)

  return (
    <div className="mt-3 rounded-lg border border-ink-100 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{t('admin.partnerUsers.title')} <span className="font-normal normal-case text-ink-400">· {t('admin.partnerUsers.hint')}</span></p>
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><UserPlus className="h-3.5 w-3.5" /> {t('admin.partnerUsers.invite')}</Button>
      </div>
      {users.length ? (
        <ul className="mt-1 divide-y divide-ink-100">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <div className="min-w-[10rem] flex-1">
                <p className="truncate font-medium text-ink-900">{u.fullName}</p>
                <p className="truncate text-xs text-ink-500">{u.email}</p>
              </div>
              {u.lastLoginAt ? <span className="text-xs text-ink-500">{t('admin.partnerUsers.lastLogin', { when: fmtRelative(u.lastLoginAt, locale) })}</span> : <Badge tone="amber">{t('admin.partnerUsers.pending')}</Badge>}
              <button className="rounded p-1.5 text-red-500 hover:bg-red-50" aria-label={t('common.remove')} onClick={() => setRemoving(u)}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-ink-500">{t('admin.partnerUsers.none')}</p>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title={t('admin.partnerUsers.inviteTitle', { partner: partnerName })}
        description={t('admin.partnerUsers.inviteHint')}
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button loading={invite.isPending} disabled={form.fullName.trim().length < 2 || !form.email.includes('@')} onClick={() => invite.mutate()}>{t('admin.partnerUsers.send')}</Button></>}
      >
        <div className="space-y-3">
          <Field label={t('team.name')}><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label={t('auth.email')}><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        </div>
      </Modal>
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
        title={t('admin.partnerUsers.removeTitle')}
        description={removing ? t('admin.partnerUsers.removeText', { name: removing.fullName }) : ''}
        loading={remove.isPending}
        danger
      />
    </div>
  )
}
