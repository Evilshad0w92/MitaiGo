import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LINKS } from '../i18n';
import { canFinishOnboarding, INTERESTS, UI_LANGUAGES, type Interest } from '../settings/model';
import { useSettings } from '../settings/SettingsProvider';
import { Button, Chip, Section } from '../ui/components';
import { MIN_TOUCH, useTheme } from '../ui/theme';

export default function Onboarding() {
  const { settings, update } = useSettings();
  const { t } = useTranslation();
  const theme = useTheme();
  const [interests, setInterests] = useState<Interest[]>(settings.interests);
  const [accepted, setAccepted] = useState(false);

  const toggle = (i: Interest) =>
    setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  const finish = () =>
    update({ interests, legalAcceptedAt: Date.now(), onboarded: true });

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: theme.text }]}>{t('onboarding.title')}</Text>
        <Text style={[styles.subtitle, { color: theme.muted }]}>{t('onboarding.subtitle')}</Text>

        <Section title={t('onboarding.nativeLang')}>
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

        <Section title={t('onboarding.interests')}>
          <View style={styles.row}>
            {INTERESTS.map((i) => (
              <Chip key={i} label={t(`interest.${i}`)} selected={interests.includes(i)} onPress={() => toggle(i)} />
            ))}
          </View>
          <Text style={{ color: theme.muted }}>{t('onboarding.interestsHint')}</Text>
        </Section>

        <View style={styles.acceptRow}>
          <Switch value={accepted} onValueChange={setAccepted} accessibilityLabel={t('onboarding.privacy')} />
          <Text style={[styles.acceptText, { color: theme.text }]}>
            {t('onboarding.acceptPrefix')}{' '}
            <Text style={{ color: theme.primary }} onPress={() => Linking.openURL(LINKS.youtubeTerms)}>
              {t('onboarding.youtubeTerms')}
            </Text>{' '}
            {t('onboarding.and')}{' '}
            <Text style={{ color: theme.primary }} onPress={() => router.push('/legal')}>
              {t('onboarding.privacy')}
            </Text>
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={t('onboarding.start')}
          disabled={!canFinishOnboarding(interests, accepted)}
          onPress={finish}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 24, paddingTop: 40 },
  title: { fontSize: 40, fontWeight: '800' },
  subtitle: { fontSize: 18, marginTop: 6, marginBottom: 32 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  acceptRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH },
  acceptText: { flex: 1, fontSize: 15, lineHeight: 22 },
  footer: { padding: 24 },
});
