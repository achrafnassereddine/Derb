import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError } from '../../src/api';
import {
  CASABLANCA_REGION,
  radius,
  shadows,
  spacing,
  TOUCH_TARGET,
  useAppTheme,
} from '../../src/theme';
import {
  getCategoryLabel,
  getSeverityColor,
  getSeverityLabel,
  HAZARD_CATEGORIES,
  type HazardCategory,
  type HazardReport,
  type WalkabilityScore,
} from '../../src/types';
import { AppIcon } from '../../components/AppIcon';
import { ErrorBanner } from '../../components/StateViews';

export default function MapScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const mapRef = useRef<MapView | null>(null);

  const [reports, setReports] = useState<HazardReport[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<HazardCategory | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isOffline: boolean } | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [userRegion, setUserRegion] = useState<Region>(CASABLANCA_REGION);
  const [areaScore, setAreaScore] = useState<WalkabilityScore | null>(null);

  const requestLocation = useCallback(async (recenter = false) => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setPermissionDenied(true);
        return null;
      }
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
      setUserRegion(region);
      if (recenter) {
        mapRef.current?.animateToRegion(region, 450);
      }
      return region;
    } catch {
      return null;
    }
  }, []);

  const fetchReports = useCallback(async (coords?: { latitude: number; longitude: number }) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listReports(
        coords ? { lat: coords.latitude, lng: coords.longitude, radius: 10 } : undefined
      );
      setReports(data);
      const center = coords ?? CASABLANCA_REGION;
      const scoreData = await api.getScore(center.latitude, center.longitude, 3.0);
      setAreaScore(scoreData);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isOffline: err.isOffline });
      } else {
        setError({
          message: 'Impossible de charger les signalements.',
          isOffline: false,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const loc = await requestLocation(false);
      await fetchReports(loc ?? undefined);
    })();
  }, [fetchReports, requestLocation]);

  useFocusEffect(
    useCallback(() => {
      void fetchReports(permissionDenied ? undefined : userRegion);
    }, [fetchReports, permissionDenied, userRegion])
  );

  const filteredReports =
    selectedCategory === 'all'
      ? reports
      : reports.filter((r) => r.category === selectedCategory);

  const filters: { value: HazardCategory | 'all'; label: string }[] = [
    { value: 'all', label: 'Tous' },
    ...HAZARD_CATEGORIES.map((c) => ({ value: c.value, label: c.shortLabel })),
  ];

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={CASABLANCA_REGION}
        showsUserLocation={!permissionDenied}
        showsMyLocationButton={false}
        userInterfaceStyle={theme.isDark ? 'dark' : 'light'}
        accessibilityLabel="Carte des signalements piétons à Casablanca"
      >
        {filteredReports.map((report) => {
          if (!report.latitude && !report.longitude) return null;
          const color = getSeverityColor(report.severity);
          return (
            <Marker
              key={report.id}
              coordinate={{
                latitude: report.latitude,
                longitude: report.longitude,
              }}
              title={getCategoryLabel(report.category)}
              description={`Gravité : ${getSeverityLabel(report.severity)}`}
              accessibilityLabel={`${getCategoryLabel(report.category)}, gravité ${getSeverityLabel(
                report.severity
              )}`}
              onPress={() => router.push(`/report/${report.id}`)}
              onCalloutPress={() => router.push(`/report/${report.id}`)}
            >
              <View style={[styles.markerOuter, { borderColor: color }]}>
                <View style={[styles.markerInner, { backgroundColor: color }]} />
              </View>
            </Marker>
          );
        })}
      </MapView>

      {/* Top floating editorial card */}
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
                  DERB
                </Text>
                <Text style={[styles.tagline, { color: theme.textSubtle }]} allowFontScaling>
                  Casablanca · À hauteur de piéton
                </Text>
              </View>
            </View>

            <View
              style={[styles.statusPill, { backgroundColor: error ? theme.dangerSurface : theme.primarySoft }]}
              accessibilityLabel={error ? 'Hors ligne' : `${filteredReports.length} signalements`}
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
                {error ? 'Hors ligne' : `${filteredReports.length} actif${filteredReports.length > 1 ? 's' : ''}`}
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
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Filtrer par ${item.label}`}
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
              onRetry={() => void fetchReports(permissionDenied ? undefined : userRegion)}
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
              Localisation désactivée. Carte centrée sur Casablanca.
            </Text>
            <Pressable
              onPress={() => void requestLocation(true)}
              accessibilityRole="button"
              accessibilityLabel="Autoriser la localisation"
              style={styles.noticeAction}
            >
              <Text style={[styles.noticeActionText, { color: theme.primary }]} allowFontScaling>
                Activer
              </Text>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>

      {/* Bottom floating dock */}
      <View style={styles.bottomDock} pointerEvents="box-none">
        <View
          style={[
            styles.bottomCard,
            shadows.floating,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.bottomTitle, { color: theme.text }]} allowFontScaling>
              {loading
                ? 'Actualisation...'
                : areaScore
                  ? `Score ${areaScore.score}/100 · Confiance ${areaScore.confidence}%`
                  : `${filteredReports.length} signalement${filteredReports.length > 1 ? 's' : ''}`}
            </Text>
            <Text style={[styles.bottomSubtitle, { color: theme.textSubtle }]} allowFontScaling>
              Estimation basée sur les données disponibles
            </Text>
          </View>

          <View style={styles.fabRow}>
            <Pressable
              onPress={() => void fetchReports(permissionDenied ? undefined : userRegion)}
              accessibilityRole="button"
              accessibilityLabel="Actualiser les signalements"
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
                <AppIcon name="map" size={18} color={theme.text} />
              )}
            </Pressable>

            <Pressable
              onPress={() => {
                if (permissionDenied) {
                  void requestLocation(true);
                } else {
                  mapRef.current?.animateToRegion(userRegion, 450);
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Recentrer sur ma position"
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: theme.primary,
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
    minHeight: 36,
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
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bottomTitle: {
    fontSize: 15,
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
