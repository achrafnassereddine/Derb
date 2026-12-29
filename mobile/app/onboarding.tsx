import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { radius, shadows, spacing, TOUCH_TARGET, useAppTheme } from '../src/theme';
import { useI18n } from '../src/i18n';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { PrimaryButton } from '../components/PrimaryButton';

export const ONBOARDING_STORAGE_KEY = 'derb_onboarding_complete';

export default function OnboardingScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { t } = useI18n();

  const [slide, setSlide] = useState(0);
  const [finishing, setFinishing] = useState(false);

  const slides = [
    {
      step: '01',
      title: t.onboarding.slide1Title,
      body: t.onboarding.slide1Body,
      showLanguagePicker: true,
    },
    {
      step: '02',
      title: t.onboarding.slide2Title,
      body: t.onboarding.slide2Body,
      showLanguagePicker: false,
    },
    {
      step: '03',
      title: t.onboarding.slide3Title,
      body: t.onboarding.slide3Body,
      showLanguagePicker: false,
    },
    {
      step: '04',
      title: t.onboarding.slide4Title,
      body: t.onboarding.slide4Body,
      showLanguagePicker: false,
    },
  ];

  const completeOnboarding = async () => {
    setFinishing(true);
    try {
      await SecureStore.setItemAsync(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // Proceed even if secure storage is unavailable.
    } finally {
      setFinishing(false);
      router.replace('/(tabs)');
    }
  };

  const currentSlide = slides[slide];
  const isLastSlide = slide === slides.length - 1;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={[styles.monogram, { backgroundColor: theme.navy }]}>
            <Text style={styles.monogramText}>D</Text>
          </View>
          <Text style={[styles.brand, { color: theme.text }]} allowFontScaling>
            {t.brand}
          </Text>
        </View>

        <Pressable
          onPress={() => void completeOnboarding()}
          accessibilityRole="button"
          accessibilityLabel={t.onboarding.skip}
          style={styles.skipBtn}
        >
          <Text style={[styles.skipText, { color: theme.textSubtle }]} allowFontScaling>
            {t.onboarding.skip}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={[styles.stepPill, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.stepText, { color: theme.primary }]} allowFontScaling>
              {currentSlide.step} / 0{slides.length}
            </Text>
          </View>

          <Text style={[styles.title, { color: theme.text }]} allowFontScaling>
            {currentSlide.title}
          </Text>

          <Text style={[styles.body, { color: theme.textMuted }]} allowFontScaling>
            {currentSlide.body}
          </Text>

          {currentSlide.showLanguagePicker ? (
            <View style={styles.langWrap}>
              <LanguageSwitcher />
            </View>
          ) : null}
        </View>

        <View style={styles.pagination}>
          {slides.map((_, index) => {
            const active = index === slide;
            return (
              <Pressable
                key={index}
                onPress={() => setSlide(index)}
                hitSlop={14}
                accessibilityRole="button"
                accessibilityLabel={`${index + 1} / ${slides.length}`}
                accessibilityState={{ selected: active }}
                style={[
                  styles.dot,
                  {
                    width: active ? 26 : 8,
                    backgroundColor: active ? theme.primary : theme.border,
                  },
                ]}
              />
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {slide > 0 ? (
          <PrimaryButton
            label={t.onboarding.prev}
            variant="secondary"
            onPress={() => setSlide((prev) => Math.max(0, prev - 1))}
            style={{ flex: 1 }}
          />
        ) : null}

        <PrimaryButton
          label={isLastSlide ? t.onboarding.start : t.onboarding.next}
          loading={finishing}
          onPress={() => {
            if (isLastSlide) {
              void completeOnboarding();
            } else {
              setSlide((prev) => Math.min(slides.length - 1, prev + 1));
            }
          }}
          style={{ flex: 1 }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  monogram: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '800',
  },
  brand: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  skipBtn: {
    minHeight: TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
  },
  stepPill: {
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: spacing.lg,
  },
  stepText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginBottom: spacing.md,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  langWrap: {
    width: '100%',
    marginTop: spacing.xl,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  dot: {
    height: 8,
    borderRadius: radius.pill,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    paddingTop: spacing.sm,
  },
});