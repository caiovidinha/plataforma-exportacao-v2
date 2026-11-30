import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Tracking } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { colors, radius } from '@/lib/theme'
import { Card, SectionTitle, StatusPill } from './ui'

const STAGE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  NEGOCIO: 'document-text-outline',
  MERCADORIA_PRONTA: 'cube-outline',
  MERCADORIA_PORTO: 'business-outline',
  MERCADORIA_LIBERADA: 'boat-outline',
  PAGAMENTO: 'cash-outline',
  NAO_PAGAMENTO: 'alert-circle-outline',
  MERCADORIA_RECUSADA: 'alert-circle-outline',
}
const EVENT_ICON: Record<Tracking['events'][number]['kind'], keyof typeof Ionicons.glyphMap> = {
  stage: 'flag-outline',
  task: 'checkmark-circle-outline',
  tracking: 'boat-outline',
  document: 'document-attach-outline',
  shipment: 'cube-outline',
}

const kg = (n: number, locale: string) => (n >= 1000 ? `${(n / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} t` : `${n.toLocaleString(locale)} kg`)

/** Cabeçalho, navio, etapas (com tarefas), documentos e histórico de um embarque. */
export function TrackingView({ data, actions, onOpenDocument, openingDoc }: { data: Tracking; actions?: React.ReactNode; onOpenDocument?: (id: string) => void; openingDoc?: string | null }) {
  const { t, date, relative, lang } = useI18n()
  const locale = lang === 'pt' ? 'pt-BR' : lang === 'es' ? 'es-ES' : 'en-US'
  const [open, setOpen] = useState<string | null>(data.stages.find((s) => s.state === 'current')?.stage ?? null)
  const done = data.status === 'COMPLETED'
  const v = data.vessel
  const hasVessel = !!(v.name || v.status)

  return (
    <View>
      {/* ------------------------------------------------ cabeçalho */}
      <View style={s.hero}>
        <View style={s.heroTop}>
          <Text style={s.code}>{data.code}</Text>
          <StatusPill label={t(`status.${data.status}`)} tone={done ? 'lime' : data.status === 'IN_PROGRESS' ? 'lime' : 'amber'} />
        </View>
        <Text style={s.product}>{data.product}</Text>
        <Text style={s.meta}>
          {data.number} · {kg(data.quantityKg, locale)} · {data.incoterm}
        </Text>
        <View style={s.route}>
          <View style={{ flex: 1 }}>
            <Text style={s.port}>{data.origin.name}</Text>
            <Text style={s.country}>{data.origin.country}</Text>
          </View>
          <View style={s.routeLine}>
            <View style={s.dash} />
            <Ionicons name="boat" size={18} color={colors.lime} />
            <View style={s.dash} />
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={s.port}>{data.destination.name}</Text>
            <Text style={s.country}>{data.destination.country}</Text>
          </View>
        </View>
        <View style={s.progressRow}>
          <Text style={s.stageNow}>{data.stageTitle}</Text>
          <Text style={s.progressText}>{t('track.progress', { n: data.progress })}</Text>
        </View>
        <View style={s.bar}>
          <View style={[s.barFill, { width: `${Math.max(data.progress, 3)}%` }]} />
        </View>
        <Text style={s.updated}>{t('track.updated', { when: relative(data.updatedAt) })}</Text>
        {actions}
      </View>

      {(data.exporter || data.importer) && (
        <Card style={{ marginTop: 14 }}>
          <Text style={s.label}>{t('track.parties')}</Text>
          <Text style={s.value}>
            {data.exporter} → {data.importer}
          </Text>
        </Card>
      )}

      {/* ------------------------------------------------ navio */}
      <SectionTitle>{t('track.vessel')}</SectionTitle>
      <Card>
        {hasVessel ? (
          <>
            <View style={s.vesselHead}>
              <View style={s.vesselIcon}>
                <Ionicons name="boat-outline" size={22} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.vesselName}>{[v.name, v.voyage].filter(Boolean).join(' · ') || '—'}</Text>
                {!!v.statusLabel && <Text style={s.vesselStatus}>{v.statusLabel}</Text>}
              </View>
            </View>
            <View style={s.grid}>
              <Info label={t('track.etd')} value={date(v.etd)} />
              <Info label={t('track.eta')} value={date(v.eta)} />
              {!!v.containers?.length && <Info label={t('track.container')} value={v.containers.join(', ')} />}
              {!!v.bl && <Info label={t('track.bl')} value={v.bl} />}
            </View>
          </>
        ) : (
          <Text style={s.muted}>{t('track.vesselEmpty')}</Text>
        )}
      </Card>

      {/* ------------------------------------------------ etapas */}
      <SectionTitle>{t('track.stages')}</SectionTitle>
      <Card style={{ paddingVertical: 6 }}>
        {data.stages.map((st, i) => {
          const last = i === data.stages.length - 1
          const expanded = open === st.stage
          const doneTasks = st.tasks.filter((x) => x.done).length
          return (
            <View key={st.stage} style={s.stageRow}>
              <View style={s.rail}>
                <View style={[s.dot, st.state === 'done' && s.dotDone, st.state === 'current' && s.dotCurrent]}>
                  {st.state === 'done' ? <Ionicons name="checkmark" size={14} color={colors.white} /> : <Ionicons name={STAGE_ICON[st.stage] ?? 'ellipse-outline'} size={14} color={st.state === 'current' ? colors.brand : colors.muted} />}
                </View>
                {!last && <View style={[s.railLine, st.state === 'done' && { backgroundColor: colors.brand }]} />}
              </View>
              <Pressable style={s.stageBody} onPress={() => setOpen(expanded ? null : st.stage)}>
                <View style={s.stageHead}>
                  <Text style={[s.stageTitle, st.state === 'upcoming' && { color: colors.muted }]}>{st.title}</Text>
                  <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
                </View>
                <Text style={s.stageMeta}>
                  {t(`state.${st.state}`)}
                  {st.state === 'done' && st.completedAt ? ` · ${date(st.completedAt)}` : st.state === 'current' && st.enteredAt ? ` · ${date(st.enteredAt)}` : ''}
                  {st.tasks.length ? ` · ${t('track.tasks', { done: doneTasks, total: st.tasks.length })}` : ''}
                </Text>
                {expanded && (
                  <View style={s.tasks}>
                    <Text style={s.stageDesc}>{st.description}</Text>
                    {st.tasks.map((task) => (
                      <View key={task.key} style={s.task}>
                        <Ionicons name={task.done ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={task.done ? colors.brand : colors.line} />
                        <Text style={[s.taskText, !task.done && { color: colors.muted }]}>{task.title}</Text>
                        {task.done && task.completedAt && <Text style={s.taskDate}>{date(task.completedAt)}</Text>}
                      </View>
                    ))}
                  </View>
                )}
              </Pressable>
            </View>
          )
        })}
      </Card>

      {/* ------------------------------------------------ documentos (só com login) */}
      {data.documents && (
        <>
          <SectionTitle>{t('track.documents')}</SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            {data.documents.length === 0 ? (
              <Text style={[s.muted, { paddingVertical: 12 }]}>{t('track.documentsEmpty')}</Text>
            ) : (
              data.documents.map((d, i) => (
                <Pressable key={d.id} onPress={() => onOpenDocument?.(d.id)} style={({ pressed }) => [s.doc, i > 0 && s.docBorder, pressed && { opacity: 0.6 }]}>
                  <View style={s.docIcon}>
                    <Ionicons name="document-text-outline" size={18} color={colors.brand} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.docTitle}>{d.label}</Text>
                    <Text style={s.docMeta}>{date(d.createdAt)}</Text>
                  </View>
                  <Ionicons name={openingDoc === d.id ? 'hourglass-outline' : 'open-outline'} size={18} color={colors.muted} />
                </Pressable>
              ))
            )}
          </Card>
        </>
      )}

      {/* ------------------------------------------------ histórico */}
      <SectionTitle>{t('track.history')}</SectionTitle>
      <Card>
        {data.events.map((e, i) => (
          <View key={e.id} style={[s.event, i > 0 && { marginTop: 14 }]}>
            <Ionicons name={EVENT_ICON[e.kind]} size={18} color={i === 0 ? colors.brand : colors.muted} />
            <View style={{ flex: 1 }}>
              <Text style={[s.eventTitle, i === 0 && { fontWeight: '700' }]}>{e.title}</Text>
              <Text style={s.eventDate}>{date(e.at, true)}</Text>
            </View>
          </View>
        ))}
      </Card>
    </View>
  )
}

const Info = ({ label, value }: { label: string; value: string }) => (
  <View style={s.info}>
    <Text style={s.label}>{label}</Text>
    <Text style={s.value}>{value}</Text>
  </View>
)

const s = StyleSheet.create({
  hero: { backgroundColor: colors.brandDark, borderRadius: radius.xl, padding: 20 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  code: { color: colors.lime, fontSize: 15, fontWeight: '800', letterSpacing: 1.5, fontFamily: 'monospace' },
  product: { color: colors.white, fontSize: 20, fontWeight: '700', marginTop: 12 },
  meta: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 4 },
  route: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  routeLine: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  dash: { width: 22, height: 1.5, backgroundColor: 'rgba(255,255,255,0.3)' },
  port: { color: colors.white, fontSize: 16, fontWeight: '700' },
  country: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 2 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 20 },
  stageNow: { color: colors.white, fontSize: 14, fontWeight: '700', flex: 1, marginRight: 8 },
  progressText: { color: colors.lime, fontSize: 13, fontWeight: '700' },
  bar: { height: 6, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 3, marginTop: 8, overflow: 'hidden' },
  barFill: { height: 6, backgroundColor: colors.lime, borderRadius: 3 },
  updated: { color: 'rgba(255,255,255,0.5)', fontSize: 11, marginTop: 10 },
  label: { fontSize: 11, fontWeight: '600', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  value: { fontSize: 14, color: colors.ink, marginTop: 3, fontWeight: '500' },
  muted: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  vesselHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vesselIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  vesselName: { fontSize: 16, fontWeight: '700', color: colors.ink },
  vesselStatus: { fontSize: 13, color: colors.brand, marginTop: 2, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 14, rowGap: 12 },
  info: { width: '50%' },
  stageRow: { flexDirection: 'row' },
  rail: { width: 34, alignItems: 'center' },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  dotDone: { backgroundColor: colors.brand, borderColor: colors.brand },
  dotCurrent: { borderColor: colors.brand, borderWidth: 2.5, backgroundColor: colors.limeSoft },
  railLine: { flex: 1, width: 2, backgroundColor: colors.line, marginTop: 2 },
  stageBody: { flex: 1, paddingVertical: 12, paddingLeft: 8 },
  stageHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stageTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  stageMeta: { fontSize: 12, color: colors.muted, marginTop: 3 },
  stageDesc: { fontSize: 13, color: colors.ink2, lineHeight: 19, marginBottom: 8 },
  tasks: { marginTop: 10, backgroundColor: colors.bg, borderRadius: radius.md, padding: 12 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  taskText: { flex: 1, fontSize: 13, color: colors.ink },
  taskDate: { fontSize: 11, color: colors.muted },
  doc: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  docBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  docIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  docTitle: { fontSize: 14, fontWeight: '600', color: colors.ink },
  docMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  event: { flexDirection: 'row', gap: 10 },
  eventTitle: { fontSize: 14, color: colors.ink, lineHeight: 19 },
  eventDate: { fontSize: 12, color: colors.muted, marginTop: 2 },
})
