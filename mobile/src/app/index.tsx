import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Card, LangSwitch, SectionTitle } from '@/components/ui'
import { useSession } from '@/lib/api'
import { formatCode } from '@/lib/code'
import { useI18n } from '@/lib/i18n'
import { listSaved, removeSaved, type SavedShipment } from '@/lib/storage'
import { colors, radius } from '@/lib/theme'

export default function Home() {
  const { t } = useI18n()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const session = useSession()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<SavedShipment[]>([])

  useFocusEffect(
    useCallback(() => {
      void listSaved().then(setSaved)
    }, []),
  )

  const submit = () => {
    const c = formatCode(code)
    if (!c) return setError(t('track.invalid'))
    setError(null)
    router.push({ pathname: '/track/[code]', params: { code: c } })
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.hero, { paddingTop: insets.top + 18 }]}>
          <View style={styles.top}>
            <View style={styles.brandRow}>
              <View style={styles.logo}>
                <Ionicons name="leaf" size={16} color={colors.brandDark} />
              </View>
              <Text style={styles.brand}>AMAZON TRADE</Text>
            </View>
            <LangSwitch dark />
          </View>
          <Text style={styles.title}>{t('home.title')}</Text>
          <Text style={styles.subtitle}>{t('home.subtitle')}</Text>
          <View style={styles.inputRow}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              value={code}
              onChangeText={(v) => {
                setCode(v)
                setError(null)
              }}
              placeholder={t('home.placeholder')}
              placeholderTextColor="#9aa3ad"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={submit}
              style={styles.input}
              accessibilityLabel={t('home.placeholder')}
            />
          </View>
          {error && <Text style={styles.error}>{error}</Text>}
          <Button title={t('home.track')} onPress={submit} style={styles.trackBtn} textStyle={{ color: colors.brandDark }} />
          <Text style={styles.where}>{t('home.where')}</Text>
        </View>

        <View style={styles.body}>
          <SectionTitle>{t('home.saved')}</SectionTitle>
          {saved.length === 0 ? (
            <Text style={styles.muted}>{t('home.savedEmpty')}</Text>
          ) : (
            saved.map((s) => (
              <Pressable key={s.code} onPress={() => router.push({ pathname: '/track/[code]', params: { code: s.code } })} style={({ pressed }) => [pressed && { opacity: 0.7 }]}>
                <Card style={styles.savedCard}>
                  <View style={styles.savedIcon}>
                    <Ionicons name={s.status === 'COMPLETED' ? 'checkmark-done' : 'boat-outline'} size={20} color={colors.brand} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.savedCode}>{s.code}</Text>
                    <Text style={styles.savedProduct} numberOfLines={1}>
                      {s.product}
                    </Text>
                    <Text style={styles.savedStage}>{s.stageTitle}</Text>
                  </View>
                  <Pressable
                    hitSlop={10}
                    accessibilityLabel={t('common.remove')}
                    onPress={async () => {
                      await removeSaved(s.code)
                      setSaved(await listSaved())
                    }}
                  >
                    <Ionicons name="close" size={18} color={colors.muted} />
                  </Pressable>
                </Card>
              </Pressable>
            ))
          )}

          <SectionTitle>{t('home.account')}</SectionTitle>
          <Card>
            {session.signedIn ? (
              <>
                <Text style={styles.accountName}>{session.user?.fullName}</Text>
                <Text style={styles.muted}>{session.user?.company?.legalName}</Text>
                <Button title={t('home.myShipments')} onPress={() => router.push('/shipments')} style={{ marginTop: 14 }} />
              </>
            ) : (
              <>
                <Text style={styles.muted}>{t('home.accountText')}</Text>
                <Button title={t('home.login')} variant="secondary" onPress={() => router.push('/login')} style={{ marginTop: 14 }} />
              </>
            )}
          </Card>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.brandDark, paddingHorizontal: 20, paddingBottom: 26, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  brand: { color: colors.white, fontWeight: '800', letterSpacing: 1.5, fontSize: 13 },
  title: { color: colors.white, fontSize: 28, fontWeight: '700', marginTop: 28, lineHeight: 34 },
  subtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 15, marginTop: 8, lineHeight: 21 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: radius.md, paddingHorizontal: 14, marginTop: 22 },
  input: { flex: 1, paddingVertical: 14, fontSize: 17, fontWeight: '700', letterSpacing: 1.5, color: colors.ink },
  error: { color: '#ffb4a8', marginTop: 8, fontSize: 13 },
  trackBtn: { marginTop: 12, backgroundColor: colors.lime },
  where: { color: 'rgba(255,255,255,0.55)', fontSize: 12, marginTop: 12, textAlign: 'center' },
  body: { paddingHorizontal: 20 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  savedCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  savedIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  savedCode: { fontSize: 14, fontWeight: '800', color: colors.brand, letterSpacing: 1 },
  savedProduct: { fontSize: 14, color: colors.ink, marginTop: 2 },
  savedStage: { fontSize: 12, color: colors.muted, marginTop: 2 },
  accountName: { fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: 2 },
})
