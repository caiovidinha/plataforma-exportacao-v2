import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { SessionProvider } from '@/lib/api'
import { I18nProvider, useI18n } from '@/lib/i18n'
import { colors } from '@/lib/theme'

function Screens() {
  const { t } = useI18n()
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.brandDark },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: '700' },
        headerBackTitle: t('common.back'),
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="track/[code]" options={{ title: '' }} />
      <Stack.Screen name="login" options={{ title: t('login.title'), presentation: 'modal' }} />
      <Stack.Screen name="shipments/index" options={{ title: t('mine.title') }} />
      <Stack.Screen name="shipments/[id]" options={{ title: '' }} />
    </Stack>
  )
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <StatusBar style="light" />
          <Screens />
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  )
}
