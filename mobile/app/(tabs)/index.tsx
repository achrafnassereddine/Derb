import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ONBOARDING_STORAGE_KEY } from '../onboarding';
import { api, ApiError } from '../../src/api';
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
  type HazardCategory,
  type HazardReport,
  type WalkabilityScore,
} from '../../src/types';
import { AppIcon } from '../../components/AppIcon';
import { ScorePill } from '../../components/ScorePill';
import { ErrorBanner } from '../../components/StateViews';

export default function MapScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { t } = useI18n();
  const mapRef = useRef<MapView | null>(null);
  const userRegionRef = useRef<Region>(CASABLANCA_REGION);
  const permissionDeniedRef = useRef(false);
  const hasInitializedRef = useRef(false);
  const initializingRef = useRef(false);
  const reportsRequestIdRef = useRef(0);

  const [reports, setReports] = useState<HazardReport[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<HazardCategory | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isOffline: boolean } | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [areaScore, setAreaScore] = useState<WalkabilityScore | null>(null);

  const requestLocation = useCallback(async (recenter = false, openSettingsIfBlocked = false) => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      setCanAskAgain(perm.canAskAgain);
      if (perm.status !== 'granted') {
        permissionDeniedRef.current = true;
        setPermissionDenied(true);
        if (openSettingsIfBlocked && !perm.canAskAgain) {
          await Linking.openSettings();
        }
        return null;
      }
      permissionDeniedRef.current = false;
      setPermissionDenied(false);
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const region: Region = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      };
      userRegionRef.current = region;
      if (recenter) {
        mapRef.current?.animateToRegion(region, 450);
      }
      return region;
    } catch {
      return null;
    }
  }, []);

  const fetchReports = useCallback(
    async (coords?: { latitude: number; longitude: number }) => {
      const reqId = ++reportsRequestIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const center = coords ?? CASABLANCA_REGION;
        const [reportsResult, scoreResult] = await Promise.allSettled([
          api.listReports({ lat: center.latitude, lng: center.longitude, radius: 10 }),
          api.getScore(center.latitude, center.longitude, 3.0),
        ]);
        if (reportsRequestIdRef.current !== reqId) return;
        if (reportsResult.status === 'rejected') {
          throw reportsResult.reason;
        }
        setReports(reportsResult.value);
        if (scoreResult.status === 'fulfilled') {
          setAreaScore(scoreResult.value);
        } else {
          setAreaScore(null);
        }
      } catch (err) {
        if (reportsRequestIdRef.current !== reqId) return;
        if (err instanceof ApiError) {
          setError({ message: err.message, isOffline: err.isOffline });
        } else {
          setError({
            message: t.map.loadError,
            isOffline: false,
          });
        }
      } finally {
        if (reportsRequestIdRef.current === reqId) setLoading(false);
      }
    },
    [t.map.loadError]
  );

  const initializeMap = useCallback(async () => {
    if (hasInitializedRef.current || initializingRef.current) return;
    initializingRef.current = true;
    try {
      const completed = await SecureStore.getItemAsync(ONBOARDING_STORAGE_KEY).catch(() => 'true');
      if (completed !== 'true') return;
      hasInitializedRef.current = true;
      const loc = await requestLocation(false, false);
      await fetchReports(loc ?? undefined);
    } finally {
      initializingRef.current = false;
    }
  }, [fetchReports, requestLocation]);

  useEffect(() => {
    void initializeMap();
  }, [initializeMap]);

  useFocusEffect(
    useCallback(() => {
      if (!hasInitializedRef.current) {
        void initializeMap();
        return;
      }
      void fetchReports(permissionDeniedRef.current ? undefined : userRegionRef.current);
    }, [fetchReports, initializeMap])
  );

  useEffect(() => {
    if (!permissionDenied) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void (async () => {
        try {
          const perm = await Location.getForegroundPermissionsAsync();
          if (perm.status === 'granted') {
            const loc = await requestLocation(true, false);
            await fetchReports(loc ?? undefined);
          }
        } catch {
          // Ignore permission check errors on resume.
        }
      })();
    });
    return () => sub.remove();
  }, [fetchReports, permissionDenied, requestLocation]);

  const filteredReports =
    selectedCategory === 'all'
      ? reports
      : reports.filter((r) => r.category === selectedCategory);

  const filters: { value: HazardCategory | 'all'; label: string }[] = [
    { value: 'all', label: t.common.all },
    ...HAZARD_CATEGORIES.map((c) => ({ value: c.value, label: t.shortCategories[c.value] })),
  ];

  const validReports = filteredReports.filter(
    (r) =>
      Number.isFinite(r.latitude) &&
      Number.isFinite(r.longitude) &&
      (r.latitude !== 0 || r.longitude !== 0)
  );
  const activeWord = validReports.length > 1 ? t.common.activePlural : t.common.active;
  const reportWord = validReports.length > 1 ? t.map.reportsPlural : t.map.reports;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={CASABLANCA_REGION}
        mapPadding={{ top: 156, right: 0, bottom: 112, left: 0 }}
        showsUserLocation={!permissionDenied}
        showsMyLocationButton={false}
        userInterfaceStyle={theme.isDark ? 'dark' : 'light'}
        accessibilityLabel={t.map.mapA11y}
      >
        {validReports.map((report) => {
          const color = getSeverityColor(report.severity);
          const categoryLabel = t.categories[report.category] ?? report.category;
          const severityLabel = t.severities[report.severity] ?? report.severity;
          return (
            <Marker
              key={report.id}
              coordinate={{
                latitude: report.latitude,
                longitude: report.longitude,
              }}
              title={categoryLabel}
              description={`${t.map.severityLabel} : ${severityLabel}`}
              accessibilityLabel={`${categoryLabel}, ${t.map.severityLabel} ${severityLabel}`}
              tracksViewChanges={false}
              onCalloutPress={() => router.push(`/report/${report.id}`)}
            >
              <View style={[styles.markerOuter, { borderColor: color }]}>
                <View style={[styles.markerInner, { backgroundColor: color }]} />
              </View>
            </Marker>
          );
        })}
      </MapView>

      <SafeAreaView edges={['top']} style={styles.topOverlay} pointerEvents="box-none">
        <View
          style={[
            styles.headerCard,
            shadows.floating,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.brandGroup}>
              <View style={[styles.monogram, { backgroundColor: theme.navy }]}>
                <Text style={styles.monogramText}>D</Text>
              </View>
              <View>
                <Text style={[styles.brand, { color: theme.text }]} allowFontScaling>
                  {t.brand}
                </Text>
                <Text style={[styles.tagline, { color: theme.textSubtle }]} allowFontScaling>
                  {t.tagline}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.statusPill,
                { backgroundColor: error ? theme.dangerSurface : theme.primarySoft },
              ]}
              accessibilityLabel={
                error ? t.common.offline : `${validReports.length} ${reportWord}`
              }
            >
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: error ? theme.danger : theme.primary },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: error ? theme.danger : theme.primary },
                ]}
                allowFontScaling
              >
                {error ? t.common.offline : `${validReports.length} ${activeWord}`}
              </Text>
            </View>
          </View>

          <FlatList
            horizontal
            data={filters}
            keyExtractor={(item) => item.value}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterList}
            renderItem={({ item }) => {
              const active = selectedCategory === item.value;
              return (
                <Pressable
                  onPress={() => setSelectedCategory(item.value)}
                  hitSlop={{ top: 4, bottom: 4 }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${t.map.filterBy} ${item.label}`}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? theme.navy : theme.surfaceMuted,
                      borderColor: active ? theme.navy : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterLabel,
                      { color: active ? '#FFFFFF' : theme.textMuted },
                    ]}
                    allowFontScaling
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>

        {error ? (
          <View style={styles.bannerWrap}>
            <ErrorBanner
              message={error.message}
              isOffline={error.isOffline}
              onRetry={() =>
                void fetchReports(permissionDeniedRef.current ? undefined : userRegionRef.current)
              }
            />
          </View>
        ) : null}

        {permissionDenied ? (
          <View
            style={[
              styles.noticeCard,
              shadows.card,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.borderSubtle },
            ]}
          >
            <Text style={[styles.noticeText, { color: theme.textMuted }]} allowFontScaling>
              {t.map.locationDisabled}
            </Text>
            <Pressable
              onPress={() => void requestLocation(true, true)}
              accessibilityRole="button"
              accessibilityLabel={canAskAgain ? t.report.allowLocation : t.report.openSettings}
              style={styles.noticeAction}
            >
              <Text style={[styles.noticeActionText, { color: theme.primary }]} allowFontScaling>
                {canAskAgain ? t.map.enable : t.map.openSettings}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {!loading && !error && reports.length > 0 && validReports.length === 0 && selectedCategory !== 'all' ? (
          <View
            style={[
              styles.noticeCard,
              shadows.card,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.borderSubtle },
            ]}
          >
            <Text style={[styles.noticeText, { color: theme.textMuted }]} allowFontScaling>
              {t.map.emptyFilterBody}
            </Text>
            <Pressable
              onPress={() => setSelectedCategory('all')}
              accessibilityRole="button"
              accessibilityLabel={t.common.clearFilter}
              style={styles.noticeAction}
            >
              <Text style={[styles.noticeActionText, { color: theme.primary }]} allowFontScaling>
                {t.common.clearFilter}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>

      <View style={styles.bottomDock} pointerEvents="box-none">
        <View
          style={[
            styles.bottomCard,
            shadows.floating,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.borderSubtle },
          ]}
        >
          {areaScore && !loading ? (
            <ScorePill score={areaScore.score} confidence={areaScore.confidence} />
          ) : null}

          <View style={{ flex: 1 }}>
            <Text style={[styles.bottomTitle, { color: theme.text }]} allowFontScaling>
              {loading
                ? t.map.refreshing
                : areaScore
                  ? `${t.map.score} ${areaScore.score}/100 · ${t.map.confidence} ${areaScore.confidence}%`
                  : `${validReports.length} ${reportWord}`}
            </Text>
            <Text style={[styles.bottomSubtitle, { color: theme.textSubtle }]} allowFontScaling>
              {t.common.disclaimer}
            </Text>
          </View>

          <View style={styles.fabRow}>
            <Pressable
              onPress={() =>
                void fetchReports(permissionDeniedRef.current ? undefined : userRegionRef.current)
              }
              accessibilityRole="button"
              accessibilityLabel={t.map.refreshA11y}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: theme.surfaceMuted,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              {loading ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <AppIcon name="refresh" size={18} color={theme.text} />
              )}
            </Pressable>

            <Pressable
              onPress={() => {
                if (permissionDenied) {
                  void requestLocation(true, true);
                } else {
                  mapRef.current?.animateToRegion(userRegionRef.current, 450);
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={t.map.recenterA11y}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: theme.primaryFill,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <AppIcon name="location" size={19} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  map: {
    ...StyleSheet.absoluteFill,
  },
  markerOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.22,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  markerInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
  },
  headerCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.md + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  monogram: {
    width: 38,
    height: 38,
    borderRadius: radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: {
    color: '#F8FAFC',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brand: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  tagline: {
    fontSize: 12,
    marginTop: 1,
    letterSpacing: 0.1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterList: {
    gap: spacing.sm,
  },
  filterChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  bannerWrap: {
    marginTop: spacing.sm,
  },
  noticeCard: {
    marginTop: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  noticeAction: {
    minHeight: TOUCH_TARGET - 6,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  noticeActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bottomDock: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
  },
  bottomCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bottomTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  bottomSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  fabRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  iconBtn: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});