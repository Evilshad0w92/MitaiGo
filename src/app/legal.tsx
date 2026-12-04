import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LINKS } from '../i18n';
import { Section } from '../ui/components';
import { MIN_TOUCH, useTheme } from '../ui/theme';

export default function Legal() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const body = [styles.body, { color: theme.text }];
  const link = [styles.link, { color: theme.primary }];

  return (
    <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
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
      <Section title={t('legal.deleteTitle')}>
        <Text style={body}>{t('legal.deleteBody')}</Text>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24 },
  body: { fontSize: 16, lineHeight: 24 },
  link: { fontSize: 16, fontWeight: '600', minHeight: MIN_TOUCH, textAlignVertical: 'center', paddingVertical: 10 },
});
