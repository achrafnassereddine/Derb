import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useFocusEffect, useRouter } from 'expo-router';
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
  type ComputedRoute,
  type DemoNode,
  type RouteComparison,
  type RouteHazard,
} from '../../src/types';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ErrorBanner, LoadingView } from '../../components/StateViews';

export default function RoutesScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { t } = useI18n();
  const mapRef = useRef<MapView | null>(null);
  const hasInitializedRef = useRef(false);
  const fromIdRef = useRef<number | null>(null);
  const toIdRef = useRef<number | null>(null);

  const [nodes, setNodes] = useState<DemoNode[]>([]);
  const [fromId, setFromId] = useState<number | null>(null);
  const [toId, setToId] = useState<number | null>(null);
  const [comparison, setComparison] = useState<RouteComparison | null>(null);
  const [selected, setSelected] = useState<'comfortable' | 'fastest'>('comfortable');
  const [loadingNodes, setLoadingNodes] = useState(true);
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState<{
    message: string;
    isOffline: boolean;
    source: 'graph' | 'compute';
  } | null>(null);

  fromIdRef.current = fromId;
  toIdRef.current = toId;

  const fitMapToComparison = useCallback((res: RouteComparison) => {
    const fastPath = res.fastest.path && res.fastest.path.length >= 2
      ? res.fastest.path
      : res.fastest.coordinates;
    const comfortPath = res.comfortable.path && res.comfortable.path.length >= 2
      ? res.comfortable.path
      : res.comfortable.coordinates;

    const allCoords = [...comfortPath, ...fastPath].map((c) => ({
      latitude: c.latitude,
      longitude: c.longitude,
    }));

    if (allCoords.length >= 2) {
      setTimeout(() => {
        mapRef.current?.fitToCoordinates(allCoords, {
          edgePadding: { top: 44, right: 44, bottom: 44, left: 44 },
          animated: true,
        });
      }, 60);
    }
  }, []);

  const computeForPair = useCallback(
    async (f: number, dest: number, silent = false) => {
      if (f === dest) {
        if (!silent) {
          setError({
            message: t.routes.sameNodeError,
            isOffline: false,
            source: 'compute',
          });
        }
        return;
      }

      if (!silent) setComputing(true);
      setError(null);
      try {
        const res = await api.getRoutes(f, dest);
        setComparison(res);
        if (!silent) {
          fitMapToComparison(res);
        }
      } catch (err) {
        setError({
          message: err instanceof ApiError ? err.message : t.routes.computeError,
          isOffline: err instanceof ApiError ? err.isOffline : false,
          source: 'compute',
        });
      } finally {
        if (!silent) setComputing(false);
      }
    },
    [fitMapToComparison, t.routes.computeError, t.routes.sameNodeError]
  );

  const loadGraph = useCallback(async () => {
    setLoadingNodes(true);
    setError(null);
    try {
      const data = await api.getDemoGraph();
      setNodes(data.nodes);
      if (data.nodes.length >= 2) {
        const preferredFrom = data.nodes.find((n) => n.code === 'mohammed_v');
        const first = preferredFrom?.id ?? data.nodes[0].id;
        const preferredTo = data.nodes.find((n) => n.code === 'marche_central' && n.id !== first);
        const fallbackTo =
          data.nodes.find((n, idx) => idx === Math.min(5, data.nodes.length - 1) && n.id !== first) ??
          data.nodes.find((n) => n.id !== first) ??
          data.nodes[0];
        const last = preferredTo?.id ?? fallbackTo.id;
        setFromId(first);
        setToId(last);
        fromIdRef.current = first;
        toIdRef.current = last;
        await computeForPair(first, last, false);
        hasInitializedRef.current = true;
      }
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : t.routes.loadGraphError,
        isOffline: err instanceof ApiError ? err.isOffline : false,
        source: 'graph',
      });
    } finally {
      setLoadingNodes(false);
    }
  }, [computeForPair, t.routes.loadGraphError]);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  useFocusEffect(
    useCallback(() => {
      if (!hasInitializedRef.current) return;
      const f = fromIdRef.current;
      const dest = toIdRef.current;
      if (f && dest && f !== dest) {
        void computeForPair(f, dest, true);
      }
    }, [computeForPair])
  );

  const compute = useCallback(() => {
    if (!fromId || !toId) return;
    void computeForPair(fromId, toId, false);
  }, [computeForPair, fromId, toId]);

  const handleSwap = () => {
    if (!fromId || !toId) return;
    const nextFrom = toId;
    const nextTo = fromId;
    setFromId(nextFrom);
    setToId(nextTo);
    void computeForPair(nextFrom, nextTo, false);
  };

  const mapHazards = useMemo(() => {
    if (!comparison) return [] as { hazard: RouteHazard; avoided: boolean }[];
    const comfortableIds = new Set((comparison.comfortable.hazards ?? []).map((h) => h.id));
    const byId = new Map<number, { hazard: RouteHazard; avoided: boolean }>();

    for (const h of comparison.fastest.hazards ?? []) {
      byId.set(h.id, { hazard: h, avoided: !comfortableIds.has(h.id) });
    }
    for (const h of comparison.comfortable.hazards ?? []) {
      if (!byId.has(h.id)) {
        byId.set(h.id, { hazard: h, avoided: false });
      }
    }
    return Array.from(byId.values());
  }, [comparison]);

  const fastestStroke = theme.isDark ? '#CBD5E1' : theme.navy;

  const renderRouteCard = (route: ComputedRoute, isSelected: boolean) => {
    const isComfort = route.type === 'comfortable';
    const accent = isComfort ? theme.primary : fastestStroke;
    const routeTitle = isComfort ? t.routes.comfortable : t.routes.fastest;
    const stopsText = route.coordinates.map((c) => c.name).join(' → ');

    return (
      <Pressable
        key={route.type}
        onPress={() => setSelected(route.type)}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={`${routeTitle}, ${route.estimated_minutes} ${t.routes.minutesShort}, ${t.map.score} ${route.score}, ${t.map.confidence} ${route.confidence}%`}
        style={[
          styles.routeCard,
          shadows.card,
          {
            backgroundColor: theme.surface,
            borderColor: isSelected ? accent : theme.borderSubtle,
            borderWidth: isSelected ? 2 : 1,
          },
        ]}
      >
        <View style={styles.routeCardHeader}>
          <View style={styles.routeTitleRow}>
            <View style={[styles.routeDot, { backgroundColor: accent }]} />
            <Text style={[styles.routeTitle, { color: theme.text }]} allowFontScaling>
              {routeTitle}
            </Text>
          </View>
          <Text style={[styles.routeDuration, { color: theme.text }]} allowFontScaling>
            {route.estimated_minutes} {t.routes.minutesShort}
          </Text>
        </View>

        <Text style={[styles.routeMeta, { color: theme.textSubtle }]} allowFontScaling>
          {route.distance_m} m · {route.hazards_count} {t.routes.hazardsOnRoute}
        </Text>

        {isSelected && stopsText ? (
          <View style={[styles.stopsBox, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.stopsLabel, { color: theme.textSubtle }]} allowFontScaling>
              {t.routes.steps}
            </Text>
            <Text style={[styles.stopsText, { color: theme.textMuted }]} allowFontScaling>
              {stopsText}
            </Text>
          </View>
        ) : null}

        <View style={styles.metricsRow}>
          <View style={[styles.metricBox, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.metricValue, { color: theme.primary }]} allowFontScaling>
              {route.score}/100
            </Text>
            <Text style={[styles.metricLabel, { color: theme.textMuted }]} allowFontScaling>
              {t.map.score}
            </Text>
          </View>
          <View style={[styles.metricBox, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.metricValue, { color: theme.text }]} allowFontScaling>
              {route.confidence}%
            </Text>
            <Text style={[styles.metricLabel, { color: theme.textMuted }]} allowFontScaling>
              {t.map.confidence}
            </Text>
          </View>
        </View>

        <View style={[styles.confTrack, { backgroundColor: theme.surfaceMuted }]}>
          <View
            style={[
              styles.confFill,
              { width: `${route.confidence}%`, backgroundColor: theme.accent },
            ]}
          />
        </View>
      </Pressable>
    );
  };

  if (loadingNodes) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <LoadingView message={t.routes.loadingGraph} />
      </View>
    );
  }

  const fastestCoords = comparison
    ? (comparison.fastest.path && comparison.fastest.path.length >= 2
        ? comparison.fastest.path
        : comparison.fastest.coordinates
      ).map((c) => ({ latitude: c.latitude, longitude: c.longitude }))
    : [];

  const comfortableCoords = comparison
    ? (comparison.comfortable.path && comparison.comfortable.path.length >= 2
        ? comparison.comfortable.path
        : comparison.comfortable.coordinates
      ).map((c) => ({ latitude: c.latitude, longitude: c.longitude }))
    : [];

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.demoBanner,
          { backgroundColor: theme.primarySoft, borderColor: theme.accent },
        ]}
      >
        <Text style={[styles.demoBadge, { color: theme.primary }]} allowFontScaling>
          {t.common.demoBadge}
        </Text>
        <Text style={[styles.demoText, { color: theme.textMuted }]} allowFontScaling>
          {t.common.demoSubtitle} {t.common.disclaimer}.
        </Text>
      </View>

      {error ? (
        <ErrorBanner
          message={error.message}
          isOffline={error.isOffline}
          onRetry={() => void (error.source === 'graph' ? loadGraph() : compute())}
        />
      ) : null}

      <View
        style={[
          styles.mapCard,
          shadows.card,
          { borderColor: theme.borderSubtle, backgroundColor: theme.surface },
        ]}
      >
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={CASABLANCA_REGION}
          userInterfaceStyle={theme.isDark ? 'dark' : 'light'}
          accessibilityLabel={t.routes.mapA11y}
        >
          {comparison ? (
            <>
              <Polyline
                coordinates={fastestCoords}
                strokeColor={selected === 'fastest' ? fastestStroke : '#94A3B8'}
                strokeWidth={selected === 'fastest' ? 5 : 3}
                lineDashPattern={[6, 5]}
              />
              <Polyline
                coordinates={comfortableCoords}
                strokeColor={selected === 'comfortable' ? theme.primary : theme.accent}
                strokeWidth={selected === 'comfortable' ? 5 : 3}
              />
              {mapHazards.map(({ hazard, avoided }) => {
                const color = getSeverityColor(hazard.severity);
                return (
                  <Marker
                    key={`route-hazard-${hazard.id}`}
                    coordinate={{ latitude: hazard.latitude, longitude: hazard.longitude }}
                    title={t.categories[hazard.category]}
                    description={avoided ? t.routes.hazardAvoided : t.routes.hazardOnRoute}
                    onPress={() => router.push(`/report/${hazard.id}`)}
                    onCalloutPress={() => router.push(`/report/${hazard.id}`)}
                  >
                    <View style={[styles.hazardOuter, { borderColor: color }]}>
                      <View style={[styles.hazardInner, { backgroundColor: color }]} />
                    </View>
                  </Marker>
                );
              })}
              <Marker
                coordinate={{
                  latitude: comparison.from.latitude,
                  longitude: comparison.from.longitude,
                }}
                pinColor={theme.isDark ? '#64748B' : theme.navy}
                title={`${t.routes.startMarker} : ${comparison.from.name}`}
              />
              <Marker
                coordinate={{
                  latitude: comparison.to.latitude,
                  longitude: comparison.to.longitude,
                }}
                pinColor={theme.primary}
                title={`${t.routes.endMarker} : ${comparison.to.name}`}
              />
            </>
          ) : null}
        </MapView>
      </View>

      <View
        style={[
          styles.card,
          shadows.card,
          { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
        ]}
      >
        <View style={styles.pickerHeader}>
          <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
            {t.routes.from}
          </Text>
          <Pressable
            onPress={handleSwap}
            accessibilityRole="button"
            accessibilityLabel={t.routes.swap}
            style={[styles.swapChip, { backgroundColor: theme.surfaceMuted }]}
          >
            <Text style={[styles.swapText, { color: theme.primary }]} allowFontScaling>
              {t.routes.swap}
            </Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.nodeRow}>
          {nodes.map((node) => {
            const active = fromId === node.id;
            return (
              <Pressable
                key={`from-${node.id}`}
                onPress={() => setFromId(node.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                style={[
                  styles.nodeChip,
                  {
                    backgroundColor: active ? theme.navy : theme.surfaceMuted,
                    borderColor: active ? fastestStroke : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.nodeChipText,
                    { color: active ? '#FFFFFF' : theme.text },
                  ]}
                  allowFontScaling
                >
                  {node.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={[styles.sectionLabel, { color: theme.text, marginTop: spacing.md }]} allowFontScaling>
          {t.routes.to}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.nodeRow}>
          {nodes.map((node) => {
            const active = toId === node.id;
            return (
              <Pressable
                key={`to-${node.id}`}
                onPress={() => setToId(node.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                style={[
                  styles.nodeChip,
                  {
                    backgroundColor: active ? theme.primaryFill : theme.surfaceMuted,
                    borderColor: active ? theme.primaryFill : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[styles.nodeChipText, { color: active ? '#FFFFFF' : theme.text }]}
                  allowFontScaling
                >
                  {node.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <PrimaryButton
          label={t.routes.compare}
          onPress={compute}
          loading={computing}
          disabled={!fromId || !toId || fromId === toId}
          style={{ marginTop: spacing.lg }}
        />
      </View>

      {comparison ? (
        <View style={styles.resultsWrap}>
          {renderRouteCard(comparison.comfortable, selected === 'comfortable')}
          {renderRouteCard(comparison.fastest, selected === 'fastest')}
        </View>
      ) : null}

      <Text style={[styles.disclaimer, { color: theme.textSubtle }]} allowFontScaling>
        {t.common.disclaimerFull}
      </Text>
    </ScrollView>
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
  demoBanner: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  demoBadge: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  demoText: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  mapCard: {
    height: 250,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  hazardOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  hazardInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  swapChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  swapText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: spacing.sm,
    letterSpacing: 0.2,
  },
  nodeRow: {
    gap: spacing.sm,
  },
  nodeChip: {
    minHeight: TOUCH_TARGET - 4,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    justifyContent: 'center',
  },
  nodeChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  resultsWrap: {
    gap: spacing.md,
  },
  routeCard: {
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  routeCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  routeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  routeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  routeTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  routeDuration: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  routeMeta: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: spacing.md,
  },
  stopsBox: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
    gap: 2,
  },
  stopsLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stopsText: {
    fontSize: 12,
    lineHeight: 17,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  metricBox: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  confTrack: {
    height: 5,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  confFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
});