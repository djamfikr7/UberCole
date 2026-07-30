/**
 * @ubercole/shared — i18n Foundation
 *
 * Lightweight internationalization support for the UberCole platform.
 * Supports: French (fr), Arabic (ar), English (en).
 * Default locale: fr (Algeria primary market).
 */

export type Locale = 'fr' | 'ar' | 'en';

export const SUPPORTED_LOCALES: Locale[] = ['fr', 'ar', 'en'];
export const DEFAULT_LOCALE: Locale = 'fr';

export const LOCALE_NAMES: Record<Locale, string> = {
  fr: 'Français',
  ar: 'العربية',
  en: 'English',
};

export const RTL_LOCALES: Locale[] = ['ar'];

export function isRTL(locale: Locale): boolean {
  return RTL_LOCALES.includes(locale);
}

/** Translation dictionary type — flat key→string per locale */
export type TranslationTable = Record<string, string>;
export type LocaleMessages = Record<Locale, TranslationTable>;

/* ─── Core translation keys ─── */
export const messages: LocaleMessages = {
  fr: {
    'app.name': 'UberCole',
    'nav.home': 'Accueil',
    'nav.trips': 'Courses',
    'nav.wallet': 'Portefeuille',
    'nav.settings': 'Paramètres',
    'nav.support': 'Aide',
    'nav.notifications': 'Notifications',
    'trip.request': 'Demander une course',
    'trip.tracking': 'Suivi de course',
    'trip.history': 'Historique',
    'trip.cancel': 'Annuler',
    'trip.completed': 'Terminée',
    'trip.fare': 'Tarif',
    'trip.pickup': 'Point de départ',
    'trip.destination': 'Destination',
    'driver.online': 'En ligne',
    'driver.offline': 'Hors ligne',
    'driver.busy': 'Occupé',
    'driver.earnings': 'Gains',
    'driver.incoming': 'Nouvelle demande',
    'driver.accept': 'Accepter',
    'driver.decline': 'Refuser',
    'payment.cash': 'Espèces',
    'payment.wallet': 'Portefeuille',
    'auth.login': 'Connexion',
    'auth.logout': 'Déconnexion',
    'auth.register': "S'inscrire",
    'common.loading': 'Chargement...',
    'common.error': 'Une erreur est survenue',
    'common.save': 'Enregistrer',
    'common.cancel': 'Annuler',
    'common.confirm': 'Confirmer',
    'common.delete': 'Supprimer',
  },
  ar: {
    'app.name': 'أوبركول',
    'nav.home': 'الرئيسية',
    'nav.trips': 'الرحلات',
    'nav.wallet': 'المحفظة',
    'nav.settings': 'الإعدادات',
    'nav.support': 'المساعدة',
    'nav.notifications': 'الإشعارات',
    'trip.request': 'طلب رحلة',
    'trip.tracking': 'تتبع الرحلة',
    'trip.history': 'السجل',
    'trip.cancel': 'إلغاء',
    'trip.completed': 'مكتملة',
    'trip.fare': 'الأجرة',
    'trip.pickup': 'نقطة الانطلاق',
    'trip.destination': 'الوجهة',
    'driver.online': 'متصل',
    'driver.offline': 'غير متصل',
    'driver.busy': 'مشغول',
    'driver.earnings': 'الأرباح',
    'driver.incoming': 'طلب جديد',
    'driver.accept': 'قبول',
    'driver.decline': 'رفض',
    'payment.cash': 'نقدًا',
    'payment.wallet': 'المحفظة',
    'auth.login': 'تسجيل الدخول',
    'auth.logout': 'تسجيل الخروج',
    'auth.register': 'إنشاء حساب',
    'common.loading': 'جارٍ التحميل...',
    'common.error': 'حدث خطأ',
    'common.save': 'حفظ',
    'common.cancel': 'إلغاء',
    'common.confirm': 'تأكيد',
    'common.delete': 'حذف',
  },
  en: {
    'app.name': 'UberCole',
    'nav.home': 'Home',
    'nav.trips': 'Trips',
    'nav.wallet': 'Wallet',
    'nav.settings': 'Settings',
    'nav.support': 'Support',
    'nav.notifications': 'Notifications',
    'trip.request': 'Request Ride',
    'trip.tracking': 'Trip Tracking',
    'trip.history': 'History',
    'trip.cancel': 'Cancel',
    'trip.completed': 'Completed',
    'trip.fare': 'Fare',
    'trip.pickup': 'Pickup',
    'trip.destination': 'Destination',
    'driver.online': 'Online',
    'driver.offline': 'Offline',
    'driver.busy': 'Busy',
    'driver.earnings': 'Earnings',
    'driver.incoming': 'Incoming Request',
    'driver.accept': 'Accept',
    'driver.decline': 'Decline',
    'payment.cash': 'Cash',
    'payment.wallet': 'Wallet',
    'auth.login': 'Login',
    'auth.logout': 'Logout',
    'auth.register': 'Register',
    'common.loading': 'Loading...',
    'common.error': 'An error occurred',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.confirm': 'Confirm',
    'common.delete': 'Delete',
  },
};

/**
 * Simple translation function.
 * Usage: t('fr', 'nav.home') → 'Accueil'
 */
export function t(locale: Locale, key: string, fallback?: string): string {
  return messages[locale]?.[key] ?? messages[DEFAULT_LOCALE]?.[key] ?? fallback ?? key;
}

/**
 * Create a bound translator for a specific locale.
 * Usage: const tr = createTranslator('ar'); tr('nav.home') → 'الرئيسية'
 */
export function createTranslator(locale: Locale) {
  return (key: string, fallback?: string) => t(locale, key, fallback);
}
