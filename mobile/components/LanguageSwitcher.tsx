import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, useAppTheme } from '../src/theme';
import { useI18n, type Language } from '../src/i18n';

const LANG_OPTIONS: { code: Language; label: string }[] = [
  { code: 'fr', label: 'FR' },
  { code: 'en', label: 'EN' },
  { code: 'ar', label: 'AR' },
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const theme = useAppTheme();
  const { language, setLanguage } = useI18n();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle },
      ]}
      accessibilityRole="radiogroup"
    >
      {LANG_OPTIONS.map((item) => {
        const active = language === item.code;
        return (
          <Pressable
            key={item.code}
            onPress={() => setLanguage(item.code)}
            hitSlop={compact ? 6 : undefined}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={
              item.code === 'fr' ? 'Français' : item.code === 'en' ? 'English' : 'العربية'
            }
            style={[
              compact ? styles.compactItem : styles.item,
              active ? { backgroundColor: theme.primaryFill } : null,
            ]}
          >
            <Text
              allowFontScaling
              style={[
                compact ? styles.compactLabel : styles.label,
                { color: active ? '#FFFFFF' : theme.textMuted },
              ]}
            >
              {item.code === 'ar' && !compact ? 'عربي' : item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  compactItem: {
    minWidth: 34,
    minHeight: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  item: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  compactLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
});
