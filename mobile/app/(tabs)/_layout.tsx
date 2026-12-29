import React from 'react';
import { Tabs } from 'expo-router';
import { AppIcon } from '../../components/AppIcon';
import { useAppTheme } from '../../src/theme';
import { useI18n } from '../../src/i18n';

export default function TabsLayout() {
  const theme = useAppTheme();
  const { t } = useI18n();

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: theme.background,
        },
        headerTitleStyle: {
          fontSize: 18,
          fontWeight: '700',
          letterSpacing: -0.3,
        },
        headerTintColor: theme.text,
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.borderSubtle,
          borderTopWidth: 1,
          minHeight: 64,
          paddingTop: 8,
          paddingBottom: 10,
        },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSubtle,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.3,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.map,
          headerShown: false,
          tabBarAccessibilityLabel: t.tabs.map,
          tabBarIcon: ({ color, size }) => <AppIcon name="map" size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="routes"
        options={{
          title: t.tabs.routes,
          headerTitle: t.headers.routes,
          tabBarAccessibilityLabel: t.headers.routes,
          tabBarIcon: ({ color, size }) => <AppIcon name="route" size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="report"
        options={{
          title: t.tabs.report,
          headerTitle: t.headers.report,
          tabBarAccessibilityLabel: t.headers.report,
          tabBarIcon: ({ color, size }) => <AppIcon name="plus" size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t.tabs.profile,
          headerTitle: t.headers.profile,
          tabBarAccessibilityLabel: t.headers.profile,
          tabBarIcon: ({ color, size }) => <AppIcon name="person" size={size - 3} color={color} />,
        }}
      />
    </Tabs>
  );
}