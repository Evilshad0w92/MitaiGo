import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LINKS } from '../i18n';
import { useSettings } from '../settings/SettingsProvider';
import { Button, Section } from '../ui/components';
import { MIN_TOUCH, useTheme } from '../ui/theme';

export default function Legal() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  // Durante la bienvenida, esta pantalla también permite aceptar directamente.
  const showAccept = !settings.onboarded;

  const accept = async () => {
    await update({ legalAcceptedAt: Date.now() });
    // Si se abrió como primera pantalla no hay a dónde volver: ir a la bienvenida.
    if (router.canGoBack()) router.back();
    else router.replace('/onboarding');
  };
  const body = [styles.body, { color: theme.text }];
  const link = [styles.link, { color: theme.primary }];

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: showAccept ? 24 : 24 + insets.bottom }]}>
        <Section title={t('legal.youtubeTitle')}>
          <Text style={body}>{t('legal.youtubeBody')}</Text>
          <Text style={link} accessibilityRole="link" onPress={() => Linking.openURL(LINKS.youtubeTerms)}>
            {t('legal.youtubeTermsLink')}
          </Text>
          <Text style={link} accessibilityRole="link" onPress={() => Linking.openURL(LINKS.googlePrivacy)}>
            {t('legal.googlePrivacyLink')}
          </Text>
        </Section>
        <Section title={t('legal.dataTitle')}>
          <Text style={body}>{t('legal.dataBody')}</Text>
        </Section>
        <Section title={t('legal.microphoneTitle')}>
          <Text style={body}>{t('legal.microphoneBody')}</Text>
        </Section>
        <Section title={t('legal.commonsTitle')}>
          <Text style={body}>{t('legal.commonsBody')}</Text>
        </Section>
        <Section title={t('legal.dictTitle')}>
          <Text style={body}>{t('legal.dictBody')}</Text>
          <Text
            style={link}
            accessibilityRole="link"
            onPress={() => Linking.openURL('https://www.edrdg.org/edrdg/licence.html')}
          >
            {t('legal.dictLink')}
          </Text>
        </Section>
        <Section title={t('legal.deleteTitle')}>
          <Text style={body}>{t('legal.deleteBody')}</Text>
        </Section>
      </ScrollView>
      {showAccept && (
        <View style={[styles.footer, { paddingBottom: 16 + insets.bottom, borderTopColor: theme.border }]}>
          <Button label={t('legal.accept')} onPress={accept} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 24 },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  body: { fontSize: 16, lineHeight: 24 },
  link: {
    fontSize: 16,
    fontWeight: '600',
    minHeight: MIN_TOUCH,
    textAlignVertical: 'center',
    paddingVertical: 10,
  },
});
