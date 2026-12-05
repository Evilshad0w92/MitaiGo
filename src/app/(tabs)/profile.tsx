import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { INTERESTS, UI_LANGUAGES, type Interest } from '../../settings/model';
import { useSettings } from '../../settings/SettingsProvider';
import { Button, Chip, Section } from '../../ui/components';
import { MIN_TOUCH, useTheme } from '../../ui/theme';

export default function Profile() {
  const { settings, update, deleteAllData } = useSettings();
  const { t } = useTranslation();
  const theme = useTheme();

  const toggleInterest = (i: Interest) => {
    const next = settings.interests.includes(i)
      ? settings.interests.filter((x) => x !== i)
      : [...settings.interests, i];
    if (next.length > 0) update({ interests: next }); // siempre al menos un interés
  };

  const confirmDelete = () =>
    Alert.alert(t('profile.deleteConfirmTitle'), t('profile.deleteConfirmBody'), [
      { text: t('profile.cancel'), style: 'cancel' },
      { text: t('profile.delete'), style: 'destructive', onPress: () => void deleteAllData() },
    ]);

  return (
    <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={styles.content}>
      <Section title={t('profile.language')}>
        <View style={styles.row}>
          {UI_LANGUAGES.map((l) => (
            <Chip
              key={l}
              label={t(`lang.${l}`)}
              selected={settings.nativeLang === l}
              onPress={() => update({ nativeLang: l })}
            />
          ))}
        </View>
      </Section>

      <Section title={t('profile.interests')}>
        <View style={styles.row}>
          {INTERESTS.map((i) => (
            <Chip
              key={i}
              label={t(`interest.${i}`)}
              selected={settings.interests.includes(i)}
              onPress={() => toggleInterest(i)}
            />
          ))}
        </View>
      </Section>

      <Link href="/legal" style={[styles.link, { color: theme.primary }]}>
        {t('profile.legal')}
      </Link>

      <View style={styles.danger}>
        <Button label={t('profile.deleteAll')} variant="danger" onPress={confirmDelete} />
      </View>
      <Text style={{ color: theme.muted, textAlign: 'center' }}>MitaiGo 1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  link: { fontSize: 16, fontWeight: '600', minHeight: MIN_TOUCH, paddingVertical: 12 },
  danger: { marginTop: 24, marginBottom: 16 },
});
