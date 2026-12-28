import React from 'react';
import { Tabs } from 'expo-router';
import { AppIcon } from '../../components/AppIcon';
import { useAppTheme } from '../../src/theme';

export default function TabsLayout() {
  const theme = useAppTheme();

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
          title: 'Carte',
          headerShown: false,
          tabBarAccessibilityLabel: 'Carte des signalements',
          tabBarIcon: ({ color, size }) => <AppIcon name="map" size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="routes"
        options={{
          title: 'Trajets',
          headerTitle: 'Itinéraires piétons',
          tabBarAccessibilityLabel: 'Itinéraires de démonstration',
          tabBarIcon: ({ color, size }) => <AppIcon name="route" size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="report"
        options={{
          title: 'Signaler',
          headerTitle: 'Nouveau signalement',
          tabBarAccessibilityLabel: 'Signaler un danger',
          tabBarIcon: ({ color, size }) => <AppIcon name="plus" size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Compte',
          headerTitle: 'Compte',
          tabBarAccessibilityLabel: 'Mon compte et confidentialité',
          tabBarIcon: ({ color, size }) => <AppIcon name="person" size={size - 3} color={color} />,
        }}
      />
    </Tabs>
  );
}
