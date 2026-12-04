import { useTranslation } from 'react-i18next';

import { Placeholder } from '../../ui/components';

// Fase posterior: horas de inmersión y palabras.
export default function Progress() {
  const { t } = useTranslation();
  return <Placeholder text={t('placeholder.progress')} />;
}
