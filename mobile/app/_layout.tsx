import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LanguageProvider, useI18n } from '../src/i18n';
import { AuthProvider } from '../src/auth';
import { useAppTheme } from '../src/theme';
import { ONBOARDING_STORAGE_KEY } from './onboarding';

function RootNavigator() {
  const theme = useAppTheme();
  const router = useRouter();
  const segments = useSegments();
  const { t, isRTL, isLoaded: langLoaded } = useI18n();

  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const completed = await SecureStore.getItemAsync(ONBOARDING_STORAGE_KEY);
        if (completed !== 'true') {
          setNeedsOnboarding(true);
        }
      } catch {
        setNeedsOnboarding(false);
      } finally {
        setOnboardingChecked(true);
      }
    })();
  }, []);

  const currentRoot = segments[0] as string | undefined;
  const ready = onboardingChecked && langLoaded;
  const redirectingToOnboarding = ready && needsOnboarding && currentRoot !== 'onboarding';

  useEffect(() => {
    if (!ready || !needsOnboarding) return;
    if (currentRoot === 'onboarding') {
      setNeedsOnboarding(false);
      return;
    }
    router.replace('/onboarding');
  }, [currentRoot, needsOnboarding, ready, router]);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, direction: isRTL ? 'rtl' : 'ltr', backgroundColor: theme.background }}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{
            headerShown: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="report/[id]"
          options={{
            title: t.headers.reportDetail,
            presentation: 'modal',
          }}
        />
      </Stack>
      {redirectingToOnboarding ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]} />
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}