import { Redirect, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, type ColorValue } from 'react-native';

import { useSettings } from '../../settings/SettingsProvider';
import { useTheme } from '../../ui/theme';

function icon(glyph: string) {
  function TabIcon({ color }: { color: ColorValue }) {
    return <Text style={{ fontSize: 20, color }}>{glyph}</Text>;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { settings } = useSettings();
  if (!settings.onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: { backgroundColor: theme.bg, borderTopColor: theme.border },
        headerStyle: { backgroundColor: theme.bg },
        headerTintColor: theme.text,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.forYou'), tabBarIcon: icon('▶') }} />
      <Tabs.Screen name="read" options={{ title: t('tabs.read'), tabBarIcon: icon('文') }} />
      <Tabs.Screen name="review" options={{ title: t('tabs.review'), tabBarIcon: icon('↻') }} />
      <Tabs.Screen name="progress" options={{ title: t('tabs.progress'), tabBarIcon: icon('◔') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile'), tabBarIcon: icon('☰') }} />
    </Tabs>
  );
}
