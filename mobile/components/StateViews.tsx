import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, shadows, spacing, TOUCH_TARGET, useAppTheme } from '../src/theme';
import { useI18n } from '../src/i18n';
import { AppIcon } from './AppIcon';
import { PrimaryButton } from './PrimaryButton';

export function LoadingView({ message }: { message?: string }) {
  const theme = useAppTheme();
  const { t } = useI18n();
  const label = message ?? t.common.loading;

  return (
    <View style={styles.centered} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator size="large" color={theme.primary} />
      <Text style={[styles.body, { color: theme.textMuted, marginTop: spacing.md }]} allowFontScaling>
        {label}
      </Text>
    </View>
  );
}

export function EmptyView({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useAppTheme();
  return (
    <View style={styles.centered}>
      <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
        <AppIcon name="map" size={28} color={theme.primary} />
      </View>
      <Text style={[styles.title, { color: theme.text }]} allowFontScaling>
        {title}
      </Text>
      <Text style={[styles.body, { color: theme.textMuted }]} allowFontScaling>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <PrimaryButton
          label={actionLabel}
          onPress={onAction}
          variant="secondary"
          style={{ marginTop: spacing.lg }}
        />
      ) : null}
    </View>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  isOffline = false,
}: {
  message: string;
  onRetry?: () => void;
  isOffline?: boolean;
}) {
  const theme = useAppTheme();
  const { t } = useI18n();

  return (
    <View
      style={[
        styles.banner,
        shadows.card,
        {
          backgroundColor: theme.surfaceElevated,
          borderColor: theme.dangerBorder,
        },
      ]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.bannerAccent, { backgroundColor: theme.danger }]} />
      <View style={styles.bannerBody}>
        <View style={styles.bannerHeader}>
          <AppIcon name={isOffline ? 'offline' : 'alert'} size={18} color={theme.danger} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.bannerTitle, { color: theme.text }]} allowFontScaling>
              {isOffline ? t.common.offlineTitle : t.common.errorTitle}
            </Text>
            <Text style={[styles.bannerText, { color: theme.textMuted }]} allowFontScaling>
              {message}
            </Text>
          </View>
          {onRetry ? (
            <Pressable
              onPress={onRetry}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t.common.retry}
              style={[
                styles.retryPill,
                { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.retryLabel, { color: theme.primary }]} allowFontScaling>
                {t.common.retry}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function PermissionDeniedView({
  title,
  description,
  onRetry,
}: {
  title: string;
  description: string;
  onRetry: () => void;
}) {
  const theme = useAppTheme();
  const { t } = useI18n();

  return (
    <View style={styles.centered}>
      <View style={[styles.iconCircle, { backgroundColor: theme.dangerSurface }]}>
        <AppIcon name="location" size={28} color={theme.danger} />
      </View>
      <Text style={[styles.title, { color: theme.text }]} allowFontScaling>
        {title}
      </Text>
      <Text style={[styles.body, { color: theme.textMuted }]} allowFontScaling>
        {description}
      </Text>
      <PrimaryButton
        label={t.report.allowLocation}
        onPress={onRetry}
        style={{ marginTop: spacing.xl }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    marginTop: spacing.lg,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: spacing.sm,
    textAlign: 'center',
    maxWidth: 320,
  },
  banner: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  bannerAccent: {
    width: 3,
  },
  bannerBody: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  bannerText: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  retryPill: {
    minHeight: TOUCH_TARGET - 4,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
});