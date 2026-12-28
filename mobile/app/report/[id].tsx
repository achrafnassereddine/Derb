import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { radius, shadows, spacing, useAppTheme } from '../../src/theme';
import {
  getCategoryLabel,
  getSeverityColor,
  getSeverityLabel,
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

  const [report, setReport] = useState<HazardReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState<VoteChoice | null>(null);
  const [error, setError] = useState<{ message: string; isOffline: boolean } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    const reportId = Number(id);
    if (!reportId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getReport(reportId);
      setReport(data);
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : 'Impossible de charger ce signalement.',
        isOffline: err instanceof ApiError ? err.isOffline : false,
      });
    } finally {
      setLoading(false);
    }
  }, [id]);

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
      setReport((prev) =>
        prev
          ? {
              ...prev,
              confirms_count: res.confirms_count ?? prev.confirms_count,
              disputes_count: res.disputes_count ?? prev.disputes_count,
            }
          : prev
      );
      setFeedback(
        choice === 'confirm'
          ? 'Votre vote de confirmation a été enregistré.'
          : 'Votre contestation a été enregistrée.'
      );
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : 'Impossible d’enregistrer votre vote.',
        isOffline: err instanceof ApiError ? err.isOffline : false,
      });
    } finally {
      setVoting(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <LoadingView message="Chargement du signalement..." />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <EmptyView
          title="Signalement introuvable"
          description={error?.message ?? 'Ce signalement a peut-être expiré ou été supprimé.'}
          actionLabel="Réessayer"
          onAction={() => void load()}
        />
      </View>
    );
  }

  const isOwnReport = Boolean(user && report.user_id !== null && user.id === report.user_id);
  const severityColor = getSeverityColor(report.severity);
  const confirms = report.confirms_count ?? 0;
  const disputes = report.disputes_count ?? 0;
  const totalVotes = confirms + disputes;
  const confirmRatio = totalVotes > 0 ? Math.round((confirms / totalVotes) * 100) : 0;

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
        >
          <Text style={[styles.feedbackText, { color: theme.primary }]} allowFontScaling>
            {feedback}
          </Text>
        </View>
      ) : null}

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
              {getSeverityLabel(report.severity).toUpperCase()}
            </Text>
          </View>
        </View>

        <Text style={[styles.title, { color: theme.text }]} allowFontScaling>
          {getCategoryLabel(report.category)}
        </Text>

        {report.note ? (
          <Text style={[styles.note, { color: theme.text }]} allowFontScaling>
            {report.note}
          </Text>
        ) : (
          <Text style={[styles.noteMuted, { color: theme.textSubtle }]} allowFontScaling>
            Aucune note complémentaire.
          </Text>
        )}

        <View style={[styles.metaBlock, { borderTopColor: theme.borderSubtle }]}>
          <View style={styles.metaRow}>
            <Text style={[styles.metaLabel, { color: theme.textSubtle }]} allowFontScaling>
              Coordonnées
            </Text>
            <Text style={[styles.metaValue, { color: theme.text }]} allowFontScaling>
              {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
            </Text>
          </View>
          {report.created_at ? (
            <View style={styles.metaRow}>
              <Text style={[styles.metaLabel, { color: theme.textSubtle }]} allowFontScaling>
                Publié le
              </Text>
              <Text style={[styles.metaValue, { color: theme.text }]} allowFontScaling>
                {new Date(report.created_at).toLocaleDateString('fr-FR')}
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
          Fiabilité communautaire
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
              Confirmations
            </Text>
          </View>
          <View style={[styles.countBox, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.countNum, { color: theme.danger }]} allowFontScaling>
              {disputes}
            </Text>
            <Text style={[styles.countLabel, { color: theme.textMuted }]} allowFontScaling>
              Contestations
            </Text>
          </View>
        </View>

        {isOwnReport ? (
          <Text style={[styles.ownNotice, { color: theme.textSubtle }]} allowFontScaling>
            Vous ne pouvez pas voter sur votre propre signalement.
          </Text>
        ) : (
          <View style={styles.voteActions}>
            <PrimaryButton
              label={user ? 'Confirmer' : 'Se connecter'}
              onPress={() => void handleVote('confirm')}
              loading={voting === 'confirm'}
              disabled={voting !== null && voting !== 'confirm'}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="Contester"
              variant="secondary"
              onPress={() => void handleVote('dispute')}
              loading={voting === 'dispute'}
              disabled={voting !== null && voting !== 'dispute'}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </View>

      <Text style={[styles.disclaimer, { color: theme.textSubtle }]} allowFontScaling>
        Estimation basée sur les données disponibles. Un vote par utilisateur, modifiable à tout moment.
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
