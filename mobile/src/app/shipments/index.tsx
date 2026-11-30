import { Ionicons } from '@expo/vector-icons'
import { Redirect, Stack, useRouter } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Card } from '@/components/ui'
import { ApiError, useSession, type Tracking } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { colors } from '@/lib/theme'

/** Embarques da empresa (exportador ou importador) — precisa de login. */
export default function MyShipments() {
  const { t, lang, relative } = useI18n()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const session = useSession()
  const [items, setItems] = useState<Tracking[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(
    () =>
      session.authed<Tracking[]>(`/track/mine?lang=${lang}`).then(
        (r) => {
          setItems(r)
          setError(null)
        },
        (e) => setError(e instanceof ApiError && e.code === 'company_required' ? t('login.noCompany') : t('track.error')),
      ),
    [session, lang, t],
  )

  useEffect(() => {
    if (session.signedIn) void load()
  }, [session.signedIn, load])

  if (session.ready && !session.signedIn) return <Redirect href="/login" />

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              hitSlop={10}
              onPress={async () => {
                await session.logout()
                router.replace('/')
              }}
            >
              <Text style={styles.logout}>{t('mine.logout')}</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={items ?? []}
        keyExtractor={(i) => i.code}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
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
        ListHeaderComponent={
          session.user ? (
            <Text style={styles.company}>
              {session.user.company?.legalName ?? session.user.fullName}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={items === null && !error ? <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} /> : <Text style={styles.empty}>{error ?? t('mine.empty')}</Text>}
        renderItem={({ item }) => (
          <Pressable onPress={() => item.shipmentId && router.push({ pathname: '/shipments/[id]', params: { id: item.shipmentId } })} style={({ pressed }) => [pressed && { opacity: 0.7 }]}>
            <Card style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.code}>{item.code}</Text>
                <Text style={[styles.status, item.status === 'COMPLETED' && { color: colors.brand }]}>{t(`status.${item.status}`)}</Text>
              </View>
              <Text style={styles.product} numberOfLines={1}>
                {item.product}
              </Text>
              <Text style={styles.route}>
                {item.origin.name} → {item.destination.name} · {item.number}
              </Text>
              <View style={styles.bar}>
                <View style={[styles.fill, { width: `${Math.max(item.progress, 3)}%` }]} />
              </View>
              <View style={styles.row}>
                <Text style={styles.stage}>
                  <Ionicons name="flag-outline" size={12} color={colors.muted} /> {item.stageTitle}
                </Text>
                <Text style={styles.when}>{relative(item.updatedAt)}</Text>
              </View>
            </Card>
          </Pressable>
        )}
      />
    </>
  )
}

const styles = StyleSheet.create({
  logout: { color: colors.lime, fontWeight: '700', fontSize: 14 },
  company: { fontSize: 13, color: colors.muted, marginBottom: 12, fontWeight: '600' },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40, fontSize: 15, lineHeight: 21, paddingHorizontal: 20 },
  card: { marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 14, fontWeight: '800', color: colors.brand, letterSpacing: 1 },
  status: { fontSize: 12, fontWeight: '700', color: colors.amber },
  product: { fontSize: 16, fontWeight: '700', color: colors.ink, marginTop: 8 },
  route: { fontSize: 13, color: colors.muted, marginTop: 3 },
  bar: { height: 5, backgroundColor: colors.line, borderRadius: 3, marginTop: 12, marginBottom: 10, overflow: 'hidden' },
  fill: { height: 5, backgroundColor: colors.brand, borderRadius: 3 },
  stage: { fontSize: 13, color: colors.ink2, fontWeight: '600', flex: 1 },
  when: { fontSize: 12, color: colors.muted },
})
