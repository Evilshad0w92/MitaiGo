import { useColorScheme } from 'react-native';

const light = {
  bg: '#FFFFFF',
  surface: '#F3F4F6',
  text: '#111827',
  muted: '#6B7280',
  primary: '#E11D48',
  onPrimary: '#FFFFFF',
  border: '#E5E7EB',
  danger: '#B91C1C',
};

const dark: typeof light = {
  bg: '#0B0B0F',
  surface: '#1C1C22',
  text: '#F3F4F6',
  muted: '#9CA3AF',
  primary: '#FB7185',
  onPrimary: '#0B0B0F',
  border: '#2A2A33',
  danger: '#F87171',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Área táctil mínima (pt) según PLAN/UX. */
export const MIN_TOUCH = 44;
