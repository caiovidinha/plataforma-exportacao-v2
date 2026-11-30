import { Image, type ImageStyle, type StyleProp } from 'react-native'

/** Logo oficial Amazon Trade (versão branca, para fundos verdes/escuros). Proporção 1920 × 617. */
export function Logo({ height = 32, style }: { height?: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={require('../../assets/brand/logo-white.png')}
      accessibilityLabel="Amazon Trade"
      resizeMode="contain"
      style={[{ height, width: (height * 1920) / 617 }, style]}
    />
  )
}
