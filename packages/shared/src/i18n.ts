/**
 * @ubercole/shared — i18n Foundation (P05)
 *
 * Lightweight internationalization for the UberCole platform, Algeria market:
 *  - Locales: French (fr, default), Arabic (ar, RTL), English (en).
 *  - DZD currency + km/min units with locale-aware formatting.
 *  - Flat key→string dictionaries covering every vertical: trips,
 *    negotiation, shared rides, courier, food & grocery, roadside, fleet,
 *    chat/calls/SOS, loyalty tiers, payments, auth and common UI.
 *  - Tiny reactive store (subscribe/emit) so React and non-React code share
 *    the same locale state; persistence helpers for web/native.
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

/* ══════════════════════════════════════════════════════════════
   Dictionaries (fr / ar / en) — keys grouped by vertical
   ══════════════════════════════════════════════════════════════ */

const fr: TranslationTable = {
  // ── App / navigation ──────────────────────────────────────
  'app.name': 'UberCole',
  'nav.home': 'Accueil',
  'nav.trips': 'Courses',
  'nav.wallet': 'Portefeuille',
  'nav.settings': 'Paramètres',
  'nav.support': 'Aide',
  'nav.notifications': 'Notifications',
  'nav.jobs': 'Travaux',
  'nav.earnings': 'Gains',
  'nav.schedule': 'Programme',
  'nav.vehicle': 'Véhicule',
  'nav.ratings': 'Évaluations',
  'nav.chat': 'Discussions',
  'nav.calls': 'Appels',
  'nav.sos': 'SOS',
  'nav.grocery': 'Épicerie',
  'nav.food': 'Restauration',
  'nav.loyalty': 'Fidélité',
  'nav.orders': 'Commandes',
  'home.whereTo': 'Où allez-vous ?',
  'home.services': 'Services',
  'home.resumeTrip': 'Course en cours',
  'home.resumeOrder': 'Commande en cours',
  'home.nearbyScooters': 'trottinettes à proximité',
  'home.openStores': 'commerces ouverts',
  'orders.all': 'Toutes',

  // ── Auth / profile ────────────────────────────────────────
  'auth.login': 'Connexion',
  'auth.logout': 'Déconnexion',
  'auth.register': 'S\u2019inscrire',
  'auth.email': 'E-mail',
  'auth.phone': 'Téléphone',
  'auth.password': 'Mot de passe',
  'auth.forgot': 'Mot de passe oublié ?',
  'auth.welcome': 'Bienvenue sur UberCole',
  'auth.language': 'Langue',
  'auth.language.hint': 'Choisissez votre langue préférée',
  'profile.my': 'Mon profil',

  // ── Common ────────────────────────────────────────────────
  'common.loading': 'Chargement...',
  'common.error': 'Une erreur est survenue',
  'common.save': 'Enregistrer',
  'common.cancel': 'Annuler',
  'common.confirm': 'Confirmer',
  'common.delete': 'Supprimer',
  'common.retry': 'Réessayer',
  'common.back': 'Retour',
  'common.send': 'Envoyer',
  'common.close': 'Fermer',
  'common.search': 'Rechercher',
  'common.refresh': 'Actualiser',
  'common.offline': 'Hors ligne',
  'common.online': 'En ligne',
  'common.today': "Aujourd'hui",
  'common.yesterday': 'Hier',
  'common.optional': 'facultatif',
  'common.dzd': 'DZD',
  'common.notAvailable': 'Indisponible',

  // ── Errors (client-facing) ────────────────────────────────
  'error.ACTIVE_TRIP_EXISTS': 'Vous avez déjà une course en cours.',
  'error.ACTIVE_CALL_EXISTS': 'Un appel est déjà actif sur cette course.',
  'error.SELF_CALL': 'Impossible de vous appeler vous-même.',
  'error.TRIP_DISTANCE_EXCEEDS_TIER': 'Cette distance dépasse votre niveau. Améliorez votre niveau pour les longues distances.',
  'error.HEATMAP_REQUIRES_TIER': 'La carte de chaleur nécessite le niveau OR ou supérieur.',
  'error.SLOT_FULL': 'Ce créneau est complet. Choisissez un autre créneau.',
  'error.NETWORK': 'Problème de connexion. Vérifiez votre réseau.',
  'error.UNAUTHORIZED': 'Session expirée. Reconnectez-vous.',
  'error.INSUFFICIENT_WALLET_BALANCE': 'Solde du portefeuille insuffisant.',
  'error.NO_DRIVER_FOUND': 'Aucun chauffeur trouvé. Réessayez plus tard.',
  'error.FEATURE_DISABLED': 'Ce service est temporairement indisponible.',

  // ── Trip lifecycle ────────────────────────────────────────
  'trip.request': 'Demander une course',
  'trip.tracking': 'Suivi de course',
  'trip.history': 'Historique',
  'trip.cancel': 'Annuler la course',
  'trip.completed': 'Terminée',
  'trip.fare': 'Tarif',
  'trip.fare.estimate': 'Tarif estimé',
  'trip.fare.final': 'Tarif final',
  'trip.pickup': 'Point de départ',
  'trip.destination': 'Destination',
  'trip.status.REQUESTED': 'Demandée',
  'trip.status.MATCHING': 'Recherche de chauffeur...',
  'trip.status.MATCHED': 'Chauffeur trouvé',
  'trip.status.DRIVER_ARRIVING': 'Le chauffeur arrive',
  'trip.status.ARRIVED': 'Le chauffeur est arrivé',
  'trip.status.IN_PROGRESS': 'En cours',
  'trip.status.COMPLETED': 'Terminée',
  'trip.status.CANCELLED': 'Annulée',
  'trip.status.CANCELLED_BY_RIDER': 'Annulée par le client',
  'trip.status.CANCELLED_BY_DRIVER': 'Annulée par le chauffeur',
  'trip.status.NO_DRIVER_FOUND': 'Aucun chauffeur trouvé',
  'trip.payment.CASH': 'Espèces',
  'trip.payment.WALLET': 'Portefeuille',
  'trip.rate': 'Évaluer',
  'trip.rate.driver': 'Évaluer le chauffeur',
  'trip.rate.rider': 'Évaluer le client',
  'trip.negotiate': 'Négocier le prix',
  'trip.summary': 'Récapitulatif',
  'trip.distance': 'Distance',
  'trip.duration': 'Durée',
  'trip.breakdown.base': 'Tarif de base',
  'trip.breakdown.distance': 'Distance',
  'trip.breakdown.time': 'Temps',
  'trip.breakdown.booking': 'Frais de réservation',
  'trip.breakdown.night': 'Majoration de nuit',
  'trip.breakdown.surge': 'Majoration de demande',
  'trip.breakdown.promo': 'Réduction promotion',
  'trip.breakdown.tierDiscount': 'Avantage fidélité',

  // ── Driver ────────────────────────────────────────────────
  'driver.online': 'En ligne',
  'driver.offline': 'Hors ligne',
  'driver.busy': 'Occupé',
  'driver.earnings': 'Gains',
  'driver.incoming': 'Nouvelle demande',
  'driver.accept': 'Accepter',
  'driver.decline': 'Refuser',
  'driver.arrived': 'Je suis arrivé',
  'driver.start': 'Démarrer la course',
  'driver.complete': 'Terminer la course',
  'driver.confirmCash': 'Confirmer l\u2019encaissement',
  'driver.lookingRider': 'En attente du client...',
  'driver.activeTrip': 'Course en cours',
  'driver.payout': 'Votre gain (75%)',
  'driver.payoutBonus': 'Bonus de niveau',

  // ── Negotiation (ADR-0016) ────────────────────────────────
  'neg.title': 'Négociation du prix',
  'neg.offer': 'Votre offre',
  'neg.counter': 'Contre-offre du chauffeur',
  'neg.accept': 'Accepter l\u2019offre',
  'neg.decline': 'Refuser',
  'neg.expired': 'Offre expirée',
  'neg.floor': 'Prix plancher',
  'neg.market': 'Prix du marché',

  // ── Messaging / calls / SOS (P02) ─────────────────────────
  'chat.title': 'Discussion',
  'chat.message': 'Message...',
  'chat.send': 'Envoyer',
  'chat.empty': 'Aucun message. Dites bonjour !',
  'chat.assist': 'Assistance IA',
  'chat.assist.summary': 'Résumé de la course',
  'chat.assist.conflict': 'Conflit détecté',
  'chat.assist.guidance': 'Pour toute réclamation, privilégiez la messagerie (trace écrite).',
  'chat.assist.escalate': 'Ouvrir un ticket support',
  'chat.call': 'Appeler',
  'chat.call.rider': 'Appeler le client',
  'chat.call.driver': 'Appeler le chauffeur',
  'call.ringing': 'Appel en cours...',
  'call.active': 'En communication',
  'call.ended': 'Appel terminé',
  'call.missed': 'Appel manqué',
  'call.rejected': 'Appel refusé',
  'call.answer': 'Répondre',
  'call.end': 'Raccrocher',
  'call.record': 'Enregistrer l\u2019appel',
  'call.recording': 'Enregistrement...',
  'call.history': 'Historique des appels',
  'call.duration': 'Durée',
  'call.outgoing': 'Sortant',
  'call.incoming': 'Entrant',
  'call.confirmRecording': 'Enregistrement audio (consentement requis)',
  'sos.title': 'SOS / Urgence',
  'sos.trigger': 'Envoyer SOS',
  'sos.types.SOS': 'Urgence générale',
  'sos.types.MEDICAL': 'Urgence médicale',
  'sos.types.ACCIDENT': 'Accident',
  'sos.types.HARASSMENT': 'Harcèlement',
  'sos.sent': 'SOS envoyé aux secours et au support',
  'sos.history': 'Historique SOS',
  'sos.status.OPEN': 'Ouvert',
  'sos.status.ACKNOWLEDGED': 'Pris en charge',
  'sos.status.RESOLVED': 'Résolu',
  'sos.admin.queue': 'File SOS',

  // ── Food & grocery (P03) ──────────────────────────────────
  'food.title': 'Restauration',
  'grocery.title': 'Épicerie',
  'merchant.kind.RESTAURANT': 'Restaurant',
  'merchant.kind.GROCERY': 'Épicerie / Supermarché',
  'merchant.menu': 'Menu',
  'merchant.addToCart': 'Ajouter',
  'merchant.order': 'Commander',
  'merchant.orders': 'Commandes',
  'merchant.my': 'Mon commerce',
  'merchant.register': 'Enregistrer mon commerce',
  'merchant.slots': 'Créneaux de retrait',
  'merchant.slot.capacity': 'Capacité',
  'merchant.slot.full': 'Complet',
  'order.created': 'Commande créée',
  'order.status.CREATED': 'Créée',
  'order.status.CONFIRMED': 'Confirmée',
  'order.status.DELIVERED': 'Livrée',
  'order.status.CANCELLED': 'Annulée',
  'order.deliveryFee': 'Frais de livraison',
  'order.total': 'Total',
  'order.subtotal': 'Sous-total',
  'order.pickupWindow': 'Créneau de retrait',
  'order.deliver': 'Livrer',

  // ── Shared rides / collectif (ADR-0018) ───────────────────
  'shared.title': 'Voyages partagés',
  'shared.mode.COLLECTIF': 'Collectif',
  'shared.mode.INTERCITY': 'Inter-villes',
  'shared.mode.SCHEDULED': 'Programmé',
  'shared.seats': 'Places',
  'shared.pricePerSeat': 'Prix / place',
  'shared.departure': 'Départ',
  'shared.book': 'Réserver une place',
  'shared.minToDepart': 'Minimum pour partir',
  'shared.route': 'Itinéraire',
  'shared.materialize': 'Lancer le départ',

  // ── Courier / freight ─────────────────────────────────────
  'courier.title': 'Livraison colis',
  'courier.parcel': 'Colis',
  'courier.sender': 'Expéditeur',
  'courier.receiver': 'Destinataire',
  'courier.size.SMALL': 'Petit',
  'courier.size.MEDIUM': 'Moyen',
  'courier.size.LARGE': 'Grand',
  'courier.create': 'Créer une livraison',
  'courier.track': 'Suivre le colis',

  // ── Roadside / fleet (ADR-0019) ───────────────────────────
  'roadside.title': 'Assistance routière',
  'roadside.type.TOWING': 'Dépannage / remorquage',
  'roadside.type.FUEL': 'Livraison carburant',
  'roadside.type.TIRE': 'Pneu crevé',
  'roadside.type.BATTERY': 'Batterie déchargée',
  'roadside.type.LOCKOUT': 'Clés bloquées',
  'roadside.request': 'Demander de l\u2019aide',
  'fleet.title': 'Trottinettes',
  'fleet.unlock': 'Déverrouiller',
  'fleet.lock': 'Verrouiller / Terminer',
  'fleet.nearby': 'Trottinettes à proximité',
  'fleet.rate': 'Tarif / min',

  // ── Loyalty tiers (P04) ───────────────────────────────────
  'loyalty.title': 'Niveaux de fidélité',
  'loyalty.tier.BRONZE': 'Bronze',
  'loyalty.tier.SILVER': 'Argent',
  'loyalty.tier.GOLD': 'Or',
  'loyalty.tier.PLATINUM': 'Platine',
  'loyalty.benefits': 'Vos avantages',
  'loyalty.feeReduction': 'Réduction des frais',
  'loyalty.maxDistance': 'Distance max par course',
  'loyalty.heatmap': 'Carte de chaleur',
  'loyalty.rewardPct': 'Récompense en portefeuille',
  'loyalty.stats.rating': 'Note moyenne',
  'loyalty.stats.trips30d': 'Courses (30 j)',
  'loyalty.stats.spend30d': 'Dépenses (30 j)',
  'loyalty.next': 'Prochain niveau',
  'loyalty.heatmap.title': 'Carte de chaleur de la demande',
  'loyalty.heatmap.gated': 'Disponible à partir du niveau OR',

  // ── Payments / wallet ─────────────────────────────────────
  'payment.method': 'Mode de paiement',
  'payment.cash': 'Espèces',
  'payment.wallet': 'Portefeuille',
  'payment.charge': 'Payer',
  'payment.confirm': 'Confirmer le paiement',
  'payment.balance': 'Solde',
  'wallet.transactions': 'Transactions',
  'wallet.topup': 'Recharger',
  'wallet.earning': 'Gain',
  'wallet.payment': 'Paiement',
  'wallet.cashback': 'Remboursement fidélité',

  // ── Notifications / misc ──────────────────────────────────
  'notif.title': 'Notifications',
  'notif.empty': 'Aucune notification',
  'support.title': 'Assistance',
  'support.ticket': 'Ouvrir un ticket',
  'support.chat': 'Discuter avec le support',
  'safety.title': 'Sécurité',
  'safety.shareTrip': 'Partager ma course',
  'safety.emergency': 'Contact d\u2019urgence',
  'app.version': 'Version',
};

const ar: TranslationTable = {
  'app.name': 'أوبركول',
  'nav.home': 'الرئيسية',
  'nav.trips': 'الرحلات',
  'nav.wallet': 'المحفظة',
  'nav.settings': 'الإعدادات',
  'nav.support': 'المساعدة',
  'nav.notifications': 'الإشعارات',
  'nav.jobs': 'المهام',
  'nav.earnings': 'الأرباح',
  'nav.schedule': 'الجدول',
  'nav.vehicle': 'المركبة',
  'nav.ratings': 'التقييمات',
  'nav.chat': 'الدردشة',
  'nav.calls': 'المكالمات',
  'nav.sos': 'الطوارئ',
  'nav.grocery': 'البقالة',
  'nav.food': 'المطاعم',
  'nav.loyalty': 'الولاء',
  'nav.orders': 'الطلبات',
  'home.whereTo': 'إلى أين؟',
  'home.services': 'الخدمات',
  'home.resumeTrip': 'رحلة جارية',
  'home.resumeOrder': 'طلب جارٍ',
  'home.nearbyScooters': 'دراجات قريبة',
  'home.openStores': 'متاجر مفتوحة',
  'orders.all': 'الكل',

  'auth.login': 'تسجيل الدخول',
  'auth.logout': 'تسجيل الخروج',
  'auth.register': 'إنشاء حساب',
  'auth.email': 'البريد الإلكتروني',
  'auth.phone': 'الهاتف',
  'auth.password': 'كلمة المرور',
  'auth.forgot': 'نسيت كلمة المرور؟',
  'auth.welcome': 'مرحبًا بك في أوبركول',
  'auth.language': 'اللغة',
  'auth.language.hint': 'اختر لغتك المفضلة',
  'profile.my': 'ملفي الشخصي',

  'common.loading': 'جارٍ التحميل...',
  'common.error': 'حدث خطأ',
  'common.save': 'حفظ',
  'common.cancel': 'إلغاء',
  'common.confirm': 'تأكيد',
  'common.delete': 'حذف',
  'common.retry': 'إعادة المحاولة',
  'common.back': 'رجوع',
  'common.send': 'إرسال',
  'common.close': 'إغلاق',
  'common.search': 'بحث',
  'common.refresh': 'تحديث',
  'common.offline': 'غير متصل',
  'common.online': 'متصل',
  'common.today': 'اليوم',
  'common.yesterday': 'أمس',
  'common.optional': 'اختياري',
  'common.dzd': 'دج',
  'common.notAvailable': 'غير متوفر',

  'error.ACTIVE_TRIP_EXISTS': 'لديك رحلة نشطة بالفعل.',
  'error.ACTIVE_CALL_EXISTS': 'هناك مكالمة نشطة على هذه الرحلة.',
  'error.SELF_CALL': 'لا يمكنك الاتصال بنفسك.',
  'error.TRIP_DISTANCE_EXCEEDS_TIER': 'هذه المسافة تتجاوز مستواك. ارفع مستواك للرحلات الطويلة.',
  'error.HEATMAP_REQUIRES_TIER': 'الخريطة الحرارية متاحة من المستوى الذهبي فما فوق.',
  'error.SLOT_FULL': 'هذه الفترة ممتلئة. اختر فترة أخرى.',
  'error.NETWORK': 'مشكلة في الاتصال. تحقق من الشبكة.',
  'error.UNAUTHORIZED': 'انتهت الجلسة. سجّل الدخول مجددًا.',
  'error.INSUFFICIENT_WALLET_BALANCE': 'رصيد المحفظة غير كافٍ.',
  'error.NO_DRIVER_FOUND': 'لم يتم العثور على سائق. حاول لاحقًا.',
  'error.FEATURE_DISABLED': 'هذه الخدمة غير متاحة حاليًا.',

  'trip.request': 'طلب رحلة',
  'trip.tracking': 'تتبع الرحلة',
  'trip.history': 'السجل',
  'trip.cancel': 'إلغاء الرحلة',
  'trip.completed': 'مكتملة',
  'trip.fare': 'الأجرة',
  'trip.fare.estimate': 'الأجرة التقديرية',
  'trip.fare.final': 'الأجرة النهائية',
  'trip.pickup': 'نقطة الانطلاق',
  'trip.destination': 'الوجهة',
  'trip.status.REQUESTED': 'مطلوبة',
  'trip.status.MATCHING': 'جارٍ البحث عن سائق...',
  'trip.status.MATCHED': 'تم العثور على سائق',
  'trip.status.DRIVER_ARRIVING': 'السائق قادم',
  'trip.status.ARRIVED': 'وصل السائق',
  'trip.status.IN_PROGRESS': 'جارية',
  'trip.status.COMPLETED': 'مكتملة',
  'trip.status.CANCELLED': 'ملغاة',
  'trip.status.CANCELLED_BY_RIDER': 'ألغاها العميل',
  'trip.status.CANCELLED_BY_DRIVER': 'ألغاها السائق',
  'trip.status.NO_DRIVER_FOUND': 'لم يتم العثور على سائق',
  'trip.payment.CASH': 'نقدًا',
  'trip.payment.WALLET': 'المحفظة',
  'trip.rate': 'تقييم',
  'trip.rate.driver': 'قيّم السائق',
  'trip.rate.rider': 'قيّم العميل',
  'trip.negotiate': 'تفاوض على السعر',
  'trip.summary': 'الملخص',
  'trip.distance': 'المسافة',
  'trip.duration': 'المدة',
  'trip.breakdown.base': 'الأجرة الأساسية',
  'trip.breakdown.distance': 'المسافة',
  'trip.breakdown.time': 'الوقت',
  'trip.breakdown.booking': 'رسوم الحجز',
  'trip.breakdown.night': 'رسوم ليلية',
  'trip.breakdown.surge': 'زيادة الطلب',
  'trip.breakdown.promo': 'خصم الترويج',
  'trip.breakdown.tierDiscount': 'ميزة الولاء',

  'driver.online': 'متصل',
  'driver.offline': 'غير متصل',
  'driver.busy': 'مشغول',
  'driver.earnings': 'الأرباح',
  'driver.incoming': 'طلب جديد',
  'driver.accept': 'قبول',
  'driver.decline': 'رفض',
  'driver.arrived': 'وصلت',
  'driver.start': 'ابدأ الرحلة',
  'driver.complete': 'أنهِ الرحلة',
  'driver.confirmCash': 'تأكيد تحصيل النقد',
  'driver.lookingRider': 'في انتظار العميل...',
  'driver.activeTrip': 'رحلة جارية',
  'driver.payout': 'أرباحك (75%)',
  'driver.payoutBonus': 'مكافأة المستوى',

  'neg.title': 'تفاوض السعر',
  'neg.offer': 'عرضك',
  'neg.counter': 'عرض السائق المقابل',
  'neg.accept': 'قبول العرض',
  'neg.decline': 'رفض',
  'neg.expired': 'انتهى العرض',
  'neg.floor': 'السعر الأدنى',
  'neg.market': 'سعر السوق',

  'chat.title': 'الدردشة',
  'chat.message': 'رسالة...',
  'chat.send': 'إرسال',
  'chat.empty': 'لا توجد رسائل بعد. قل مرحبًا!',
  'chat.assist': 'مساعدة الذكاء الاصطناعي',
  'chat.assist.summary': 'ملخص الرحلة',
  'chat.assist.conflict': 'تم رصد خلاف',
  'chat.assist.guidance': 'للشكاوى، يُفضل استخدام الرسائل (سجل مكتوب).',
  'chat.assist.escalate': 'افتح تذكرة دعم',
  'chat.call': 'اتصال',
  'chat.call.rider': 'اتصل بالعميل',
  'chat.call.driver': 'اتصل بالسائق',
  'call.ringing': 'جارٍ الاتصال...',
  'call.active': 'في مكالمة',
  'call.ended': 'انتهت المكالمة',
  'call.missed': 'مكالمة فائتة',
  'call.rejected': 'مكالمة مرفوضة',
  'call.answer': 'رد',
  'call.end': 'إنهاء',
  'call.record': 'تسجيل المكالمة',
  'call.recording': 'جارٍ التسجيل...',
  'call.history': 'سجل المكالمات',
  'call.duration': 'المدة',
  'call.outgoing': 'صادر',
  'call.incoming': 'وارد',
  'call.confirmRecording': 'تسجيل صوتي (يتطلب الموافقة)',
  'sos.title': 'الطوارئ / SOS',
  'sos.trigger': 'إرسال SOS',
  'sos.types.SOS': 'حالة طارئة عامة',
  'sos.types.MEDICAL': 'حالة طبية طارئة',
  'sos.types.ACCIDENT': 'حادث',
  'sos.types.HARASSMENT': 'تحرش',
  'sos.sent': 'تم إرسال SOS للنجدة والدعم',
  'sos.history': 'سجل SOS',
  'sos.status.OPEN': 'مفتوح',
  'sos.status.ACKNOWLEDGED': 'تم التكفل',
  'sos.status.RESOLVED': 'تم الحل',
  'sos.admin.queue': 'قائمة SOS',

  'food.title': 'المطاعم',
  'grocery.title': 'البقالة',
  'merchant.kind.RESTAURANT': 'مطعم',
  'merchant.kind.GROCERY': 'بقالة / سوبرماركت',
  'merchant.menu': 'القائمة',
  'merchant.addToCart': 'أضف',
  'merchant.order': 'اطلب',
  'merchant.orders': 'الطلبات',
  'merchant.my': 'متجري',
  'merchant.register': 'سجّل متجري',
  'merchant.slots': 'فترات الاستلام',
  'merchant.slot.capacity': 'السعة',
  'merchant.slot.full': 'ممتلئ',
  'order.created': 'تم إنشاء الطلب',
  'order.status.CREATED': 'مُنشأ',
  'order.status.CONFIRMED': 'مؤكد',
  'order.status.DELIVERED': 'تم التسليم',
  'order.status.CANCELLED': 'ملغى',
  'order.deliveryFee': 'رسوم التوصيل',
  'order.total': 'المجموع',
  'order.subtotal': 'المجموع الفرعي',
  'order.pickupWindow': 'فترة الاستلام',
  'order.deliver': 'توصيل',

  'shared.title': 'الرحلات المشتركة',
  'shared.mode.COLLECTIF': 'جماعي',
  'shared.mode.INTERCITY': 'بين المدن',
  'shared.mode.SCHEDULED': 'مجدول',
  'shared.seats': 'مقاعد',
  'shared.pricePerSeat': 'السعر / مقعد',
  'shared.departure': 'الانطلاق',
  'shared.book': 'احجز مقعدًا',
  'shared.minToDepart': 'الحد الأدنى للانطلاق',
  'shared.route': 'المسار',
  'shared.materialize': 'إطلاق الانطلاق',

  'courier.title': 'توصيل الطرود',
  'courier.parcel': 'طرد',
  'courier.sender': 'المرسل',
  'courier.receiver': 'المستلم',
  'courier.size.SMALL': 'صغير',
  'courier.size.MEDIUM': 'متوسط',
  'courier.size.LARGE': 'كبير',
  'courier.create': 'إنشاء توصيل',
  'courier.track': 'تتبع الطرد',

  'roadside.title': 'المساعدة على الطريق',
  'roadside.type.TOWING': 'سحب / قطر',
  'roadside.type.FUEL': 'توصيل وقود',
  'roadside.type.TIRE': 'إطار مثقوب',
  'roadside.type.BATTERY': 'بطارية فارغة',
  'roadside.type.LOCKOUT': 'مفاتيح مقفلة',
  'roadside.request': 'طلب المساعدة',
  'fleet.title': 'الدراجات الكهربائية',
  'fleet.unlock': 'فتح',
  'fleet.lock': 'قفل / إنهاء',
  'fleet.nearby': 'دراجات قريبة',
  'fleet.rate': 'السعر / دقيقة',

  'loyalty.title': 'مستويات الولاء',
  'loyalty.tier.BRONZE': 'برونزي',
  'loyalty.tier.SILVER': 'فضي',
  'loyalty.tier.GOLD': 'ذهبي',
  'loyalty.tier.PLATINUM': 'بلاتيني',
  'loyalty.benefits': 'مزاياك',
  'loyalty.feeReduction': 'تخفيض الرسوم',
  'loyalty.maxDistance': 'الحد الأقصى للمسافة',
  'loyalty.heatmap': 'الخريطة الحرارية',
  'loyalty.rewardPct': 'مكافأة المحفظة',
  'loyalty.stats.rating': 'متوسط التقييم',
  'loyalty.stats.trips30d': 'الرحلات (30 يوم)',
  'loyalty.stats.spend30d': 'الإنفاق (30 يوم)',
  'loyalty.next': 'المستوى التالي',
  'loyalty.heatmap.title': 'خريطة الطلب الحرارية',
  'loyalty.heatmap.gated': 'متاحة من المستوى الذهبي',

  'payment.method': 'طريقة الدفع',
  'payment.cash': 'نقدًا',
  'payment.wallet': 'المحفظة',
  'payment.charge': 'ادفع',
  'payment.confirm': 'تأكيد الدفع',
  'payment.balance': 'الرصيد',
  'wallet.transactions': 'المعاملات',
  'wallet.topup': 'شحن',
  'wallet.earning': 'أرباح',
  'wallet.payment': 'دفع',
  'wallet.cashback': 'استرداد الولاء',

  'notif.title': 'الإشعارات',
  'notif.empty': 'لا توجد إشعارات',
  'support.title': 'الدعم',
  'support.ticket': 'افتح تذكرة',
  'support.chat': 'تحدث مع الدعم',
  'safety.title': 'السلامة',
  'safety.shareTrip': 'شارك رحلتي',
  'safety.emergency': 'جهة اتصال للطوارئ',
  'app.version': 'الإصدار',
};

const en: TranslationTable = {
  'app.name': 'UberCole',
  'nav.home': 'Home',
  'nav.trips': 'Trips',
  'nav.wallet': 'Wallet',
  'nav.settings': 'Settings',
  'nav.support': 'Support',
  'nav.notifications': 'Notifications',
  'nav.jobs': 'Jobs',
  'nav.earnings': 'Earnings',
  'nav.schedule': 'Schedule',
  'nav.vehicle': 'Vehicle',
  'nav.ratings': 'Ratings',
  'nav.chat': 'Chat',
  'nav.calls': 'Calls',
  'nav.sos': 'SOS',
  'nav.grocery': 'Grocery',
  'nav.food': 'Food',
  'nav.loyalty': 'Loyalty',
  'nav.orders': 'Orders',
  'home.whereTo': 'Where to?',
  'home.services': 'Services',
  'home.resumeTrip': 'Trip in progress',
  'home.resumeOrder': 'Order in progress',
  'home.nearbyScooters': 'scooters nearby',
  'home.openStores': 'open stores',
  'orders.all': 'All',

  'auth.login': 'Login',
  'auth.logout': 'Logout',
  'auth.register': 'Register',
  'auth.email': 'Email',
  'auth.phone': 'Phone',
  'auth.password': 'Password',
  'auth.forgot': 'Forgot password?',
  'auth.welcome': 'Welcome to UberCole',
  'auth.language': 'Language',
  'auth.language.hint': 'Choose your preferred language',
  'profile.my': 'My profile',

  'common.loading': 'Loading...',
  'common.error': 'An error occurred',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.confirm': 'Confirm',
  'common.delete': 'Delete',
  'common.retry': 'Retry',
  'common.back': 'Back',
  'common.send': 'Send',
  'common.close': 'Close',
  'common.search': 'Search',
  'common.refresh': 'Refresh',
  'common.offline': 'Offline',
  'common.online': 'Online',
  'common.today': 'Today',
  'common.yesterday': 'Yesterday',
  'common.optional': 'optional',
  'common.dzd': 'DZD',
  'common.notAvailable': 'Unavailable',

  'error.ACTIVE_TRIP_EXISTS': 'You already have an active trip.',
  'error.ACTIVE_CALL_EXISTS': 'A call is already active on this trip.',
  'error.SELF_CALL': 'You cannot call yourself.',
  'error.TRIP_DISTANCE_EXCEEDS_TIER': 'This distance exceeds your tier. Upgrade for long trips.',
  'error.HEATMAP_REQUIRES_TIER': 'Heatmap access requires GOLD tier or higher.',
  'error.SLOT_FULL': 'This slot is full. Pick another slot.',
  'error.NETWORK': 'Connection problem. Check your network.',
  'error.UNAUTHORIZED': 'Session expired. Please log in again.',
  'error.INSUFFICIENT_WALLET_BALANCE': 'Insufficient wallet balance.',
  'error.NO_DRIVER_FOUND': 'No driver found. Try again later.',
  'error.FEATURE_DISABLED': 'This service is temporarily unavailable.',

  'trip.request': 'Request Ride',
  'trip.tracking': 'Trip Tracking',
  'trip.history': 'History',
  'trip.cancel': 'Cancel Trip',
  'trip.completed': 'Completed',
  'trip.fare': 'Fare',
  'trip.fare.estimate': 'Estimated fare',
  'trip.fare.final': 'Final fare',
  'trip.pickup': 'Pickup',
  'trip.destination': 'Destination',
  'trip.status.REQUESTED': 'Requested',
  'trip.status.MATCHING': 'Searching for a driver...',
  'trip.status.MATCHED': 'Driver found',
  'trip.status.DRIVER_ARRIVING': 'Driver arriving',
  'trip.status.ARRIVED': 'Driver arrived',
  'trip.status.IN_PROGRESS': 'In progress',
  'trip.status.COMPLETED': 'Completed',
  'trip.status.CANCELLED': 'Cancelled',
  'trip.status.CANCELLED_BY_RIDER': 'Cancelled by rider',
  'trip.status.CANCELLED_BY_DRIVER': 'Cancelled by driver',
  'trip.status.NO_DRIVER_FOUND': 'No driver found',
  'trip.payment.CASH': 'Cash',
  'trip.payment.WALLET': 'Wallet',
  'trip.rate': 'Rate',
  'trip.rate.driver': 'Rate driver',
  'trip.rate.rider': 'Rate rider',
  'trip.negotiate': 'Negotiate price',
  'trip.summary': 'Summary',
  'trip.distance': 'Distance',
  'trip.duration': 'Duration',
  'trip.breakdown.base': 'Base fare',
  'trip.breakdown.distance': 'Distance',
  'trip.breakdown.time': 'Time',
  'trip.breakdown.booking': 'Booking fee',
  'trip.breakdown.night': 'Night surcharge',
  'trip.breakdown.surge': 'Demand surcharge',
  'trip.breakdown.promo': 'Promo discount',
  'trip.breakdown.tierDiscount': 'Loyalty benefit',

  'driver.online': 'Online',
  'driver.offline': 'Offline',
  'driver.busy': 'Busy',
  'driver.earnings': 'Earnings',
  'driver.incoming': 'Incoming Request',
  'driver.accept': 'Accept',
  'driver.decline': 'Decline',
  'driver.arrived': 'I arrived',
  'driver.start': 'Start trip',
  'driver.complete': 'Complete trip',
  'driver.confirmCash': 'Confirm cash received',
  'driver.lookingRider': 'Waiting for rider...',
  'driver.activeTrip': 'Active trip',
  'driver.payout': 'Your payout (75%)',
  'driver.payoutBonus': 'Tier bonus',

  'neg.title': 'Price negotiation',
  'neg.offer': 'Your offer',
  'neg.counter': "Driver's counter-offer",
  'neg.accept': 'Accept offer',
  'neg.decline': 'Decline',
  'neg.expired': 'Offer expired',
  'neg.floor': 'Floor price',
  'neg.market': 'Market price',

  'chat.title': 'Chat',
  'chat.message': 'Message...',
  'chat.send': 'Send',
  'chat.empty': 'No messages yet. Say hello!',
  'chat.assist': 'AI assistance',
  'chat.assist.summary': 'Trip summary',
  'chat.assist.conflict': 'Conflict detected',
  'chat.assist.guidance': 'For disputes, prefer messaging (written record).',
  'chat.assist.escalate': 'Open a support ticket',
  'chat.call': 'Call',
  'chat.call.rider': 'Call rider',
  'chat.call.driver': 'Call driver',
  'call.ringing': 'Ringing...',
  'call.active': 'In call',
  'call.ended': 'Call ended',
  'call.missed': 'Missed call',
  'call.rejected': 'Call rejected',
  'call.answer': 'Answer',
  'call.end': 'Hang up',
  'call.record': 'Record call',
  'call.recording': 'Recording...',
  'call.history': 'Call history',
  'call.duration': 'Duration',
  'call.outgoing': 'Outgoing',
  'call.incoming': 'Incoming',
  'call.confirmRecording': 'Audio recording (consent required)',
  'sos.title': 'SOS / Emergency',
  'sos.trigger': 'Send SOS',
  'sos.types.SOS': 'General emergency',
  'sos.types.MEDICAL': 'Medical emergency',
  'sos.types.ACCIDENT': 'Accident',
  'sos.types.HARASSMENT': 'Harassment',
  'sos.sent': 'SOS sent to emergency services and support',
  'sos.history': 'SOS history',
  'sos.status.OPEN': 'Open',
  'sos.status.ACKNOWLEDGED': 'Acknowledged',
  'sos.status.RESOLVED': 'Resolved',
  'sos.admin.queue': 'SOS queue',

  'food.title': 'Food',
  'grocery.title': 'Grocery',
  'merchant.kind.RESTAURANT': 'Restaurant',
  'merchant.kind.GROCERY': 'Grocery / Supermarket',
  'merchant.menu': 'Menu',
  'merchant.addToCart': 'Add',
  'merchant.order': 'Order',
  'merchant.orders': 'Orders',
  'merchant.my': 'My business',
  'merchant.register': 'Register my business',
  'merchant.slots': 'Pickup slots',
  'merchant.slot.capacity': 'Capacity',
  'merchant.slot.full': 'Full',
  'order.created': 'Order created',
  'order.status.CREATED': 'Created',
  'order.status.CONFIRMED': 'Confirmed',
  'order.status.DELIVERED': 'Delivered',
  'order.status.CANCELLED': 'Cancelled',
  'order.deliveryFee': 'Delivery fee',
  'order.total': 'Total',
  'order.subtotal': 'Subtotal',
  'order.pickupWindow': 'Pickup window',
  'order.deliver': 'Deliver',

  'shared.title': 'Shared rides',
  'shared.mode.COLLECTIF': 'Collective',
  'shared.mode.INTERCITY': 'Inter-city',
  'shared.mode.SCHEDULED': 'Scheduled',
  'shared.seats': 'Seats',
  'shared.pricePerSeat': 'Price / seat',
  'shared.departure': 'Departure',
  'shared.book': 'Book a seat',
  'shared.minToDepart': 'Minimum to depart',
  'shared.route': 'Route',
  'shared.materialize': 'Launch departure',

  'courier.title': 'Parcel delivery',
  'courier.parcel': 'Parcel',
  'courier.sender': 'Sender',
  'courier.receiver': 'Receiver',
  'courier.size.SMALL': 'Small',
  'courier.size.MEDIUM': 'Medium',
  'courier.size.LARGE': 'Large',
  'courier.create': 'Create delivery',
  'courier.track': 'Track parcel',

  'roadside.title': 'Roadside assistance',
  'roadside.type.TOWING': 'Towing',
  'roadside.type.FUEL': 'Fuel delivery',
  'roadside.type.TIRE': 'Flat tire',
  'roadside.type.BATTERY': 'Dead battery',
  'roadside.type.LOCKOUT': 'Locked out',
  'roadside.request': 'Request help',
  'fleet.title': 'E-scooters',
  'fleet.unlock': 'Unlock',
  'fleet.lock': 'Lock / Finish',
  'fleet.nearby': 'Scooters nearby',
  'fleet.rate': 'Rate / min',

  'loyalty.title': 'Loyalty tiers',
  'loyalty.tier.BRONZE': 'Bronze',
  'loyalty.tier.SILVER': 'Silver',
  'loyalty.tier.GOLD': 'Gold',
  'loyalty.tier.PLATINUM': 'Platinum',
  'loyalty.benefits': 'Your benefits',
  'loyalty.feeReduction': 'Fee reduction',
  'loyalty.maxDistance': 'Max trip distance',
  'loyalty.heatmap': 'Heatmap',
  'loyalty.rewardPct': 'Wallet reward',
  'loyalty.stats.rating': 'Average rating',
  'loyalty.stats.trips30d': 'Trips (30d)',
  'loyalty.stats.spend30d': 'Spend (30d)',
  'loyalty.next': 'Next tier',
  'loyalty.heatmap.title': 'Demand heatmap',
  'loyalty.heatmap.gated': 'Available from GOLD tier',

  'payment.method': 'Payment method',
  'payment.cash': 'Cash',
  'payment.wallet': 'Wallet',
  'payment.charge': 'Pay',
  'payment.confirm': 'Confirm payment',
  'payment.balance': 'Balance',
  'wallet.transactions': 'Transactions',
  'wallet.topup': 'Top up',
  'wallet.earning': 'Earning',
  'wallet.payment': 'Payment',
  'wallet.cashback': 'Loyalty cashback',

  'notif.title': 'Notifications',
  'notif.empty': 'No notifications',
  'support.title': 'Support',
  'support.ticket': 'Open a ticket',
  'support.chat': 'Chat with support',
  'safety.title': 'Safety',
  'safety.shareTrip': 'Share my trip',
  'safety.emergency': 'Emergency contact',
  'app.version': 'Version',
};

export const messages: LocaleMessages = { fr, ar, en };

/* ══════════════════════════════════════════════════════════════
   Translation helpers
   ══════════════════════════════════════════════════════════════ */

/** Translate a key for a locale (falls back fr → key). */
export function t(locale: Locale, key: string, fallback?: string): string {
  return messages[locale]?.[key] ?? messages[DEFAULT_LOCALE]?.[key] ?? fallback ?? key;
}

/** Bind a translator to a locale. */
export function createTranslator(locale: Locale) {
  return (key: string, fallback?: string) => t(locale, key, fallback);
}

/** Translate an error code from the backend envelope ({code} or {error:{code}}). */
export function translateErrorCode(locale: Locale, code: string | undefined, fallback?: string): string {
  if (!code) return fallback ?? messages[locale]?.['common.error'] ?? 'An error occurred';
  const key = `error.${code}`;
  const hit = messages[locale]?.[key] ?? messages[DEFAULT_LOCALE]?.[key];
  return hit ?? fallback ?? code;
}

/* ══════════════════════════════════════════════════════════════
   Locale-aware formatting — Algeria market (DZD, km, Western digits)
   ══════════════════════════════════════════════════════════════ */

const DECIMAL_SEP: Record<Locale, string> = { fr: ',', ar: '.', en: '.' };
const THOUSAND_SEP: Record<Locale, string> = { fr: '\u202F', ar: ',', en: ',' };

/** 3500.5 → "3 500,50" (fr) / "3,500.50" (en/ar) */
export function formatNumber(value: number, locale: Locale, maxFrac = 2): string {
  const [intPart = '0', fracPart] = value.toFixed(maxFrac).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSAND_SEP[locale]);
  return fracPart ? `${grouped}${DECIMAL_SEP[locale]}${fracPart}` : grouped;
}

/** DZD currency — "350,00 DA" (fr), "350.00 دج" (ar), "DZD 350.00" (en) */
export function formatCurrency(value: number, locale: Locale): string {
  const n = formatNumber(value, locale);
  if (locale === 'ar') return `${n} دج`;
  if (locale === 'fr') return `${n} DA`;
  return `DZD ${n}`;
}

/** 2400 m → "2,4 km" (fr) / "2.4 كم" (ar) / "2.4 km" (en) */
export function formatDistance(meters: number, locale: Locale): string {
  const km = meters / 1000;
  const s = formatNumber(km, locale, km < 10 ? 1 : 0);
  if (locale === 'ar') return `${s} كم`;
  if (locale === 'fr') return `${s} km`;
  return `${s} km`;
}

/** 305 s → "5 min" (fr/en) / "5 د" (ar) */
export function formatDuration(seconds: number, locale: Locale): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (locale === 'ar') return `${mins} د`;
  return `${mins} min`;
}

/** ISO date → localized short date, e.g. "12/08/2026" (fr), "12/08/2026" (ar), "Aug 12, 2026" (en) */
export function formatDate(iso: string | Date, locale: Locale): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return String(iso);
  if (locale === 'en') {
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

/** ISO timestamp → localized time "14:05" */
export function formatTime(iso: string | Date, locale: Locale): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return String(iso);
  void locale; // same HH:MM representation across locales (Algerian convention)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/* ══════════════════════════════════════════════════════════════
   Reactive locale store (framework-agnostic)
   ══════════════════════════════════════════════════════════════ */

let currentLocale: Locale = DEFAULT_LOCALE;
const listeners = new Set<(l: Locale) => void>();

/** Current active locale. */
export function getLocale(): Locale {
  return currentLocale;
}

/** Set the active locale; notifies subscribers. */
export function setLocale(locale: Locale): void {
  if (!SUPPORTED_LOCALES.includes(locale)) return;
  currentLocale = locale;
  for (const fn of listeners) fn(locale);
}

/** Subscribe to locale changes; returns an unsubscribe function. */
export function subscribeLocale(fn: (l: Locale) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* ── Persistence (web localStorage / native SecureStore) ── */

const STORAGE_KEY = 'ubercole.locale';

/** Best-effort read of the persisted locale. */
export function loadStoredLocale(): Locale | null {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(STORAGE_KEY)
        : null;
    if (raw && SUPPORTED_LOCALES.includes(raw as Locale)) return raw as Locale;
  } catch {
    /* storage unavailable (SSR/native) */
  }
  return null;
}

/** Best-effort persist of the active locale. */
export function storeLocale(locale: Locale): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* ignore */
  }
}

/** One-shot: apply persisted locale if present. */
export function initLocale(): Locale {
  const stored = loadStoredLocale();
  if (stored && stored !== currentLocale) setLocale(stored);
  return currentLocale;
}

/** Bound translator for the *current* locale (re-evaluated on change by UI). */
export function tr(key: string, fallback?: string): string {
  return t(currentLocale, key, fallback);
}
