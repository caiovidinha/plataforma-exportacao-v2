import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Logo } from '@/components/Logo'
import { Card, LangSwitch } from '@/components/ui'
import { ApiError, useSession, type Tracking } from '@/lib/api'
import { formatCode } from '@/lib/code'
import { useI18n } from '@/lib/i18n'
import { colors, radius } from '@/lib/theme'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Tela principal (com login): embarques da empresa, com busca por código, número ou produto. */
export default function MyShipments() {
  const { t, lang, relative } = useI18n()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const session = useSession()
  const [items, setItems] = useState<Tracking[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [query, setQuery] = useState('')

  const load = useCallback(
    () =>
      session.authed<Tracking[]>(`/track/mine?lang=${lang}`).then(
        (r) => {
          setItems(r)
          setError(null)
        },
        (e) => {
          if (!(e instanceof ApiError && e.code === 'signed_out')) setError(t('track.error'))
        },
      ),
    [session, lang, t],
  )

  // carrega ao abrir/voltar para a tela e atualiza a cada minuto enquanto estiver aberta
  useFocusEffect(
    useCallback(() => {
      void load()
      const timer = setInterval(() => void load(), 60_000)
      return () => clearInterval(timer)
    }, [load]),
  )

  const filtered = useMemo(() => {
    if (!items) return []
    const q = query.trim()
    if (!q) return items
    const code = formatCode(q)
    const n = norm(q)
    return items.filter((i) => (code && i.code === code) || norm(`${i.code} ${i.number} ${i.product} ${i.destination.name}`).includes(n))
  }, [items, query])

  const open = (i: Tracking) => i.shipmentId && router.push({ pathname: '/shipments/[id]', params: { id: i.shipmentId } })
  const active = items?.filter((i) => i.status === 'IN_PROGRESS').length ?? 0

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.headerTop}>
          <Logo height={30} />
          <View style={styles.headerActions}>
            <LangSwitch dark />
            <Pressable hitSlop={10} onPress={() => void session.logout()} accessibilityLabel={t('mine.logout')} style={styles.logout}>
              <Ionicons name="log-out-outline" size={22} color={colors.white} />
            </Pressable>
          </View>
        </View>
        <View style={styles.companyRow}>
          <Text style={styles.company} numberOfLines={1}>
            {session.user?.company?.legalName}
          </Text>
          {session.demo && (
            <View style={styles.demoPill}>
              <Text style={styles.demoPillText}>{t('mine.demo')}</Text>
            </View>
          )}
        </View>
        <Text style={styles.title}>{t('mine.title')}</Text>
        {items && (
          <Text style={styles.summary}>
            {items.length === 1 ? t('mine.countOne') : t('mine.count', { n: items.length })} · {active} {t('mine.inProgress').toLowerCase()}
          </Text>
        )}
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t('mine.search')} placeholderTextColor="#9aa3ad" autoCorrect={false} autoCapitalize="none" returnKeyType="search" style={styles.searchInput} />
          {!!query && (
            <Pressable hitSlop={10} onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(i) => i.code}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.brand}
            onRefresh={async () => {
              setRefreshing(true)
              await load()
              setRefreshing(false)
            }}
          />
        }
        ListEmptyComponent={
          items === null && !error ? (
            <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.empty}>
              <Ionicons name={error ? 'cloud-offline-outline' : 'boat-outline'} size={34} color={colors.muted} />
              <Text style={styles.emptyText}>{error ?? (query ? t('mine.noResults') : t('mine.empty'))}</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => open(item)} style={({ pressed }) => [pressed && { opacity: 0.7 }]}>
            <Card style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.code}>{item.code}</Text>
                <View style={[styles.badge, item.status === 'COMPLETED' ? styles.badgeDone : item.status !== 'IN_PROGRESS' && styles.badgeWarn]}>
                  <Text style={[styles.badgeText, item.status === 'COMPLETED' && { color: colors.white }]}>{t(`status.${item.status}`)}</Text>
                </View>
              </View>
              <Text style={styles.product} numberOfLines={1}>
                {item.product}
              </Text>
              <View style={styles.routeRow}>
                <Text style={styles.route} numberOfLines={1}>
                  {item.origin.name}
                </Text>
                <Ionicons name="arrow-forward" size={12} color={colors.muted} />
                <Text style={styles.route} numberOfLines={1}>
                  {item.destination.name}
                </Text>
                <Text style={styles.number}>· {item.number}</Text>
              </View>
              <View style={styles.bar}>
                <View style={[styles.fill, { width: `${Math.max(item.progress, 3)}%` }]} />
              </View>
              <View style={styles.row}>
                <Text style={styles.stage} numberOfLines={1}>
                  {item.stageTitle}
                </Text>
                <Text style={styles.when}>{relative(item.updatedAt)}</Text>
              </View>
            </Card>
          </Pressable>
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  header: { backgroundColor: colors.brandDark, paddingHorizontal: 18, paddingBottom: 18, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logout: { padding: 4 },
  companyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20 },
  company: { color: 'rgba(255,255,255,0.65)', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  demoPill: { backgroundColor: colors.lime, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  demoPillText: { color: colors.brandDark, fontSize: 11, fontWeight: '700' },
  title: { color: colors.white, fontSize: 26, fontWeight: '700', marginTop: 2 },
  summary: { color: colors.lime, fontSize: 13, fontWeight: '600', marginTop: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: radius.md, paddingHorizontal: 14, marginTop: 16 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.ink },
  empty: { alignItems: 'center', marginTop: 48, paddingHorizontal: 24 },
  emptyText: { textAlign: 'center', color: colors.muted, marginTop: 10, fontSize: 15, lineHeight: 21 },
  card: { marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  code: { fontSize: 14, fontWeight: '800', color: colors.brand, letterSpacing: 1 },
  badge: { backgroundColor: colors.limeSoft, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  badgeDone: { backgroundColor: colors.brand },
  badgeWarn: { backgroundColor: '#fbe7c6' },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.brandDark },
  product: { fontSize: 16, fontWeight: '700', color: colors.ink, marginTop: 8 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  route: { fontSize: 13, color: colors.ink2, flexShrink: 1 },
  number: { fontSize: 12, color: colors.muted },
  bar: { height: 5, backgroundColor: colors.line, borderRadius: 3, marginTop: 12, marginBottom: 10, overflow: 'hidden' },
  fill: { height: 5, backgroundColor: colors.brand, borderRadius: 3 },
  stage: { fontSize: 13, color: colors.ink2, fontWeight: '600', flex: 1 },
  when: { fontSize: 12, color: colors.muted },
})
