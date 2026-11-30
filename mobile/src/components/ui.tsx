import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { LANGS, useI18n } from '@/lib/i18n'
import { colors, radius, shadow } from '@/lib/theme'

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.section}>{children}</Text>
      {right}
    </View>
  )
}

export function Button({ title, variant = 'primary', loading, style, textStyle, ...rest }: PressableProps & { title: string; variant?: 'primary' | 'secondary' | 'ghost'; loading?: boolean; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      disabled={rest.disabled || loading}
      style={({ pressed }) => [styles.btn, variant === 'secondary' && styles.btnSecondary, variant === 'ghost' && styles.btnGhost, (pressed || loading) && { opacity: 0.75 }, rest.disabled && { opacity: 0.5 }, style]}
    >
      <Text style={[styles.btnText, variant !== 'primary' && { color: colors.brand }, textStyle]}>{loading ? '…' : title}</Text>
    </Pressable>
  )
}

export function LangSwitch({ dark }: { dark?: boolean }) {
  const { lang, setLang } = useI18n()
  return (
    <View style={styles.langRow}>
      {LANGS.map((l) => (
        <Pressable key={l} onPress={() => setLang(l)} hitSlop={6} style={[styles.lang, lang === l && (dark ? styles.langOnDark : styles.langOn)]}>
          <Text style={[styles.langText, { color: dark ? 'rgba(255,255,255,0.75)' : colors.muted }, lang === l && { color: dark ? colors.brandDark : colors.white }]}>{l.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  )
}

export const StatusPill = ({ label, tone = 'brand' }: { label: string; tone?: 'brand' | 'lime' | 'gray' | 'amber' }) => (
  <View style={[styles.pill, tone === 'lime' && { backgroundColor: colors.lime }, tone === 'gray' && { backgroundColor: colors.line }, tone === 'amber' && { backgroundColor: '#fbe7c6' }]}>
    <Text style={[styles.pillText, tone === 'brand' && { color: colors.white }]}>{label}</Text>
  </View>
)

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 16, ...shadow },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 },
  section: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: colors.muted },
  btn: { backgroundColor: colors.brand, borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  btnSecondary: { backgroundColor: colors.brandSoft },
  btnGhost: { backgroundColor: 'transparent' },
  btnText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  langRow: { flexDirection: 'row', gap: 4 },
  lang: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  langOn: { backgroundColor: colors.brand },
  langOnDark: { backgroundColor: colors.lime },
  langText: { fontSize: 12, fontWeight: '700' },
  pill: { alignSelf: 'flex-start', backgroundColor: colors.brand, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12, fontWeight: '700', color: colors.brandDark },
})
