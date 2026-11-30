import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Platform, RefreshControl, ScrollView, Text } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TrackingView } from '@/components/TrackingView'
import { useSession, type Tracking } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { colors } from '@/lib/theme'

/** Embarque da empresa: mesma visão do rastreio + exportador/importador e documentos. */
export default function ShipmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t, lang } = useI18n()
  const insets = useSafeAreaInsets()
  const session = useSession()
  const [data, setData] = useState<Tracking | null>(null)
  const [error, setError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [opening, setOpening] = useState<string | null>(null)

  const load = useCallback(
    () =>
      session.authed<Tracking>(`/track/shipments/${id}?lang=${lang}`).then(
        (r) => {
          setData(r)
          setError(false)
        },
        () => setError(true),
      ),
    [session, id, lang],
  )

  useEffect(() => {
    void load()
  }, [load])
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(() => void load(), 60_000)
      return () => clearInterval(timer)
    }, [load]),
  )

  /** O app pede um link assinado de 5 minutos e abre o PDF no navegador do aparelho. */
  const openDocument = async (docId: string) => {
    setOpening(docId)
    try {
      const { url } = await session.authed<{ url: string }>(`/track/shipments/${id}/documents/${docId}/link`, { method: 'POST', body: '{}' })
      if (Platform.OS === 'web') {
        // web é só para desenvolvimento: se o navegador bloquear a nova aba, abre na mesma
        if (!globalThis.open?.(url, '_blank')) globalThis.location?.assign(url)
      }
      else await WebBrowser.openBrowserAsync(url)
    } catch {
      Alert.alert(t('track.error'))
    } finally {
      setOpening(null)
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: data?.code ?? '' }} />
      <ScrollView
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
      >
        {data ? (
          <TrackingView data={data} onOpenDocument={openDocument} openingDoc={opening} />
        ) : error ? (
          <Text style={{ textAlign: 'center', marginTop: 60, color: colors.muted }}>{t('track.error')}</Text>
        ) : (
          <ActivityIndicator color={colors.brand} style={{ marginTop: 60 }} />
        )}
      </ScrollView>
    </>
  )
}
