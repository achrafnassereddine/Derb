import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radius, useAppTheme } from '../src/theme';

export function ScorePill({ score, confidence }: { score: number; confidence: number }) {
  const theme = useAppTheme();
  const color = score >= 75 ? theme.primary : score >= 50 ? theme.warning : theme.danger;

  return (
    <View style={[styles.badge, { backgroundColor: theme.surfaceMuted, borderColor: color }]}>
      <Text style={[styles.score, { color }]} allowFontScaling>
        {score}
      </Text>
      <Text style={[styles.divider, { color: theme.textSubtle }]}>/</Text>
      <Text style={[styles.conf, { color: theme.textMuted }]} allowFontScaling>
        {confidence}%
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 58,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  score: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  divider: {
    fontSize: 12,
    fontWeight: '600',
  },
  conf: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
