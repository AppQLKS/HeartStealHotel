import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, radius } from '../lib/theme';

export function Logo({ size = 64, mark = 34 }: { size?: number; mark?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.xl,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(212,163,115,0.4)',
      }}
    >
      <Svg width={mark} height={mark} viewBox="0 0 36 36" fill="none">
        <Path d="M18 4L29 10.5V25.5L18 32L7 25.5V10.5L18 4Z" stroke={colors.accent} strokeWidth={1.75} />
        <Path d="M13 23L18 11L23 23" stroke={colors.surface} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M14.8 19H21.2" stroke={colors.accent} strokeWidth={1.75} strokeLinecap="round" />
      </Svg>
    </View>
  );
}
