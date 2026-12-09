import { useColorScheme } from 'react-native';

// Augusto Pay identity: deep navy with one blue accent, light and dark.
const light = {
  bg: '#F6F7F9',
  surface: '#FFFFFF',
  soft: '#F0F2F5',
  ink: '#0F1726',
  muted: '#5B6474',
  faint: '#8A93A3',
  line: '#E4E7EC',
  primary: '#0B1E3A',
  onPrimary: '#FFFFFF',
  accent: '#2E6BFF',
  onAccent: '#FFFFFF',
  accentSoft: '#EAF0FF',
  hero: '#0B1E3A',
  onHero: '#FFFFFF',
  onHeroMuted: '#A9B7CF',
  heroLine: '#1C3156',
  ok: '#0F8A5F',
  okSoft: '#E6F5EE',
  warn: '#A15C07',
  warnSoft: '#FFF4E3',
  bad: '#C0262D',
  badSoft: '#FDECEC',
  overlay: 'rgba(11, 30, 58, 0.45)',
  chart: ['#0B1E3A', '#2E6BFF', '#8FB0FF'] as [string, string, string],
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#0A1324',
  surface: '#111C31',
  soft: '#17243D',
  ink: '#EEF2F8',
  muted: '#9AA6B8',
  faint: '#6B788D',
  line: '#1E2A40',
  primary: '#EEF2F8',
  onPrimary: '#0B1E3A',
  accent: '#6B95FF',
  onAccent: '#0B1E3A',
  accentSoft: '#16284D',
  hero: '#050B16',
  onHero: '#EEF2F8',
  onHeroMuted: '#8D9CB6',
  heroLine: '#16233B',
  ok: '#2BC48A',
  okSoft: '#0F2A21',
  warn: '#F2B04C',
  warnSoft: '#2A1E0C',
  bad: '#FF7A7F',
  badSoft: '#2E1518',
  overlay: 'rgba(0, 0, 0, 0.6)',
  chart: ['#EEF2F8', '#6B95FF', '#2E4C88'] as [string, string, string],
};

export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

// Each weight is its own family on Android, so the scale sets fontFamily, never fontWeight.
export const type = {
  display: { fontFamily: font.bold, fontSize: 40, lineHeight: 46, letterSpacing: -0.8 },
  h1: { fontFamily: font.bold, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  h2: { fontFamily: font.semibold, fontSize: 19, lineHeight: 26, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 24 },
  sm: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  smStrong: { fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  xs: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 };
export const space = (n: number) => n * 4;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export function useIsDark(): boolean {
  return useColorScheme() === 'dark';
}
