import { Platform, useColorScheme, type ViewStyle } from 'react-native';

export interface AppTheme {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  border: string;
  borderSubtle: string;
  primary: string;
  primaryFill: string;
  primarySoft: string;
  primaryText: string;
  accent: string;
  danger: string;
  dangerFill: string;
  dangerSurface: string;
  dangerBorder: string;
  navy: string;
  warning: string;
  success: string;
  overlay: string;
}

const lightTheme: AppTheme = {
  isDark: false,
  background: '#F4F6F8',
  surface: '#FFFFFF',
  surfaceElevated: 'rgba(255, 255, 255, 0.96)',
  surfaceMuted: '#EDF1F5',
  text: '#0F172A',
  textMuted: '#475569',
  textSubtle: '#526071',
  border: '#E2E8F0',
  borderSubtle: '#EEF2F6',
  primary: '#0F766E',
  primaryFill: '#0F766E',
  primarySoft: 'rgba(15, 118, 110, 0.10)',
  primaryText: '#FFFFFF',
  accent: '#0D9488',
  danger: '#C2410C',
  dangerFill: '#C2410C',
  dangerSurface: '#FFF8F3',
  dangerBorder: 'rgba(194, 65, 12, 0.25)',
  navy: '#0F172A',
  warning: '#B45309',
  success: '#0F766E',
  overlay: 'rgba(15, 23, 42, 0.72)',
};

const darkTheme: AppTheme = {
  isDark: true,
  background: '#0B1220',
  surface: '#111A2E',
  surfaceElevated: 'rgba(17, 26, 46, 0.95)',
  surfaceMuted: '#1E293B',
  text: '#F8FAFC',
  textMuted: '#CBD5E1',
  textSubtle: '#94A3B8',
  border: '#253249',
  borderSubtle: '#1B273D',
  primary: '#14B8A6',
  primaryFill: '#0F766E',
  primarySoft: 'rgba(13, 148, 136, 0.18)',
  primaryText: '#FFFFFF',
  accent: '#14B8A6',
  danger: '#FB923C',
  dangerFill: '#C2410C',
  dangerSurface: 'rgba(194, 65, 12, 0.14)',
  dangerBorder: 'rgba(251, 146, 60, 0.40)',
  navy: '#334155',
  warning: '#F59E0B',
  success: '#14B8A6',
  overlay: 'rgba(11, 18, 32, 0.86)',
};

export function useAppTheme(): AppTheme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? darkTheme : lightTheme;
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const shadows: Record<'card' | 'floating', ViewStyle> = {
  card: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOpacity: 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
    },
    default: {
      elevation: 2,
    },
  }) as ViewStyle,
  floating: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOpacity: 0.14,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 8 },
    },
    default: {
      elevation: 6,
    },
  }) as ViewStyle,
};

export const TOUCH_TARGET = 44;

export const CASABLANCA_REGION = {
  latitude: 33.5872,
  longitude: -7.6145,
  latitudeDelta: 0.036,
  longitudeDelta: 0.044,
};