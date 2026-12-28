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
  const mapRef = useRef<MapView | null>(null);

  const [nodes, setNodes] = useState<DemoNode[]>([]);
  const [fromId, setFromId] = useState<number | null>(null);
  const [toId, setToId] = useState<number | null>(null);
  const [comparison, setComparison] = useState<RouteComparison | null>(null);
  const [selected, setSelected] = useState<'comfortable' | 'fastest'>('comfortable');
  const [loadingNodes, setLoadingNodes] = useState(true);
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState<{ message: string; isOffline: boolean } | null>(null);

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
        message: err instanceof ApiError ? err.message : 'Impossible de charger le graphe de démonstration.',
        isOffline: err instanceof ApiError ? err.isOffline : false,
      });
    } finally {
      setLoadingNodes(false);
    }
  }, []);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  const compute = useCallback(async () => {
    if (!fromId || !toId || fromId === toId) {
      setError({
        message: 'Choisissez deux points différents pour calculer un itinéraire.',
        isOffline: false,
      });
      return;
    }

    setComputing(true);
    setError(null);
    try {
      const res = await api.getRoutes(fromId, toId);
      setComparison(res);
      const coords = res.comfortable.coordinates.map((c) => ({
        latitude: c.latitude,
        longitude: c.longitude,
      }));
      if (coords.length >= 2) {
        mapRef.current?.fitToCoordinates(coords, {
          edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
          animated: true,
        });
      }
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : 'Impossible de calculer les itinéraires.',
        isOffline: err instanceof ApiError ? err.isOffline : false,
      });
    } finally {
      setComputing(false);
    }
  }, [fromId, toId]);

  const renderRouteCard = (route: ComputedRoute, isSelected: boolean) => {
    const isComfort = route.type === 'comfortable';
    const accent = isComfort ? theme.primary : theme.navy;

    return (
      <Pressable
        key={route.type}
        onPress={() => setSelected(route.type)}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={`${route.label}, ${route.estimated_minutes} minutes, score ${route.score}, confiance ${route.confidence} pour cent`}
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
              {route.label}
            </Text>
          </View>
          <Text style={[styles.routeDuration, { color: theme.text }]} allowFontScaling>
            {route.estimated_minutes} min
          </Text>
        </View>

        <Text style={[styles.routeMeta, { color: theme.textSubtle }]} allowFontScaling>
          {route.distance_m} m · {route.hazards_count} signalement{route.hazards_count > 1 ? 's' : ''} sur le trajet
        </Text>

        <View style={styles.metricsRow}>
          <View style={[styles.metricBox, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.metricValue, { color: theme.primary }]} allowFontScaling>
              {route.score}/100
            </Text>
            <Text style={[styles.metricLabel, { color: theme.textMuted }]} allowFontScaling>
              Score
            </Text>
          </View>
          <View style={[styles.metricBox, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.metricValue, { color: theme.text }]} allowFontScaling>
              {route.confidence}%
            </Text>
            <Text style={[styles.metricLabel, { color: theme.textMuted }]} allowFontScaling>
              Confiance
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
        <LoadingView message="Chargement du graphe de démonstration..." />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Demo data badge */}
      <View
        style={[
          styles.demoBanner,
          { backgroundColor: theme.primarySoft, borderColor: theme.accent },
        ]}
      >
        <Text style={[styles.demoBadge, { color: theme.primary }]} allowFontScaling>
          DONNÉES DE DÉMONSTRATION
        </Text>
        <Text style={[styles.demoText, { color: theme.textMuted }]} allowFontScaling>
          Graphe piéton simplifié de Casablanca (Dijkstra). Estimation basée sur les données disponibles.
        </Text>
      </View>

      {error ? (
        <ErrorBanner message={error.message} isOffline={error.isOffline} onRetry={() => void loadGraph()} />
      ) : null}

      {/* Map preview */}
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
          accessibilityLabel="Aperçu des itinéraires piétons à Casablanca"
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
                title={`Départ : ${comparison.from.name}`}
              />
              <Marker
                coordinate={{
                  latitude: comparison.to.latitude,
                  longitude: comparison.to.longitude,
                }}
                pinColor={theme.primary}
                title={`Arrivée : ${comparison.to.name}`}
              />
            </>
          ) : null}
        </MapView>
      </View>

      {/* Pickers */}
      <View
        style={[
          styles.card,
          shadows.card,
          { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
        ]}
      >
        <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
          Départ
        </Text>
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
          Arrivée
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
          label="Comparer les itinéraires"
          onPress={() => void compute()}
          loading={computing}
          disabled={!fromId || !toId || fromId === toId}
          style={{ marginTop: spacing.lg }}
        />
      </View>

      {/* Route comparison cards */}
      {comparison ? (
        <View style={styles.resultsWrap}>
          {renderRouteCard(comparison.comfortable, selected === 'comfortable')}
          {renderRouteCard(comparison.fastest, selected === 'fastest')}
        </View>
      ) : null}

      <Text style={[styles.disclaimer, { color: theme.textSubtle }]} allowFontScaling>
        Estimation basée sur les données disponibles. Les données manquantes réduisent la confiance et ne sont jamais considérées comme favorables.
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
