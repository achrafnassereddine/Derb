import React, { useState } from 'react';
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
import { ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { radius, shadows, spacing, TOUCH_TARGET, useAppTheme } from '../../src/theme';
import { AppIcon } from '../../components/AppIcon';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ErrorBanner, LoadingView } from '../../components/StateViews';

export default function ProfileScreen() {
  const theme = useAppTheme();
  const { user, isLoading, login, register, logout, deleteAccount } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false); // Unchecked by default
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; isOffline: boolean } | null>(null);

  if (isLoading) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <LoadingView message="Vérification de votre session..." />
      </View>
    );
  }

  const handleSubmit = async () => {
    setError(null);
    if (mode === 'register' && !name.trim()) {
      setError({ message: 'Veuillez saisir votre nom.', isOffline: false });
      return;
    }
    if (!email.trim() || !password) {
      setError({
        message: 'Veuillez saisir votre e-mail et votre mot de passe.',
        isOffline: false,
      });
      return;
    }
    if (mode === 'register' && !consent) {
      setError({
        message: 'Veuillez accepter les conditions de confidentialité avant de créer un compte.',
        isOffline: false,
      });
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password, consent);
      }
      setPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isOffline: err.isOffline });
      } else {
        setError({ message: 'Impossible de finaliser l’authentification.', isOffline: false });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Supprimer le compte',
      'Votre compte sera supprimé. Vos signalements resteront anonymisés pour les statistiques.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setSubmitting(true);
              setError(null);
              try {
                await deleteAccount();
              } catch (err) {
                setError({
                  message:
                    err instanceof ApiError
                      ? err.message
                      : 'Impossible de supprimer le compte pour le moment.',
                  isOffline: err instanceof ApiError ? err.isOffline : false,
                });
              } finally {
                setSubmitting(false);
              }
            })();
          },
        },
      ]
    );
  };

  if (user) {
    return (
      <ScrollView
        style={[styles.root, { backgroundColor: theme.background }]}
        contentContainerStyle={styles.content}
      >
        {error ? <ErrorBanner message={error.message} isOffline={error.isOffline} /> : null}

        <View
          style={[
            styles.card,
            shadows.card,
            styles.profileHeader,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: theme.navy }]}>
            <Text style={styles.avatarText}>
              {user.name.trim().charAt(0).toUpperCase() || 'D'}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]} allowFontScaling>
            {user.name}
          </Text>
          <Text style={[styles.cardSubtitle, { color: theme.textSubtle }]} allowFontScaling>
            {user.email}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: theme.text }]} allowFontScaling>
            Confidentialité et données
          </Text>
          <Text style={[styles.bodyText, { color: theme.textMuted }]} allowFontScaling>
            La localisation est utilisée uniquement pendant l’ouverture de l’application, sans historique de déplacement. Votre jeton de session est conservé dans SecureStore.
          </Text>
          <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
          <Text style={[styles.bodyText, { color: theme.textSubtle }]} allowFontScaling>
            Conformité loi marocaine 09-08 (CNDP) : une revue juridique est nécessaire avant toute mise en production avec de vrais utilisateurs.
          </Text>
        </View>

        <PrimaryButton
          label="Se déconnecter"
          variant="secondary"
          onPress={() => void logout()}
        />

        <PrimaryButton
          label="Supprimer mon compte"
          variant="danger"
          loading={submitting}
          onPress={confirmDelete}
        />
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brandHero}>
          <View style={[styles.monogram, { backgroundColor: theme.navy }]}>
            <Text style={styles.monogramText}>D</Text>
          </View>
          <Text style={[styles.heroTitle, { color: theme.text }]} allowFontScaling>
            DERB
          </Text>
          <Text style={[styles.heroSubtitle, { color: theme.textSubtle }]} allowFontScaling>
            La ville, à hauteur de piéton.
          </Text>
        </View>

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View
            style={[
              styles.segment,
              { backgroundColor: theme.surfaceMuted },
            ]}
          >
            <Pressable
              onPress={() => {
                setMode('login');
                setError(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === 'login' }}
              style={[
                styles.segmentItem,
                mode === 'login' ? [{ backgroundColor: theme.surface }, shadows.card] : null,
              ]}
            >
              <Text
                style={[
                  styles.segmentLabel,
                  { color: mode === 'login' ? theme.text : theme.textSubtle },
                ]}
                allowFontScaling
              >
                Connexion
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setMode('register');
                setError(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === 'register' }}
              style={[
                styles.segmentItem,
                mode === 'register' ? [{ backgroundColor: theme.surface }, shadows.card] : null,
              ]}
            >
              <Text
                style={[
                  styles.segmentLabel,
                  { color: mode === 'register' ? theme.text : theme.textSubtle },
                ]}
                allowFontScaling
              >
                Inscription
              </Text>
            </Pressable>
          </View>

          {error ? <ErrorBanner message={error.message} isOffline={error.isOffline} /> : null}

          {mode === 'register' ? (
            <>
              <Text style={[styles.label, { color: theme.text }]} allowFontScaling>
                Nom complet
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Salma Benali"
                placeholderTextColor={theme.textSubtle}
                autoCapitalize="words"
                accessibilityLabel="Nom complet"
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceMuted, borderColor: theme.border, color: theme.text },
                ]}
              />
            </>
          ) : null}

          <Text style={[styles.label, { color: theme.text }]} allowFontScaling>
            Adresse e-mail
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="nom@exemple.ma"
            placeholderTextColor={theme.textSubtle}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Adresse e-mail"
            style={[
              styles.input,
              { backgroundColor: theme.surfaceMuted, borderColor: theme.border, color: theme.text },
            ]}
          />

          <Text style={[styles.label, { color: theme.text }]} allowFontScaling>
            Mot de passe
          </Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Minimum 8 caractères"
            placeholderTextColor={theme.textSubtle}
            secureTextEntry
            autoCapitalize="none"
            accessibilityLabel="Mot de passe"
            style={[
              styles.input,
              { backgroundColor: theme.surfaceMuted, borderColor: theme.border, color: theme.text },
            ]}
          />

          {mode === 'register' ? (
            <Pressable
              onPress={() => setConsent((prev) => !prev)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
              accessibilityLabel="J’accepte le traitement de mes données selon la politique de confidentialité"
              style={styles.consentRow}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: consent ? theme.primary : theme.border,
                    backgroundColor: consent ? theme.primary : theme.surface,
                  },
                ]}
              >
                {consent ? <AppIcon name="check" size={20} color={theme.primary} /> : null}
              </View>
              <Text style={[styles.consentText, { color: theme.textMuted }]} allowFontScaling>
                J’accepte le traitement de mes données pour la publication de signalements (la conformité à la loi 09-08 / CNDP devra être validée avant un lancement réel).
              </Text>
            </Pressable>
          ) : null}

          <PrimaryButton
            label={mode === 'login' ? 'Se connecter' : 'Créer un compte'}
            onPress={() => void handleSubmit()}
            loading={submitting}
            style={{ marginTop: spacing.xl }}
          />
        </View>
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
  brandHero: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  monogram: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  monogramText: {
    color: '#F8FAFC',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 3,
  },
  heroSubtitle: {
    fontSize: 14,
    marginTop: 4,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  profileHeader: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  avatarText: {
    color: '#F8FAFC',
    fontSize: 26,
    fontWeight: '700',
  },
  segment: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 4,
    marginBottom: spacing.lg,
  },
  segmentItem: {
    flex: 1,
    minHeight: TOUCH_TARGET - 4,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  cardSubtitle: {
    fontSize: 14,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  divider: {
    height: 1,
    marginVertical: spacing.md,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: spacing.md,
    marginBottom: spacing.xs + 2,
    letterSpacing: 0.2,
  },
  input: {
    minHeight: TOUCH_TARGET + 4,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginTop: spacing.lg,
    minHeight: TOUCH_TARGET,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    overflow: 'hidden',
  },
  consentText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
});
