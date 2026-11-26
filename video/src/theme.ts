import { loadFont } from '@remotion/google-fonts/Inter'

export const { fontFamily } = loadFont('normal', { weights: ['400', '500', '600', '700', '800'], subsets: ['latin', 'latin-ext'] })

export const C = {
  green: '#1b6145',
  deep: '#07201a',
  dark: '#124330',
  lime: '#a9d43f',
  ink: '#14181d',
  muted: '#b9d3c6',
  white: '#ffffff',
}

export const FPS = 30
export const TRANSITION = 14
