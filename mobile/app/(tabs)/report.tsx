import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { api, ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useI18n } from '../../src/i18n';
import {
  CASABLANCA_REGION,
  radius,
  shadows,
  spacing,
  TOUCH_TARGET,
  useAppTheme,
} from '../../src/theme';
import {
  getSeverityColor,
  HAZARD_CATEGORIES,
  SEVERITY_OPTIONS,
  type HazardCategory,
  type Severity,
} from '../../src/types';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ErrorBanner } from '../../components/StateViews';

const DEFAULT_PIN = {
  latitude: 33.5906,
  longitude: -7.6193,
};

export default function ReportScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { t, isRTL } = useI18n();
  const mapRef = useRef<MapView | null>(null);

  const [category, setCategory] = useState<HazardCategory>('broken_sidewalk');
  const [severity, setSeverity] = useState<Severity>('medium');
  const [note, setNote] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>(DEFAULT_PIN);
  const [isManualPin, setIsManualPin] = useState(true);
  const [hasConfirmedLocation, setHasConfirmedLocation] = useState(false);
  const [locLoading, setLocLoading] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [error, setError] = useState<{ message: string; isOffline: boolean } | null>(null);

  const animateMapTo = useCallback((lat: number, lng: number) => {
    mapRef.current?.animateToRegion(
      {
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0.012,
        longitudeDelta: 0.012,
      },
      350
    );
  }, []);

  const fetchLocation = useCallback(
    async (openSettingsIfBlocked = false) => {
      setLocLoading(true);
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        setCanAskAgain(perm.canAskAgain);

        if (perm.status !== 'granted') {
          setPermissionDenied(true);
          if (openSettingsIfBlocked && !perm.canAskAgain) {
            await Linking.openSettings();
          }
          return;
        }

        setPermissionDenied(false);
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const next = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        setCoords(next);
        setIsManualPin(false);
        setHasConfirmedLocation(true);
        setError(null);
        animateMapTo(next.latitude, next.longitude);
      } catch {
        setError({
          message: t.report.locationFetchError,
          isOffline: false,
        });
      } finally {
        setLocLoading(false);
      }
    },
    [animateMapTo, t.report.locationFetchError]
  );

  useEffect(() => {
    void fetchLocation(false);
  }, [fetchLocation]);

  useEffect(() => {
    if (!permissionDenied) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void (async () => {
        try {
          const perm = await Location.getForegroundPermissionsAsync();
          if (perm.status === 'granted') {
            await fetchLocation(false);
          }
        } catch {
          // Ignore permission check errors on resume.
        }
      })();
    });
    return () => sub.remove();
  }, [fetchLocation, permissionDenied]);

  const handleManualPick = useCallback((next: { latitude: number; longitude: number }) => {
    setCoords({
      latitude: next.latitude,
      longitude: next.longitude,
    });
    setIsManualPin(true);
    setHasConfirmedLocation(true);
    setError(null);
  }, []);

  const handleSubmit = async () => {
    if (!user) {
      router.push('/(tabs)/profile');
      return;
    }
    if (!hasConfirmedLocation) {
      setError({ message: t.report.locationRequiredBody, isOffline: false });
      Alert.alert(t.report.locationRequired, t.report.locationRequiredBody);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await api.createReport({
        category,
        severity,
        note,
        lat: coords.latitude,
        lng: coords.longitude,
      });
      setNote('');
      Alert.alert(t.report.successTitle, t.report.successBody, [
        { text: t.report.viewRoutes, onPress: () => router.push('/(tabs)/routes') },
        { text: t.report.viewMap, onPress: () => router.push('/(tabs)') },
      ]);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isOffline: err.isOffline });
      } else {
        setError({ message: t.report.submitError, isOffline: false });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const pinColor = getSeverityColor(severity);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        scrollEnabled={scrollEnabled}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.intro, { color: theme.textMuted }]} allowFontScaling>
          {t.report.intro}
        </Text>

        {!user ? (
          <View
            style={[
              styles.card,
              shadows.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: theme.text }]} allowFontScaling>
              {t.report.authRequired}
            </Text>
            <Text style={[styles.cardBody, { color: theme.textMuted }]} allowFontScaling>
              {t.report.authRequiredBody}
            </Text>
            <PrimaryButton
              label={t.report.goToAccount}
              onPress={() => router.push('/(tabs)/profile')}
              style={{ marginTop: spacing.md }}
            />
          </View>
        ) : null}

        {error ? <ErrorBanner message={error.message} isOffline={error.isOffline} /> : null}

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.stepHeader}>
            <Text style={[styles.stepNumber, { color: theme.primary }]}>01</Text>
            <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
              {t.report.step1}
            </Text>
          </View>
          <View style={styles.chipGrid}>
            {HAZARD_CATEGORIES.map((item) => {
              const active = category === item.value;
              const label = t.categories[item.value];
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setCategory(item.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={label}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? (theme.isDark ? theme.primaryFill : theme.navy) : theme.surfaceMuted,
                      borderColor: active ? (theme.isDark ? theme.primaryFill : theme.navy) : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[styles.chipLabel, { color: active ? '#FFFFFF' : theme.text }]}
                    allowFontScaling
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.stepHeader}>
            <Text style={[styles.stepNumber, { color: theme.primary }]}>02</Text>
            <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
              {t.report.step2}
            </Text>
          </View>
          <View style={styles.severityRow}>
            {SEVERITY_OPTIONS.map((item) => {
              const active = severity === item.value;
              const label = t.severities[item.value];
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setSeverity(item.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={`${t.map.severityLabel} ${label}`}
                  style={[
                    styles.severityButton,
                    {
                      backgroundColor: active ? item.color : theme.surfaceMuted,
                      borderColor: active ? item.color : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[styles.severityLabel, { color: active ? '#FFFFFF' : theme.text }]}
                    allowFontScaling
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.stepHeader}>
            <Text style={[styles.stepNumber, { color: theme.primary }]}>03</Text>
            <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
              {t.report.step3}
            </Text>
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={500}
            multiline
            placeholder={t.report.notePlaceholder}
            placeholderTextColor={theme.textSubtle}
            accessibilityLabel={t.report.step3}
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
                textAlign: isRTL ? 'right' : 'left',
              },
            ]}
          />
          <Text style={[styles.helperText, { color: theme.textSubtle }]} allowFontScaling>
            {note.length} / 500
          </Text>
        </View>

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.stepHeaderRow}>
            <View style={styles.stepHeader}>
              <Text style={[styles.stepNumber, { color: theme.primary }]}>04</Text>
              <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
                {t.report.step4}
              </Text>
            </View>
            <View
              style={[
                styles.modePill,
                {
                  backgroundColor: !hasConfirmedLocation
                    ? theme.dangerSurface
                    : isManualPin
                      ? theme.surfaceMuted
                      : theme.primarySoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.modePillText,
                  {
                    color: !hasConfirmedLocation
                      ? theme.danger
                      : isManualPin
                        ? theme.textMuted
                        : theme.primary,
                  },
                ]}
                allowFontScaling
              >
                {!hasConfirmedLocation
                  ? t.report.locationRequired
                  : isManualPin
                    ? t.report.manualPin
                    : t.report.gpsActive}
              </Text>
            </View>
          </View>

          {permissionDenied ? (
            <View
              style={[
                styles.permissionNotice,
                { backgroundColor: theme.dangerSurface, borderColor: theme.dangerBorder },
              ]}
            >
              <Text style={[styles.permissionNoticeText, { color: theme.textMuted }]} allowFontScaling>
                {t.report.permissionBody}
              </Text>
              <Pressable
                onPress={() => void fetchLocation(true)}
                accessibilityRole="button"
                accessibilityLabel={canAskAgain ? t.report.allowLocation : t.report.openSettings}
                style={styles.permissionAction}
              >
                <Text style={[styles.permissionActionText, { color: theme.danger }]} allowFontScaling>
                  {canAskAgain ? t.report.allowLocation : t.report.openSettings}
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View
            style={[styles.pickerMapWrap, { borderColor: theme.border }]}
            onTouchStart={() => setScrollEnabled(false)}
            onTouchEnd={() => setScrollEnabled(true)}
            onTouchCancel={() => setScrollEnabled(true)}
          >
            <MapView
              ref={mapRef}
              style={styles.pickerMap}
              initialRegion={CASABLANCA_REGION}
              showsUserLocation={!permissionDenied}
              showsMyLocationButton={false}
              userInterfaceStyle={theme.isDark ? 'dark' : 'light'}
              onPress={(e) => handleManualPick(e.nativeEvent.coordinate)}
              onRegionChangeComplete={() => setScrollEnabled(true)}
              accessibilityLabel={t.report.mapPickerA11y}
            >
              <Marker
                coordinate={coords}
                draggable
                onDragStart={() => setScrollEnabled(false)}
                onDragEnd={(e) => {
                  setScrollEnabled(true);
                  handleManualPick(e.nativeEvent.coordinate);
                }}
                pinColor={pinColor}
              />
            </MapView>
          </View>

          <Text style={[styles.mapHint, { color: theme.textSubtle }]} allowFontScaling>
            {t.report.mapPickerHint}
          </Text>

          <View style={styles.locationRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.locationValue, { color: theme.text }]} allowFontScaling>
                {locLoading
                  ? t.report.locating
                  : hasConfirmedLocation
                    ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
                    : t.report.locationUnavailable}
              </Text>
              <Text style={[styles.locationHint, { color: theme.textSubtle }]} allowFontScaling>
                {t.report.noHistory}
              </Text>
            </View>
            <PrimaryButton
              label={permissionDenied && !canAskAgain ? t.report.openSettings : t.report.useMyLocation}
              variant="secondary"
              loading={locLoading}
              onPress={() => void fetchLocation(true)}
            />
          </View>
        </View>

        <PrimaryButton
          label={user ? t.report.submit : t.report.loginToSubmit}
          onPress={() => void handleSubmit()}
          loading={submitting}
          style={{ marginTop: spacing.sm }}
        />

        <Text style={[styles.disclaimer, { color: theme.textSubtle }]} allowFontScaling>
          {t.report.expiryNote}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  intro: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: spacing.xs,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
    flexWrap: 'wrap',
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  stepNumber: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    marginBottom: spacing.md,
  },
  modePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minHeight: TOUCH_TARGET - 2,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  severityRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  severityButton: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  severityLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    minHeight: 100,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  helperText: {
    fontSize: 11,
    marginTop: spacing.xs,
    textAlign: 'right',
    fontWeight: '600',
  },
  permissionNotice: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  permissionNoticeText: {
    fontSize: 12,
    lineHeight: 18,
  },
  permissionAction: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  permissionActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pickerMapWrap: {
    height: 230,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pickerMap: {
    flex: 1,
  },
  mapHint: {
    fontSize: 12,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  locationValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  locationHint: {
    fontSize: 11,
    marginTop: 2,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
});