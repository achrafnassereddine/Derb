import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import type { HazardCategory, Severity } from './types';

export type Language = 'fr' | 'en' | 'ar';

const LANG_KEY = 'derb_language';

const TRANSLATIONS = {
  fr: {
    brand: 'DERB',
    tagline: 'Casablanca · À hauteur de piéton',
    heroSubtitle: 'La ville, à hauteur de piéton.',
    tabs: {
      map: 'Carte',
      routes: 'Trajets',
      report: 'Signaler',
      profile: 'Compte',
    },
    headers: {
      routes: 'Itinéraires piétons',
      report: 'Nouveau signalement',
      profile: 'Compte',
      reportDetail: 'Détail du signalement',
    },
    common: {
      all: 'Tous',
      retry: 'Réessayer',
      refresh: 'Actualiser',
      cancel: 'Annuler',
      delete: 'Supprimer',
      active: 'actif',
      activePlural: 'actifs',
      offline: 'Hors ligne',
      offlineTitle: 'Serveur hors ligne',
      errorTitle: 'Erreur de chargement',
      loading: 'Chargement...',
      disclaimer: 'Estimation basée sur les données disponibles',
      disclaimerFull:
        'Estimation basée sur les données disponibles. Les données manquantes réduisent la confiance et ne sont jamais considérées comme favorables.',
      demoBadge: 'DONNÉES DE DÉMONSTRATION',
      demoSubtitle: 'Graphe piéton simplifié de Casablanca (Dijkstra).',
      language: 'Langue',
      reportNow: 'Signaler',
    },
    categories: {
      broken_sidewalk: 'Trottoir dégradé',
      blocked_sidewalk: 'Trottoir obstrué',
      parked_car: 'Véhicule garé',
      construction: 'Travaux',
      no_ramp: 'Absence de rampe',
      poor_lighting: 'Éclairage insuffisant',
      unsafe_crossing: 'Traversée difficile',
    } as Record<HazardCategory, string>,
    shortCategories: {
      broken_sidewalk: 'Trottoir',
      blocked_sidewalk: 'Obstrué',
      parked_car: 'Stationnement',
      construction: 'Travaux',
      no_ramp: 'Sans rampe',
      poor_lighting: 'Éclairage',
      unsafe_crossing: 'Traversée',
    } as Record<HazardCategory, string>,
    severities: {
      low: 'Faible',
      medium: 'Modérée',
      high: 'Élevée',
    } as Record<Severity, string>,
    onboarding: {
      skip: 'Passer',
      prev: 'Précédent',
      next: 'Suivant',
      start: 'Commencer',
      slide1Title: 'Bienvenue dans DERB',
      slide1Body:
        'Signalez les obstacles sur votre parcours piéton et aidez les autres marcheurs de Casablanca.',
      slide2Title: 'Comparez vos itinéraires',
      slide2Body:
        'Choisissez entre le trajet le plus rapide ou le plus confortable en évitant les signalements actifs.',
      slide3Title: 'Choisissez votre langue',
      slide3Body:
        'Sélectionnez le français, l’anglais ou l’arabe (RTL). Votre choix est mémorisé automatiquement.',
      slide4Title: 'Confidentialité & loi 09-08',
      slide4Body:
        'Votre position n’est utilisée que pendant l’ouverture de l’application, sans historique de déplacement.',
    },
    map: {
      locationDisabled: 'Localisation désactivée. Carte centrée sur Casablanca.',
      enable: 'Activer',
      score: 'Score',
      confidence: 'Confiance',
      reports: 'signalement',
      reportsPlural: 'signalements',
      noReports: 'Aucun signalement',
      severityLabel: 'Gravité',
      refreshing: 'Actualisation...',
      loadError: 'Impossible de charger les signalements.',
      mapA11y: 'Carte des signalements piétons à Casablanca',
      refreshA11y: 'Actualiser les signalements',
      recenterA11y: 'Recentrer sur ma position',
      filterBy: 'Filtrer par',
    },
    routes: {
      loadingGraph: 'Chargement du graphe de démonstration...',
      loadGraphError: 'Impossible de charger le graphe de démonstration.',
      computeError: 'Impossible de calculer les itinéraires.',
      from: 'Départ',
      to: 'Arrivée',
      swap: 'Inverser',
      compare: 'Comparer les itinéraires',
      fastest: 'Plus rapide',
      comfortable: 'Plus confortable',
      hazardsOnRoute: 'signalement(s) sur le trajet',
      steps: 'Étapes du parcours',
      sameNodeError: 'Choisissez deux points différents pour calculer un itinéraire.',
      startMarker: 'Départ',
      endMarker: 'Arrivée',
      mapA11y: 'Aperçu des itinéraires piétons à Casablanca',
      minutesShort: 'min',
    },
    report: {
      intro: 'Aidez les piétons de Casablanca en signalant un obstacle sur votre parcours.',
      authRequired: 'Connexion requise',
      authRequiredBody: 'Connectez-vous ou créez un compte pour publier un signalement.',
      goToAccount: 'Aller à mon compte',
      step1: 'Nature du problème',
      step2: 'Niveau de gravité',
      step3: 'Précisions (facultatif)',
      step4: 'Position actuelle',
      notePlaceholder: 'Décrivez brièvement ce que vous observez.',
      locating: 'Localisation en cours...',
      locationUnavailable: 'Position indisponible',
      locationRequired: 'Position requise',
      locationRequiredBody: 'Veuillez activer la localisation avant de signaler.',
      locationFetchError: 'Impossible de récupérer votre position actuelle.',
      submitError: 'Erreur lors de l’envoi du signalement.',
      noHistory: 'Aucun historique de déplacement conservé.',
      submit: 'Publier le signalement',
      loginToSubmit: 'Se connecter pour publier',
      expiryNote: 'Les signalements expirent automatiquement afin de refléter l’état réel des rues.',
      successTitle: 'Signalement envoyé',
      successBody: 'Merci pour votre contribution à la carte piétonne.',
      viewMap: 'Voir la carte',
      permissionTitle: 'Localisation nécessaire',
      permissionBody:
        'DERB utilise votre position uniquement pendant l’utilisation de l’application pour situer le signalement. Aucun historique de déplacement n’est enregistré.',
      allowLocation: 'Autoriser la localisation',
    },
    profile: {
      verifying: 'Vérification de votre session...',
      login: 'Connexion',
      register: 'Inscription',
      fullName: 'Nom complet',
      fullNamePlaceholder: 'Salma Benali',
      email: 'Adresse e-mail',
      password: 'Mot de passe',
      passwordPlaceholder: 'Minimum 8 caractères',
      consent:
        'J’accepte le traitement de mes données pour la publication de signalements (la conformité à la loi 09-08 / CNDP devra être validée avant un lancement réel).',
      signIn: 'Se connecter',
      createAccount: 'Créer un compte',
      privacyTitle: 'Confidentialité et données',
      privacyBody1:
        'La localisation est utilisée uniquement pendant l’ouverture de l’application, sans historique de déplacement. Votre jeton de session est conservé dans SecureStore.',
      privacyBody2:
        'Conformité loi marocaine 09-08 (CNDP) : une revue juridique est nécessaire avant toute mise en production avec de vrais utilisateurs.',
      logout: 'Se déconnecter',
      deleteAccount: 'Supprimer mon compte',
      deleteConfirmTitle: 'Supprimer le compte',
      deleteConfirmBody:
        'Votre compte sera supprimé. Vos signalements resteront anonymisés pour les statistiques.',
      missingName: 'Veuillez saisir votre nom.',
      missingCredentials: 'Veuillez saisir votre e-mail et votre mot de passe.',
      missingConsent: 'Veuillez accepter les conditions de confidentialité avant de créer un compte.',
      authError: 'Impossible de finaliser l’authentification.',
      deleteError: 'Impossible de supprimer le compte pour le moment.',
      replayOnboarding: 'Revoir la présentation',
    },
    detail: {
      loading: 'Chargement du signalement...',
      loadError: 'Impossible de charger ce signalement.',
      notFound: 'Signalement introuvable',
      notFoundBody: 'Ce signalement a peut-être expiré ou été supprimé.',
      noNote: 'Aucune note complémentaire.',
      coordinates: 'Coordonnées',
      publishedOn: 'Publié le',
      reliability: 'Fiabilité communautaire',
      confirms: 'Confirmations',
      disputes: 'Contestations',
      ownReport: 'Vous ne pouvez pas voter sur votre propre signalement.',
      inactiveReport: 'Ce signalement est inactif ou expiré et n’accepte plus de votes.',
      confirm: 'Confirmer',
      dispute: 'Contester',
      signInToVote: 'Se connecter',
      voteConfirmed: 'Votre vote de confirmation a été enregistré.',
      voteDisputed: 'Votre contestation a été enregistrée.',
      voteRemoved: 'Votre vote a été retiré.',
      voteError: 'Impossible d’enregistrer votre vote.',
      footer: 'Estimation basée sur les données disponibles. Un vote par utilisateur, modifiable à tout moment.',
    },
  },
  en: {
    brand: 'DERB',
    tagline: 'Casablanca · At pedestrian level',
    heroSubtitle: 'The city, at pedestrian level.',
    tabs: {
      map: 'Map',
      routes: 'Routes',
      report: 'Report',
      profile: 'Account',
    },
    headers: {
      routes: 'Pedestrian routes',
      report: 'New report',
      profile: 'Account',
      reportDetail: 'Report details',
    },
    common: {
      all: 'All',
      retry: 'Retry',
      refresh: 'Refresh',
      cancel: 'Cancel',
      delete: 'Delete',
      active: 'active',
      activePlural: 'active',
      offline: 'Offline',
      offlineTitle: 'Server offline',
      errorTitle: 'Loading error',
      loading: 'Loading...',
      disclaimer: 'Estimate based on available data',
      disclaimerFull:
        'Estimate based on available data. Missing data lowers confidence and never counts as good.',
      demoBadge: 'DEMO DATA',
      demoSubtitle: 'Simplified pedestrian graph for Casablanca (Dijkstra).',
      language: 'Language',
      reportNow: 'Report',
    },
    categories: {
      broken_sidewalk: 'Broken sidewalk',
      blocked_sidewalk: 'Blocked sidewalk',
      parked_car: 'Parked car',
      construction: 'Construction',
      no_ramp: 'No ramp',
      poor_lighting: 'Poor lighting',
      unsafe_crossing: 'Difficult crossing',
    } as Record<HazardCategory, string>,
    shortCategories: {
      broken_sidewalk: 'Sidewalk',
      blocked_sidewalk: 'Blocked',
      parked_car: 'Parking',
      construction: 'Works',
      no_ramp: 'No ramp',
      poor_lighting: 'Lighting',
      unsafe_crossing: 'Crossing',
    } as Record<HazardCategory, string>,
    severities: {
      low: 'Low',
      medium: 'Medium',
      high: 'High',
    } as Record<Severity, string>,
    onboarding: {
      skip: 'Skip',
      prev: 'Back',
      next: 'Next',
      start: 'Get started',
      slide1Title: 'Welcome to DERB',
      slide1Body:
        'Report obstacles along your walk and help other pedestrians navigate Casablanca safely.',
      slide2Title: 'Compare your routes',
      slide2Body:
        'Choose between the fastest path or the most comfortable one that avoids active hazards.',
      slide3Title: 'Choose your language',
      slide3Body:
        'Select French, English, or Arabic (RTL). Your preference is saved automatically.',
      slide4Title: 'Privacy & Law 09-08',
      slide4Body:
        'Your location is used only while the app is open, with no travel history recorded.',
    },
    map: {
      locationDisabled: 'Location disabled. Map centered on Casablanca.',
      enable: 'Enable',
      score: 'Score',
      confidence: 'Confidence',
      reports: 'report',
      reportsPlural: 'reports',
      noReports: 'No reports',
      severityLabel: 'Severity',
      refreshing: 'Refreshing...',
      loadError: 'Unable to load reports.',
      mapA11y: 'Map of pedestrian hazard reports in Casablanca',
      refreshA11y: 'Refresh reports',
      recenterA11y: 'Recenter on my location',
      filterBy: 'Filter by',
    },
    routes: {
      loadingGraph: 'Loading demo graph...',
      loadGraphError: 'Unable to load the demo graph.',
      computeError: 'Unable to compute routes.',
      from: 'Start',
      to: 'Destination',
      swap: 'Swap',
      compare: 'Compare routes',
      fastest: 'Fastest',
      comfortable: 'Most comfortable',
      hazardsOnRoute: 'report(s) on route',
      steps: 'Route stops',
      sameNodeError: 'Choose two different points to compute a route.',
      startMarker: 'Start',
      endMarker: 'Destination',
      mapA11y: 'Pedestrian routes preview in Casablanca',
      minutesShort: 'min',
    },
    report: {
      intro: 'Help pedestrians in Casablanca by reporting an obstacle on your walk.',
      authRequired: 'Sign in required',
      authRequiredBody: 'Sign in or create an account to publish a report.',
      goToAccount: 'Go to account',
      step1: 'Hazard category',
      step2: 'Severity level',
      step3: 'Details (optional)',
      step4: 'Current location',
      notePlaceholder: 'Briefly describe what you observe.',
      locating: 'Locating...',
      locationUnavailable: 'Location unavailable',
      locationRequired: 'Location required',
      locationRequiredBody: 'Please enable location before submitting a report.',
      locationFetchError: 'Unable to retrieve your current location.',
      submitError: 'Error submitting report.',
      noHistory: 'No movement history is stored.',
      submit: 'Publish report',
      loginToSubmit: 'Sign in to publish',
      expiryNote: 'Reports expire automatically to reflect current street conditions.',
      successTitle: 'Report submitted',
      successBody: 'Thank you for contributing to the pedestrian map.',
      viewMap: 'View map',
      permissionTitle: 'Location needed',
      permissionBody:
        'DERB uses your location only while using the app to place the report. No movement history is recorded.',
      allowLocation: 'Allow location',
    },
    profile: {
      verifying: 'Checking your session...',
      login: 'Sign in',
      register: 'Sign up',
      fullName: 'Full name',
      fullNamePlaceholder: 'Salma Benali',
      email: 'Email address',
      password: 'Password',
      passwordPlaceholder: 'Minimum 8 characters',
      consent:
        'I consent to processing my data to publish reports (Moroccan law 09-08 / CNDP compliance requires legal review before real users).',
      signIn: 'Sign in',
      createAccount: 'Create account',
      privacyTitle: 'Privacy and data',
      privacyBody1:
        'Location is used only while the app is open, with no movement history. Your session token is stored in SecureStore.',
      privacyBody2:
        'Moroccan law 09-08 (CNDP) compliance requires legal review before launching with real users.',
      logout: 'Sign out',
      deleteAccount: 'Delete my account',
      deleteConfirmTitle: 'Delete account',
      deleteConfirmBody:
        'Your account will be deleted. Your reports remain anonymized for statistics.',
      missingName: 'Please enter your name.',
      missingCredentials: 'Please enter your email and password.',
      missingConsent: 'Please accept the privacy terms before creating an account.',
      authError: 'Unable to complete authentication.',
      deleteError: 'Unable to delete your account right now.',
      replayOnboarding: 'Replay onboarding',
    },
    detail: {
      loading: 'Loading report...',
      loadError: 'Unable to load this report.',
      notFound: 'Report not found',
      notFoundBody: 'This report may have expired or been removed.',
      noNote: 'No additional note.',
      coordinates: 'Coordinates',
      publishedOn: 'Published on',
      reliability: 'Community reliability',
      confirms: 'Confirmations',
      disputes: 'Disputes',
      ownReport: 'You cannot vote on your own report.',
      inactiveReport: 'This report is inactive or expired and can no longer receive votes.',
      confirm: 'Confirm',
      dispute: 'Dispute',
      signInToVote: 'Sign in',
      voteConfirmed: 'Your confirmation vote was recorded.',
      voteDisputed: 'Your dispute vote was recorded.',
      voteRemoved: 'Your vote was removed.',
      voteError: 'Unable to record your vote.',
      footer: 'Estimate based on available data. One vote per user, changeable at any time.',
    },
  },
  ar: {
    brand: 'درب',
    tagline: 'الدار البيضاء · على مستوى الراجل',
    heroSubtitle: 'المدينة، على مستوى الراجل.',
    tabs: {
      map: 'الخريطة',
      routes: 'المسارات',
      report: 'إبلاغ',
      profile: 'الحساب',
    },
    headers: {
      routes: 'مسارات المشاة',
      report: 'بلاغ جديد',
      profile: 'الحساب',
      reportDetail: 'تفاصيل البلاغ',
    },
    common: {
      all: 'الكل',
      retry: 'إعادة المحاولة',
      refresh: 'تحديث',
      cancel: 'إلغاء',
      delete: 'حذف',
      active: 'نشط',
      activePlural: 'نشطة',
      offline: 'غير متصل',
      offlineTitle: 'الخادم غير متصل',
      errorTitle: 'خطأ في التحميل',
      loading: 'جارٍ التحميل...',
      disclaimer: 'تقدير مبني على البيانات المتاحة',
      disclaimerFull:
        'تقدير مبني على البيانات المتاحة. نقص البيانات يخفض مستوى الثقة ولا يُحسب أبداً كحالة جيدة.',
      demoBadge: 'بيانات تجريبية',
      demoSubtitle: 'مخطط مبسط لممرات المشاة بالدار البيضاء (Dijkstra).',
      language: 'اللغة',
      reportNow: 'إبلاغ',
    },
    categories: {
      broken_sidewalk: 'رصيف متضرر',
      blocked_sidewalk: 'رصيف مسدود',
      parked_car: 'سيارة متوقفة',
      construction: 'أشغال',
      no_ramp: 'غياب منحدر',
      poor_lighting: 'إضاءة ضعيفة',
      unsafe_crossing: 'عبور صعب',
    } as Record<HazardCategory, string>,
    shortCategories: {
      broken_sidewalk: 'رصيف',
      blocked_sidewalk: 'مسدود',
      parked_car: 'توقف',
      construction: 'أشغال',
      no_ramp: 'منحدر',
      poor_lighting: 'إضاءة',
      unsafe_crossing: 'عبور',
    } as Record<HazardCategory, string>,
    severities: {
      low: 'منخفضة',
      medium: 'متوسطة',
      high: 'مرتفعة',
    } as Record<Severity, string>,
    onboarding: {
      skip: 'تخطي',
      prev: 'السابق',
      next: 'التالي',
      start: 'ابدأ الآن',
      slide1Title: 'مرحباً بك في درب',
      slide1Body:
        'أبلغ عن العوائق في طريقك وساعد المشاة الآخرين على التنقل بأمان في الدار البيضاء.',
      slide2Title: 'قارن مساراتك',
      slide2Body:
        'اختر بين المسار الأسرع أو المسار الأكثر راحة مع تجنب البلاغات النشطة.',
      slide3Title: 'اختر لغتك',
      slide3Body:
        'اختر الفرنسية أو الإنجليزية أو العربية (من اليمين إلى اليسار). يتم حفظ اختيارك تلقائياً.',
      slide4Title: 'الخصوصية والقانون 09-08',
      slide4Body:
        'يُستخدم موقعك فقط أثناء فتح التطبيق، ولا يتم تسجيل أي سجل لتنقلاتك.',
    },
    map: {
      locationDisabled: 'تم تعطيل الموقع. الخريطة متمركزة على الدار البيضاء.',
      enable: 'تفعيل',
      score: 'المؤشر',
      confidence: 'الثقة',
      reports: 'بلاغ',
      reportsPlural: 'بلاغات',
      noReports: 'لا توجد بلاغات',
      severityLabel: 'الخطورة',
      refreshing: 'جارٍ التحديث...',
      loadError: 'تعذر تحميل البلاغات.',
      mapA11y: 'خريطة بلاغات المشاة في الدار البيضاء',
      refreshA11y: 'تحديث البلاغات',
      recenterA11y: 'إعادة التمركز على موقعي',
      filterBy: 'تصفية حسب',
    },
    routes: {
      loadingGraph: 'جارٍ تحميل المخطط التجريبي...',
      loadGraphError: 'تعذر تحميل المخطط التجريبي.',
      computeError: 'تعذر حساب المسارات.',
      from: 'الانطلاق',
      to: 'الوصول',
      swap: 'تبديل',
      compare: 'مقارنة المسارات',
      fastest: 'الأسرع',
      comfortable: 'الأكثر راحة',
      hazardsOnRoute: 'بلاغ(ات) على المسار',
      steps: 'نقاط المسار',
      sameNodeError: 'اختر نقطتين مختلفتين لحساب المسار.',
      startMarker: 'الانطلاق',
      endMarker: 'الوصول',
      mapA11y: 'معاينة مسارات المشاة في الدار البيضاء',
      minutesShort: 'د',
    },
    report: {
      intro: 'ساعد المشاة في الدار البيضاء عبر الإبلاغ عن عائق في طريقك.',
      authRequired: 'يتطلب تسجيل الدخول',
      authRequiredBody: 'سجّل الدخول أو أنشئ حساباً لنشر بلاغ.',
      goToAccount: 'الانتقال إلى الحساب',
      step1: 'نوع العائق',
      step2: 'مستوى الخطورة',
      step3: 'تفاصيل (اختياري)',
      step4: 'الموقع الحالي',
      notePlaceholder: 'صف بإيجاز ما تلاحظه.',
      locating: 'جارٍ تحديد الموقع...',
      locationUnavailable: 'الموقع غير متاح',
      locationRequired: 'الموقع مطلوب',
      locationRequiredBody: 'يرجى تفعيل الموقع قبل إرسال البلاغ.',
      locationFetchError: 'تعذر تحديد موقعك الحالي.',
      submitError: 'حدث خطأ أثناء إرسال البلاغ.',
      noHistory: 'لا يتم حفظ سجل التنقلات.',
      submit: 'نشر البلاغ',
      loginToSubmit: 'سجّل الدخول للنشر',
      expiryNote: 'تنتهي صلاحية البلاغات تلقائياً لتعكس الحالة الفعلية للشوارع.',
      successTitle: 'تم إرسال البلاغ',
      successBody: 'شكراً لمساهمتك في خريطة المشاة.',
      viewMap: 'عرض الخريطة',
      permissionTitle: 'إذن الموقع مطلوب',
      permissionBody:
        'يستخدم درب موقعك فقط أثناء فتح التطبيق لتحديد مكان البلاغ، ولا يتم تسجيل أي سجل للتنقل.',
      allowLocation: 'السماح بالموقع',
    },
    profile: {
      verifying: 'جارٍ التحقق من الجلسة...',
      login: 'تسجيل الدخول',
      register: 'إنشاء حساب',
      fullName: 'الاسم الكامل',
      fullNamePlaceholder: 'سلمى بنعلي',
      email: 'البريد الإلكتروني',
      password: 'كلمة المرور',
      passwordPlaceholder: '8 أحرف على الأقل',
      consent:
        'أوافق على معالجة بياناتي لنشر البلاغات (يتطلب الامتثال للقانون المغربي 09-08 / CNDP مراجعة قانونية قبل الإطلاق الفعلي).',
      signIn: 'دخول',
      createAccount: 'إنشاء حساب',
      privacyTitle: 'الخصوصية والبيانات',
      privacyBody1:
        'يُستخدم الموقع فقط أثناء فتح التطبيق دون سجل تنقل. يُحفظ رمز الجلسة داخل SecureStore.',
      privacyBody2:
        'الامتثال للقانون المغربي 09-08 (CNDP) يتطلب مراجعة قانونية قبل الإطلاق للمستخدمين الفعليين.',
      logout: 'تسجيل الخروج',
      deleteAccount: 'حذف حسابي',
      deleteConfirmTitle: 'حذف الحساب',
      deleteConfirmBody: 'سيتم حذف حسابك مع إخفاء هوية بلاغاتك لأغراض إحصائية.',
      missingName: 'يرجى إدخال الاسم.',
      missingCredentials: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.',
      missingConsent: 'يرجى الموافقة على شروط الخصوصية قبل إنشاء الحساب.',
      authError: 'تعذر إتمام عملية المصادقة.',
      deleteError: 'تعذر حذف الحساب في الوقت الحالي.',
      replayOnboarding: 'إعادة عرض المقدمة',
    },
    detail: {
      loading: 'جارٍ تحميل البلاغ...',
      loadError: 'تعذر تحميل هذا البلاغ.',
      notFound: 'البلاغ غير موجود',
      notFoundBody: 'قد يكون هذا البلاغ قد انتهت صلاحيته أو تم حذفه.',
      noNote: 'لا توجد ملاحظة إضافية.',
      coordinates: 'الإحداثيات',
      publishedOn: 'نُشر بتاريخ',
      reliability: 'موثوقية المجتمع',
      confirms: 'تأكيدات',
      disputes: 'اعتراضات',
      ownReport: 'لا يمكنك التصويت على بلاغك الخاص.',
      inactiveReport: 'هذا البلاغ غير نشط أو منتهي الصلاحية ولا يقبل التصويت.',
      confirm: 'تأكيد',
      dispute: 'اعتراض',
      signInToVote: 'تسجيل الدخول',
      voteConfirmed: 'تم تسجيل تأكيدك بنجاح.',
      voteDisputed: 'تم تسجيل اعتراضك بنجاح.',
      voteRemoved: 'تم سحب تصويتك.',
      voteError: 'تعذر تسجيل تصويتك.',
      footer: 'تقدير مبني على البيانات المتاحة. صوت واحد لكل مستخدم ويمكن تغييره في أي وقت.',
    },
  },
} as const;

export type TranslationBundle = (typeof TRANSLATIONS)[Language];

export function getDateLocale(language: Language): string {
  if (language === 'ar') return 'ar-MA';
  if (language === 'en') return 'en-US';
  return 'fr-FR';
}

interface LanguageContextValue {
  language: Language;
  isRTL: boolean;
  t: TranslationBundle;
  setLanguage: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('fr');

  useEffect(() => {
    void (async () => {
      try {
        const stored = await SecureStore.getItemAsync(LANG_KEY);
        if (stored === 'fr' || stored === 'en' || stored === 'ar') {
          setLanguageState(stored);
        }
      } catch {
        // Default to French when storage is unavailable.
      }
    })();
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    void SecureStore.setItemAsync(LANG_KEY, lang).catch(() => {});
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      isRTL: language === 'ar',
      t: TRANSLATIONS[language],
      setLanguage,
    }),
    [language, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useI18n must be used within LanguageProvider');
  }
  return ctx;
}