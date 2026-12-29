import React, { useRef, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useI18n } from '../../src/i18n';
import { radius, shadows, spacing, TOUCH_TARGET, useAppTheme } from '../../src/theme';
import { AppIcon } from '../../components/AppIcon';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ErrorBanner, LoadingView } from '../../components/StateViews';

export default function ProfileScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { t, isRTL } = useI18n();
  const { user, isLoading, sessionOffline, login, register, logout, deleteAccount, refreshUser } =
    useAuth();
  const emailRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; isOffline: boolean } | null>(null);

  if (isLoading) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <LoadingView message={t.profile.verifying} />
      </View>
    );
  }

  const handleSubmit = async () => {
    setError(null);
    if (mode === 'register' && !name.trim()) {
      setError({ message: t.profile.missingName, isOffline: false });
      return;
    }
    if (!email.trim() || !password) {
      setError({
        message: t.profile.missingCredentials,
        isOffline: false,
      });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError({
        message: t.profile.invalidEmail,
        isOffline: false,
      });
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError({
        message: t.profile.passwordTooShort,
        isOffline: false,
      });
      return;
    }
    if (mode === 'register' && !consent) {
      setError({
        message: t.profile.missingConsent,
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
      setConsent(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, isOffline: err.isOffline });
      } else {
        setError({ message: t.profile.authError, isOffline: false });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(t.profile.deleteConfirmTitle, t.profile.deleteConfirmBody, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.delete,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setSubmitting(true);
            setError(null);
            try {
              await deleteAccount();
            } catch (err) {
              setError({
                message: err instanceof ApiError ? err.message : t.profile.deleteError,
                isOffline: err instanceof ApiError ? err.isOffline : false,
              });
            } finally {
              setSubmitting(false);
            }
          })();
        },
      },
    ]);
  };

  const languageCard = (
    <View
      style={[
        styles.card,
        shadows.card,
        { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
      ]}
    >
      <Text style={[styles.sectionTitle, { color: theme.text }]} allowFontScaling>
        {t.common.language}
      </Text>
      <LanguageSwitcher />
    </View>
  );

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

        {languageCard}

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: theme.text }]} allowFontScaling>
            {t.profile.privacyTitle}
          </Text>
          <Text style={[styles.bodyText, { color: theme.textMuted }]} allowFontScaling>
            {t.profile.privacyBody1}
          </Text>
          <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
          <Text style={[styles.bodyText, { color: theme.textSubtle }]} allowFontScaling>
            {t.profile.privacyBody2}
          </Text>
        </View>

        <PrimaryButton
          label={t.profile.replayOnboarding}
          variant="ghost"
          onPress={() => router.push('/onboarding')}
        />

        <PrimaryButton
          label={t.profile.logout}
          variant="secondary"
          onPress={() => void logout()}
        />

        <PrimaryButton
          label={t.profile.deleteAccount}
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
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {sessionOffline ? (
          <ErrorBanner
            message={t.profile.sessionOfflineNotice}
            isOffline
            onRetry={() => void refreshUser()}
          />
        ) : null}

        <View style={styles.brandHero}>
          <View style={[styles.monogram, { backgroundColor: theme.navy }]}>
            <Text style={styles.monogramText}>D</Text>
          </View>
          <Text style={[styles.heroTitle, { color: theme.text }]} allowFontScaling>
            {t.brand}
          </Text>
          <Text style={[styles.heroSubtitle, { color: theme.textSubtle }]} allowFontScaling>
            {t.heroSubtitle}
          </Text>
        </View>

        {languageCard}

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={[styles.segment, { backgroundColor: theme.surfaceMuted }]}>
            <Pressable
              onPress={() => {
                setMode('login');
                setError(null);
                setConsent(false);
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
                {t.profile.login}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setMode('register');
                setError(null);
                setConsent(false);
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
                {t.profile.register}
              </Text>
            </Pressable>
          </View>

          {error ? <ErrorBanner message={error.message} isOffline={error.isOffline} /> : null}

          {mode === 'register' ? (
            <>
              <Text style={[styles.label, { color: theme.text }]} allowFontScaling>
                {t.profile.fullName}
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={t.profile.fullNamePlaceholder}
                placeholderTextColor={theme.textSubtle}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
                onSubmitEditing={() => emailRef.current?.focus()}
                accessibilityLabel={t.profile.fullName}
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
            </>
          ) : null}

          <Text style={[styles.label, { color: theme.text }]} allowFontScaling>
            {t.profile.email}
          </Text>
          <TextInput
            ref={emailRef}
            value={email}
            onChangeText={setEmail}
            placeholder="nom@exemple.ma"
            placeholderTextColor={theme.textSubtle}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            accessibilityLabel={t.profile.email}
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

          <Text style={[styles.label, { color: theme.text }]} allowFontScaling>
            {t.profile.password}
          </Text>
          <View
            style={[
              styles.passwordWrap,
              { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
            ]}
          >
            <TextInput
              ref={passwordRef}
              value={password}
              onChangeText={setPassword}
              placeholder={t.profile.passwordPlaceholder}
              placeholderTextColor={theme.textSubtle}
              secureTextEntry={!showPassword}
              autoCorrect={false}
              autoCapitalize="none"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              textContentType={mode === 'register' ? 'newPassword' : 'password'}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (mode === 'login' || consent) void handleSubmit();
              }}
              accessibilityLabel={t.profile.password}
              style={[
                styles.passwordInput,
                {
                  color: theme.text,
                  textAlign: isRTL ? 'right' : 'left',
                },
              ]}
            />
            <Pressable
              onPress={() => setShowPassword((prev) => !prev)}
              accessibilityRole="button"
              accessibilityState={{ selected: showPassword }}
              accessibilityLabel={showPassword ? t.common.hidePassword : t.common.showPassword}
              style={styles.passwordToggle}
            >
              <Text style={[styles.passwordToggleText, { color: theme.primary }]} allowFontScaling>
                {showPassword ? t.common.hidePassword : t.common.showPassword}
              </Text>
            </Pressable>
          </View>

          {mode === 'register' ? (
            <Pressable
              onPress={() => setConsent((prev) => !prev)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
              accessibilityLabel={t.profile.consent}
              style={styles.consentRow}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: consent ? theme.primaryFill : theme.border,
                    backgroundColor: consent ? theme.primaryFill : theme.surface,
                  },
                ]}
              >
                {consent ? <AppIcon name="check" size={16} color="#FFFFFF" /> : null}
              </View>
              <Text style={[styles.consentText, { color: theme.textMuted }]} allowFontScaling>
                {t.profile.consent}
              </Text>
            </Pressable>
          ) : null}

          <PrimaryButton
            label={mode === 'login' ? t.profile.signIn : t.profile.createAccount}
            onPress={() => void handleSubmit()}
            loading={submitting}
            style={{ marginTop: spacing.xl }}
          />
        </View>

        <PrimaryButton
          label={t.profile.replayOnboarding}
          variant="ghost"
          onPress={() => router.push('/onboarding')}
        />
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
  passwordWrap: {
    minHeight: TOUCH_TARGET + 4,
    borderWidth: 1,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    minHeight: TOUCH_TARGET + 2,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  passwordToggle: {
    minHeight: TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  passwordToggleText: {
    fontSize: 13,
    fontWeight: '700',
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