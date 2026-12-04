import { useTranslation } from 'react-i18next';

import { Placeholder } from '../../ui/components';

// Fase 3: repaso FSRS.
export default function Review() {
  const { t } = useTranslation();
  return <Placeholder text={t('placeholder.review')} />;
}
