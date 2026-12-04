import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { migrateDbIfNeeded } from '../db/migrations';
import { SettingsProvider, useSettings } from '../settings/SettingsProvider';

function RootStack() {
  const { settings } = useSettings();
  const { t } = useTranslation();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!settings.onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={settings.onboarded}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Screen name="legal" options={{ headerShown: true, title: t('legal.title') }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="mitaigo.db" onInit={migrateDbIfNeeded}>
      <SettingsProvider>
        <StatusBar style="auto" />
        <RootStack />
      </SettingsProvider>
    </SQLiteProvider>
  );
}
