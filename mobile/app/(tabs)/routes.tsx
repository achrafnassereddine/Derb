import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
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
import type { ComputedRoute, DemoNode, RouteComparison } from '../../src/types';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ErrorBanner, LoadingView } from '../../components/StateViews';

export default function RoutesScreen() {
  const theme = useAppTheme();
  const { t } = useI18n();
  const mapRef = useRef<MapView | null>(null);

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

  const loadGraph = useCallback(async () => {
    setLoadingNodes(true);
    setError(null);
    try {
      const data = await api.getDemoGraph();
      setNodes(data.nodes);
      if (data.nodes.length >= 2) {
        const first = data.nodes[0].id;
        const last = data.nodes[Math.min(5, data.nodes.length - 1)].id;
        setFromId(first);
        setToId(last);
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
  }, [t.routes.loadGraphError]);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  const compute = useCallback(async () => {
    if (!fromId || !toId || fromId === toId) {
      setError({
        message: t.routes.sameNodeError,
        isOffline: false,
        source: 'compute',
      });
      return;
    }

    setComputing(true);
    setError(null);
    try {
      const res = await api.getRoutes(fromId, toId);
      setComparison(res);
      const allCoords = [
        ...res.comfortable.coordinates,
        ...res.fastest.coordinates,
      ].map((c) => ({
        latitude: c.latitude,
        longitude: c.longitude,
      }));
      if (allCoords.length >= 2) {
        mapRef.current?.fitToCoordinates(allCoords, {
          edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
          animated: true,
        });
      }
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : t.routes.computeError,
        isOffline: err instanceof ApiError ? err.isOffline : false,
        source: 'compute',
      });
    } finally {
      setComputing(false);
    }
  }, [fromId, toId, t.routes.computeError, t.routes.sameNodeError]);

  const handleSwap = () => {
    setFromId(toId);
    setToId(fromId);
    setComparison(null);
  };

  const renderRouteCard = (route: ComputedRoute, isSelected: boolean) => {
    const isComfort = route.type === 'comfortable';
    const accent = isComfort ? theme.primary : theme.navy;
    const routeTitle = isComfort ? t.routes.comfortable : t.routes.fastest;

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
                coordinates={comparison.fastest.coordinates.map((c) => ({
                  latitude: c.latitude,
                  longitude: c.longitude,
                }))}
                strokeColor={selected === 'fastest' ? theme.navy : '#94A3B8'}
                strokeWidth={selected === 'fastest' ? 5 : 3}
                lineDashPattern={[6, 5]}
              />
              <Polyline
                coordinates={comparison.comfortable.coordinates.map((c) => ({
                  latitude: c.latitude,
                  longitude: c.longitude,
                }))}
                strokeColor={selected === 'comfortable' ? theme.primary : theme.accent}
                strokeWidth={selected === 'comfortable' ? 5 : 3}
              />
              <Marker
                coordinate={{
                  latitude: comparison.from.latitude,
                  longitude: comparison.from.longitude,
                }}
                pinColor={theme.navy}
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
                    borderColor: active ? theme.navy : 'transparent',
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
                    backgroundColor: active ? theme.primary : theme.surfaceMuted,
                    borderColor: active ? theme.primary : 'transparent',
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
          onPress={() => void compute()}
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
    height: 230,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  map: {
    flex: 1,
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
    borderWidth: 1,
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