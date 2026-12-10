import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import common from './locales/vi/common.json';

export const DEFAULT_LOCALE = 'vi';

void i18n.use(initReactI18next).init({
  lng: DEFAULT_LOCALE,
  fallbackLng: DEFAULT_LOCALE,
  defaultNS: 'common',
  resources: { [DEFAULT_LOCALE]: { common } },
  // React already escapes rendered values.
  interpolation: { escapeValue: false },
});

export { i18n };
