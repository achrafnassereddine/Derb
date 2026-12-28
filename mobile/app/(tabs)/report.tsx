import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { api, ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { radius, shadows, spacing, TOUCH_TARGET, useAppTheme } from '../../src/theme';
import {
  HAZARD_CATEGORIES,
  SEVERITY_OPTIONS,
  type HazardCategory,
  type Severity,
} from '../../src/types';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ErrorBanner, PermissionDeniedView } from '../../components/StateViews';

export default function ReportScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { user } = useAuth();

  const [category, setCategory] = useState<HazardCategory>('broken_sidewalk');
  const [severity, setSeverity] = useState<Severity>('medium');
  const [note, setNote] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; isOffline: boolean } | null>(null);

  const fetchLocation = useCallback(async () => {
    setLocLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setPermissionDenied(true);
        setCoords(null);
        return;
      }
      setPermissionDenied(false);
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
    } catch {
      setError({
        message: 'Impossible de récupérer votre position actuelle.',
        isOffline: false,
      });
    } finally {
      setLocLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLocation();
  }, [fetchLocation]);

  const handleSubmit = async () => {
    if (!user) {
      router.push('/(tabs)/profile');
      return;
    }
    if (!coords) {
      Alert.alert('Position requise', 'Veuillez activer la localisation avant de signaler.');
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
      Alert.alert('Signalement envoyé', 'Merci pour votre contribution à la carte piétonne.', [
        { text: 'Voir la carte', onPress: () => router.push('/(tabs)') },
      ]);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isOffline: err.isOffline });
      } else {
        setError({ message: 'Erreur lors de l’envoi du signalement.', isOffline: false });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (permissionDenied) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <PermissionDeniedView
          title="Localisation nécessaire"
          description="DERB utilise votre position uniquement pendant l’utilisation de l’application pour situer le signalement. Aucun historique de déplacement n’est enregistré."
          onRetry={() => void fetchLocation()}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.intro, { color: theme.textMuted }]} allowFontScaling>
          Aidez les piétons de Casablanca en signalant un obstacle sur votre parcours.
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
              Connexion requise
            </Text>
            <Text style={[styles.cardBody, { color: theme.textMuted }]} allowFontScaling>
              Connectez-vous ou créez un compte pour publier un signalement.
            </Text>
            <PrimaryButton
              label="Aller à mon compte"
              onPress={() => router.push('/(tabs)/profile')}
              style={{ marginTop: spacing.md }}
            />
          </View>
        ) : null}

        {error ? <ErrorBanner message={error.message} isOffline={error.isOffline} /> : null}

        {/* Step 01: Category */}
        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.stepHeader}>
            <Text style={[styles.stepNumber, { color: theme.accent }]}>01</Text>
            <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
              Nature du problème
            </Text>
          </View>
          <View style={styles.chipGrid}>
            {HAZARD_CATEGORIES.map((item) => {
              const active = category === item.value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setCategory(item.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={item.label}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.navy : theme.surfaceMuted,
                      borderColor: active ? theme.navy : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[styles.chipLabel, { color: active ? '#FFFFFF' : theme.text }]}
                    allowFontScaling
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Step 02: Severity */}
        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.stepHeader}>
            <Text style={[styles.stepNumber, { color: theme.accent }]}>02</Text>
            <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
              Niveau de gravité
            </Text>
          </View>
          <View style={styles.severityRow}>
            {SEVERITY_OPTIONS.map((item) => {
              const active = severity === item.value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setSeverity(item.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={`Gravité ${item.label}`}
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
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Step 03: Note */}
        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.stepHeader}>
            <Text style={[styles.stepNumber, { color: theme.accent }]}>03</Text>
            <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
              Précisions (facultatif)
            </Text>
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={500}
            multiline
            placeholder="Décrivez brièvement ce que vous observez."
            placeholderTextColor={theme.textSubtle}
            accessibilityLabel="Note descriptive facultative"
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
              },
            ]}
          />
          <Text style={[styles.helperText, { color: theme.textSubtle }]} allowFontScaling>
            {note.length} / 500
          </Text>
        </View>

        {/* Step 04: Location */}
        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={styles.stepHeader}>
            <Text style={[styles.stepNumber, { color: theme.accent }]}>04</Text>
            <Text style={[styles.sectionLabel, { color: theme.text }]} allowFontScaling>
              Position actuelle
            </Text>
          </View>
          <View style={styles.locationRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.locationValue, { color: theme.text }]} allowFontScaling>
                {locLoading
                  ? 'Localisation en cours...'
                  : coords
                    ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
                    : 'Position indisponible'}
              </Text>
              <Text style={[styles.locationHint, { color: theme.textSubtle }]} allowFontScaling>
                Aucun historique de déplacement conservé.
              </Text>
            </View>
            <PrimaryButton
              label="Actualiser"
              variant="secondary"
              loading={locLoading}
              onPress={() => void fetchLocation()}
            />
          </View>
        </View>

        <PrimaryButton
          label={user ? 'Publier le signalement' : 'Se connecter pour publier'}
          onPress={() => void handleSubmit()}
          loading={submitting}
          disabled={Boolean(user) && !coords}
          style={{ marginTop: spacing.sm }}
        />

        <Text style={[styles.disclaimer, { color: theme.textSubtle }]} allowFontScaling>
          Les signalements expirent automatiquement afin de refléter l’état réel des rues.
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
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  locationValue: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  locationHint: {
    fontSize: 12,
    marginTop: 2,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
});
