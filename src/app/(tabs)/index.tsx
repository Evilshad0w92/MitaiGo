import { useTranslation } from 'react-i18next';

import { Placeholder } from '../../ui/components';

// Fase 2: feed "Para ti".
export default function ForYou() {
  const { t } = useTranslation();
  return <Placeholder text={t('placeholder.forYou')} />;
}
