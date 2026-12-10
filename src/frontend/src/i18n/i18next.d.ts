import 'i18next';

import type common from './locales/vi/common.json';

// Makes `t()` reject a key that is missing from the Vietnamese resources.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: { common: typeof common };
  }
}
