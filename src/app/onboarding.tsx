import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
  // La aceptación se guarda en ajustes, así la pantalla de términos también puede marcarla.
  const accepted = settings.legalAcceptedAt !== null;
  const toggleAccepted = () => update({ legalAcceptedAt: accepted ? null : Date.now() });

  const toggle = (i: Interest) => setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  const finish = async () => {
    await update({ interests, onboarded: true });
    router.replace('/');
  };

  if (settings.onboarded) return <Redirect href="/" />;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Image source={require('../../assets/logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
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

        <View
          style={[
            styles.acceptBox,
            { borderColor: accepted ? theme.primary : theme.border, backgroundColor: theme.surface },
          ]}
        >
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: accepted }}
            accessibilityLabel={`${t('onboarding.acceptPrefix')} ${t('onboarding.youtubeTerms')} ${t('onboarding.and')} ${t('onboarding.privacy')}`}
            onPress={() => toggleAccepted()}
            hitSlop={8}
            style={[
              styles.checkbox,
              {
                borderColor: accepted ? theme.primary : theme.muted,
                backgroundColor: accepted ? theme.primary : 'transparent',
              },
            ]}
          >
            {accepted && <Text style={[styles.check, { color: theme.onPrimary }]}>✓</Text>}
          </Pressable>
          <Text style={[styles.acceptText, { color: theme.text }]} onPress={() => toggleAccepted()}>
            {t('onboarding.acceptPrefix')}{' '}
            <Text style={styles.link} onPress={() => Linking.openURL(LINKS.youtubeTerms)}>
              <Text style={{ color: theme.primary }}>{t('onboarding.youtubeTerms')}</Text>
            </Text>{' '}
            {t('onboarding.and')}{' '}
            <Text style={styles.link} onPress={() => router.push('/legal')}>
              <Text style={{ color: theme.primary }}>{t('onboarding.privacy')}</Text>
            </Text>
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button label={t('onboarding.start')} disabled={!canFinishOnboarding(interests, accepted)} onPress={finish} />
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
  logo: { width: 96, height: 96, marginBottom: 16 },
  acceptBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: MIN_TOUCH,
    padding: 14,
    borderRadius: 14,
    borderWidth: 2,
  },
  checkbox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: { fontSize: 20, fontWeight: '900', lineHeight: 24 },
  acceptText: { flex: 1, fontSize: 16, lineHeight: 24 },
  link: { textDecorationLine: 'underline' },
  footer: { padding: 24 },
});
