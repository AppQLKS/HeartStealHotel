/** Design tokens "Boutique Stay" của app khách (giữ từ AppQLKS). */
export const colors = {
  primary: '#1B4332',
  onPrimary: '#FFFFFF',
  primaryContainer: '#C1ECD4',
  accent: '#D4A373',
  secondary: '#7D562D',
  secondaryContainer: '#FFEEE0',
  surface: '#FAF8F5',
  onSurface: '#1B1C1A',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#F2F0ED',
  surfaceContainer: '#E4E2DF',
  onSurfaceVariant: '#414844',
  outline: '#717973',
  outlineVariant: '#DDE4DE',
  error: '#BA1A1A',
  errorContainer: '#FFDAD6',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, page: 20 };
export const radius = { sm: 6, md: 12, lg: 16, xl: 24, full: 999 };

export const type = {
  display: { fontSize: 28, lineHeight: 34, letterSpacing: -0.5, fontWeight: '700' as const },
  headline: { fontSize: 24, lineHeight: 30, letterSpacing: -0.35, fontWeight: '700' as const },
  titleMd: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  titleSm: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const },
  bodyMd: { fontSize: 14, lineHeight: 20 },
  bodySm: { fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  labelMd: { fontSize: 12, lineHeight: 16, letterSpacing: 0.2, fontWeight: '600' as const },
  mono: { fontFamily: 'monospace', fontSize: 24, fontWeight: '600' as const },
};
