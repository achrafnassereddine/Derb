import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { getDateLocale, useI18n } from '../../src/i18n';
import { radius, shadows, spacing, useAppTheme } from '../../src/theme';
import {
  getSeverityColor,
  type HazardReport,
  type VoteChoice,
} from '../../src/types';
import { PrimaryButton } from '../../components/PrimaryButton';
import { EmptyView, ErrorBanner, LoadingView } from '../../components/StateViews';

export default function ReportDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useAppTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { t, language } = useI18n();

  const [report, setReport] = useState<HazardReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState<VoteChoice | null>(null);
  const [error, setError] = useState<{
    message: string;
    isOffline: boolean;
    status?: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const loadRequestIdRef = useRef(0);

  const load = useCallback(async () => {
    const reportId = Number(id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      setLoading(false);
      return;
    }
    const reqId = ++loadRequestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getReport(reportId);
      if (loadRequestIdRef.current !== reqId) return;
      setReport(data);
    } catch (err) {
      if (loadRequestIdRef.current !== reqId) return;
      setError({
        message: err instanceof ApiError ? err.message : t.detail.loadError,
        isOffline: err instanceof ApiError ? err.isOffline : false,
        status: err instanceof ApiError ? err.status : undefined,
      });
    } finally {
      if (loadRequestIdRef.current === reqId) setLoading(false);
    }
  }, [id, t.detail.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleVote = async (choice: VoteChoice) => {
    if (!report) return;
    if (!user) {
      router.push('/(tabs)/profile');
      return;
    }

    setVoting(choice);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.voteReport(report.id, choice);
      const nextVote: VoteChoice | null =
        res.user_vote !== undefined
          ? res.user_vote
          : report.user_vote === choice
            ? null
            : choice;

      setReport((prev) =>
        prev
          ? {
              ...prev,
              user_vote: nextVote,
              confirms_count: res.confirms_count ?? prev.confirms_count,
              disputes_count: res.disputes_count ?? prev.disputes_count,
            }
          : prev
      );

      if (nextVote === null) {
        setFeedback(t.detail.voteRemoved);
      } else if (nextVote === 'confirm') {
        setFeedback(t.detail.voteConfirmed);
      } else {
        setFeedback(t.detail.voteDisputed);
      }
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : t.detail.voteError,
        isOffline: err instanceof ApiError ? err.isOffline : false,
      });
    } finally {
      setVoting(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <LoadingView message={t.detail.loading} />
      </View>
    );
  }

  if (!report) {
    const isNotFound = !error || error.status === 404;
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <EmptyView
          title={
            isNotFound
              ? t.detail.notFound
              : error.isOffline
                ? t.common.offlineTitle
                : t.common.errorTitle
          }
          description={error?.message ?? t.detail.notFoundBody}
          actionLabel={t.common.retry}
          onAction={() => void load()}
        />
      </View>
    );
  }

  const isOwnReport = Boolean(user && report.user_id !== null && user.id === report.user_id);
  const isExpired = Boolean(report.expires_at && new Date(report.expires_at).getTime() <= Date.now());
  const effectiveStatus = isExpired ? 'expired' : (report.status ?? 'active');
  const isInactive = effectiveStatus !== 'active';

  const statusMeta = (() => {
    switch (effectiveStatus) {
      case 'resolved':
        return { label: t.detail.statusResolved, bg: theme.surfaceMuted, fg: theme.textMuted };
      case 'dismissed':
      case 'rejected':
        return { label: t.detail.statusRejected, bg: theme.dangerSurface, fg: theme.danger };
      case 'hidden':
        return { label: t.detail.statusHidden, bg: theme.surfaceMuted, fg: theme.textMuted };
      case 'expired':
        return { label: t.detail.statusExpired, bg: theme.surfaceMuted, fg: theme.textSubtle };
      default:
        return { label: t.detail.statusActive, bg: theme.primarySoft, fg: theme.primary };
    }
  })();

  const severityColor = getSeverityColor(report.severity);
  const confirms = report.confirms_count ?? 0;
  const disputes = report.disputes_count ?? 0;
  const totalVotes = confirms + disputes;
  const confirmRatio = totalVotes > 0 ? Math.round((confirms / totalVotes) * 100) : 0;
  const dateLocale = getDateLocale(language);

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
    >
      {error ? <ErrorBanner message={error.message} isOffline={error.isOffline} /> : null}

      {feedback ? (
        <View
          style={[
            styles.feedbackBox,
            { backgroundColor: theme.primarySoft, borderColor: theme.accent },
          ]}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          <Text style={[styles.feedbackText, { color: theme.primary }]} allowFontScaling>
            {feedback}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.miniMapCard,
          shadows.card,
          { borderColor: theme.borderSubtle, backgroundColor: theme.surface },
        ]}
      >
        <MapView
          key={`detail-map-${report.id}`}
          style={styles.miniMap}
          region={{
            latitude: report.latitude,
            longitude: report.longitude,
            latitudeDelta: 0.008,
            longitudeDelta: 0.008,
          }}
          scrollEnabled={false}
          zoomEnabled={false}
          pitchEnabled={false}
          rotateEnabled={false}
          userInterfaceStyle={theme.isDark ? 'dark' : 'light'}
          accessibilityLabel={t.detail.miniMapA11y}
        >
          <Marker coordinate={{ latitude: report.latitude, longitude: report.longitude }} tracksViewChanges={false}>
            <View style={[styles.markerOuter, { borderColor: severityColor }]}>
              <View style={[styles.markerInner, { backgroundColor: severityColor }]} />
            </View>
          </Marker>
        </MapView>
      </View>

      <View
        style={[
          styles.card,
          shadows.card,
          { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
        ]}
      >
        <View style={styles.badgeRow}>
          <View style={[styles.severityBadge, { backgroundColor: severityColor }]}>
            <Text style={styles.severityBadgeText} allowFontScaling>
              {t.severities[report.severity].toUpperCase()}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
            <Text style={[styles.statusBadgeText, { color: statusMeta.fg }]} allowFontScaling>
              {statusMeta.label}
            </Text>
          </View>
        </View>

        <Text style={[styles.title, { color: theme.text }]} allowFontScaling>
          {t.categories[report.category]}
        </Text>

        {report.note ? (
          <Text style={[styles.note, { color: theme.text }]} allowFontScaling>
            {report.note}
          </Text>
        ) : (
          <Text style={[styles.noteMuted, { color: theme.textSubtle }]} allowFontScaling>
            {t.detail.noNote}
          </Text>
        )}

        <View style={[styles.metaBlock, { borderTopColor: theme.borderSubtle }]}>
          <View style={styles.metaRow}>
            <Text style={[styles.metaLabel, { color: theme.textSubtle }]} allowFontScaling>
              {t.detail.reportedBy}
            </Text>
            <Text style={[styles.metaValue, { color: theme.text }]} allowFontScaling>
              {report.user?.name ?? t.detail.anonymous}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={[styles.metaLabel, { color: theme.textSubtle }]} allowFontScaling>
              {t.detail.coordinates}
            </Text>
            <Text style={[styles.metaValue, { color: theme.text }]} allowFontScaling>
              {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
            </Text>
          </View>
          {report.created_at ? (
            <View style={styles.metaRow}>
              <Text style={[styles.metaLabel, { color: theme.textSubtle }]} allowFontScaling>
                {t.detail.publishedOn}
              </Text>
              <Text style={[styles.metaValue, { color: theme.text }]} allowFontScaling>
                {new Date(report.created_at).toLocaleDateString(dateLocale)}
              </Text>
            </View>
          ) : null}
          {report.expires_at ? (
            <View style={styles.metaRow}>
              <Text style={[styles.metaLabel, { color: theme.textSubtle }]} allowFontScaling>
                {isExpired ? t.detail.expiredOn : t.detail.expiresOn}
              </Text>
              <Text
                style={[
                  styles.metaValue,
                  { color: isExpired ? theme.danger : theme.text },
                ]}
                allowFontScaling
              >
                {new Date(report.expires_at).toLocaleDateString(dateLocale)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View
        style={[
          styles.card,
          shadows.card,
          { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]} allowFontScaling>
          {t.detail.reliability}
        </Text>

        <View style={[styles.ratioTrack, { backgroundColor: theme.surfaceMuted }]}>
          {totalVotes > 0 ? (
            <View
              style={[
                styles.ratioFill,
                { width: `${confirmRatio}%`, backgroundColor: theme.primary },
              ]}
            />
          ) : null}
        </View>

        <View style={styles.countsRow}>
          <View style={[styles.countBox, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.countNum, { color: theme.primary }]} allowFontScaling>
              {confirms}
            </Text>
            <Text style={[styles.countLabel, { color: theme.textMuted }]} allowFontScaling>
              {t.detail.confirms}
            </Text>
          </View>
          <View style={[styles.countBox, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.countNum, { color: theme.danger }]} allowFontScaling>
              {disputes}
            </Text>
            <Text style={[styles.countLabel, { color: theme.textMuted }]} allowFontScaling>
              {t.detail.disputes}
            </Text>
          </View>
        </View>

        {isOwnReport ? (
          <Text style={[styles.ownNotice, { color: theme.textSubtle }]} allowFontScaling>
            {t.detail.ownReport}
          </Text>
        ) : isInactive ? (
          <Text style={[styles.ownNotice, { color: theme.textSubtle }]} allowFontScaling>
            {t.detail.inactiveReport}
          </Text>
        ) : !user ? (
          <PrimaryButton
            label={t.detail.signInToVote}
            variant="primary"
            onPress={() => router.push('/(tabs)/profile')}
          />
        ) : (
          <View style={styles.voteActions}>
            <PrimaryButton
              label={
                report.user_vote === 'confirm' ? `✓ ${t.detail.confirm}` : t.detail.confirm
              }
              variant={report.user_vote === 'dispute' ? 'secondary' : 'primary'}
              onPress={() => void handleVote('confirm')}
              loading={voting === 'confirm'}
              disabled={voting !== null && voting !== 'confirm'}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label={report.user_vote === 'dispute' ? `✓ ${t.detail.dispute}` : t.detail.dispute}
              variant={report.user_vote === 'dispute' ? 'danger' : 'secondary'}
              onPress={() => void handleVote('dispute')}
              loading={voting === 'dispute'}
              disabled={voting !== null && voting !== 'dispute'}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </View>

      <Text style={[styles.disclaimer, { color: theme.textSubtle }]} allowFontScaling>
        {t.detail.footer}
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
  miniMapCard: {
    height: 180,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  miniMap: {
    flex: 1,
  },
  markerOuter: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  markerInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  feedbackBox: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  feedbackText: {
    fontSize: 14,
    fontWeight: '600',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  severityBadge: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  severityBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  statusBadge: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: spacing.sm,
  },
  note: {
    fontSize: 15,
    lineHeight: 22,
  },
  noteMuted: {
    fontSize: 14,
    fontStyle: 'italic',
  },
  metaBlock: {
    borderTopWidth: 1,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  metaLabel: {
    fontSize: 13,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
  ratioTrack: {
    height: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  ratioFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  countsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  countBox: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  countNum: {
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  countLabel: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '600',
  },
  ownNotice: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  voteActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
});