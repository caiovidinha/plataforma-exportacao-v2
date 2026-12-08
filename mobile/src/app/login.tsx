import { useState } from 'react'
import { Ionicons } from '@expo/vector-icons'
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Logo } from '@/components/Logo'
import { Button, LangSwitch } from '@/components/ui'
import { ApiError, useSession } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { colors, radius } from '@/lib/theme'

/** Entrada do app (login obrigatório): mesma conta de exportador/importador da plataforma. */
export default function Login() {
  const { t } = useI18n()
  const insets = useSafeAreaInsets()
  const session = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    if (!email || !password) return
    setLoading(true)
    setError(null)
    try {
      await session.login(email, password) // ao entrar, o layout troca para "Meus embarques"
    } catch (e) {
      if (!(e instanceof ApiError)) setError(t('login.network'))
      else if (e.code === 'company_required') setError(t('login.noCompany'))
      else if (e.status === 423) setError(t('login.locked'))
      else setError(t('login.error'))
      setLoading(false)
    }
  }

  return (
    <View style={styles.bg}>
      <Image source={require('../../assets/brand/login-bg.jpg')} resizeMode="cover" style={styles.fill} />
      <View style={[styles.fill, styles.shade]} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
          <View style={styles.top}>
            <Logo height={38} />
            <LangSwitch dark />
          </View>

          <View style={styles.hero}>
            <Text style={styles.title}>{t('login.title')}</Text>
            <Text style={styles.subtitle}>{t('login.subtitle')}</Text>
          </View>

          <View>
            <View style={styles.card}>
              <Text style={styles.label}>{t('login.email')}</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="username"
                returnKeyType="next"
                style={styles.input}
              />
              <Text style={[styles.label, { marginTop: 14 }]}>{t('login.password')}</Text>
              <TextInput value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} style={styles.input} />
              {error && <Text style={styles.error}>{error}</Text>}
              <Button title={t('login.submit')} onPress={submit} loading={loading} disabled={!email || !password} style={{ marginTop: 18 }} />
              <Text style={styles.help}>{t('login.help')}</Text>
            </View>

            {/* demonstração: exportadora de exemplo, sem conta e sem servidor */}
            <Pressable accessibilityRole="button" onPress={session.enterDemo} style={({ pressed }) => [styles.demo, pressed && { opacity: 0.7 }]}>
              <Ionicons name="play-circle-outline" size={22} color={colors.lime} />
              <View style={{ flex: 1 }}>
                <Text style={styles.demoTitle}>{t('login.demo')}</Text>
                <Text style={styles.demoHint}>{t('login.demoHint')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.7)" />
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: colors.brandDeep },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  shade: { backgroundColor: 'rgba(6, 25, 15, 0.55)' },
  wrap: { flexGrow: 1, paddingHorizontal: 22, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { marginTop: 48, marginBottom: 28 },
  title: { color: colors.white, fontSize: 30, fontWeight: '700', lineHeight: 36 },
  subtitle: { color: 'rgba(255,255,255,0.82)', fontSize: 15, lineHeight: 22, marginTop: 10 },
  card: { backgroundColor: colors.white, borderRadius: radius.xl, padding: 20 },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink2, marginBottom: 6 },
  input: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16, color: colors.ink },
  error: { color: colors.danger, marginTop: 12, fontSize: 14 },
  help: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 14 },
  demo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingHorizontal: 16, paddingVertical: 13, borderRadius: radius.xl, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.08)' },
  demoTitle: { color: colors.white, fontSize: 15, fontWeight: '700' },
  demoHint: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
})
