import { Ionicons } from '@expo/vector-icons'
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TrackingView } from '@/components/TrackingView'
import { Button } from '@/components/ui'
import { ApiError, trackByCode, type Tracking } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { listSaved, saveShipment } from '@/lib/storage'
import { colors } from '@/lib/theme'

/** Rastreio público por código: etapas, navio e histórico (sem valores, empresas nem documentos). */
export default function TrackByCode() {
  const { code } = useLocalSearchParams<{ code: string }>()
  const { t, lang } = useI18n()
  const insets = useSafeAreaInsets()
  const [data, setData] = useState<Tracking | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [saved, setSaved] = useState(false)

  const load = useCallback(
    () =>
      trackByCode(code, lang).then(
        async (r) => {
          setData(r)
          setError(null)
          // embarques já salvos ficam com a etapa atualizada na tela inicial
          if ((await listSaved()).some((s) => s.code === r.code)) {
            await saveShipment({ code: r.code, number: r.number, product: r.product, stageTitle: r.stageTitle, status: r.status })
            setSaved(true)
          }
        },
        (e) => setError(e instanceof ApiError && e.status === 404 ? t('track.notFound') : t('track.error')),
      ),
    [code, lang, t],
  )

  useEffect(() => {
    void load()
  }, [load])

  // atualiza sozinho a cada minuto enquanto a tela estiver aberta
  useFocusEffect(
    useCallback(() => {
      const id = setInterval(() => void load(), 60_000)
      return () => clearInterval(id)
    }, [load]),
  )

  const onRefresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  const save = async () => {
    if (!data) return
    await saveShipment({ code: data.code, number: data.number, product: data.product, stageTitle: data.stageTitle, status: data.status })
    setSaved(true)
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: code,
          headerRight: () =>
            data ? (
              <Pressable onPress={save} hitSlop={10} style={styles.saveBtn} accessibilityLabel={saved ? t('track.saved') : t('track.save')}>
                <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={colors.lime} />
                <Text style={styles.saveText}>{saved ? t('track.saved') : t('track.save')}</Text>
              </Pressable>
            ) : null,
        }}
      />
      <ScrollView contentContainerStyle={[styles.wrap, { paddingBottom: insets.bottom + 32 }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}>
        {data ? (
          <TrackingView data={data} />
        ) : error ? (
          <View style={styles.center}>
            <Ionicons name="search-outline" size={36} color={colors.muted} />
            <Text style={styles.error}>{error}</Text>
            <Button title={t('common.retry')} variant="secondary" onPress={onRefresh} style={{ marginTop: 16, alignSelf: 'stretch' }} />
          </View>
        ) : (
          <ActivityIndicator color={colors.brand} style={{ marginTop: 60 }} />
        )}
      </ScrollView>
    </>
  )
}

const styles = StyleSheet.create({
  wrap: { padding: 16 },
  center: { alignItems: 'center', marginTop: 60, paddingHorizontal: 20 },
  error: { textAlign: 'center', color: colors.ink2, fontSize: 15, marginTop: 12, lineHeight: 21 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  saveText: { color: colors.lime, fontWeight: '700', fontSize: 14 },
})
