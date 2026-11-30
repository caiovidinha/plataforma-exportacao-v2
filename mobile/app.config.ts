import type { ExpoConfig } from 'expo/config'

/**
 * App de rastreio Amazon Trade.
 * A API vem de EXPO_PUBLIC_API_URL (veja .env.example e os perfis do eas.json); padrão = produção.
 */
const config: ExpoConfig = {
  name: 'Amazon Trade',
  slug: 'amazon-trade-rastreio',
  scheme: 'amazontrade',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'br.com.amazontrade.rastreio',
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: 'br.com.amazontrade.rastreio',
    adaptiveIcon: {
      backgroundColor: '#0f2a1c',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: { favicon: './assets/favicon.png' },
  plugins: ['expo-router', 'expo-secure-store', 'expo-localization', 'expo-web-browser'],
  experiments: { typedRoutes: true },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'https://api.amazontrade.com.br',
  },
}

export default config
