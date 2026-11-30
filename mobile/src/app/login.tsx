import { useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Button } from '@/components/ui'
import { ApiError, useSession } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { colors, radius } from '@/lib/theme'

export default function Login() {
  const { t } = useI18n()
  const router = useRouter()
  const session = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setLoading(true)
    setError(null)
    try {
      await session.login(email, password)
      router.replace('/shipments')
    } catch (e) {
      setError(e instanceof ApiError && e.status === 423 ? t('login.locked') : t('login.error'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
        <Text style={styles.subtitle}>{t('login.subtitle')}</Text>
        <View style={styles.field}>
          <Text style={styles.label}>{t('login.email')}</Text>
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" style={styles.input} />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>{t('login.password')}</Text>
          <TextInput value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={submit} returnKeyType="go" style={styles.input} />
        </View>
        {error && <Text style={styles.error}>{error}</Text>}
        <Button title={t('login.submit')} onPress={submit} loading={loading} disabled={!email || !password} style={{ marginTop: 20 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  wrap: { padding: 20 },
  subtitle: { fontSize: 15, color: colors.ink2, lineHeight: 21, marginBottom: 8 },
  field: { marginTop: 16 },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink2, marginBottom: 6 },
  input: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16, color: colors.ink },
  error: { color: colors.danger, marginTop: 14, fontSize: 14 },
})
