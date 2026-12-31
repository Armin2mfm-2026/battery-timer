import React, { useState, useEffect, useRef, useMemo } from 'react';
import packageJson from '../package.json';
import { APP_LINKS, getContactUrl, getPaymentUrl } from './config/links.js';
import { APP_RELEASE_HISTORY } from './config/appReleases.js';
import { getTutorialCopy } from './config/tutorialCopy.js';
import ProfilePhotoCropModal from './ProfilePhotoCropModal.jsx';
import {
  getKnownBatteryCapacitySuggestion,
  getKnownBatteryVoltageSuggestion,
  parseBatteryOcr,
  parseChargerOcr
} from './utils/profileOcr.js';
import { getPixelCropBounds } from './utils/profileCrop.js';
import { AppLauncher } from '@capacitor/app-launcher';
import { LocalNotifications } from '@capacitor/local-notifications';
import { 
  Zap, BatteryCharging, AlertTriangle, ShieldCheck, Plus, Trash2, Edit3, 
  Play, Pause, RefreshCw, Volume2, VolumeX, Settings, Bell, Info, Save, 
  CheckCircle2, Clock, Battery, BatteryFull, Layers, HelpCircle, ChevronRight,
  Flame, Award, Sparkles, Moon, Sun, ArrowUpRight, Globe,
  ShieldAlert, ChevronLeft, Video, Image as ImageIcon, X, ExternalLink, CreditCard, Mail, Key, Heart, MessageSquare, Send, Copy, Check, TrendingUp,
  Download, Upload, Cloud, CloudRain, CloudUpload, CloudDownload, RefreshCw as SyncIcon
} from 'lucide-react';

// Increment this when the displayed terms change so prior users must review them again.
const TERMS_VERSION = '1.0.0';
const TERMS_EFFECTIVE_DATE = '2026-11-10';
const TERMS_STORAGE_KEY = 'voltguard_terms_acceptance';
const APP_VERSION = packageJson.version;
const NOTIFICATION_ONBOARDING_STORAGE_KEY = 'voltguard_notification_onboarding_done';
const APP_UPDATE_NOTIFIED_VERSION_STORAGE_KEY = 'voltguard_app_update_notified_version';
const APP_UPDATE_MANIFEST_URL = import.meta.env.VITE_APP_UPDATE_MANIFEST_URL?.trim() || '';
const TIMER_NOTIFICATION_CHANNEL_ID = 'timer-completion';
const getNativeNotificationId = (slotId) => {
  let hash = 2166136261;
  for (let index = 0; index < slotId.length; index++) {
    hash = Math.imul(hash ^ slotId.charCodeAt(index), 16777619);
  }
  return hash & 0x7fffffff;
};
const compareAppVersions = (left, right) => {
  const leftParts = String(left).split('.').map(Number);
  const rightParts = String(right).split('.').map(Number);
  if (leftParts.length !== 3 || rightParts.length !== 3 ||
      [...leftParts, ...rightParts].some(part => !Number.isInteger(part) || part < 0)) {
    return null;
  }
  for (let index = 0; index < 3; index++) {
    if (leftParts[index] !== rightParts[index]) return leftParts[index] > rightParts[index] ? 1 : -1;
  }
  return 0;
};

const TERMS_SECTIONS = [
  {
    heading: '1. Agreement and eligibility',
    text: 'These Terms govern your use of VoltGuard Pro and its website, PWA, and any official mobile app. You accept by selecting “I agree” after reviewing these Terms. If you do not agree, do not use the app. If you are not old enough to enter a binding agreement where you live, use the app only with the involvement and permission of a parent or legal guardian.'
  },
  {
    heading: '2. What the app does—and does not do',
    text: 'The app provides user-entered battery profiles, calculations, reminders, and time estimates for convenience only. It does not measure battery state of charge, temperature, capacity, condition, or charger output; it does not connect to, control, stop, or disconnect a battery or charger. Estimates can be inaccurate or interrupted, and alarms or notifications may be delayed, unavailable, or prevented by device, browser, operating-system, or power settings. The app is not a safety system, professional engineering advice, or a substitute for manufacturer instructions.'
  },
  {
    heading: '3. Battery and charging safety',
    text: 'You are responsible for confirming the exact battery chemistry, size, condition, polarity, charger compatibility, settings, and environment using the manufacturers’ instructions. Use only a charger designed for that battery. Never rely on this app as the sole means of monitoring charging, and do not leave charging batteries unattended or charge damaged, leaking, hot, or otherwise suspect batteries. Stop charging and follow the manufacturers’ safety guidance if you notice unusual heat, odor, noise, swelling, leakage, or smoke. The app cannot prevent fire, injury, property damage, overcharging, or equipment failure.'
  },
  {
    heading: '4. Your responsibilities and acceptable use',
    text: 'Use the app lawfully and at your own discretion. Check any entered data and estimates before relying on them, keep your device and backups secure, and do not use the app where an inaccurate, delayed, or unavailable estimate could cause injury or damage. You remain responsible for your batteries, chargers, decisions, and compliance with local laws. Accepting these Terms does not authorize a payment. Any optional donation or paid offer is subject to its own price, payment, renewal, cancellation, refund, and withdrawal disclosures shown before you proceed.'
  },
  {
    heading: '5. Data and privacy',
    text: 'Profiles, settings, and history may be stored on your device or browser and can be lost when app or browser data is cleared. You control any backups you export or share. Optional features may involve third-party software or services. Read the applicable Privacy Notice and platform disclosures for details about data handling; these Terms are not a substitute for a legally required privacy notice. Do not enter information you do not want processed by the features you choose to use.'
  },
  {
    heading: '6. Third-party products and services',
    text: 'Battery, charger, platform, and service names are provided for identification or convenience and do not imply endorsement or a guarantee of compatibility. Third-party products and services are governed by their own instructions and terms. We do not control third-party services, and their availability or behavior may change.'
  },
  {
    heading: '7. Intellectual property and feedback',
    text: 'The app and its original content are owned by their respective rights holders and are protected by applicable intellectual-property laws. You may use the app for personal, lawful purposes, subject to these Terms and any applicable open-source licenses. If you send feedback, you allow us to use it to improve the app without an obligation to you, to the extent permitted by law.'
  },
  {
    heading: '8. Availability and changes',
    text: 'We may update, suspend, or discontinue features or the app, and we do not promise uninterrupted or error-free operation. We may revise these Terms. The current version and effective date are shown here. When a new version is released, the app will display a notice at your next launch and require your affirmative acceptance before further use. If you decline, you cannot use the app; close the app or browser. Acceptance is recorded on this device, so clearing its storage may cause the notice to appear again.'
  },
  {
    heading: '9. Disclaimers and liability',
    text: 'To the maximum extent the law permits, the app is provided “as is” and “as available,” without promises that estimates are accurate, that the app is suitable for a particular purpose, or that it will be uninterrupted or secure. To the maximum extent permitted by applicable law, the publisher is not liable for indirect or consequential loss arising from use of the app. Nothing in these Terms excludes or limits liability, warranty, remedy, or consumer rights that applicable law does not allow to be excluded or limited, including rights concerning death or personal injury caused by negligence, fraud, or intentional misconduct where such exclusion is prohibited.'
  },
  {
    heading: '10. Governing law and consumer rights',
    text: 'These general Terms do not claim to satisfy every country’s laws and do not select a governing law, court, arbitration process, or waive your right to bring a claim. Before distribution in a jurisdiction, the publisher must obtain local legal review and provide any required localized terms, privacy notice, publisher identity, address, and consumer disclosures. Mandatory protections and rights available to you under the laws that apply in your country or state remain unaffected. You may have additional rights that cannot be waived by contract.'
  },
  {
    heading: '11. Contact',
    text: `For questions about these Terms, contact ${APP_LINKS.contact.email}. The app publisher should provide its complete legal identity, geographic address, and any required local disclosures in the applicable store listing and legal notices.`
  }
];

// --- i18n TRANSLATION DICTIONARY WITH FULL LANGUAGE NAMES ---
const TRANSLATIONS = {
  en: {
    title: "VoltGuard Pro",
    subtitle: "Smart Battery Charging & Thermal Manager",
    dashboard: "Dashboard",
    statistics: "Statistics",
    batteryProfiles: "Battery Profiles",
    chargers: "Charger Profiles",
    safety: "Safety & Physics",
    history: "Log History",
    contactUs: "Contact Us",
    settings: "Settings",
    activeCharger: "Active Charger:",
    addSlot: "Add Battery Slot",
    noSlotsTitle: "No Active Battery Charging Slots",
    noSlotsDesc: "Add a battery profile to estimate charge time. The app does not directly monitor or control batteries or chargers; supervise charging and follow manufacturer guidance.",
    insertFirst: "Insert First Battery Slot",
    timeRemaining: "Time Remaining",
    timeExceeded: "Time Exceeded",
    targetTime: "Target Charge Time",
    progress: "Progress",
    pause: "Pause",
    resume: "Resume",
    stopCharge: "Stop Charge",
    terminateTimer: "Stop Charge",
    overcharging: "OVERCHARGING",
    done: "DONE",
    condition: "Battery Condition",
    newBattery: "New",
    usedBattery: "Used",
    priorUsage: "Prior Usage Duration",
    months: "Months",
    years: "Years",
    targetChargeMode: "Target Charge Mode",
    fullCharge100: "Full Charge (100% Target)",
    halfCharge50: "Half Charge (50% Storage Mode)",
    sohTitle: "State of Health (SoH)",
    rulTitle: "Remaining Useful Life (RUL)",
    chargeCycles: "Total Charge Cycles",
    overchargeInstances: "Overcharge Events",
    estRuntime: "Estimated Operating Runtime",
    heatLoss: "Efficiency & Heat Loss Index",
    healthTrend: "Degradation Trend Analysis",
    backupRestoreTitle: "Data Backup & Restore",
    backupRestoreDesc: "Export or import your complete battery profiles, chargers, and statistical logs securely.",
    includeStats: "Include Statistics & Log History in Backup",
    exportLocal: "Export Local Backup (.json)",
    importLocal: "Import Local Backup",
    exportGDrive: "Export to Google Drive",
    importGDrive: "Restore from Google Drive",
    exportICloud: "Export to Apple iCloud",
    importICloud: "Restore from Apple iCloud",
    backupSuccess: "✨ Backup successfully exported!",
    restoreSuccess: "✨ Data successfully restored from backup!",
    backupError: "Error: Invalid backup schema or corrupted file format.",
    alert50Title: "⚠️ Battery Health Alert (50% Capacity)",
    alert50Desc: "Battery has reached ~50% of original factory capacity due to wear.",
    alert30Title: "🚨 Critical Battery Warning (30% Capacity)",
    alert30Desc: "Battery capacity is critically low (~30%). Immediate replacement recommended.",
    donateTitle: "Donation options",
    donateDesc: "Choose what to support: ShareTheMeal campaigns, or VoltGuard Pro via Revolut or cryptocurrency.",
    donateOptionsButton: "More donation options",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMeal opens its campaign page. Revolut and crypto options support VoltGuard Pro.",
    cryptoDonationLabel: "Cryptocurrency donations",
    payWithRevolut: "Donate with Revolut",
    alarmSoundLabel: "Completion Alarm Sound",
    notificationsLabel: "Push Notifications",
    enable: "Enable",
    disable: "Disable",
    btcWalletTitle: "Bitcoin (BTC) Wallet Donation",
    usdtWalletTitle: "Tether (USDT TRC20) Wallet Donation",
    copied: "Copied!",
    errorChargerInUse: "Error: Cannot change, edit, or delete the active charger while battery slots are actively charging!",
    errorProfileInUse: "Error: Cannot modify or delete this battery profile while its battery is actively charging!",
    errorProfileRequired: "Error: Please select a battery profile or fill in all required fields before starting.",
    errorBatteryExists: "Error: A battery with the same name and specifications already exists.",
    errorChargerExists: "Error: A charger with the same name and specifications already exists.",
    errorValidation: "Please fix all validation errors before submitting.",
    errorIncompatibleBattery: "Error: Selected battery chemistry, size, or voltage is incompatible with this charger slot.",
    errorChargerCurrentMissing: "Add the per-slot charging current from the charger's manual to this charger profile before estimating this battery.",
    termsTitle: "Terms and Conditions",
    termsVersion: "Version",
    termsEffective: "Effective",
    termsFirstUseNotice: "Please review and accept these Terms and Conditions to use the app.",
    termsUpdateNotice: "Our Terms have been updated since the version previously accepted on this device. Review and accept the current version to continue.",
    termsAgreeCheckbox: "I have read and agree to these Terms and Conditions.",
    termsAccept: "Agree and continue",
    termsDecline: "Decline",
    termsDeclinedTitle: "Terms not accepted",
    termsDeclinedMessage: "You cannot use the app without accepting the current Terms. Close this app or browser window, or review the Terms and choose again.",
    termsReview: "Review Terms",
    termsStorageError: "Your acceptance could not be saved. You can continue this session, but these Terms will be shown again next time. Enable browser storage to remember your acceptance.",
    termsSettingsDescription: "Review the current terms and the version accepted on this device.",
    appUpdateTitle: "App updates",
    appUpdateDescription: "See the installed version, release notes, and get the latest update.",
    appUpdateCurrentVersion: "Current version",
    appUpdateHistory: "Version history",
    appUpdateAvailable: "A new version is available.",
    appUpdateNow: "Update app",
    appUpdateLater: "Later",
    appUpdateSettings: "View in Settings",
    appUpdateChecking: "Checking for updates…",
    appUpdateFailed: "Could not check for the update. Please try again.",
    appUpdatePwaHint: "The PWA will reload and fetch the latest deployed version.",
    appUpdateNativeHint: "Continue to your device’s app store to update.",
    notificationOnboardingTitle: "Enable notifications?",
    notificationOnboardingDescription: "Allow notifications for battery timer reminders and important app update alerts. You can change this anytime in Settings.",
    notificationOnboardingEnable: "Enable notifications",
    notificationOnboardingLater: "Not now",
    appUpdateNotificationTitle: "VoltGuard Pro update available",
    nativeNotificationsDescription: "Optional device reminders are scheduled for estimated timer completion. Delivery can still be delayed or disabled by device settings; this app does not monitor the battery."
  },
  fa: {
    title: "ولتشیلد پرو",
    subtitle: "مدیریت هوشمند شارژ و ایمنی حرارتی باتری",
    dashboard: "داشبورد",
    statistics: "آمار و سلامت",
    batteryProfiles: "پروفایل‌های باتری",
    chargers: "پروفایل‌های شارژر",
    safety: "ایمنی و فیزیک",
    history: "تاریخچه شارژ",
    contactUs: "تماس با ما",
    settings: "تنظیمات",
    activeCharger: "شارژر فعال:",
    addSlot: "افزودن اسلات باتری",
    noSlotsTitle: "هیچ اسلات شارژ فعالی وجود ندارد",
    noSlotsDesc: "برای تخمین زمان شارژ، یک پروفایل باتری اضافه کنید. برنامه باتری یا شارژر را مستقیماً پایش یا کنترل نمی‌کند؛ هنگام شارژ نظارت کنید و دستورالعمل سازنده را دنبال کنید.",
    insertFirst: "افزودن اولین باتری",
    timeRemaining: "زمان باقی‌مانده",
    timeExceeded: "زمان اضافه شارژ",
    targetTime: "زمان شارژ هدف",
    progress: "پیشرفت",
    pause: "توقف موقت",
    resume: "ادامه شارژ",
    stopCharge: "توقف شارژ",
    terminateTimer: "توقف شارژ",
    overcharging: "شارژ بیش از حد (خطر حرارت)",
    done: "تکمیل شد",
    condition: "وضعیت باتری",
    newBattery: "نو",
    usedBattery: "کارکرده",
    priorUsage: "مدت کارکرد قبلی",
    months: "ماه",
    years: "سال",
    targetChargeMode: "حالت هدف شارژ",
    fullCharge100: "شارژ کامل (هدف ۱۰۰٪)",
    halfCharge50: "نیمه شارژ (حالت ذخیره‌سازی ۵۰٪)",
    sohTitle: "شاخص سلامت (SoH)",
    rulTitle: "عکرم مفید باقی‌مانده (RUL)",
    chargeCycles: "تعداد چرخه شارژ",
    overchargeInstances: "موارد شارژ بیش از حد",
    estRuntime: "زمان تقریبی شارژدهی",
    heatLoss: "شاخص تلفات حرارتی و راندمان",
    healthTrend: "تحلیل روند افت سلامت",
    backupRestoreTitle: "پشتیبان‌گیری و بازیابی داده‌ها",
    backupRestoreDesc: "پروفایل‌های باتری، شارژرها و گزارش‌های آماری خود را به صورت ایمن صادر یا وارد کنید.",
    includeStats: "لحاظ کردن آمار و تاریخچه در فایل پشتیبان",
    exportLocal: "صدور پشتیبان محلی (.json)",
    importLocal: "وارد کردن پشتیبان محلی",
    exportGDrive: "ارسال به گوگل درایو",
    importGDrive: "بازیابی از گوگل درایو",
    exportICloud: "ارسال به اپل کلود (iCloud)",
    importICloud: "بازیابی از اپل کلود (iCloud)",
    backupSuccess: "✨ پشتیبان با موفقیت صادر شد!",
    restoreSuccess: "✨ اطلاعات با موفقیت از فایل پشتیبان بازیابی شد!",
    backupError: "خطا: ساختار فایل پشتیبان نامعتبر یا آسیب‌دیده است.",
    alert50Title: "⚠️ هشدار سلامت باتری (ظرفیت ۵۰٪)",
    alert50Desc: "ظرفیت باتری به دلیل استهلاک به حدود ۵۰٪ کاهش یافته است.",
    alert30Title: "🚨 هشدار بحرانی باتری (ظرفیت ۳۰٪)",
    alert30Desc: "ظرفیت باتری به شدت کاهش یافته (~۳۰٪). تعویض فوری توصیه می‌شود.",
    donateTitle: "گزینه‌های کمک مالی",
    donateDesc: "انتخاب کنید از چه چیزی حمایت کنید: کارزارهای ShareTheMeal یا VoltGuard Pro از طریق Revolut و رمزارز.",
    donateOptionsButton: "گزینه‌های بیشتر کمک مالی",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMeal صفحه کارزارهای خود را باز می‌کند. گزینه‌های Revolut و رمزارز از VoltGuard Pro حمایت می‌کنند.",
    cryptoDonationLabel: "کمک مالی با رمزارز",
    payWithRevolut: "کمک مالی با Revolut",
    alarmSoundLabel: "صدای زنگ هشدار اتمام شارژ",
    notificationsLabel: "اعلان‌های پوش",
    notificationOnboardingTitle: "فعال‌سازی اعلان‌ها؟",
    notificationOnboardingDescription: "اجازه دهید اعلان‌ها برای یادآورهای زمان‌سنج باتری و هشدارهای مهم به‌روزرسانی برنامه نمایش داده شوند. می‌توانید این تنظیم را هر زمان در تنظیمات تغییر دهید.",
    notificationOnboardingEnable: "فعال‌سازی اعلان‌ها",
    notificationOnboardingLater: "فعلاً نه",
    enable: "فعال",
    disable: "غیرفعال",
    btcWalletTitle: "کیف پول بیت‌کوین (BTC)",
    usdtWalletTitle: "کیف پول تتر (USDT)",
    copied: "کپی شد!",
    errorChargerInUse: "خطا: امکان تغییر، ویرایش یا حذف شارژر فعال در هنگام شارژ باتری‌ها وجود ندارد!",
    errorProfileInUse: "خطا: در حال حاضر این باتری در حال شارژ است، امکان ویرایش یا حذف پروفایل آن وجود ندارد!",
    errorProfileRequired: "خطا: لطفاً یک پروفایل باتری انتخاب کنید یا فیلدهای الزامی را پر کنید.",
    errorBatteryExists: "خطا: باتری با همین نام و مشخصات قبلاً وجود دارد.",
    errorChargerExists: "خطا: شارژر با همین نام و مشخصات قبلاً وجود دارد.",
    errorValidation: "لطفاً خطاهای فرم را برطرف کنید.",
    errorIncompatibleBattery: "خطا: شیمی، اندازه یا ولتاژ باتری انتخابی با این اسلات شارژر سازگار نیست."
  },
  it: {
    title: "VoltGuard Pro",
    subtitle: "Gestore Intelligente di Carica e Sicurezza",
    dashboard: "Dashboard",
    statistics: "Statistiche",
    batteryProfiles: "Profili Batterie",
    chargers: "Caricabatterie",
    safety: "Sicurezza",
    history: "Cronologia",
    contactUs: "Contattaci",
    settings: "Impostazioni",
    activeCharger: "Caricatore Attivo:",
    addSlot: "Aggiungi Slot",
    noSlotsTitle: "Nessuno slot di ricarica attivo",
    noSlotsDesc: "Aggiungi un profilo per stimare il tempo di ricarica. L’app non monitora né controlla direttamente batteria o caricatore; sorveglia la ricarica e segui le istruzioni del produttore.",
    insertFirst: "Inserisci prima batteria",
    timeRemaining: "Tempo Rimanente",
    timeExceeded: "Tempo Superato",
    targetTime: "Tempo Target",
    progress: "Progresso",
    pause: "Pausa",
    resume: "Riprendi",
    stopCharge: "Interrompi Carica",
    terminateTimer: "Interrompi Carica",
    overcharging: "SOVRACCARICA",
    done: "FATTO",
    condition: "Condizione Batteria",
    newBattery: "Nuova",
    usedBattery: "Usata",
    priorUsage: "Durata Utilizzo Precedente",
    months: "Mesi",
    years: "Anni",
    targetChargeMode: "Modalità Target Carica",
    fullCharge100: "Carica Completa (Target 100%)",
    halfCharge50: "Mezza Carica (Modalità Storage 50%)",
    sohTitle: "Stato di Salute (SoH)",
    rulTitle: "Vita Utile Rimanente (RUL)",
    chargeCycles: "Cicli di Carica Totali",
    overchargeInstances: "Eventi di Sovraccarica",
    estRuntime: "Autonomia Operativa Stimata",
    heatLoss: "Indice di Perdita Termica ed Efficienza",
    healthTrend: "Analisi Trend di Degrado",
    backupRestoreTitle: "Backup e Ripristino Dati",
    backupRestoreDesc: "Esporta o importa in modo sicuro i tuoi profili di batterie, caricabatterie e statistiche.",
    includeStats: "Includi statistiche e cronologia nel backup",
    exportLocal: "Esporta Backup Locale (.json)",
    importLocal: "Importa Backup Locale",
    exportGDrive: "Esporta su Google Drive",
    importGDrive: "Ripristina da Google Drive",
    exportICloud: "Esporta su Apple iCloud",
    importICloud: "Ripristina da Apple iCloud",
    backupSuccess: "✨ Backup esportato con successo!",
    restoreSuccess: "✨ Dati ripristinati con successo dal backup!",
    backupError: "Errore: schema di backup non valido o file corrotto.",
    alert50Title: "⚠️ Avviso Salute Batteria (Capacità 50%)",
    alert50Desc: "La batteria ha raggiunto circa il 50% della capacità originale.",
    alert30Title: "🚨 Avviso Critico Batteria (Capacità 30%)",
    alert30Desc: "Capacità della batteria criticamente bassa (~30%). Si consiglia la sostituzione.",
    donateTitle: "Opzioni di donazione",
    donateDesc: "Scegli cosa sostenere: le campagne ShareTheMeal oppure VoltGuard Pro tramite Revolut o criptovalute.",
    donateOptionsButton: "Altre opzioni di donazione",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMeal apre la pagina delle campagne. Le opzioni Revolut e criptovalute sostengono VoltGuard Pro.",
    cryptoDonationLabel: "Donazioni in criptovaluta",
    payWithRevolut: "Dona con Revolut",
    alarmSoundLabel: "Suono Allarme Completamento",
    notificationsLabel: "Notifiche Push",
    notificationOnboardingTitle: "Attivare le notifiche?",
    notificationOnboardingDescription: "Consenti le notifiche per i promemoria del timer batteria e gli avvisi importanti sugli aggiornamenti dell’app. Puoi modificare questa impostazione in qualsiasi momento nelle Impostazioni.",
    notificationOnboardingEnable: "Attiva notifiche",
    notificationOnboardingLater: "Non ora",
    enable: "Abilita",
    disable: "Disabilita",
    btcWalletTitle: "Indirizzo Bitcoin (BTC)",
    usdtWalletTitle: "Indirizzo USDT (TRC20)",
    copied: "Copiato!",
    errorChargerInUse: "Errore: impossibile cambiare, modificare o eliminare il caricatore attivo mentre ci sono slot in carica!",
    errorProfileInUse: "Errore: impossibile modificare o eliminare questo profilo mentre la batteria è in carica!",
    errorProfileRequired: "Errore: selezionare un profilo batteria o compilare i campi richiesti.",
    errorBatteryExists: "Errore: esiste già una batteria con lo stesso nome e le stesse specifiche.",
    errorChargerExists: "Errore: esiste già un caricabatterie con lo stesso nome e le stesse specifiche.",
    errorValidation: "Correggere gli errori prima di inviare.",
    errorIncompatibleBattery: "Errore: chimica, dimensione o tensione della batteria selezionata non compatibile con questo slot."
  },
  es: {
    title: "VoltGuard Pro",
    subtitle: "Gestor Inteligente de Carga y Temperatura",
    dashboard: "Panel",
    statistics: "Estadísticas",
    batteryProfiles: "Perfiles de Batería",
    chargers: "Cargadores",
    safety: "Seguridad",
    history: "Historial",
    contactUs: "Contacto",
    settings: "Ajustes",
    activeCharger: "Cargador Activo:",
    addSlot: "Añadir Ranura",
    noSlotsTitle: "No hay ranuras activas",
    noSlotsDesc: "Añade un perfil para estimar el tiempo de carga. La aplicación no supervisa ni controla directamente la batería o el cargador; vigila la carga y sigue las instrucciones del fabricante.",
    insertFirst: "Insertar Primera Batería",
    timeRemaining: "Tiempo Restante",
    timeExceeded: "Tiempo Excedido",
    targetTime: "Tiempo Objetivo",
    progress: "Progreso",
    pause: "Pausar",
    resume: "Reanudar",
    stopCharge: "Detener Carga",
    terminateTimer: "Detener Carga",
    overcharging: "SOBRECARGANDO",
    done: "LISTO",
    condition: "Condición de Batería",
    newBattery: "Nueva",
    usedBattery: "Usada",
    priorUsage: "Duración de Uso Previsto",
    months: "Meses",
    years: "Años",
    targetChargeMode: "Modo de Carga Objetivo",
    fullCharge100: "Carga Completa (Objetivo 100%)",
    halfCharge50: "Media Carga (Modo Almacenamiento 50%)",
    sohTitle: "Estado de Salud (SoH)",
    rulTitle: "Vida Útil Restante (RUL)",
    chargeCycles: "Ciclos de Carga Totales",
    overchargeInstances: "Eventos de Sobrecarga",
    estRuntime: "Autonomía Operativa Estimada",
    heatLoss: "Índice de Pérdida Térmica y Eficiencia",
    healthTrend: "Análisis de Tendencia de Degradación",
    backupRestoreTitle: "Copia de Seguridad y Restauración",
    backupRestoreDesc: "Exporte o importe de forma segura sus perfiles de batería, cargadores y registros estadísticos.",
    includeStats: "Incluir estadísticas e historial en la copia",
    exportLocal: "Exportar Copia Local (.json)",
    importLocal: "Importar Copia Local",
    exportGDrive: "Exportar a Google Drive",
    importGDrive: "Restaurar desde Google Drive",
    exportICloud: "Exportar a Apple iCloud",
    importICloud: "Restaurar desde Apple iCloud",
    backupSuccess: "✨ ¡Copia de seguridad exportada con éxito!",
    restoreSuccess: "✨ ¡Datos restaurados con éxito desde la copia!",
    backupError: "Error: Esquema de copia no válido o archivo dañado.",
    alert50Title: "⚠️ Alerta de Salud de Batería (Capacidad 50%)",
    alert50Desc: "La batería ha alcanzado ~50% de su capacidad original por desgaste.",
    alert30Title: "🚨 Advertencia Crítica de Batería (Capacidad 30%)",
    alert30Desc: "Capacidad críticamente baja (~30%). Se recomienda reemplazo inmediato.",
    donateTitle: "Opciones de donación",
    donateDesc: "Elige qué apoyar: campañas de ShareTheMeal o VoltGuard Pro mediante Revolut o criptomonedas.",
    donateOptionsButton: "Más opciones de donación",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMeal abre su página de campañas. Revolut y las criptomonedas apoyan VoltGuard Pro.",
    cryptoDonationLabel: "Donaciones con criptomonedas",
    payWithRevolut: "Donar con Revolut",
    alarmSoundLabel: "Sonido de Alarma de Carga",
    notificationsLabel: "Notificaciones Push",
    notificationOnboardingTitle: "¿Activar notificaciones?",
    notificationOnboardingDescription: "Permite notificaciones para los recordatorios del temporizador de batería y avisos importantes de actualizaciones de la app. Puedes cambiar esto en cualquier momento en Ajustes.",
    notificationOnboardingEnable: "Activar notificaciones",
    notificationOnboardingLater: "Ahora no",
    enable: "Habilitar",
    disable: "Deshabilitar",
    btcWalletTitle: "Billetera Bitcoin (BTC)",
    usdtWalletTitle: "Billetera USDT (TRC20)",
    copied: "¡Copiado!",
    errorChargerInUse: "Error: No se puede cambiar, editar o eliminar el cargador activo mientras hay baterías cargando.",
    errorProfileInUse: "Error: No se puede modificar este perfil mientras su batería está cargando.",
    errorProfileRequired: "Error: Seleccione un perfil o complete los campos obligatorios.",
    errorBatteryExists: "Error: Ya existe una batería con el mismo nombre y especificaciones.",
    errorChargerExists: "Error: Ya existe un cargador con el mismo nombre y especificaciones.",
    errorValidation: "Corrija los errores antes de continuar.",
    errorIncompatibleBattery: "Error: la química, el tamaño o el voltaje de la batería seleccionada no son compatibles con esta ranura."
  },
  zh: {
    title: "VoltGuard Pro",
    subtitle: "智能电池充电与安全管理器",
    dashboard: "仪表盘",
    statistics: "统计与健康",
    batteryProfiles: "电池配置",
    chargers: "充电器配置",
    safety: "安全指南",
    history: "历史记录",
    contactUs: "联系我们",
    settings: "设置",
    activeCharger: "当前充电器：",
    addSlot: "添加电池槽",
    noSlotsTitle: "暂无激活的充电槽",
    noSlotsDesc: "添加电池配置以估算充电时间。本应用不会直接监测或控制电池或充电器；请监督充电并遵循制造商说明。",
    insertFirst: "添加第一个电池槽",
    timeRemaining: "剩余时间",
    timeExceeded: "超出时间",
    targetTime: "目标充电时间",
    progress: "进度",
    pause: "暂停",
    resume: "恢复",
    stopCharge: "停止充电",
    terminateTimer: "停止充电",
    overcharging: "过度充电",
    done: "完成",
    condition: "电池状况",
    newBattery: "全新",
    usedBattery: "二手/已用",
    priorUsage: "先前使用时长",
    months: "个月",
    years: "年",
    targetChargeMode: "目标充电模式",
    fullCharge100: "充满电（100% 目标）",
    halfCharge50: "半电存储（50% 目标）",
    sohTitle: "健康度 (SoH)",
    rulTitle: "剩余寿命 (RUL)",
    chargeCycles: "总充电循环次数",
    overchargeInstances: "过充事件次数",
    estRuntime: "预计续航运行时间",
    heatLoss: "效率与热损耗指数",
    healthTrend: "容量衰减趋势分析",
    backupRestoreTitle: "数据备份与恢复",
    backupRestoreDesc: "安全导出或导入您的完整电池配置、充电器和统计日志文件。",
    includeStats: "在备份中包含统计与历史日志",
    exportLocal: "导出本地备份 (.json)",
    importLocal: "导入本地备份",
    exportGDrive: "导出至谷歌云端硬盘",
    importGDrive: "从谷歌云端硬盘恢复",
    exportICloud: "导出至苹果 iCloud",
    importICloud: "从苹果 iCloud 恢复",
    backupSuccess: "✨ 备份导出成功！",
    restoreSuccess: "✨ 已成功从备份中恢复数据！",
    backupError: "错误：备份架构无效或文件已损坏。",
    alert50Title: "⚠️ 电池健康警告（50% 容量）",
    alert50Desc: "由于正常老化，电池容量已降至原始容量的 ~50%。",
    alert30Title: "🚨 电池严重警告（30% 容量）",
    alert30Desc: "电池容量极低 (~30%)，强烈建议更换新电池。",
    donateTitle: "捐赠选项",
    donateDesc: "选择支持对象：ShareTheMeal 活动，或通过 Revolut 和加密货币支持 VoltGuard Pro。",
    donateOptionsButton: "更多捐赠方式",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMeal 将打开其活动页面。Revolut 和加密货币选项用于支持 VoltGuard Pro。",
    cryptoDonationLabel: "加密货币捐赠",
    payWithRevolut: "通过 Revolut 捐赠",
    alarmSoundLabel: "充电完成提示音",
    notificationsLabel: "推送通知",
    notificationOnboardingTitle: "启用通知？",
    notificationOnboardingDescription: "允许接收电池计时器提醒和重要应用更新提醒的通知。你可以随时在设置中更改。",
    notificationOnboardingEnable: "启用通知",
    notificationOnboardingLater: "暂不",
    enable: "开启",
    disable: "关闭",
    btcWalletTitle: "比特币 (BTC) 钱包地址",
    usdtWalletTitle: "泰达币 (USDT) 钱包地址",
    copied: "已复制！",
    errorChargerInUse: "错误：电池充电中时，无法更改、编辑或删除当前使用的充电器！",
    errorProfileInUse: "错误：该电池正在充电中，无法编辑或删除此电池配置！",
    errorProfileRequired: "错误：请选择电池配置或填写所有必填字段。",
    errorBatteryExists: "错误：已存在具有相同名称和规格的电池。",
    errorChargerExists: "错误：已存在具有相同名称和规格的充电器。",
    errorValidation: "请修正表单错误后提交。",
    errorIncompatibleBattery: "错误：所选电池的化学体系、尺寸或电压与此充电槽不兼容。"
  },
  fr: {
    title: "VoltGuard Pro",
    subtitle: "Gestionnaire Intelligent de Charge et de Batterie",
    dashboard: "Tableau de bord",
    statistics: "Statistiques",
    batteryProfiles: "Profils de piles",
    chargers: "Chargeurs",
    safety: "Sécurité",
    history: "Historique",
    contactUs: "Contact",
    settings: "Paramètres",
    activeCharger: "Chargeur Actif:",
    addSlot: "Ajouter un emplacement",
    noSlotsTitle: "Aucun emplacement actif",
    noSlotsDesc: "Ajoutez un profil pour estimer le temps de charge. L’application ne surveille ni ne contrôle directement la batterie ou le chargeur ; surveillez la charge et suivez les consignes du fabricant.",
    insertFirst: "Insérer une pile",
    timeRemaining: "Temps Restant",
    timeExceeded: "Temps Dépassé",
    targetTime: "Temps Cible",
    progress: "Progrès",
    pause: "Pause",
    resume: "Reprendre",
    stopCharge: "Arrêter la charge",
    terminateTimer: "Arrêter la charge",
    overcharging: "SURCHARGE",
    done: "TERMINÉ",
    condition: "État de la pile",
    newBattery: "Neuve",
    usedBattery: "Usagée",
    priorUsage: "Durée d'utilisation antérieure",
    months: "Mois",
    years: "Ans",
    targetChargeMode: "Mode de charge cible",
    fullCharge100: "Charge complète (Cible 100%)",
    halfCharge50: "Demi-charge (Mode stockage 50%)",
    sohTitle: "État de santé (SoH)",
    rulTitle: "Durée de vie utile restante (RUL)",
    chargeCycles: "Cycles de charge totaux",
    overchargeInstances: "Événements de surcharge",
    estRuntime: "Autonomie de fonctionnement estimée",
    heatLoss: "Indice de perte thermique et d'efficacité",
    healthTrend: "Analyse de la tendance de dégradation",
    backupRestoreTitle: "Sauvegarde et Restauration",
    backupRestoreDesc: "Exportez ou importez en toute sécurité vos profils, chargeurs et statistiques.",
    includeStats: "Inclure les statistiques et l'historique dans la sauvegarde",
    exportLocal: "Exporter la sauvegarde locale (.json)",
    importLocal: "Importer une sauvegarde locale",
    exportGDrive: "Exporter vers Google Drive",
    importGDrive: "Restaurer depuis Google Drive",
    exportICloud: "Exporter vers Apple iCloud",
    importICloud: "Restaurer depuis Apple iCloud",
    backupSuccess: "✨ Sauvegarde exportée avec succès !",
    restoreSuccess: "✨ Données restaurées avec succès depuis la sauvegarde !",
    backupError: "Erreur : schéma de sauvegarde invalide ou fichier corrompu.",
    alert50Title: "⚠️ Alerte santé de la pile (Capacité 50%)",
    alert50Desc: "La pile a atteint ~50% de sa capacité d'usine d'origine.",
    alert30Title: "🚨 Avertissement critique de pile (Capacité 30%)",
    alert30Desc: "Capacité de la pile critique (~30%). Remplacement recommandé.",
    donateTitle: "Options de don",
    donateDesc: "Choisissez votre soutien : les campagnes ShareTheMeal ou VoltGuard Pro via Revolut ou les cryptomonnaies.",
    donateOptionsButton: "Plus d’options de don",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMeal ouvre sa page de campagnes. Revolut et les cryptomonnaies soutiennent VoltGuard Pro.",
    cryptoDonationLabel: "Dons en cryptomonnaie",
    payWithRevolut: "Donner avec Revolut",
    alarmSoundLabel: "Son de l'alarme de fin",
    notificationsLabel: "Notifications Push",
    notificationOnboardingTitle: "Activer les notifications ?",
    notificationOnboardingDescription: "Autorisez les notifications pour les rappels du minuteur de batterie et les alertes importantes de mise à jour de l’application. Vous pouvez modifier ce choix à tout moment dans les Paramètres.",
    notificationOnboardingEnable: "Activer les notifications",
    notificationOnboardingLater: "Plus tard",
    enable: "Activer",
    disable: "Désactiver",
    btcWalletTitle: "Adresse Bitcoin (BTC)",
    usdtWalletTitle: "Adresse USDT (TRC20)",
    copied: "Copié !",
    errorChargerInUse: "Erreur : impossible de changer, modifier ou supprimer le chargeur actif lorsque des emplacements sont en charge.",
    errorProfileInUse: "Erreur : impossible de modifier ce profil pendant que sa pile est en charge.",
    errorProfileRequired: "Erreur : veuillez sélectionner un profil de pile ou remplir les champs.",
    errorBatteryExists: "Erreur : Une pile avec le même nom et les mêmes spécifications existe déjà.",
    errorChargerExists: "Erreur : Un chargeur avec le même nom et les mêmes spécifications existe déjà.",
    errorValidation: "Veuillez corriger les erreurs avant de soumettre.",
    errorIncompatibleBattery: "Erreur : la chimie, la taille ou la tension de la pile sélectionnée n’est pas compatible avec cet emplacement."
  },
  de: {
    title: "VoltGuard Pro",
    subtitle: "Intelligenter Lade- und Thermikmanager",
    dashboard: "Übersicht",
    statistics: "Statistiken",
    batteryProfiles: "Batterieprofile",
    chargers: "Ladegeräte",
    safety: "Sicherheit",
    history: "Verlauf",
    contactUs: "Kontakt",
    settings: "Einstellungen",
    activeCharger: "Aktives Ladegerät:",
    addSlot: "Slot Hinzufügen",
    noSlotsTitle: "Keine aktiven Ladeslots",
    noSlotsDesc: "Fügen Sie ein Profil hinzu, um die Ladezeit zu schätzen. Die App überwacht oder steuert weder Akku noch Ladegerät direkt; beaufsichtigen Sie den Ladevorgang und beachten Sie die Herstellerangaben.",
    insertFirst: "Ersten Slot einfügen",
    timeRemaining: "Verbleibende Zeit",
    timeExceeded: "Zeit überschritten",
    targetTime: "Ziel-Ladezeit",
    progress: "Fortschritt",
    pause: "Pause",
    resume: "Fortsetzen",
    stopCharge: "Ladevorgang stoppen",
    terminateTimer: "Ladevorgang stoppen",
    overcharging: "ÜBERLADUNG",
    done: "FERTIG",
    condition: "Batteriezustand",
    newBattery: "Neu",
    usedBattery: "Gebraucht",
    priorUsage: "Bisherige Nutzungsdauer",
    months: "Monate",
    years: "Jahre",
    targetChargeMode: "Ladeziel-Modus",
    fullCharge100: "Vollladung (100% Ziel)",
    halfCharge50: "Teilladung (50% Storage-Modus)",
    sohTitle: "Gesundheitszustand (SoH)",
    rulTitle: "Verbleibende Lebensdauer (RUL)",
    chargeCycles: "Ladezyklen gesamt",
    overchargeInstances: "Überladungsereignisse",
    estRuntime: "Geschätzte Betriebslaufzeit",
    healthTrend: "Degradations-Trendanalyse",
    backupRestoreTitle: "Datensicherung & Wiederherstellung",
    backupRestoreDesc: "Exportieren oder importieren Sie Ihre Batterieprofile, Ladegeräte und Statistiken sicher.",
    includeStats: "Statistiken & Verlauf in Backup einbeziehen",
    exportLocal: "Lokales Backup exportieren (.json)",
    importLocal: "Lokales Backup importieren",
    exportGDrive: "In Google Drive exportieren",
    importGDrive: "Aus Google Drive wiederherstellen",
    exportICloud: "In Apple iCloud exportieren",
    importICloud: "Aus Apple iCloud wiederherstellen",
    backupSuccess: "✨ Backup erfolgreich exportiert!",
    restoreSuccess: "✨ Daten erfolgreich aus Backup wiederhergestellt!",
    backupError: "Fehler: Ungültiges Backup-Schema oder beschädigte Datei.",
    alert50Title: "⚠️ Batteriezustand-Warnung (50% Kapazität)",
    alert50Desc: "Der Akku hat durch Verschleiß ~50% der Ursprungskapazität erreicht.",
    alert30Title: "🚨 Kritische Batteriewarnung (30% Kapazität)",
    alert30Desc: "Akkukapazität kritisch niedrig (~30%). Sofortiger Austausch empfohlen.",
    donateTitle: "Spendenoptionen",
    donateDesc: "Wählen Sie, was Sie unterstützen möchten: ShareTheMeal-Kampagnen oder VoltGuard Pro über Revolut oder Kryptowährung.",
    donateOptionsButton: "Weitere Spendenoptionen",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMeal öffnet die Kampagnenseite. Revolut und Kryptowährungen unterstützen VoltGuard Pro.",
    cryptoDonationLabel: "Kryptowährungsspenden",
    payWithRevolut: "Mit Revolut spenden",
    alarmSoundLabel: "Alarmton bei Ladeende",
    notificationsLabel: "Push-Benachrichtigungen",
    notificationOnboardingTitle: "Benachrichtigungen aktivieren?",
    notificationOnboardingDescription: "Erlaube Benachrichtigungen für Batterie-Timer-Erinnerungen und wichtige App-Update-Hinweise. Du kannst dies jederzeit in den Einstellungen ändern.",
    notificationOnboardingEnable: "Benachrichtigungen aktivieren",
    notificationOnboardingLater: "Jetzt nicht",
    enable: "Aktivieren",
    disable: "Deaktivieren",
    btcWalletTitle: "Bitcoin (BTC) Wallet-Adresse",
    usdtWalletTitle: "USDT (TRC20) Wallet-Adresse",
    copied: "Kopiert!",
    errorChargerInUse: "Fehler: Das aktive Ladegerät kann während des aktiven Ladevorgangs nicht gewechselt, bearbeitet oder gelöscht werden.",
    errorProfileInUse: "Fehler: Dieses Profil kann während des aktiven Ladevorgangs nicht bearbeitet oder gelöscht werden.",
    errorProfileRequired: "Fehler: Bitte wählen Sie ein Batterieprofil oder füllen Sie die Pflichtfelder aus.",
    errorBatteryExists: "Fehler: Ein Akku mit demselben Namen und denselben Spezifikationen existiert bereits.",
    errorChargerExists: "Fehler: Ein Ladegerät mit demselben Namen und denselben Spezifikationen existiert bereits.",
    errorValidation: "Bitte korrigieren Sie die Fehler.",
    errorIncompatibleBattery: "Fehler: Chemie, Größe oder Spannung des ausgewählten Akkus sind mit diesem Ladeslot nicht kompatibel."
  },
  ar: {
    title: "VoltGuard Pro",
    subtitle: "مدير شحن البطارية والأمان الذكي",
    dashboard: "لوحة التحكم",
    statistics: "الإحصائيات والصحة",
    batteryProfiles: "ملفات البطارية",
    chargers: "الشواحن",
    safety: "الأمان",
    history: "السجل",
    contactUs: "اتصل بنا",
    settings: "الإعدادات",
    activeCharger: "الشاحن النشط:",
    addSlot: "إضافة فتحة",
    noSlotsTitle: "لا توجد فتحات شحن نشطة",
    noSlotsDesc: "أضف ملفاً لتقدير وقت الشحن. لا يراقب التطبيق البطارية أو الشاحن أو يتحكم بهما مباشرة؛ راقب الشحن واتبع تعليمات الشركة المصنّعة.",
    insertFirst: "إضافة أول بطارية",
    timeRemaining: "الوقت المتبقي",
    timeExceeded: "الوقت المنقضي",
    targetTime: "وقت الشحن المستهدف",
    progress: "التقدم",
    pause: "إيقاف مؤقت",
    resume: "استئناف",
    stopCharge: "إيقاف الشحن",
    terminateTimer: "إيقاف الشحن",
    overcharging: "الشحن الزائد",
    done: "تم",
    condition: "حالة البطارية",
    newBattery: "جديدة",
    usedBattery: "مستعملة",
    priorUsage: "مدة الاستخدام السابقة",
    months: "أشهر",
    years: "سنوات",
    targetChargeMode: "وضع هدف الشحن",
    fullCharge100: "شحن كامل (هدف 100%)",
    halfCharge50: "نصف شحن (وضع تخزين 50%)",
    sohTitle: "حالة الصحة (SoH)",
    rulTitle: "العمر المتبقي (RUL)",
    chargeCycles: "دورات الشحن الإجمالية",
    overchargeInstances: "حالات الشحن الزائد",
    estRuntime: "وقت التشغيل المقدر",
    heatLoss: "مؤشر الفقد الحراري والكفاءة",
    healthTrend: "تحليل اتجاه تدهور السعة",
    backupRestoreTitle: "النسخ الاحتياطي والاستعادة",
    backupRestoreDesc: "تصدير أو استيراد ملفات تعريف البطارية والشواحن والإحصائيات الخاصة بك بأمان.",
    includeStats: "تضمين الإحصائيات وسجل السجل في النسخة الاحتياطية",
    exportLocal: "تصدير نسخة احتياطية محلية (.json)",
    importLocal: "استيراد نسخة احتياطية محلية",
    exportGDrive: "التصدير إلى Google Drive",
    importGDrive: "الاستعادة من Google Drive",
    exportICloud: "التصدير إلى Apple iCloud",
    importICloud: "الاستعادة من Apple iCloud",
    backupSuccess: "✨ تم تصدير النسخة الاحتياطية بنجاح!",
    restoreSuccess: "✨ تمت استعادة البيانات بنجاح من النسخة الاحتياطية!",
    backupError: "خطأ: مخطط النسخ الاحتياطي غير صالح أو الملف التالف.",
    alert50Title: "⚠️ تنبيه صحة البطارية (سعة 50%)",
    alert50Desc: "وصلت سعة البطارية إلى ~50% من السعة الأصلية للمصنع بسبب الاستهلاك.",
    alert30Title: "🚨 تحذير حرج للبطارية (سعة 30%)",
    alert30Desc: "سعة البطارية منخفضة جداً (~30%). يوصى بالاستبدال الفوري.",
    donateTitle: "خيارات التبرع",
    donateDesc: "اختر ما تريد دعمه: حملات ShareTheMeal أو VoltGuard Pro عبر Revolut أو العملات الرقمية.",
    donateOptionsButton: "المزيد من خيارات التبرع",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "يفتح ShareTheMeal صفحة حملاته. خيارات Revolut والعملات الرقمية تدعم VoltGuard Pro.",
    cryptoDonationLabel: "التبرع بالعملات الرقمية",
    payWithRevolut: "التبرع عبر Revolut",
    alarmSoundLabel: "صوت تنبيه اكتمال الشحن",
    notificationsLabel: "إشعارات الدفع",
    notificationOnboardingTitle: "تفعيل الإشعارات؟",
    notificationOnboardingDescription: "اسمح بالإشعارات لتذكيرات مؤقت البطارية وتنبيهات تحديثات التطبيق المهمة. يمكنك تغيير ذلك في أي وقت من الإعدادات.",
    notificationOnboardingEnable: "تفعيل الإشعارات",
    notificationOnboardingLater: "ليس الآن",
    enable: "تمكين",
    disable: "تعطيل",
    btcWalletTitle: "عنوان محفظة بيتكوين (BTC)",
    usdtWalletTitle: "عنوان محفظة تتر (USDT)",
    copied: "تم النسخ!",
    errorChargerInUse: "خطأ: لا يمكن تغيير أو تعديل أو حذف الشاحن النشط أثناء شحن البطاريات.",
    errorProfileInUse: "خطأ: لا يمكن تعديل أو حذف هذا الملف الشخصي أثناء شحن بطاريته.",
    errorProfileRequired: "خطأ: يرجى اختيار ملف بطارية أو ملء حقول المطلوبة.",
    errorBatteryExists: "خطأ: توجد بطارية بنفس الاسم والمواصفات بالفعل.",
    errorChargerExists: "خطأ: يوجد شاحن بنفس الاسم والمواصفات بالفعل.",
    errorValidation: "يرجى تصحيح أخطاء النموذج.",
    errorIncompatibleBattery: "خطأ: كيمياء البطارية المحددة أو حجمها أو جهدها غير متوافق مع فتحة الشاحن هذه."
  },
  ja: {
    title: "VoltGuard Pro",
    subtitle: "スマートバッテリー充電＆安全マネージャー",
    dashboard: "ダッシュボード",
    statistics: "統計・健康状態",
    batteryProfiles: "バッテリープロファイル",
    chargers: "充電器プロファイル",
    safety: "安全性",
    history: "履歴",
    contactUs: "お問い合わせ",
    settings: "設定",
    activeCharger: "アクティブ充電器：",
    addSlot: "スロット追加",
    noSlotsTitle: "アクティブなスロットがありません",
    noSlotsDesc: "充電時間を推定するには電池プロファイルを追加してください。アプリは電池や充電器を直接監視・制御しません。充電を監視し、メーカーの指示に従ってください。",
    insertFirst: "最初のバッテリーを追加",
    timeRemaining: "残り時間",
    timeExceeded: "超過時間",
    targetTime: "目標時間",
    progress: "進捗",
    pause: "一時停止",
    resume: "再開",
    stopCharge: "充電停止",
    terminateTimer: "充電停止",
    overcharging: "過充電",
    done: "完了",
    condition: "バッテリー状態",
    newBattery: "新品",
    usedBattery: "中古",
    priorUsage: "使用期間",
    months: "ヶ月",
    years: "年",
    targetChargeMode: "目標充電モード",
    fullCharge100: "フル充電 (100% 目標)",
    halfCharge50: "ハーフ充電 (50% ストレージモード)",
    sohTitle: "健康度 (SoH)",
    rulTitle: "残存寿命 (RUL)",
    chargeCycles: "総充電サイクル数",
    overchargeInstances: "過充電回数",
    estRuntime: "推定稼働時間",
    heatLoss: "効率・熱損失インデックス",
    healthTrend: "劣化傾向分析",
    backupRestoreTitle: "データのバックアップと復元",
    backupRestoreDesc: "バッテリープロファイル、充電器、および統計ログを安全にエクスポートまたはインポートします。",
    includeStats: "バックアップに統計と履歴ログを含める",
    exportLocal: "ローカルバックアップのエクスポート (.json)",
    importLocal: "ローカルバックアップのインポート",
    exportGDrive: "Google ドライブへエクスポート",
    importGDrive: "Google ドライブから復元",
    exportICloud: "Apple iCloudへエクスポート",
    importICloud: "Apple iCloudから復元",
    backupSuccess: "✨ バックアップのエクスポートに成功しました！",
    restoreSuccess: "✨ バックアップからデータを正常に復元しました！",
    backupError: "エラー: バックアップのスキーマが無効であるか、ファイルが破損しています。",
    alert50Title: "⚠️ バッテリー健康警告 (容量50%)",
    alert50Desc: "経年劣化により、バッテリー容量が工場出荷時の ~50% に低下しました。",
    alert30Title: "🚨 バッテリー重大警告 (容量30%)",
    alert30Desc: "バッテリー容量が非常に低下しています (~30%)。速やかな交換をお勧めします。",
    donateTitle: "寄付オプション",
    donateDesc: "支援先を選択してください：ShareTheMealのキャンペーン、またはRevolut・暗号資産によるVoltGuard Proへの支援。",
    donateOptionsButton: "その他の寄付方法",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMealのキャンペーンページを開きます。Revolutと暗号資産の寄付はVoltGuard Proを支援します。",
    cryptoDonationLabel: "暗号資産で寄付",
    payWithRevolut: "Revolutで寄付",
    alarmSoundLabel: "完了アラーム音",
    notificationsLabel: "プッシュ通知",
    notificationOnboardingTitle: "通知を有効にしますか？",
    notificationOnboardingDescription: "バッテリータイマーのリマインダーや重要なアプリ更新のお知らせに関する通知を許可します。この設定は設定画面からいつでも変更できます。",
    notificationOnboardingEnable: "通知を有効にする",
    notificationOnboardingLater: "今はしない",
    enable: "有効",
    disable: "無効",
    btcWalletTitle: "ビットコイン (BTC) ウォレット",
    usdtWalletTitle: "テザー (USDT) ウォレット",
    copied: "コピーしました！",
    errorChargerInUse: "エラー: 充電中のスロットがあるため、アクティブな充電器の変更、編集、削除はできません。",
    errorProfileInUse: "エラー: このバッテリーの充電中はプロファイルの編集や削除を行えません。",
    errorProfileRequired: "エラー: バッテリープロファイルを選択するか、必須項目を入力してください。",
    errorBatteryExists: "エラー: 同じ名前と仕様のバッテリーが既に存在します。",
    errorChargerExists: "エラー: 同じ名前と仕様の充電器が既に存在します。",
    errorValidation: "エラーを修正してください。",
    errorIncompatibleBattery: "エラー: 選択した電池の化学組成、サイズ、または電圧はこの充電スロットと互換性がありません。"
  },
  pt: {
    title: "VoltGuard Pro",
    subtitle: "Gerenciador Inteligente de Carga e Bateria",
    dashboard: "Painel",
    statistics: "Estatísticas",
    batteryProfiles: "Perfis de Bateria",
    chargers: "Carregadores",
    safety: "Segurança",
    history: "Histórico",
    contactUs: "Contato",
    settings: "Configurações",
    activeCharger: "Carregador Ativo:",
    addSlot: "Adicionar Slot",
    noSlotsTitle: "Nenhum slot de carga ativo",
    noSlotsDesc: "Adicione um perfil para estimar o tempo de carga. O aplicativo não monitora nem controla diretamente a bateria ou o carregador; supervisione a carga e siga as instruções do fabricante.",
    insertFirst: "Inserir primeira bateria",
    timeRemaining: "Tempo Restante",
    timeExceeded: "Tempo Excedido",
    targetTime: "Tempo Alvo",
    progress: "Progresso",
    pause: "Pausar",
    resume: "Retomar",
    stopCharge: "Parar Carga",
    terminateTimer: "Parar Carga",
    overcharging: "SOBRECARREGANDO",
    done: "CONCLUÍDO",
    condition: "Condição da Bateria",
    newBattery: "Nova",
    usedBattery: "Usada",
    priorUsage: "Tempo de Uso Anterior",
    months: "Meses",
    years: "Anos",
    targetChargeMode: "Modo de Carga Alvo",
    fullCharge100: "Carga Completa (Alvo 100%)",
    halfCharge50: "Meia Carga (Modo Armazenamento 50%)",
    sohTitle: "Estado de Saúde (SoH)",
    rulTitle: "Vida Útil Restante (RUL)",
    chargeCycles: "Ciclos de Carga Totais",
    overchargeInstances: "Eventos de Sobrecarga",
    estRuntime: "Autonomia de Operação Estimada",
    heatLoss: "Índice de Perda Térmica e Eficiencia",
    healthTrend: "Análise de Tendência de Degradação",
    backupRestoreTitle: "Backup e Restauração de Dados",
    backupRestoreDesc: "Exporte ou importe com segurança seus perfis de bateria, carregadores e registros estatísticos.",
    includeStats: "Incluir estatísticas e histórico no backup",
    exportLocal: "Exportar Backup Local (.json)",
    importLocal: "Importar Backup Local",
    exportGDrive: "Exportar para o Google Drive",
    importGDrive: "Restaurar do Google Drive",
    exportICloud: "Exportar para o Apple iCloud",
    importICloud: "Restaurar do Apple iCloud",
    backupSuccess: "✨ Backup exportado com sucesso!",
    restoreSuccess: "✨ Dados restaurados com sucesso do backup!",
    backupError: "Erro: Esquema de backup inválido ou arquivo corrompido.",
    alert50Title: "⚠️ Alerta de Saúde da Bateria (Capacidade 50%)",
    alert50Desc: "A bateria atingiu ~50% da capacidade original de fábrica devido ao desgaste.",
    alert30Title: "🚨 Aviso Crítico da Bateria (Capacidade 30%)",
    alert30Desc: "Capacidade criticamente baixa (~30%). Substituição imediata recomendada.",
    donateTitle: "Opções de doação",
    donateDesc: "Escolha o que apoiar: campanhas do ShareTheMeal ou o VoltGuard Pro via Revolut ou criptomoedas.",
    donateOptionsButton: "Mais opções de doação",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "O ShareTheMeal abre a página das campanhas. Revolut e criptomoedas apoiam o VoltGuard Pro.",
    cryptoDonationLabel: "Doações em criptomoedas",
    payWithRevolut: "Doar com Revolut",
    alarmSoundLabel: "Som de Alarme de Conclusão",
    notificationsLabel: "Notificações Push",
    notificationOnboardingTitle: "Ativar notificações?",
    notificationOnboardingDescription: "Permita notificações para lembretes do temporizador de bateria e alertas importantes de atualização do aplicativo. Você pode alterar isso a qualquer momento nas Configurações.",
    notificationOnboardingEnable: "Ativar notificações",
    notificationOnboardingLater: "Agora não",
    enable: "Ativar",
    disable: "Desativar",
    btcWalletTitle: "Endereço da Carteira Bitcoin (BTC)",
    usdtWalletTitle: "Endereço da Carteira USDT (TRC20)",
    copied: "Copiado!",
    errorChargerInUse: "Erro: não é possível alterar, editar ou excluir o carregador ativo enquanto houver slots carregando.",
    errorProfileInUse: "Erro: não é possível editar ou excluir este perfil enquanto sua bateria estiver carregando.",
    errorProfileRequired: "Erro: selecione un perfil de bateria ou preencha os campos obrigatórios.",
    errorBatteryExists: "Erro: Já existe uma bateria com o mesmo nome e especificações.",
    errorChargerExists: "Erro: Já existe um carregador com o mesmo nome e especificações.",
    errorValidation: "Corrija os erros antes de enviar.",
    errorIncompatibleBattery: "Erro: a química, o tamanho ou a tensão da bateria selecionada não são compatíveis com este slot."
  },
  ru: {
    title: "VoltGuard Pro",
    subtitle: "Умный менеджер зарядки и безопасности",
    dashboard: "Главная",
    statistics: "Статистика и здоровье",
    batteryProfiles: "Профили батарей",
    chargers: "ЗУ",
    safety: "Безопасность",
    history: "История",
    contactUs: "Контакты",
    settings: "Настройки",
    activeCharger: "Активное ЗУ:",
    addSlot: "Добавить слот",
    noSlotsTitle: "Нет активных слотов зарядки",
    noSlotsDesc: "Добавьте профиль батареи для оценки времени зарядки. Приложение не контролирует батарею или зарядное устройство напрямую; следите за зарядкой и соблюдайте инструкции производителя.",
    insertFirst: "Добавить батарею",
    timeRemaining: "Осталось времени",
    timeExceeded: "Время превышено",
    targetTime: "Целевое время",
    progress: "Прогресс",
    pause: "Пауза",
    resume: "Продолжить",
    stopCharge: "Остановить зарядку",
    terminateTimer: "Остановить зарядку",
    overcharging: "ПЕРЕЗАРЯД",
    done: "ГОТОВО",
    condition: "Состояние батареи",
    newBattery: "Новая",
    usedBattery: "Б/У",
    priorUsage: "Срок прежнего использования",
    months: "Месяцев",
    years: "Лет",
    targetChargeMode: "Целевой режим заряда",
    fullCharge100: "Полный заряд (Цель 100%)",
    halfCharge50: "Полузаряд (Режим хранения 50%)",
    sohTitle: "Состояние здоровья (SoH)",
    rulTitle: "Оставшийся срок службы (RUL)",
    chargeCycles: "Всего циклов заряда",
    overchargeInstances: "Случаи перезаряда",
    estRuntime: "Расчетное время работы",
    heatLoss: "Индекс тепловых потерь и КПД",
    healthTrend: "Анализ динамики износа",
    backupRestoreTitle: "Резервное копирование и восстановление",
    backupRestoreDesc: "Экспортируйте или импортируйте профили батарей, зарядные устройства и статистику.",
    includeStats: "Включить статистику и историю в резервную копию",
    exportLocal: "Экспорт локального бэкапа (.json)",
    importLocal: "Импорт локального бэкапа",
    exportGDrive: "Экспорт в Google Диск",
    importGDrive: "Восстановление из Google Диска",
    exportICloud: "Экспорт в Apple iCloud",
    importICloud: "Восстановление из Apple iCloud",
    backupSuccess: "✨ Резервная копия успешно экспортирована!",
    restoreSuccess: "✨ Данные успешно восстановлены из резервной копии!",
    backupError: "Ошибка: неверная схема бэкапа или поврежденный файл.",
    alert50Title: "⚠️ Предупреждение о здоровье (50% емкости)",
    alert50Desc: "Емкость батареи снизилась примерно до 50% от заводской из-за износа.",
    alert30Title: "🚨 Критическое предупреждение (30% емкости)",
    alert30Desc: "Емкость батареи критически мала (~30%). Рекомендуется немедленная замена.",
    donateTitle: "Варианты пожертвования",
    donateDesc: "Выберите, что поддержать: кампании ShareTheMeal или VoltGuard Pro через Revolut или криптовалюту.",
    donateOptionsButton: "Другие варианты пожертвования",
    shareTheMeal: "ShareTheMeal",
    donationOptionsHelp: "ShareTheMeal откроет страницу кампаний. Revolut и криптовалюта поддерживают VoltGuard Pro.",
    cryptoDonationLabel: "Пожертвования в криптовалюте",
    payWithRevolut: "Через Revolut",
    alarmSoundLabel: "Звук сигнала завершения",
    notificationsLabel: "Push-уведомления",
    notificationOnboardingTitle: "Включить уведомления?",
    notificationOnboardingDescription: "Разрешите уведомления для напоминаний таймера батареи и важных оповещений об обновлениях приложения. Это можно изменить в любой момент в настройках.",
    notificationOnboardingEnable: "Включить уведомления",
    notificationOnboardingLater: "Не сейчас",
    enable: "Вкл",
    disable: "Выкл",
    btcWalletTitle: "Адрес Bitcoin (BTC) кошелька",
    usdtWalletTitle: "Адрес USDT (TRC20) кошелька",
    copied: "Скопировано!",
    errorChargerInUse: "Ошибка: нельзя менять, изменять или удалять активное ЗУ, пока слоты находятся в процессе зарядки.",
    errorProfileInUse: "Ошибка: нельзя изменять или удалять этот профиль, пока его батарея заряжается.",
    errorProfileRequired: "Ошибка: выберите профиль батареи или заполните обязательные поля.",
    errorBatteryExists: "Ошибка: Батарея с таким же именем и характеристиками уже существует.",
    errorChargerExists: "Ошибка: Зарядное устройство с таким же именем и характеристиками уже существует.",
    errorValidation: "Пожалуйста, исправьте ошибки валидации.",
    errorIncompatibleBattery: "Ошибка: химический состав, размер или напряжение выбранного аккумулятора несовместимы с этим слотом."
  }
};

// --- ALARM SOUND LIST OPTIONS ---
const ALARM_SOUND_OPTIONS = [
  { id: 'chime', name: '✨ Classic Synth Chime', frequencies: [523.25, 659.25, 783.99, 1046.50] },
  { id: 'radar', name: '📡 Digital Radar Pulse', frequencies: [880, 440, 880, 440] },
  { id: 'bell', name: '🔔 Gentle Battery Bell', frequencies: [659.25, 523.25, 783.99, 1318.51] },
  { id: 'urgent', name: '⚡ Urgent Voltage Alert', frequencies: [987.77, 932.33, 880, 830.61] }
];

const APP_COPY = {
  en: {
    chargerCompatible: 'Compatible with this charger',
    selectProfile: 'Select a saved battery profile',
    chooseProfile: '-- Choose a compatible battery profile --',
    slotLabel: 'Battery label',
    chemistry: 'Battery chemistry',
    capacity: 'Capacity (mAh)',
    initialCharge: 'Initial charge (%)',
    voltage: 'Nominal voltage (V)',
    batterySize: 'Battery size',
    cancel: 'Cancel',
    startTimer: 'Start estimate',
    safetyNotice: 'This app only estimates charge time. It cannot measure battery charge or temperature, control or disconnect a charger, or guarantee an alarm. The timer may pause when this app is backgrounded or the device sleeps. Follow the battery and charger manufacturers’ instructions and supervise charging.',
    stopTimer: 'Stop timer',
    dismiss: 'Dismiss',
    completed: 'Estimate reached',
    stopped: 'Stopped',
    notificationHeading: 'Completion notifications',
    notificationDescription: 'Optional device notifications when an estimated timer reaches its target. This is not remote push delivery, and background timers may be paused by your device.',
    notificationUnavailable: 'Notifications are not available in this browser or app. The timer and sound alert can still be used while this screen is open.',
    completedTimerEstimates: 'Completed timer estimates',
    stoppedTimerEstimates: 'Stopped timer sessions',
    modeledHealth: 'Modeled battery health',
    modeledHealthDescription: 'Rough estimate based on entered battery age and completed timer estimates; not measured by the device.',
    runtimeEstimateDescription: 'Rough runtime assumes a 500mA load; actual runtime varies with device use and battery condition. It is not measured.',
    profilesStoredDescription: 'Saved profile count only; this app receives no live battery telemetry.'
  },
  fa: {
    chargerCompatible: 'سازگار با این شارژر', selectProfile: 'انتخاب پروفایل باتری ذخیره‌شده', chooseProfile: '-- انتخاب پروفایل سازگار --',
    slotLabel: 'نام باتری', chemistry: 'شیمی باتری', capacity: 'ظرفیت (mAh)', initialCharge: 'شارژ اولیه (%)', voltage: 'ولتاژ اسمی (V)', batterySize: 'اندازه باتری',
    cancel: 'لغو', startTimer: 'شروع برآورد', stopTimer: 'توقف زمان‌سنج', dismiss: 'بستن', completed: 'رسیدن به زمان تخمینی', stopped: 'متوقف‌شده',
    safetyNotice: 'این برنامه فقط زمان شارژ را تخمین می‌زند. میزان شارژ یا دمای باتری را اندازه‌گیری نمی‌کند، شارژر را کنترل یا قطع نمی‌کند و عملکرد هشدار را تضمین نمی‌کند. هنگام رفتن برنامه به پس‌زمینه یا خواب دستگاه، زمان‌سنج ممکن است متوقف شود. دستورالعمل سازنده باتری و شارژر را دنبال کنید و شارژ را زیر نظر داشته باشید.',
    notificationHeading: 'اعلان‌های پایان زمان‌سنج', notificationDescription: 'اعلان اختیاری دستگاه هنگام رسیدن زمان‌سنج تخمینی به هدف. این اعلان پوش از راه دور نیست و دستگاه ممکن است زمان‌سنج پس‌زمینه را متوقف کند.',
    notificationUnavailable: 'اعلان در این مرورگر یا برنامه در دسترس نیست. تا زمانی که این صفحه باز است، زمان‌سنج و هشدار صوتی قابل استفاده‌اند.',
    completedTimerEstimates: 'برآوردهای تکمیل‌شده زمان‌سنج', stoppedTimerEstimates: 'جلسه‌های متوقف‌شده زمان‌سنج',
    modeledHealth: 'سلامت مدل‌سازی‌شده باتری', modeledHealthDescription: 'برآورد تقریبی بر اساس عمر واردشده باتری و زمان‌سنج‌های تکمیل‌شده؛ دستگاه آن را اندازه‌گیری نمی‌کند.',
    runtimeEstimateDescription: 'برآورد زمان کار بر پایه بار ۵۰۰ میلی‌آمپر است؛ زمان واقعی به مصرف دستگاه و وضعیت باتری بستگی دارد و اندازه‌گیری نمی‌شود.',
    profilesStoredDescription: 'فقط تعداد پروفایل‌های ذخیره‌شده است؛ برنامه داده زنده‌ای از باتری دریافت نمی‌کند.'
  },
  it: {
    chargerCompatible: 'Compatibile con questo caricatore', selectProfile: 'Seleziona un profilo batteria salvato', chooseProfile: '-- Scegli un profilo compatibile --',
    slotLabel: 'Nome batteria', chemistry: 'Chimica della batteria', capacity: 'Capacità (mAh)', initialCharge: 'Carica iniziale (%)', voltage: 'Tensione nominale (V)', batterySize: 'Formato batteria',
    cancel: 'Annulla', startTimer: 'Avvia stima', stopTimer: 'Ferma timer', dismiss: 'Chiudi', completed: 'Stima raggiunta', stopped: 'Interrotto',
    safetyNotice: 'Questa app stima solo il tempo di ricarica. Non misura carica o temperatura, non controlla né scollega il caricatore e non garantisce un allarme. Il timer può fermarsi se l’app è in background o il dispositivo è in sospensione. Segui le istruzioni dei produttori e sorveglia la ricarica.',
    notificationHeading: 'Notifiche di completamento', notificationDescription: 'Notifiche facoltative del dispositivo al raggiungimento del tempo stimato. Non è un servizio push remoto; il dispositivo può sospendere i timer in background.',
    notificationUnavailable: 'Le notifiche non sono disponibili in questo browser o app. Timer e avviso audio funzionano mentre questa schermata è aperta.',
    completedTimerEstimates: 'Stime timer completate', stoppedTimerEstimates: 'Sessioni timer interrotte',
    modeledHealth: 'Salute batteria modellata', modeledHealthDescription: 'Stima approssimativa basata sull’età inserita e sulle stime completate; non è misurata dal dispositivo.',
    runtimeEstimateDescription: 'La stima presume un carico di 500 mA; l’autonomia reale varia in base all’uso e alla batteria e non viene misurata.',
    profilesStoredDescription: 'Solo il numero di profili salvati; l’app non riceve dati in tempo reale dalla batteria.'
  },
  es: {
    chargerCompatible: 'Compatible con este cargador', selectProfile: 'Seleccionar perfil de batería guardado', chooseProfile: '-- Elegir perfil compatible --',
    slotLabel: 'Nombre de la batería', chemistry: 'Química de la batería', capacity: 'Capacidad (mAh)', initialCharge: 'Carga inicial (%)', voltage: 'Voltaje nominal (V)', batterySize: 'Tamaño de batería',
    cancel: 'Cancelar', startTimer: 'Iniciar estimación', stopTimer: 'Detener temporizador', dismiss: 'Cerrar', completed: 'Estimación alcanzada', stopped: 'Detenido',
    safetyNotice: 'Esta aplicación solo estima el tiempo de carga. No mide la carga ni la temperatura, no controla ni desconecta el cargador y no garantiza una alarma. El temporizador puede pausarse si la aplicación pasa a segundo plano o el dispositivo duerme. Sigue las instrucciones del fabricante y supervisa la carga.',
    notificationHeading: 'Notificaciones de finalización', notificationDescription: 'Notificaciones opcionales del dispositivo al alcanzar el objetivo estimado. No son notificaciones push remotas y el dispositivo puede pausar temporizadores en segundo plano.',
    notificationUnavailable: 'Las notificaciones no están disponibles en este navegador o aplicación. El temporizador y la alarma de sonido funcionan con esta pantalla abierta.',
    completedTimerEstimates: 'Estimaciones de temporizador completadas', stoppedTimerEstimates: 'Sesiones de temporizador detenidas',
    modeledHealth: 'Salud estimada por modelo', modeledHealthDescription: 'Estimación aproximada basada en la antigüedad indicada y las estimaciones completadas; el dispositivo no la mide.',
    runtimeEstimateDescription: 'La estimación supone una carga de 500 mA; la autonomía real varía según el uso y la batería y no se mide.',
    profilesStoredDescription: 'Solo cuenta perfiles guardados; la aplicación no recibe datos de batería en tiempo real.'
  },
  zh: {
    chargerCompatible: '与此充电器兼容', selectProfile: '选择已保存的电池配置', chooseProfile: '-- 选择兼容的电池配置 --',
    slotLabel: '电池名称', chemistry: '电池化学类型', capacity: '容量 (mAh)', initialCharge: '初始电量 (%)', voltage: '标称电压 (V)', batterySize: '电池尺寸',
    cancel: '取消', startTimer: '开始估算', stopTimer: '停止计时器', dismiss: '关闭', completed: '已达到估算时间', stopped: '已停止',
    safetyNotice: '此应用仅估算充电时间，不会测量电池电量或温度，也不能控制或断开充电器，且不保证闹钟一定响起。应用进入后台或设备休眠时，计时器可能暂停。请遵循电池和充电器制造商的说明并监护充电过程。',
    notificationHeading: '完成通知', notificationDescription: '估算计时达到目标时发送可选的设备通知。这不是远程推送，设备可能会暂停后台计时器。',
    notificationUnavailable: '此浏览器或应用不支持通知。保持此页面打开时仍可使用计时器和声音提醒。',
    completedTimerEstimates: '已完成的计时估算', stoppedTimerEstimates: '已停止的计时会话',
    modeledHealth: '模型估算的电池健康度', modeledHealthDescription: '根据输入的电池使用时间和已完成计时估算得出，并非设备测量值。',
    runtimeEstimateDescription: '续航估算按 500mA 负载计算；实际续航因设备使用和电池状况而异，且不会被测量。',
    profilesStoredDescription: '仅显示已保存的配置数量；应用不会接收实时电池数据。'
  },
  fr: {
    chargerCompatible: 'Compatible avec ce chargeur', selectProfile: 'Sélectionner un profil de batterie enregistré', chooseProfile: '-- Choisir un profil compatible --',
    slotLabel: 'Nom de la batterie', chemistry: 'Chimie de la batterie', capacity: 'Capacité (mAh)', initialCharge: 'Charge initiale (%)', voltage: 'Tension nominale (V)', batterySize: 'Format de la batterie',
    cancel: 'Annuler', startTimer: 'Lancer l’estimation', stopTimer: 'Arrêter le minuteur', dismiss: 'Fermer', completed: 'Estimation atteinte', stopped: 'Arrêté',
    safetyNotice: 'Cette application estime uniquement le temps de charge. Elle ne mesure ni la charge ni la température, ne contrôle ni ne débranche le chargeur et ne garantit pas une alarme. Le minuteur peut s’interrompre en arrière-plan ou lorsque l’appareil se met en veille. Suivez les instructions du fabricant et surveillez la charge.',
    notificationHeading: 'Notifications de fin', notificationDescription: 'Notifications facultatives lorsque le minuteur estimé atteint son objectif. Il ne s’agit pas de notifications push à distance ; l’appareil peut suspendre les minuteurs en arrière-plan.',
    notificationUnavailable: 'Les notifications ne sont pas disponibles dans ce navigateur ou cette application. Le minuteur et l’alarme audio restent utilisables lorsque cet écran est ouvert.',
    completedTimerEstimates: 'Estimations de minuterie terminées', stoppedTimerEstimates: 'Sessions de minuterie arrêtées',
    modeledHealth: 'État de santé modélisé', modeledHealthDescription: 'Estimation approximative fondée sur l’âge saisi et les estimations terminées ; elle n’est pas mesurée par l’appareil.',
    runtimeEstimateDescription: 'L’estimation suppose une charge de 500 mA ; l’autonomie réelle varie selon l’utilisation et la batterie et n’est pas mesurée.',
    profilesStoredDescription: 'Nombre de profils enregistrés uniquement ; l’application ne reçoit aucune télémétrie de batterie.'
  },
  de: {
    chargerCompatible: 'Mit diesem Ladegerät kompatibel', selectProfile: 'Gespeichertes Batterieprofil auswählen', chooseProfile: '-- Kompatibles Profil auswählen --',
    slotLabel: 'Batteriebezeichnung', chemistry: 'Batteriechemie', capacity: 'Kapazität (mAh)', initialCharge: 'Anfangsladung (%)', voltage: 'Nennspannung (V)', batterySize: 'Batteriegröße',
    cancel: 'Abbrechen', startTimer: 'Schätzung starten', stopTimer: 'Timer stoppen', dismiss: 'Schließen', completed: 'Schätzwert erreicht', stopped: 'Gestoppt',
    safetyNotice: 'Diese App schätzt nur die Ladezeit. Sie misst weder Ladestand noch Temperatur, steuert oder trennt kein Ladegerät und garantiert keinen Alarm. Im Hintergrund oder im Ruhezustand kann der Timer pausieren. Beachten Sie die Herstellerangaben und beaufsichtigen Sie den Ladevorgang.',
    notificationHeading: 'Abschlussbenachrichtigungen', notificationDescription: 'Optionale Gerätebenachrichtigung beim Erreichen des geschätzten Ziels. Dies ist kein Remote-Push; das Gerät kann Hintergrund-Timer anhalten.',
    notificationUnavailable: 'Benachrichtigungen sind in diesem Browser oder dieser App nicht verfügbar. Timer und Signalton funktionieren bei geöffnetem Bildschirm.',
    completedTimerEstimates: 'Abgeschlossene Timer-Schätzungen', stoppedTimerEstimates: 'Gestoppte Timer-Sitzungen',
    modeledHealth: 'Modellierter Batteriezustand', modeledHealthDescription: 'Grobe Schätzung anhand des eingegebenen Batteriealters und abgeschlossener Timer-Schätzungen; nicht vom Gerät gemessen.',
    runtimeEstimateDescription: 'Die Schätzung nimmt eine Last von 500 mA an; die tatsächliche Laufzeit hängt von Nutzung und Akku ab und wird nicht gemessen.',
    profilesStoredDescription: 'Nur die Anzahl gespeicherter Profile; die App erhält keine Live-Batteriedaten.'
  },
  ar: {
    chargerCompatible: 'متوافق مع هذا الشاحن', selectProfile: 'اختر ملف بطارية محفوظاً', chooseProfile: '-- اختر ملفاً متوافقاً --',
    slotLabel: 'اسم البطارية', chemistry: 'تركيب البطارية الكيميائي', capacity: 'السعة (mAh)', initialCharge: 'الشحن الأولي (%)', voltage: 'الجهد الاسمي (V)', batterySize: 'حجم البطارية',
    cancel: 'إلغاء', startTimer: 'بدء التقدير', stopTimer: 'إيقاف المؤقت', dismiss: 'إغلاق', completed: 'تم بلوغ الوقت التقديري', stopped: 'متوقف',
    safetyNotice: 'يقدّر هذا التطبيق وقت الشحن فقط. لا يقيس شحن البطارية أو حرارتها، ولا يتحكم بالشاحن أو يفصله، ولا يضمن صدور التنبيه. قد يتوقف المؤقت عند تشغيل التطبيق في الخلفية أو دخول الجهاز في وضع السكون. اتبع تعليمات الشركة المصنّعة وراقب الشحن.',
    notificationHeading: 'إشعارات اكتمال المؤقت', notificationDescription: 'إشعارات اختيارية من الجهاز عند بلوغ المؤقت التقديري هدفه. هذه ليست إشعارات دفع عن بُعد، وقد يوقف الجهاز المؤقت في الخلفية.',
    notificationUnavailable: 'الإشعارات غير متاحة في هذا المتصفح أو التطبيق. يمكن استخدام المؤقت والتنبيه الصوتي عند بقاء هذه الشاشة مفتوحة.',
    completedTimerEstimates: 'تقديرات المؤقت المكتملة', stoppedTimerEstimates: 'جلسات المؤقت المتوقفة',
    modeledHealth: 'صحة البطارية المقدّرة بالنموذج', modeledHealthDescription: 'تقدير تقريبي حسب عمر البطارية المدخل وتقديرات المؤقت المكتملة؛ لا يقيسه الجهاز.',
    runtimeEstimateDescription: 'يفترض تقدير وقت التشغيل حملاً قدره ٥٠٠ mA؛ يختلف الوقت الفعلي حسب استخدام الجهاز وحالة البطارية ولا يتم قياسه.',
    profilesStoredDescription: 'عدد الملفات المحفوظة فقط؛ لا يتلقى التطبيق بيانات حية من البطارية.'
  },
  ja: {
    chargerCompatible: 'この充電器に対応', selectProfile: '保存済みの電池プロファイルを選択', chooseProfile: '-- 対応プロファイルを選択 --',
    slotLabel: '電池ラベル', chemistry: '電池の化学系', capacity: '容量 (mAh)', initialCharge: '初期充電率 (%)', voltage: '公称電圧 (V)', batterySize: '電池サイズ',
    cancel: 'キャンセル', startTimer: '時間を推定', stopTimer: 'タイマーを停止', dismiss: '閉じる', completed: '推定時間に到達', stopped: '停止',
    safetyNotice: 'このアプリは充電時間を推定するだけです。電池残量や温度の測定、充電器の制御・切断、アラームの保証はできません。アプリがバックグラウンドにある場合や端末がスリープすると、タイマーが停止することがあります。メーカーの指示に従い、充電中は監視してください。',
    notificationHeading: '完了通知', notificationDescription: '推定タイマーが目標に達した際の任意の端末通知です。リモートプッシュではなく、バックグラウンドタイマーは端末により停止される場合があります。',
    notificationUnavailable: 'このブラウザーまたはアプリでは通知を利用できません。この画面を開いている間はタイマーと音声アラームを使用できます。',
    completedTimerEstimates: '完了したタイマー推定', stoppedTimerEstimates: '停止したタイマーセッション',
    modeledHealth: 'モデルによる電池の健康度', modeledHealthDescription: '入力された使用期間と完了したタイマー推定に基づく概算であり、端末による測定値ではありません。',
    runtimeEstimateDescription: '500mA の負荷を想定した概算です。実際の稼働時間は端末の使用状況と電池の状態により異なり、測定値ではありません。',
    profilesStoredDescription: '保存済みプロファイル数のみです。アプリは電池のリアルタイムデータを受信しません。'
  },
  pt: {
    chargerCompatible: 'Compatível com este carregador', selectProfile: 'Selecionar perfil de bateria salvo', chooseProfile: '-- Escolha um perfil compatível --',
    slotLabel: 'Identificação da bateria', chemistry: 'Química da bateria', capacity: 'Capacidade (mAh)', initialCharge: 'Carga inicial (%)', voltage: 'Tensão nominal (V)', batterySize: 'Tamanho da bateria',
    cancel: 'Cancelar', startTimer: 'Iniciar estimativa', stopTimer: 'Parar temporizador', dismiss: 'Fechar', completed: 'Estimativa atingida', stopped: 'Parado',
    safetyNotice: 'Este aplicativo apenas estima o tempo de carga. Não mede carga ou temperatura, não controla nem desconecta o carregador e não garante um alarme. O temporizador pode pausar quando o aplicativo fica em segundo plano ou o dispositivo entra em repouso. Siga as instruções do fabricante e supervisione a carga.',
    notificationHeading: 'Notificações de conclusão', notificationDescription: 'Notificações opcionais do dispositivo quando o temporizador estimado atinge o objetivo. Não é envio push remoto e o dispositivo pode pausar temporizadores em segundo plano.',
    notificationUnavailable: 'As notificações não estão disponíveis neste navegador ou aplicativo. O temporizador e o alerta sonoro funcionam com esta tela aberta.',
    completedTimerEstimates: 'Estimativas de temporizador concluídas', stoppedTimerEstimates: 'Sessões de temporizador interrompidas',
    modeledHealth: 'Saúde estimada por modelo', modeledHealthDescription: 'Estimativa aproximada com base na idade informada e nas estimativas concluídas; não é medida pelo dispositivo.',
    runtimeEstimateDescription: 'A estimativa considera uma carga de 500 mA; a autonomia real varia conforme o uso e a bateria e não é medida.',
    profilesStoredDescription: 'Apenas a quantidade de perfis salvos; o aplicativo não recebe dados da bateria em tempo real.'
  },
  ru: {
    chargerCompatible: 'Совместимо с этим зарядным устройством', selectProfile: 'Выбрать сохранённый профиль батареи', chooseProfile: '-- Выберите совместимый профиль --',
    slotLabel: 'Название батареи', chemistry: 'Химический тип батареи', capacity: 'Ёмкость (мА·ч)', initialCharge: 'Начальный заряд (%)', voltage: 'Номинальное напряжение (В)', batterySize: 'Размер батареи',
    cancel: 'Отмена', startTimer: 'Начать оценку', stopTimer: 'Остановить таймер', dismiss: 'Закрыть', completed: 'Расчётное время достигнуто', stopped: 'Остановлено',
    safetyNotice: 'Приложение только оценивает время зарядки. Оно не измеряет заряд или температуру батареи, не управляет зарядным устройством и не отключает его, а также не гарантирует срабатывание сигнала. Таймер может приостановиться в фоне или во время сна устройства. Следуйте инструкциям производителей и контролируйте зарядку.',
    notificationHeading: 'Уведомления о завершении', notificationDescription: 'Необязательные уведомления устройства при достижении расчётной цели. Это не удалённые push-уведомления; устройство может приостанавливать фоновые таймеры.',
    notificationUnavailable: 'Уведомления недоступны в этом браузере или приложении. Таймер и звуковой сигнал работают, пока экран открыт.',
    completedTimerEstimates: 'Завершённые расчёты таймера', stoppedTimerEstimates: 'Остановленные сеансы таймера',
    modeledHealth: 'Расчётное состояние батареи', modeledHealthDescription: 'Приблизительная оценка по введённому сроку использования и завершённым расчётам; устройство её не измеряет.',
    runtimeEstimateDescription: 'Оценка рассчитана для нагрузки 500 мА; фактическое время зависит от использования и состояния батареи и не измеряется.',
    profilesStoredDescription: 'Только количество сохранённых профилей; приложение не получает данные батареи в реальном времени.'
  }
};

// --- SUPPORTED SLOT COMPATIBILITY TYPES ---
const AVAILABLE_SLOT_TYPES = ['AA', 'AAA', '18650', 'C', 'D', 'AA/AAA Combined'];
const AVAILABLE_BATTERY_CHEMISTRIES = ['NiMH', 'NiCd', 'Li-ion'];

const getSupportedBatteryChemistries = (charger) => {
  if (Array.isArray(charger?.supported_battery_types)) return charger.supported_battery_types;
  if (charger?.id === 'ch-3' || charger?.name?.includes('Nitecore D4')) return ['NiMH', 'NiCd', 'Li-ion'];
  return ['NiMH'];
};

const getChargerCurrentMa = (charger, battery) => {
  const configuredCurrent = Number(charger?.slotCurrentsMa?.[`${battery.type}:${battery.size}`]);
  if (Number.isFinite(configuredCurrent) && configuredCurrent > 0) return configuredCurrent;
  if (['NiMH', 'NiCd'].includes(battery.type)) {
    if (battery.size === 'AA') return Number(charger.aaCurrentMa);
    if (battery.size === 'AAA') return Number(charger.aaaCurrentMa);
  }
  return null;
};

const getNominalVoltageRange = (chemistry) =>
  chemistry === 'Li-ion' ? { min: 2.5, max: 4.25, defaultValue: 3.7 } : { min: 0.8, max: 2, defaultValue: 1.2 };

const getAppAssetUrl = (assetPath) =>
  new URL(assetPath, new URL(import.meta.env.BASE_URL, window.location.origin)).href;

const isBatteryCompatibleWithCharger = (battery, charger) => {
  if (!battery || !charger || typeof battery.type !== 'string' || ['alkaline', 'primary'].includes(battery.type.toLowerCase())) return false;
  const voltage = Number(battery.voltage);
  const voltageRange = getNominalVoltageRange(battery.type);
  if (!Number.isFinite(voltage) || voltage < voltageRange.min || voltage > voltageRange.max) return false;
  const supportedSlotTypes = charger.supported_slot_types;
  const supportedSize = !supportedSlotTypes || supportedSlotTypes.length === 0 || supportedSlotTypes.some(type => {
    if (type === 'AA/AAA Combined') {
      return battery.size === 'AA' || battery.size === 'AAA';
    }
    return type === battery.size;
  });
  return supportedSize && getSupportedBatteryChemistries(charger).includes(battery.type);
};

// --- GLOBAL PRESET DATABASES ---
const GLOBAL_BATTERY_PRESETS = [
  { name: 'Panasonic Eneloop AA NiMH (1900mAh)', size: 'AA', type: 'NiMH', capacity: 1900, voltage: 1.2, thermalLimitC: 50, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'Panasonic Eneloop Pro AA (2500mAh)', size: 'AA', type: 'NiMH', capacity: 2500, voltage: 1.2, thermalLimitC: 55, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'AmazonBasics AA High-Drain (2400mAh)', size: 'AA', type: 'NiMH', capacity: 2400, voltage: 1.2, thermalLimitC: 50, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'Panasonic Eneloop AAA NiMH (800mAh)', size: 'AAA', type: 'NiMH', capacity: 800, voltage: 1.2, thermalLimitC: 50, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'Panasonic Eneloop Pro AAA (950mAh)', size: 'AAA', type: 'NiMH', capacity: 950, voltage: 1.2, thermalLimitC: 50, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'Samsung 18650 30Q Li-ion (3000mAh)', size: '18650', type: 'Li-ion', capacity: 3000, voltage: 3.7, thermalLimitC: 60, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'Panasonic NCR18650B Li-ion (3400mAh)', size: '18650', type: 'Li-ion', capacity: 3400, voltage: 3.6, thermalLimitC: 60, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'Duracell C Alkaline (8000mAh)', size: 'C', type: 'Alkaline', capacity: 8000, voltage: 1.5, thermalLimitC: 45, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'Duracell D Alkaline (12000mAh)', size: 'D', type: 'Alkaline', capacity: 12000, voltage: 1.5, thermalLimitC: 45, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { name: 'Vapcell 14500 Li-ion AA Size (1000mAh)', size: 'AA', type: 'Li-ion', capacity: 1000, voltage: 3.7, thermalLimitC: 60, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' }
];

const GLOBAL_CHARGER_PRESETS = [
  { name: 'Panasonic BQ-CC55 Smart Fast Charger (4 Slots)', aaCurrentMa: 750, aaaCurrentMa: 375, slotCount: 4, isPaired: false, supported_slot_types: ['AA/AAA Combined'], supported_battery_types: ['NiMH'], notes: 'Smart individual slot peak detection' },
  { name: 'Nitecore D4 Digital Super Charger (4 Slots)', aaCurrentMa: 500, aaaCurrentMa: 250, slotCount: 4, isPaired: false, supported_slot_types: ['AA', 'AAA', '18650', 'C', 'D'], supported_battery_types: ['NiMH', 'NiCd', 'Li-ion'], notes: 'Multi-chemistry universal charger' },
  { name: 'Xtar VC4SL USB-C Charger (4 Slots)', aaCurrentMa: 1000, aaaCurrentMa: 500, slotCount: 4, isPaired: false, supported_slot_types: ['AA', 'AAA', '18650'], supported_battery_types: ['NiMH', 'Li-ion'], notes: 'Quick charge support with capacity test' },
  { name: 'Basic 4-Slot Paired NiMH Charger', aaCurrentMa: 300, aaaCurrentMa: 150, slotCount: 4, isPaired: true, supported_slot_types: ['AA/AAA Combined'], supported_battery_types: ['NiMH'], notes: 'Shares current across slot pairs (1&2, 3&4)' },
  { name: 'EBL 8-Bay Universal Rapid Charger (8 Slots)', aaCurrentMa: 500, aaaCurrentMa: 250, slotCount: 8, isPaired: false, supported_slot_types: ['AA', 'AAA', 'C', 'D'], supported_battery_types: ['NiMH'], notes: 'Independent 8-bay multi-size charger' }
];

// --- SLOT DISTINCT COLOR THEMES ---
const SLOT_COLORS = [
  { border: 'border-blue-500/80', ring: 'ring-blue-500/30', bg: 'bg-blue-950/30', text: 'text-blue-400', badge: 'bg-blue-500/15 text-blue-300 border-blue-500/30', bar: 'from-blue-600 to-cyan-400' },
  { border: 'border-emerald-500/80', ring: 'ring-emerald-500/30', bg: 'bg-emerald-950/30', text: 'text-emerald-400', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', bar: 'from-emerald-600 to-teal-400' },
  { border: 'border-purple-500/80', ring: 'ring-purple-500/30', bg: 'bg-purple-950/30', text: 'text-purple-400', badge: 'bg-purple-500/15 text-purple-300 border-purple-500/30', bar: 'from-purple-600 to-indigo-400' },
  { border: 'border-amber-500/80', ring: 'ring-amber-500/30', bg: 'bg-amber-950/30', text: 'text-amber-400', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30', bar: 'from-amber-600 to-yellow-400' },
  { border: 'border-rose-500/80', ring: 'ring-rose-500/30', bg: 'bg-rose-950/30', text: 'text-rose-400', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30', bar: 'from-rose-600 to-pink-400' },
  { border: 'border-cyan-500/80', ring: 'ring-cyan-500/30', bg: 'bg-cyan-950/30', text: 'text-cyan-400', badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30', bar: 'from-cyan-600 to-blue-400' },
  { border: 'border-indigo-500/80', ring: 'ring-indigo-500/30', bg: 'bg-indigo-950/30', text: 'text-indigo-400', badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30', bar: 'from-indigo-600 to-violet-400' },
  { border: 'border-teal-500/80', ring: 'ring-teal-500/30', bg: 'bg-teal-950/30', text: 'text-teal-400', badge: 'bg-teal-500/15 text-teal-300 border-teal-500/30', bar: 'from-teal-600 to-emerald-400' }
];

const INITIAL_CHARGERS = [
  {
    id: 'ch-1',
    name: 'Panasonic BQ-CC55 (Smart Fast Charger)',
    inputV: 100, inputVMax: 240, inputA: 0.3, inputHz: '50/60Hz',
    outputV: 1.5, aaCurrentMa: 750, aaaCurrentMa: 375, slotCount: 4, isPaired: false,
    supported_slot_types: ['AA/AAA Combined'], supported_battery_types: ['NiMH'],
    notes: 'Smart individual slot charging with peak detection'
  },
  {
    id: 'ch-2',
    name: 'Basic 4-Slot Paired NiMH Charger',
    inputV: 120, inputVMax: 240, inputA: 0.15, inputHz: '60Hz',
    outputV: 2.8, aaCurrentMa: 300, aaaCurrentMa: 150, slotCount: 4, isPaired: true,
    supported_slot_types: ['AA/AAA Combined'], supported_battery_types: ['NiMH'],
    notes: 'Shares current across slot pairs (1&2, 3&4)'
  },
  {
    id: 'ch-3',
    name: 'Nitecore D4 Digital Super Charger',
    inputV: 100, inputVMax: 240, inputA: 0.5, inputHz: '50/60Hz',
    outputV: 4.2, aaCurrentMa: 500, aaaCurrentMa: 250, slotCount: 4, isPaired: false,
    supported_slot_types: ['AA', 'AAA', '18650', 'C', 'D'], supported_battery_types: ['NiMH', 'NiCd', 'Li-ion'],
    notes: 'Multi-chemistry universal charger'
  }
];

const INITIAL_BATTERY_PROFILES = [
  { id: 'bp-1', name: 'Eneloop AA NiMH Standard', size: 'AA', type: 'NiMH', capacity: 1900, voltage: 1.2, maxCurrentMa: 1900, thermalLimitC: 50, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { id: 'bp-2', name: 'Eneloop Pro AA High Capacity', size: 'AA', type: 'NiMH', capacity: 2500, voltage: 1.2, maxCurrentMa: 2500, thermalLimitC: 55, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { id: 'bp-3', name: 'AmazonBasics AA High-Drain', size: 'AA', type: 'NiMH', capacity: 2400, voltage: 1.2, maxCurrentMa: 2400, thermalLimitC: 50, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { id: 'bp-4', name: 'Eneloop AAA NiMH Standard', size: 'AAA', type: 'NiMH', capacity: 800, voltage: 1.2, maxCurrentMa: 800, thermalLimitC: 50, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { id: 'bp-5', name: 'Eneloop Pro AAA NiMH', size: 'AAA', type: 'NiMH', capacity: 950, voltage: 1.2, maxCurrentMa: 950, thermalLimitC: 50, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' },
  { id: 'bp-6', name: '14500 Li-ion AA Size (3.7V)', size: 'AA', type: 'Li-ion', capacity: 800, voltage: 3.7, maxCurrentMa: 800, thermalLimitC: 60, condition: 'New', priorUsageValue: 0, priorUsageUnit: 'Months' }
];

// --- Offline-first persistence adapter (IndexedDB with localStorage startup fallback) ---
const VOLTGUARD_DB_NAME = 'VoltGuardProDB';
const VOLTGUARD_DB_VERSION = 1;
const VOLTGUARD_STORE_NAME = 'appState';

const openVoltGuardDatabase = () => new Promise((resolve, reject) => {
  if (!('indexedDB' in window)) {
    reject(new Error('IndexedDB is not available in this browser.'));
    return;
  }
  const request = window.indexedDB.open(VOLTGUARD_DB_NAME, VOLTGUARD_DB_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(VOLTGUARD_STORE_NAME)) {
      db.createObjectStore(VOLTGUARD_STORE_NAME, { keyPath: 'id' });
    }
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('Could not open local database.'));
});

const readVoltGuardSnapshot = async () => {
  const db = await openVoltGuardDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VOLTGUARD_STORE_NAME, 'readonly');
    const request = tx.objectStore(VOLTGUARD_STORE_NAME).get('main');
    request.onsuccess = () => { db.close(); resolve(request.result?.data || null); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
};

const writeVoltGuardSnapshot = async (data) => {
  const db = await openVoltGuardDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VOLTGUARD_STORE_NAME, 'readwrite');
    tx.objectStore(VOLTGUARD_STORE_NAME).put({ id: 'main', data, updatedAt: new Date().toISOString() });
    tx.oncomplete = () => { db.close(); resolve(true); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Local database write was aborted.')); };
  });
};

export default function App() {
  const isNativeApp = window.Capacitor?.isNativePlatform?.() === true;
  const [nativeNotificationsGranted, setNativeNotificationsGranted] = useState(null);
  const nativeNotificationSyncRef = useRef(Promise.resolve());

  // --- Persistent Core States ---
  const [chargers, setChargers] = useState(() => JSON.parse(localStorage.getItem('batt_chargers')) || INITIAL_CHARGERS);
  const [batteryProfiles, setBatteryProfiles] = useState(() => JSON.parse(localStorage.getItem('batt_profiles')) || INITIAL_BATTERY_PROFILES);
  const [activeChargerId, setActiveChargerId] = useState(() => localStorage.getItem('batt_active_charger_id') || INITIAL_CHARGERS[0].id);
  
  const [activeSlots, setActiveSlots] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('batt_active_slots'));
      if (Array.isArray(saved)) {
        return saved.map((s, idx) => ({ ...s, slotIndex: s.slotIndex !== undefined ? s.slotIndex : idx }));
      }
    } catch (e) {}
    return [];
  });

  const [history, setHistory] = useState(() => JSON.parse(localStorage.getItem('batt_history')) || []);
  
  const [settings, setSettings] = useState(() => {
    const defaultSettings = {
      audioAlerts: true,
      pushNotifications: false,
      selectedAlarmId: 'chime',
      defaultEfficiency: 1.3,
      language: 'en',
      autoArchiveFinished: false
    };
    try {
      const onboardingLocale = localStorage.getItem('voltguard_locale_selected');
      const parsed = JSON.parse(localStorage.getItem('batt_settings'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const merged = { ...defaultSettings, ...parsed };
        if (typeof merged.language !== 'string' || merged.language.length === 0) {
          merged.language = onboardingLocale || 'en';
        }
        return merged;
      }
      return { ...defaultSettings, language: onboardingLocale || 'en' };
    } catch {
      let onboardingLocale = null;
      try { onboardingLocale = localStorage.getItem('voltguard_locale_selected'); } catch { /* ignore */ }
      return { ...defaultSettings, language: onboardingLocale || 'en' };
    }
  });
  const [termsAcceptance, setTermsAcceptance] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TERMS_STORAGE_KEY));
      return saved && typeof saved.version === 'string' ? saved : null;
    } catch {
      return null;
    }
  });
  const [appUpdateNotice, setAppUpdateNotice] = useState(null);
  const [appUpdateChecking, setAppUpdateChecking] = useState(false);
  const [appUpdateFeedback, setAppUpdateFeedback] = useState('');
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [termsDeclined, setTermsDeclined] = useState(false);
  const [termsStorageError, setTermsStorageError] = useState(false);
  const [termsExpanded, setTermsExpanded] = useState(false);
  const [updateHistoryExpanded, setUpdateHistoryExpanded] = useState(false);
  const [notificationOnboardingVisible, setNotificationOnboardingVisible] = useState(false);
  const [notificationOnboardingBusy, setNotificationOnboardingBusy] = useState(false);
  const [latestAvailableRelease, setLatestAvailableRelease] = useState(null);
  const updateNotificationSentRef = useRef(false);
  const termsAccepted = termsAcceptance?.version === TERMS_VERSION;
  const termsCheckboxRef = useRef(null);
  const termsReviewButtonRef = useRef(null);
  const termsSectionRef = useRef(null);
  const updateHistoryRef = useRef(null);

  useEffect(() => {
    if (!isNativeApp) return undefined;
    let active = true;
    LocalNotifications.checkPermissions()
      .then(({ display }) => {
        if (active) setNativeNotificationsGranted(display);
      })
      .catch(error => console.error('Could not check native notification permissions:', error));
    return () => { active = false; };
  }, [isNativeApp]);

  // --- Backup & Restore UI States ---
  const [includeStatsInBackup, setIncludeStatsInBackup] = useState(true);
  const [backupFeedbackMsg, setBackupFeedbackMsg] = useState({ type: '', text: '' });
  const fileInputRef = useRef(null);

  // --- Supporter / Donation State ---
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  
  const [copiedCrypto, setCopiedCrypto] = useState(null);
  const [selectedJiggleLogo, setSelectedJiggleLogo] = useState(null);

  // UI Navigation & Modals
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [targetSlotIndex, setTargetSlotIndex] = useState(null);
  const [isChargerModalOpen, setIsChargerModalOpen] = useState(false);
  const [isBatteryProfileModalOpen, setIsBatteryProfileModalOpen] = useState(false);
  
  const [editingCharger, setEditingCharger] = useState(null);
  const [editingBatteryProfile, setEditingBatteryProfile] = useState(null);

  // Camera-assisted profile scanning (web/PWA and Capacitor-compatible file capture).
  const batteryScanInputRef = useRef(null);
  const chargerScanInputRef = useRef(null);
  const profileOcrWorkerRef = useRef(null);
  const profileOcrWorkerPromiseRef = useRef(null);
  const [profileScanStatus, setProfileScanStatus] = useState({ type: '', message: '' });
  const [pendingProfilePhoto, setPendingProfilePhoto] = useState(null);

  const getProfileOcrWorker = () => {
    if (profileOcrWorkerRef.current) return Promise.resolve(profileOcrWorkerRef.current);
    if (!profileOcrWorkerPromiseRef.current) {
      profileOcrWorkerPromiseRef.current = (async () => {
        const Tesseract = await import('tesseract.js');
        const worker = await Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
          workerPath: getAppAssetUrl('ocr/worker.min.js'),
          corePath: getAppAssetUrl('ocr/core/'),
          langPath: getAppAssetUrl('ocr/lang-data/4.0.0'),
          gzip: import.meta.env.MODE !== 'native',
          cacheMethod: 'write',
          logger: ({ status, progress }) => {
            const message = status === 'recognizing text'
              ? `Reading label… ${Math.round(progress * 100)}%`
              : 'Preparing the offline OCR engine…';
            setProfileScanStatus(current => current.message === message
              ? current
              : { type: 'loading', message });
          }
        });
        profileOcrWorkerRef.current = worker;
        return worker;
      })().catch(error => {
        profileOcrWorkerPromiseRef.current = null;
        throw error;
      });
    }
    return profileOcrWorkerPromiseRef.current;
  };

  const openProfileScanPicker = (inputRef) => {
    const preparingMessage = 'Preparing the offline OCR engine…';
    setProfileScanStatus({ type: 'loading', message: preparingMessage });
    getProfileOcrWorker().then(() => {
      setProfileScanStatus(current => current.message === preparingMessage
        ? { type: 'success', message: 'OCR is ready. Capture or select the label photo.' }
        : current);
    }).catch(error => {
      setProfileScanStatus(current => current.message === preparingMessage
        ? { type: 'error', message: error.message || 'Could not prepare the offline OCR engine.' }
        : current);
    });
    inputRef.current?.click();
  };

  const handleProfilePhotoSelected = (file, profileType) => {
    if (!file) return;
    setProfileScanStatus({ type: '', message: '' });
    setPendingProfilePhoto({ file, profileType });
  };

  const handleProfilePhotoCropCancel = () => setPendingProfilePhoto(null);

  const handleProfilePhotoCropScan = (crop) => {
    if (!pendingProfilePhoto) return;
    const { file, profileType } = pendingProfilePhoto;
    setPendingProfilePhoto(null);
    void handleProfileCameraScan(file, profileType, crop);
  };

  const prepareProfileOcrImage = async (file, profileType, fullFrame = false, rotationDegrees = 0, focusLabel = false, manualCrop = null) => {
    const bitmap = await createImageBitmap(file);
    const width = bitmap.width;
    const height = bitmap.height;
    let sx = 0, sy = 0, sw = width, sh = height;

    if (manualCrop) {
      ({ sx, sy, sw, sh } = getPixelCropBounds(manualCrop, width, height));
    } else if (!fullFrame && profileType === 'battery' && height > width * 1.15) {
      sx = Math.round(width * 0.02);
      sw = Math.round(width * 0.96);
      sy = Math.round(height * 0.35);
      sh = Math.round(height * 0.3);
    } else if (!fullFrame && profileType === 'charger' && focusLabel) {
      sx = Math.round(width * 0.25);
      sw = Math.round(width * 0.62);
      sy = Math.round(height * 0.22);
      sh = Math.round(height * 0.62);
    }

    const maxOutputEdge = fullFrame ? 2200 : 1800;
    const scale = Math.min(focusLabel ? 8 : 3, maxOutputEdge / Math.max(sw, sh));
    const drawWidth = Math.max(1, Math.round(sw * scale));
    const drawHeight = Math.max(1, Math.round(sh * scale));
    let source = bitmap;
    if (focusLabel) {
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = drawWidth;
      labelCanvas.height = drawHeight;
      const labelContext = labelCanvas.getContext('2d', { willReadFrequently: true });
      if (!labelContext) {
        bitmap.close?.();
        throw new Error('Could not prepare the photo for offline text recognition.');
      }
      labelContext.drawImage(bitmap, sx, sy, sw, sh, 0, 0, drawWidth, drawHeight);
      const pixels = labelContext.getImageData(0, 0, drawWidth, drawHeight);
      const gray = new Float32Array(drawWidth * drawHeight);
      for (let index = 0; index < gray.length; index++) {
        const pixelIndex = index * 4;
        gray[index] = pixels.data[pixelIndex] * 0.299 +
          pixels.data[pixelIndex + 1] * 0.587 +
          pixels.data[pixelIndex + 2] * 0.114;
      }
      for (let y = 0; y < drawHeight; y++) {
        for (let x = 0; x < drawWidth; x++) {
          const index = y * drawWidth + x;
          const sharpened = x > 0 && x < drawWidth - 1 && y > 0 && y < drawHeight - 1
            ? gray[index] * 5 - gray[index - 1] - gray[index + 1] - gray[index - drawWidth] - gray[index + drawWidth]
            : gray[index];
          const value = Math.max(0, Math.min(255, 128 + (sharpened - 128) * 1.6));
          const pixelIndex = index * 4;
          pixels.data[pixelIndex] = value;
          pixels.data[pixelIndex + 1] = value;
          pixels.data[pixelIndex + 2] = value;
        }
      }
      labelContext.putImageData(pixels, 0, 0);
      source = labelCanvas;
      sx = 0;
      sy = 0;
      sw = drawWidth;
      sh = drawHeight;
    }

    const rotation = ((rotationDegrees % 360) + 360) % 360;
    const swapsDimensions = rotation === 90 || rotation === 270;
    const canvas = document.createElement('canvas');
    canvas.width = swapsDimensions ? drawHeight : drawWidth;
    canvas.height = swapsDimensions ? drawWidth : drawHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close?.();
      throw new Error('Could not prepare the photo for offline text recognition.');
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    if (rotation) {
      context.translate(canvas.width / 2, canvas.height / 2);
      context.rotate(rotation * Math.PI / 180);
      context.drawImage(source, sx, sy, sw, sh, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    } else {
      context.drawImage(source, sx, sy, sw, sh, 0, 0, drawWidth, drawHeight);
    }
    bitmap.close?.();
    return canvas;
  };

  const handleProfileCameraScan = async (file, profileType, manualCrop = null) => {
    if (!file) return;
    setProfileScanStatus({ type: 'loading', message: 'Preparing the photo and reading its label…' });
    try {
      const Tesseract = await import('tesseract.js');
      const worker = await getProfileOcrWorker();
      await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT });
      const image = await prepareProfileOcrImage(file, profileType, false, 0, false, manualCrop);
      const result = await worker.recognize(image);
      let rawText = result?.data?.text || '';
      let batteryPatch = profileType === 'battery' ? parseBatteryOcr(rawText) : null;

      if (profileType === 'battery') {
        const required = ['name', 'size', 'type', 'capacity', 'voltage'];
        const batteryContext = { ...editingBatteryProfile, ...batteryPatch };
        const capacitySuggestion = getKnownBatteryCapacitySuggestion(batteryContext);
        const voltageSuggestion = getKnownBatteryVoltageSuggestion(batteryContext);
        const needsFullFrame = required.some(field => {
          if (batteryPatch[field] != null || editingBatteryProfile[field]) return false;
          if (field === 'capacity' && capacitySuggestion != null) return false;
          if (field === 'voltage' && voltageSuggestion != null) return false;
          return true;
        });
        if (needsFullFrame) {
          setProfileScanStatus({ type: 'loading', message: 'Checking the full label for missed details…' });
          await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT });
          const fullFrame = await prepareProfileOcrImage(file, profileType, true, 0, false, manualCrop);
          const fullFrameResult = await worker.recognize(fullFrame);
          const fullFrameText = fullFrameResult?.data?.text || '';
          if (fullFrameText) {
            rawText = `${rawText}\n${fullFrameText}`;
            batteryPatch = { ...batteryPatch, ...parseBatteryOcr(fullFrameText) };
          }
        }
      }

      if (profileType === 'battery') {
        if (!rawText) throw new Error('No readable text was found. Try a clearer, closer photo.');
        const patch = batteryPatch || parseBatteryOcr(rawText);
        const batteryContext = { ...editingBatteryProfile, ...patch };
        const capacitySuggestion = patch.capacity == null && !editingBatteryProfile.capacity
          ? getKnownBatteryCapacitySuggestion(batteryContext)
          : null;
        const voltageSuggestion = patch.voltage == null && !editingBatteryProfile.voltage
          ? getKnownBatteryVoltageSuggestion(batteryContext)
          : null;
        if (capacitySuggestion != null) patch.capacity = capacitySuggestion;
        if (voltageSuggestion != null) patch.voltage = voltageSuggestion;
        if (editingBatteryProfile.name) delete patch.name;
        setEditingBatteryProfile(prev => ({ ...prev, ...patch }));
        const suggestedFields = new Set([
          ...(capacitySuggestion != null ? ['capacity'] : []),
          ...(voltageSuggestion != null ? ['voltage'] : [])
        ]);
        const found = Object.keys(patch).filter(field => !suggestedFields.has(field));
        const required = ['name', 'size', 'type', 'capacity', 'voltage'];
        const missing = required.filter(field => patch[field] == null && !editingBatteryProfile[field]);
        const details = [
          found.length ? `Detected: ${found.join(', ')}.` : 'No battery details were confidently identified.',
          ...(capacitySuggestion != null
            ? [`Suggested capacity: ${capacitySuggestion} mAh for Amazon Basics AAA NiMH; verify this against the label.`]
            : []),
          ...(voltageSuggestion != null
            ? ['Suggested voltage: 1.2 V for NiMH AA/AAA; verify this against the label.']
            : []),
          missing.length ? `Please check or enter: ${missing.join(', ')}.` : 'Please verify all detected and suggested values before saving.'
        ].join(' ');
        setProfileScanStatus({ type: 'success', message: details });
      } else {
        const chargerPatches = rawText ? [parseChargerOcr(rawText)] : [];
        const scorePatch = patch => [
          'name',
          'slotCount',
          'aaCurrentMa',
          'aaaCurrentMa',
          'supported_slot_types',
          'supported_battery_types'
        ].filter(field => patch[field] != null).length;
        const hasCoreChargerDetails = patch =>
          Boolean(patch.name && patch.aaCurrentMa != null && patch.aaaCurrentMa != null);

        if (!chargerPatches.some(hasCoreChargerDetails)) {
          for (const rotation of [270, 90]) {
            setProfileScanStatus({ type: 'loading', message: 'Checking rotated label text for missed details…' });
            await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.AUTO });
            const rotatedImage = await prepareProfileOcrImage(file, 'charger', false, rotation, !manualCrop, manualCrop);
            const rotatedResult = await worker.recognize(rotatedImage);
            const rotatedText = rotatedResult?.data?.text || '';
            if (rotatedText) chargerPatches.push(parseChargerOcr(rotatedText));
            if (chargerPatches.some(hasCoreChargerDetails) || (rotatedResult?.data?.confidence ?? 0) >= 50) break;
          }
        }
        if (!chargerPatches.length) throw new Error('No readable text was found. Try a clearer, closer photo.');

        const patch = chargerPatches
          .sort((left, right) => scorePatch(left) - scorePatch(right))
          .reduce((combined, candidate) => ({ ...combined, ...candidate }), {});
        if (editingCharger.name) delete patch.name;
        setEditingCharger(prev => ({ ...prev, ...patch }));
        const found = Object.keys(patch);
        const missing = ['name', 'slotCount', 'aaCurrentMa', 'aaaCurrentMa']
          .filter(field => patch[field] == null && !editingCharger[field]);
        const fieldLabels = {
          name: 'charger model/name',
          slotCount: 'slot count',
          aaCurrentMa: 'AA output current (mA)',
          aaaCurrentMa: 'AAA output current (mA)',
          supported_slot_types: 'supported slot sizes',
          supported_battery_types: 'supported chemistry'
        };
        const displayFields = fields => fields.map(field => fieldLabels[field] || field);
        const details = [
          found.length ? `Detected: ${displayFields(found).join(', ')}.` : 'Text was read, but charger details were not confidently identified.',
          missing.length
            ? `Please check or enter: ${displayFields(missing).join(', ')}${missing.includes('slotCount') ? ' (not shown on label)' : ''}.`
            : 'Please verify all detected values before saving.'
        ].join(' ');
        setProfileScanStatus({ type: 'success', message: details });
      }
    } catch (error) {
      setProfileScanStatus({ type: 'error', message: error.message || 'Image scanning failed. Please try again.' });
    }
  };
  const [selectedBatteryProfileId, setSelectedBatteryProfileId] = useState('');

  // Form error states
  const [addSlotError, setAddSlotError] = useState('');
  const [batteryProfileErrors, setBatteryProfileErrors] = useState({});
  const [chargerErrors, setChargerErrors] = useState({});
  const [globalErrorMsg, setGlobalErrorMsg] = useState('');
  const globalErrorTimeoutRef = useRef(null);
  const addSlotModalRef = useRef(null);
  const addSlotTriggerRef = useRef(null);
  const notificationsAvailable = isNativeApp || (typeof window !== 'undefined' && 'Notification' in window);
  const notificationsGranted = isNativeApp
    ? nativeNotificationsGranted === 'granted'
    : notificationsAvailable && Notification.permission === 'granted';

  const showGlobalError = (message) => {
    setGlobalErrorMsg(message);
    if (globalErrorTimeoutRef.current) window.clearTimeout(globalErrorTimeoutRef.current);
    globalErrorTimeoutRef.current = window.setTimeout(() => {
      setGlobalErrorMsg('');
      globalErrorTimeoutRef.current = null;
    }, 4000);
  };

  const [newSlotForm, setNewSlotForm] = useState({
    slotLabel: '',
    size: 'AA',
    type: 'NiMH',
    capacity: '',
    voltage: '',
    initialCharge: 0,
    efficiency: settings.defaultEfficiency,
    targetMode: 'full'
  });

  const audioCtxRef = useRef(null);
  const alarmShouldBePlayingRef = useRef(false);
  const activeAlarmLoopIntervalRef = useRef(null);
  const wakeLockRef = useRef(null);

  useEffect(() => () => {
    if (globalErrorTimeoutRef.current) window.clearTimeout(globalErrorTimeoutRef.current);
  }, []);

  // Keep the display awake while charging where supported; this does not guarantee background execution.
  useEffect(() => {
    const hasChargingSlots = activeSlots.some(s => s.status === 'charging');
    if (hasChargingSlots && 'wakeLock' in navigator) {
      navigator.wakeLock.request('screen').then(lock => {
        wakeLockRef.current = lock;
      }).catch(err => console.log('Wake Lock request info:', err));
    } else if (!hasChargingSlots && wakeLockRef.current) {
      wakeLockRef.current.release().then(() => {
        wakeLockRef.current = null;
      }).catch(() => {});
    }
  }, [activeSlots]);

  // RTL Direction check for Persian & Arabic
  const isRTL = useMemo(() => settings.language === 'fa' || settings.language === 'ar', [settings.language]);
  const t = (key) => TRANSLATIONS[settings.language]?.[key] || TRANSLATIONS['en'][key] || key;
  const copy = APP_COPY[settings.language] || APP_COPY.en;

  useEffect(() => {
    setTermsExpanded(false);
    setUpdateHistoryExpanded(false);
  }, [activeTab]);

  useEffect(() => {
    if (!termsExpanded) return undefined;
    const collapseWhenClickingElsewhere = event => {
      if (!termsSectionRef.current?.contains(event.target)) setTermsExpanded(false);
    };
    document.addEventListener('click', collapseWhenClickingElsewhere);
    return () => document.removeEventListener('click', collapseWhenClickingElsewhere);
  }, [termsExpanded]);

  useEffect(() => {
    if (!updateHistoryExpanded) return undefined;
    const collapseWhenClickingElsewhere = event => {
      if (!updateHistoryRef.current?.contains(event.target)) setUpdateHistoryExpanded(false);
    };
    document.addEventListener('click', collapseWhenClickingElsewhere);
    return () => document.removeEventListener('click', collapseWhenClickingElsewhere);
  }, [updateHistoryExpanded]);

  useEffect(() => {
    if (!termsAccepted) {
      if (termsDeclined) termsReviewButtonRef.current?.focus();
      else termsCheckboxRef.current?.focus();
    }
  }, [termsAccepted, termsDeclined]);

  const acceptCurrentTerms = () => {
    if (!termsAgreed) return;
    const acceptance = { version: TERMS_VERSION, acceptedAt: new Date().toISOString() };
    try {
      localStorage.setItem(TERMS_STORAGE_KEY, JSON.stringify(acceptance));
      setTermsAcceptance(acceptance);
      setTermsStorageError(false);
    } catch (error) {
      console.error('Could not save Terms acceptance:', error);
      setTermsAcceptance(acceptance);
      setTermsStorageError(true);
    }
  };

  const handleAppUpdate = async () => {
    if (isNativeApp) {
      const platform = window.Capacitor?.getPlatform?.();
      const storeUrl = platform === 'ios' ? APP_LINKS.stores.ios : APP_LINKS.stores.android;
      try {
        const { completed } = await AppLauncher.openUrl({ url: storeUrl });
        if (!completed) throw new Error('The store link could not be opened.');
      } catch (error) {
        console.error('Could not open the app store:', error);
        setAppUpdateFeedback(t('appUpdateFailed'));
      }
      return;
    }

    setAppUpdateChecking(true);
    setAppUpdateFeedback('');
    try {
      const registration = 'serviceWorker' in navigator
        ? await navigator.serviceWorker.getRegistration()
        : null;
      if (registration) await registration.update();
      window.location.reload();
    } catch (error) {
      console.error('Could not check for an app update:', error);
      setAppUpdateFeedback(t('appUpdateFailed'));
      setAppUpdateChecking(false);
    }
  };

  const renderTermsDocument = () => (
    <div className="space-y-5 text-xs sm:text-sm leading-relaxed text-slate-300">
      {TERMS_SECTIONS.map(section => (
        <section key={section.heading} className="space-y-1.5">
          <h3 className="font-bold text-slate-100">{section.heading}</h3>
          <p>{section.text}</p>
        </section>
      ))}
    </div>
  );
  
  const currentCharger = useMemo(() => chargers.find(c => c.id === activeChargerId) || chargers[0], [chargers, activeChargerId]);
  const chargerCurrentConfigs = useMemo(() => {
    if (!editingCharger) return [];
    return (editingCharger.supported_battery_types || []).flatMap(chemistry =>
      (editingCharger.supported_slot_types || []).flatMap(slotType => {
        const sizes = slotType === 'AA/AAA Combined' ? ['AA', 'AAA'] : [slotType];
        return sizes
          .filter(size => !(['NiMH', 'NiCd'].includes(chemistry) && ['AA', 'AAA'].includes(size)))
          .map(size => ({ chemistry, size, key: `${chemistry}:${size}` }));
      })
    );
  }, [editingCharger]);

  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
  }, [settings.language, isRTL]);

  // Hydrate the IndexedDB snapshot once. Existing localStorage values remain the
  // synchronous fallback for first launch, private browsing, or unavailable IndexedDB.
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      try {
        const snapshot = await readVoltGuardSnapshot();
        if (!cancelled && snapshot) {
          if (Array.isArray(snapshot.chargers) && snapshot.chargers.length) setChargers(snapshot.chargers);
          if (Array.isArray(snapshot.batteryProfiles)) setBatteryProfiles(snapshot.batteryProfiles);
          if (typeof snapshot.activeChargerId === 'string') setActiveChargerId(snapshot.activeChargerId);
          if (Array.isArray(snapshot.activeSlots)) {
            setActiveSlots(snapshot.activeSlots.map((slot, index) => ({
              ...slot, slotIndex: slot.slotIndex !== undefined ? slot.slotIndex : index
            })));
          }
          if (Array.isArray(snapshot.history)) setHistory(snapshot.history);
          if (snapshot.settings && typeof snapshot.settings === 'object') setSettings(prev => ({ ...prev, ...snapshot.settings }));
        }
      } catch (error) {
        console.info('IndexedDB unavailable; continuing with localStorage persistence.', error);
      } finally {
        if (!cancelled) setStorageReady(true);
      }
    };
    hydrate();
    return () => { cancelled = true; };
  }, []);

  // Persist a single coherent offline-first snapshot to IndexedDB and retain
  // localStorage keys for compatibility with earlier VoltGuard versions.
  useEffect(() => {
    if (!storageReady) return;
    const snapshot = {
      chargers, batteryProfiles, activeChargerId, activeSlots, history,
      settings
    };
    try {
      localStorage.setItem('batt_chargers', JSON.stringify(chargers));
      localStorage.setItem('batt_profiles', JSON.stringify(batteryProfiles));
      localStorage.setItem('batt_active_charger_id', activeChargerId);
      localStorage.setItem('batt_active_slots', JSON.stringify(activeSlots));
      localStorage.setItem('batt_history', JSON.stringify(history));
      localStorage.setItem('batt_settings', JSON.stringify(settings));
      localStorage.removeItem('batt_user_email');
      localStorage.removeItem('batt_transaction_logs');
      localStorage.removeItem('batt_subscription');
    } catch (error) {
      console.warn('localStorage persistence failed:', error);
    }
    writeVoltGuardSnapshot(snapshot).catch(error => {
      console.warn('IndexedDB persistence failed; localStorage remains available:', error);
    });
  }, [storageReady, chargers, batteryProfiles, activeChargerId, activeSlots, history, settings]);

  // --- Backup & Restore Implementation Handlers ---
  const handleExportLocalBackup = (cloudProviderName = null) => {
    try {
      const backupPayload = {
        version: "1.1",
        app: "VoltGuard Pro",
        timestamp: new Date().toISOString(),
        payload: {
          batteryProfiles,
          chargers,
          activeChargerId,
          settings,
          activeSlots,
          history: includeStatsInBackup ? history : []
        }
      };

      const backupBlob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
      const objectUrl = URL.createObjectURL(backupBlob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = objectUrl;
      downloadAnchor.download = `voltguard_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

      setBackupFeedbackMsg({
        type: 'success',
        text: cloudProviderName
          ? `A JSON backup was downloaded. Upload it to ${cloudProviderName} using its official app or file picker. Direct account sync is not configured in this build.`
          : t('backupSuccess')
      });
      setTimeout(() => setBackupFeedbackMsg({ type: '', text: '' }), cloudProviderName ? 7000 : 4000);
    } catch (err) {
      setBackupFeedbackMsg({ type: 'error', text: t('backupError') });
      setTimeout(() => setBackupFeedbackMsg({ type: '', text: '' }), 4000);
    }
  };

  const handleCloudExportSync = (providerName) => {
    // Direct provider APIs require OAuth configuration and a backend/native
    // provider plugin. Download a real backup instead of simulating an upload.
    handleExportLocalBackup(providerName);
  };

  const handleCloudImportRestore = (providerName) => {
    setBackupFeedbackMsg({
      type: 'success',
      text: `Choose a VoltGuard JSON backup downloaded from ${providerName}. Direct account browsing requires provider OAuth integration.`
    });
    fileInputRef.current?.click();
  };

  const validateAndRestoreBackupData = (parsedData) => {
    if (!parsedData || typeof parsedData !== 'object') {
      throw new Error("Invalid root object structure");
    }

    const payload = parsedData.payload || parsedData; // Support both wrapped & direct raw backups
    
    if (!payload.batteryProfiles || !Array.isArray(payload.batteryProfiles)) {
      throw new Error("Missing or invalid batteryProfiles array");
    }
    if (!payload.chargers || !Array.isArray(payload.chargers)) {
      throw new Error("Missing or invalid chargers array");
    }

    // Safely apply state updates with fallback defaults
    setBatteryProfiles(payload.batteryProfiles);
    setChargers(payload.chargers);
    if (payload.settings && typeof payload.settings === 'object') {
      setSettings(prev => ({ ...prev, ...payload.settings }));
    }
    if (payload.history && Array.isArray(payload.history)) {
      setHistory(payload.history);
    }
    if (typeof payload.activeChargerId === 'string') setActiveChargerId(payload.activeChargerId);
    if (Array.isArray(payload.activeSlots)) setActiveSlots(payload.activeSlots);
    setBackupFeedbackMsg({ type: 'success', text: t('restoreSuccess') });
    setTimeout(() => setBackupFeedbackMsg({ type: '', text: '' }), 4000);
  };

  const handleFileImportUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const jsonContent = JSON.parse(event.target.result);
        validateAndRestoreBackupData(jsonContent);
      } catch (err) {
        setBackupFeedbackMsg({ type: 'error', text: t('backupError') });
        setTimeout(() => setBackupFeedbackMsg({ type: '', text: '' }), 4000);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  // --- Charger Change Validation ---
  const handleAttemptChangeCharger = (newChargerId) => {
    if (activeSlots.length > 0) {
      showGlobalError(t('errorChargerInUse'));
      return;
    }
    setActiveChargerId(newChargerId);
  };

  // --- Charger Edit & Delete Validation ---
  const handleAttemptEditCharger = (charger) => {
    if (activeSlots.length > 0 && charger.id === activeChargerId) {
      showGlobalError(t('errorChargerInUse'));
      return;
    }
    setEditingCharger({
      ...charger,
      supported_slot_types: charger.supported_slot_types || ['AA/AAA Combined'],
      supported_battery_types: getSupportedBatteryChemistries(charger)
    });
    setChargerErrors({});
    setIsChargerModalOpen(true);
  };

  const handleAttemptDeleteCharger = (chargerId) => {
    if (activeSlots.length > 0 && chargerId === activeChargerId) {
      showGlobalError(t('errorChargerInUse'));
      return;
    }
    setChargers(prev => prev.filter(item => item.id !== chargerId));
  };

  // --- Battery Profile Edit & Delete Validation ---
  const handleAttemptEditProfile = (profile) => {
    const isCharging = activeSlots.some(slot => 
      (slot.profileId === profile.id || slot.label === profile.name) && slot.status !== 'completed'
    );
    if (isCharging) {
      showGlobalError(t('errorProfileInUse'));
      return;
    }
    setEditingBatteryProfile(profile);
    setBatteryProfileErrors({});
    setIsBatteryProfileModalOpen(true);
  };

  const handleAttemptDeleteProfile = (profileId) => {
    const profile = batteryProfiles.find(p => p.id === profileId);
    const isCharging = profile && activeSlots.some(slot => 
      (slot.profileId === profileId || slot.label === profile.name) && slot.status !== 'completed'
    );
    if (isCharging) {
      showGlobalError(t('errorProfileInUse'));
      return;
    }
    setBatteryProfiles(prev => prev.filter(item => item.id !== profileId));
  };

  // --- Payment / Donation Gateway Redirection ---
  const handleDonationRedirect = (provider) => {
    let donationLink;
    try {
      donationLink = getPaymentUrl(provider);
    } catch (error) {
      console.error(`Invalid ${provider} donation URL configuration:`, error);
      showGlobalError(error.message);
      return;
    }
    if (!donationLink) {
      showGlobalError('This donation option is currently unavailable.');
      return;
    }
    window.open(donationLink, '_blank', 'noopener,noreferrer');
  };

  const handleCopyCrypto = (address, key) => {
    navigator.clipboard.writeText(address);
    setCopiedCrypto(key);
    setTimeout(() => setCopiedCrypto(null), 2000);
  };

  const triggerJiggle = (logoKey) => {
    setSelectedJiggleLogo(logoKey);
    setTimeout(() => setSelectedJiggleLogo(null), 800);
  };

  // Continuous Audio Looping Alarm Controller
  const stopContinuousAlarmSound = () => {
    alarmShouldBePlayingRef.current = false;
    if (activeAlarmLoopIntervalRef.current) {
      clearInterval(activeAlarmLoopIntervalRef.current);
      activeAlarmLoopIntervalRef.current = null;
    }
  };

  const triggerContinuousAlarmSound = (alarmId = 'chime') => {
    if (!settings.audioAlerts) return;
    stopContinuousAlarmSound();
    alarmShouldBePlayingRef.current = true;
    const playAlarm = () => {
      if (!alarmShouldBePlayingRef.current) return;
      playSingleAlarmBurst(alarmId);
    };
    playAlarm();
    activeAlarmLoopIntervalRef.current = setInterval(playAlarm, 1500);
  };

  const playSingleAlarmBurst = (alarmId = 'chime') => {
    if (!settings.audioAlerts) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const selectedProfile = ALARM_SOUND_OPTIONS.find(a => a.id === alarmId) || ALARM_SOUND_OPTIONS[0];
      const notes = selectedProfile.frequencies;

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = alarmId === 'radar' ? 'sawtooth' : 'sine';
        osc.frequency.value = freq;
        const startTime = ctx.currentTime + (idx * 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.35, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);
        osc.start(startTime);
        osc.stop(startTime + 0.35);
      });
    } catch (e) { 
      console.error('Audio playback error:', e); 
    }
  };

  const completedAlarmKey = activeSlots
    .filter(slot => slot.status === 'completed')
    .map(slot => slot.id)
    .sort()
    .join('|');

  useEffect(() => {
    if (completedAlarmKey && settings.audioAlerts) {
      triggerContinuousAlarmSound(settings.selectedAlarmId);
    } else {
      stopContinuousAlarmSound();
    }
    return stopContinuousAlarmSound;
  }, [completedAlarmKey, settings.audioAlerts, settings.selectedAlarmId]);

  const nativeNotificationScheduleKey = activeSlots
    .map(slot => `${slot.id}:${slot.status}:${slot.startTime}:${slot.totalSec}`)
    .join('|');

  useEffect(() => {
    if (!isNativeApp || nativeNotificationsGranted === null) return undefined;
    let active = true;
    const synchronizeNativeNotifications = async () => {
      if (!active) return;
      const pending = await LocalNotifications.getPending();
      const ownedNotifications = pending.notifications.filter(notification =>
        notification.extra?.voltGuardNotification === 'charge-estimate'
      );
      if (!active) return;
      const currentSlots = new Map(activeSlots.map(slot => [slot.id, slot]));
      const notificationsToCancel = ownedNotifications.filter(notification => {
        const slot = currentSlots.get(notification.extra?.slotId);
        if (!settings.pushNotifications || nativeNotificationsGranted !== 'granted' || !slot) return true;
        if (slot.status === 'completed') return false;
        return true;
      });
      if (notificationsToCancel.length) {
        await LocalNotifications.cancel({
          notifications: notificationsToCancel.map(({ id }) => ({ id }))
        });
      }
      if (!active || !settings.pushNotifications || nativeNotificationsGranted !== 'granted') return;

      const platform = window.Capacitor?.getPlatform?.();
      if (platform === 'android') {
        await LocalNotifications.createChannel({
          id: TIMER_NOTIFICATION_CHANNEL_ID,
          name: 'Timer completions',
          description: 'Alerts when a battery timer estimate reaches its target.',
          importance: 4,
          visibility: 1,
          vibration: true
        });
      }

      const notifications = activeSlots
        .filter(slot => slot.status === 'charging')
        .map(slot => ({
          id: getNativeNotificationId(slot.id),
          title: 'Battery Timer Estimate Reached',
          body: `${slot.label}: timer estimate reached its target. Check the battery and charger; this app cannot detect actual charge.`,
          schedule: {
            at: new Date(Math.max(slot.startTime + (slot.totalSec * 1000), Date.now() + 1000)),
            isExactNotification: false,
            allowWhileIdle: true
          },
          ...(platform === 'android' ? { channelId: TIMER_NOTIFICATION_CHANNEL_ID } : {}),
          extra: { voltGuardNotification: 'charge-estimate', slotId: slot.id }
        }));

      if (notifications.length) {
        const result = await LocalNotifications.schedule({ notifications });
        if (result.warning) console.warn('Native timer notifications may be delayed:', result.warning.message);
      }
    };
    nativeNotificationSyncRef.current = nativeNotificationSyncRef.current
      .then(synchronizeNativeNotifications)
      .catch(error => console.error('Could not synchronize native timer notifications:', error));
    return () => { active = false; };
  }, [isNativeApp, nativeNotificationScheduleKey, nativeNotificationsGranted, settings.pushNotifications]);

  // Global Timer Tick for Active Slots
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setActiveSlots(prevSlots => {
        let changed = false;

        const updated = prevSlots.map(slot => {
          if (slot.status !== 'charging') return slot;

          const elapsedSec = Math.floor((now - slot.startTime) / 1000);
          const totalDurationSec = slot.totalSec;
          const remainingSec = Math.max(0, totalDurationSec - elapsedSec);
          const overchargeSec = Math.max(0, elapsedSec - totalDurationSec);
          
          let newStatus = slot.status;
          let alertTriggered = slot.alertTriggered;

          if (elapsedSec >= totalDurationSec && !slot.alertTriggered) {
            alertTriggered = true;
            newStatus = 'completed';

            if (!isNativeApp && settings.pushNotifications && 'Notification' in window && Notification.permission === 'granted') {
              const notificationOptions = {
                body: `${slot.size} battery timer estimate reached its target. Check the battery and charger; this app cannot detect actual charge.`,
                icon: getAppAssetUrl('icons/icon-192.png'),
                badge: getAppAssetUrl('icons/icon-192.png'),
                vibrate: [200, 100, 200, 100, 200],
                tag: 'charge-complete-' + slot.id,
                renotify: true,
                data: { url: getAppAssetUrl('') }
              };
              const title = '🔋 Battery Timer Estimate Reached';
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistration()
                  .then(registration => registration
                    ? registration.showNotification(title, notificationOptions)
                    : new Notification(title, notificationOptions))
                  .catch(error => {
                    console.warn('Service worker notification failed:', error);
                    if (settings.pushNotifications && Notification.permission === 'granted') {
                      new Notification(title, notificationOptions);
                    }
                  });
              } else {
                new Notification(title, notificationOptions);
              }
            }
          }

          if (elapsedSec !== slot.elapsedSec || newStatus !== slot.status) {
            changed = true;
            return { ...slot, elapsedSec, remainingSec, overchargeSec, status: newStatus, alertTriggered };
          }
          return slot;
        });

        return changed ? updated : prevSlots;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isNativeApp, settings.pushNotifications, settings.selectedAlarmId, settings.audioAlerts]);

  const requestNotificationPermission = async (enableState) => {
    if (enableState) {
      if (isNativeApp) {
        try {
          const permission = await LocalNotifications.requestPermissions();
          setNativeNotificationsGranted(permission.display);
          setSettings(s => ({ ...s, pushNotifications: permission.display === 'granted' }));
          return permission.display === 'granted';
        } catch (error) {
          console.error('Native notification permission request failed:', error);
          setSettings(s => ({ ...s, pushNotifications: false }));
          return false;
        }
      }
      if (notificationsAvailable) {
        try {
          const permission = await Notification.requestPermission();
          setSettings(s => ({ ...s, pushNotifications: permission === 'granted' }));
          return permission === 'granted';
        } catch (error) {
          console.error('Notification permission request failed:', error);
          setSettings(s => ({ ...s, pushNotifications: false }));
          return false;
        }
      } else {
        setSettings(s => ({ ...s, pushNotifications: false }));
      }
    } else {
      setSettings(s => ({ ...s, pushNotifications: false }));
    }
    return false;
  };

  const finishNotificationOnboarding = () => {
    try {
      localStorage.setItem(NOTIFICATION_ONBOARDING_STORAGE_KEY, 'true');
    } catch (error) {
      console.error('Could not save notification onboarding status:', error);
    }
    setNotificationOnboardingVisible(false);
  };

  const handleNotificationOnboardingEnable = async () => {
    setNotificationOnboardingBusy(true);
    try {
      await requestNotificationPermission(true);
    } finally {
      finishNotificationOnboarding();
      setNotificationOnboardingBusy(false);
    }
  };

  useEffect(() => {
    if (!termsAccepted || (isNativeApp && nativeNotificationsGranted === null)) return;
    try {
      if (localStorage.getItem(NOTIFICATION_ONBOARDING_STORAGE_KEY) === 'true') return;
      if (notificationsGranted) {
        localStorage.setItem(NOTIFICATION_ONBOARDING_STORAGE_KEY, 'true');
        return;
      }
      setNotificationOnboardingVisible(true);
    } catch (error) {
      console.error('Could not read notification onboarding status:', error);
      setNotificationOnboardingVisible(true);
    }
  }, [isNativeApp, nativeNotificationsGranted, notificationsGranted, termsAccepted]);

  useEffect(() => {
    if (!termsAccepted) return undefined;
    let active = true;
    let checking = false;
    const checkForHigherVersion = async () => {
      if (!active || checking) return;
      checking = true;
      try {
        const manifestUrl = isNativeApp
          ? APP_UPDATE_MANIFEST_URL
          : getAppAssetUrl('app-version.json');
        if (!manifestUrl) {
          console.warn('Native update checks are unavailable until VITE_APP_UPDATE_MANIFEST_URL is configured.');
          return;
        }
        const parsedManifestUrl = new URL(manifestUrl, window.location.href);
        if (isNativeApp && parsedManifestUrl.protocol !== 'https:') {
          throw new Error('The native app update manifest URL must use HTTPS.');
        }
        const response = await fetch(parsedManifestUrl.href, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Update manifest request failed with status ${response.status}.`);
        const manifest = await response.json();
        if (typeof manifest.version !== 'string' || typeof manifest.summary !== 'string') {
          throw new Error('The app update manifest must include a version and summary.');
        }
        const comparison = compareAppVersions(manifest.version, APP_VERSION);
        if (comparison === null) throw new Error('The app update manifest contains an invalid version.');
        if (!active || comparison <= 0) return;

        const release = { version: manifest.version, summary: manifest.summary };
        setLatestAvailableRelease(release);
        setAppUpdateNotice(current => {
          const currentComparison = current ? compareAppVersions(current.version, release.version) : null;
          return !current || currentComparison === null || currentComparison < 0 ? release : current;
        });
      } catch (error) {
        console.error('Could not check the published app version:', error);
      } finally {
        checking = false;
      }
    };
    const checkWhenVisible = () => {
      if (document.visibilityState === 'visible') checkForHigherVersion();
    };

    checkForHigherVersion();
    document.addEventListener('visibilitychange', checkWhenVisible);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', checkWhenVisible);
    };
  }, [isNativeApp, termsAccepted]);

  useEffect(() => {
    if (!latestAvailableRelease || updateNotificationSentRef.current ||
        !settings.pushNotifications || !notificationsGranted) return;
    updateNotificationSentRef.current = true;
    const notifyAboutUpdate = async () => {
      try {
        const notifiedVersion = localStorage.getItem(APP_UPDATE_NOTIFIED_VERSION_STORAGE_KEY);
        const notifiedVersionComparison = compareAppVersions(notifiedVersion, latestAvailableRelease.version);
        if (notifiedVersionComparison !== null && notifiedVersionComparison >= 0) return;

        const title = t('appUpdateNotificationTitle');
        if (isNativeApp) {
          const result = await LocalNotifications.schedule({
            notifications: [{
              id: getNativeNotificationId(`app-update-${latestAvailableRelease.version}`),
              title,
              body: `${latestAvailableRelease.version}: ${latestAvailableRelease.summary}`,
              schedule: { at: new Date(Date.now() + 1000), isExactNotification: false },
              extra: { voltGuardNotification: 'app-update', version: latestAvailableRelease.version }
            }]
          });
          if (result.warning) console.warn('The app update notification may be delayed:', result.warning.message);
        } else {
          const options = {
            body: `${latestAvailableRelease.version}: ${latestAvailableRelease.summary}`,
            icon: getAppAssetUrl('icons/icon-192.png'),
            tag: `app-update-${latestAvailableRelease.version}`,
            data: { url: getAppAssetUrl('') }
          };
          const registration = 'serviceWorker' in navigator
            ? await navigator.serviceWorker.getRegistration()
            : null;
          if (registration) await registration.showNotification(title, options);
          else new Notification(title, options);
        }
        localStorage.setItem(APP_UPDATE_NOTIFIED_VERSION_STORAGE_KEY, latestAvailableRelease.version);
      } catch (error) {
        updateNotificationSentRef.current = false;
        console.error('Could not send the app update notification:', error);
      }
    };
    notifyAboutUpdate();
    return undefined;
  }, [isNativeApp, latestAvailableRelease, notificationsGranted, settings.pushNotifications]);

  const calculateChargeTime = (size, capacity, initialCharge, efficiency, targetMode) => {
    const baseCurrent = getChargerCurrentMa(currentCharger, { size, type: newSlotForm.type });
    const targetPct = targetMode === 'half' ? 50 : 100;
    const netCapacityNeeded = capacity * Math.max(0.05, (targetPct / 100) - (initialCharge / 100));
    if (!baseCurrent) return null;
    const decimalHours = (netCapacityNeeded / baseCurrent) * efficiency;
    return { totalSec: Math.round(decimalHours * 3600), effectiveCurrentMa: baseCurrent };
  };

  const handleOpenAddSlotModal = (slotIndex = null) => {
    addSlotTriggerRef.current = document.activeElement;
    setSelectedBatteryProfileId('');
    setTargetSlotIndex(typeof slotIndex === 'number' ? slotIndex : null);
    
    const compatibleSizes = currentCharger.supported_slot_types || ['AA/AAA Combined'];
    const supportedChemistries = getSupportedBatteryChemistries(currentCharger);
    let initialSize = 'AA';
    if (compatibleSizes.length > 0) {
      const types = compatibleSizes;
      if (types.includes('AA/AAA Combined') || types.includes('AA')) {
        initialSize = 'AA';
      } else if (types.includes('AAA')) {
        initialSize = 'AAA';
      } else if (types.includes('18650')) {
        initialSize = '18650';
      } else if (types.includes('C')) {
        initialSize = 'C';
      } else if (types.includes('D')) {
        initialSize = 'D';
      }
    }

    setNewSlotForm({
      slotLabel: '',
      size: initialSize,
      type: supportedChemistries[0] || 'NiMH',
      capacity: '',
      voltage: '',
      initialCharge: 0,
      efficiency: settings.defaultEfficiency,
      targetMode: 'full'
    });
    setAddSlotError('');
    setIsAddModalOpen(true);
  };

  const handleCloseAddSlotModal = () => {
    setIsAddModalOpen(false);
    window.requestAnimationFrame(() => addSlotTriggerRef.current?.focus());
  };

  useEffect(() => {
    if (!isAddModalOpen) return undefined;
    const dialog = addSlotModalRef.current;
    const focusable = dialog?.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    focusable?.[0]?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleCloseAddSlotModal();
        return;
      }
      if (event.key !== 'Tab' || !focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen]);

  const compatibleBatteryProfiles = useMemo(() => {
    return batteryProfiles.filter(profile => isBatteryCompatibleWithCharger(profile, currentCharger));
  }, [batteryProfiles, currentCharger]);

  const handleBatteryProfileSelect = (e) => {
    const pId = e.target.value;
    setSelectedBatteryProfileId(pId);
    setAddSlotError('');
    if (!pId) {
      return;
    }
    const p = batteryProfiles.find(item => item.id === pId);
    if (p) {
      if (!isBatteryCompatibleWithCharger(p, currentCharger)) {
        setAddSlotError(t('errorIncompatibleBattery'));
        return;
      }
      setNewSlotForm(prev => ({
        ...prev,
        slotLabel: p.name,
        size: p.size,
        type: p.type,
        capacity: p.capacity,
        voltage: p.voltage
      }));
    }
  };

  const handleSlotFormChange = (field, val) => {
    setNewSlotForm(prev => {
      const updated = { ...prev, [field]: val };
      if (field === 'type' && !isBatteryCompatibleWithCharger(updated, currentCharger)) {
        const nextCompatibleSize = AVAILABLE_SLOT_TYPES.find(size =>
          size !== 'AA/AAA Combined' &&
          isBatteryCompatibleWithCharger({ ...updated, size }, currentCharger)
        );
        if (nextCompatibleSize) updated.size = nextCompatibleSize;
      }
      if (field === 'size' || field === 'type' || field === 'voltage') {
        if (!isBatteryCompatibleWithCharger(updated, currentCharger)) {
          setAddSlotError(t('errorIncompatibleBattery'));
        } else {
          setAddSlotError('');
        }
      }
      return updated;
    });
  };

  const handleAddSlotSubmit = (e) => {
    e.preventDefault();
    const selectedProfile = selectedBatteryProfileId
      ? batteryProfiles.find(profile => profile.id === selectedBatteryProfileId)
      : null;
    if (selectedBatteryProfileId && !selectedProfile) {
      setAddSlotError(t('errorIncompatibleBattery'));
      return;
    }
    const batteryToUse = selectedProfile
      ? {
        ...newSlotForm,
        slotLabel: selectedProfile.name,
        size: selectedProfile.size,
        type: selectedProfile.type,
        capacity: selectedProfile.capacity,
        voltage: selectedProfile.voltage
      }
      : newSlotForm;

    if (!selectedProfile && (!batteryToUse.capacity || !batteryToUse.voltage || !batteryToUse.slotLabel)) {
      setAddSlotError(t('errorProfileRequired'));
      return;
    }
    if (!batteryToUse.capacity || batteryToUse.capacity <= 0) {
      setAddSlotError('Capacity must be greater than 0 mAh.');
      return;
    }
    if (!batteryToUse.voltage || batteryToUse.voltage <= 0) {
      setAddSlotError('Voltage must be a valid number.');
      return;
    }

    if (!isBatteryCompatibleWithCharger(batteryToUse, currentCharger)) {
      setAddSlotError(t('errorIncompatibleBattery'));
      return;
    }
    if (!getChargerCurrentMa(currentCharger, batteryToUse)) {
      setAddSlotError(t('errorChargerCurrentMissing'));
      return;
    }

    const slotCount = currentCharger.slotCount || 4;
    const occupiedIndices = activeSlots.map(s => s.slotIndex);
    let assignedIndex = targetSlotIndex;
    
    if (assignedIndex === null || occupiedIndices.includes(assignedIndex)) {
      assignedIndex = -1;
      for (let i = 0; i < slotCount; i++) {
        if (!occupiedIndices.includes(i)) {
          assignedIndex = i;
          break;
        }
      }
    }

    if (assignedIndex === -1 || assignedIndex >= slotCount) {
      setAddSlotError('All charging slots are currently full.');
      return;
    }

    const { slotLabel, size, type, capacity, voltage, initialCharge, efficiency, targetMode } = batteryToUse;

    let profileIdToUse = selectedBatteryProfileId;

    if (!selectedBatteryProfileId && slotLabel) {
      const trimmedLabel = slotLabel.trim();
      const existingProfile = batteryProfiles.find(p => 
        p.name.trim().toLowerCase() === trimmedLabel.toLowerCase() &&
        p.size === size &&
        p.type === (type || 'NiMH') &&
        Number(p.capacity) === Number(capacity) &&
        Number(p.voltage) === Number(voltage)
      );
      if (existingProfile) {
        setAddSlotError(t('errorBatteryExists'));
        return;
      }
      const newProfile = {
        id: 'bp-' + Date.now(),
        name: trimmedLabel,
        size,
        type: type || 'NiMH',
        capacity: Number(capacity),
        voltage: Number(voltage),
        maxCurrentMa: Number(capacity),
        thermalLimitC: 50,
        condition: 'New',
        priorUsageValue: 0,
        priorUsageUnit: 'Months'
      };
      setBatteryProfiles(prev => [...prev, newProfile]);
      profileIdToUse = newProfile.id;
    }

    const calc = calculateChargeTime(size, Number(capacity), initialCharge, efficiency, targetMode);
    if (!calc) {
      setAddSlotError(t('errorChargerCurrentMissing'));
      return;
    }

    const newSlot = {
      id: 'slot-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
      slotIndex: assignedIndex,
      profileId: profileIdToUse || null,
      label: slotLabel || `${size} - ${capacity}mAh`,
      size, type, capacity: Number(capacity), voltage: Number(voltage),
      initialCharge: Number(initialCharge), efficiency: Number(efficiency),
      targetMode,
      chargerCurrentMa: calc.effectiveCurrentMa, totalSec: calc.totalSec,
      elapsedSec: 0, remainingSec: calc.totalSec, overchargeSec: 0,
      startTime: Date.now(), status: 'charging', alertTriggered: false
    };

    setActiveSlots(prev => [...prev, newSlot]);
    handleCloseAddSlotModal();
    setSelectedBatteryProfileId('');
    setTargetSlotIndex(null);
    setAddSlotError('');
  };

  const handleTogglePause = (id) => {
    setActiveSlots(prev => prev.map(slot => {
      if (slot.id !== id) return slot;
      if (slot.status === 'charging') return { ...slot, status: 'paused' };
      if (slot.status === 'paused') {
        return { ...slot, startTime: Date.now() - (slot.elapsedSec * 1000), status: 'charging' };
      }
      return slot;
    }));
  };

  const handleRemoveSlot = (id, saveToHistory = false) => {
    const remainingCompletedSlots = activeSlots.filter(slot => slot.id !== id && slot.status === 'completed');
    if (remainingCompletedSlots.length === 0) stopContinuousAlarmSound();
    const targetSlot = activeSlots.find(s => s.id === id);
    if (saveToHistory && targetSlot) {
      const completed = targetSlot.status === 'completed';
      const historyItem = { 
        ...targetSlot, 
        status: completed ? 'completed' : 'stopped',
        finishedAt: new Date().toISOString(), 
        actualChargeSec: targetSlot.elapsedSec,
        overcharged: completed && targetSlot.overchargeSec > 0
      };
      setHistory(h => [historyItem, ...h]);
    }
    setActiveSlots(prev => prev.filter(s => s.id !== id));
  };

  const handleResetSlot = (id) => {
    const otherCompletedSlots = activeSlots.some(slot => slot.id !== id && slot.status === 'completed');
    if (!otherCompletedSlots) stopContinuousAlarmSound();
    setActiveSlots(prev => prev.map(slot => {
      if (slot.id !== id) return slot;
      return { ...slot, startTime: Date.now(), elapsedSec: 0, remainingSec: slot.totalSec, overchargeSec: 0, status: 'charging', alertTriggered: false };
    }));
  };

  const handleSaveBatteryProfile = (e) => {
    e.preventDefault();
    if (!editingBatteryProfile) return;
    let errors = {};
    if (!editingBatteryProfile.name || editingBatteryProfile.name.trim() === '') errors.name = 'Battery profile name is required.';
    if (!editingBatteryProfile.size) errors.size = 'Battery size selection is required.';
    if (!editingBatteryProfile.type) errors.type = 'Chemistry type selection is required.';
    if (!editingBatteryProfile.capacity || editingBatteryProfile.capacity <= 0) errors.capacity = 'Capacity must be greater than 0 mAh.';
    if (!editingBatteryProfile.voltage || editingBatteryProfile.voltage <= 0) errors.voltage = 'Voltage must be a valid positive number.';
    if (!editingBatteryProfile.condition) errors.condition = 'Battery condition is required.';
    if (editingBatteryProfile.condition === 'Used' && (editingBatteryProfile.priorUsageValue === undefined || editingBatteryProfile.priorUsageValue < 0)) {
      errors.priorUsageValue = 'Prior usage duration is required for used batteries.';
    }

    if (Object.keys(errors).length === 0) {
      const isDuplicate = batteryProfiles.some(p => {
        if (editingBatteryProfile.id && p.id === editingBatteryProfile.id) return false;
        return (
          p.name.trim().toLowerCase() === editingBatteryProfile.name.trim().toLowerCase() &&
          p.size === editingBatteryProfile.size &&
          p.type === editingBatteryProfile.type &&
          Number(p.capacity) === Number(editingBatteryProfile.capacity) &&
          Number(p.voltage) === Number(editingBatteryProfile.voltage)
        );
      });
      if (isDuplicate) {
        errors.name = t('errorBatteryExists');
      }
    }

    if (Object.keys(errors).length > 0) {
      setBatteryProfileErrors(errors);
      return;
    }
    setBatteryProfileErrors({});

    if (editingBatteryProfile.id) {
      setBatteryProfiles(prev => prev.map(p => p.id === editingBatteryProfile.id ? editingBatteryProfile : p));
    } else {
      const created = { ...editingBatteryProfile, id: 'bp-' + Date.now() };
      setBatteryProfiles(prev => [...prev, created]);
    }
    setIsBatteryProfileModalOpen(false);
    setEditingBatteryProfile(null);
  };

  const handleOpenNewCharger = () => {
    setEditingCharger({
      name: '',
      inputV: 100,
      inputVMax: 240,
      inputA: 0.3,
      inputHz: '50/60Hz',
      outputV: 1.5,
      aaCurrentMa: '',
      aaaCurrentMa: '',
      slotCurrentsMa: {},
      slotCount: '',
      isPaired: false,
      supported_slot_types: ['AA/AAA Combined'],
      supported_battery_types: ['NiMH'],
      notes: ''
    });
    setChargerErrors({});
    setIsChargerModalOpen(true);
  };

  const handleToggleChargerSlotType = (slotType) => {
    setEditingCharger(prev => {
      const currentTypes = prev.supported_slot_types || [];
      let updatedTypes;
      if (currentTypes.includes(slotType)) {
        updatedTypes = currentTypes.filter(t => t !== slotType);
      } else {
        updatedTypes = [...currentTypes, slotType];
      }
      return { ...prev, supported_slot_types: updatedTypes };
    });
  };

  const handleToggleChargerChemistry = (chemistry) => {
    setEditingCharger(prev => {
      const currentTypes = prev.supported_battery_types || [];
      const supportedTypes = currentTypes.includes(chemistry)
        ? currentTypes.filter(type => type !== chemistry)
        : [...currentTypes, chemistry];
      return { ...prev, supported_battery_types: supportedTypes };
    });
  };

  const handleSaveCharger = (e) => {
    e.preventDefault();
    if (!editingCharger) return;
    let errors = {};
    if (!editingCharger.name || editingCharger.name.trim() === '') errors.name = 'Charger name is required.';
    if (!editingCharger.aaCurrentMa || editingCharger.aaCurrentMa <= 0) errors.aaCurrentMa = 'AA output current must be > 0 mA.';
    if (!editingCharger.aaaCurrentMa || editingCharger.aaaCurrentMa <= 0) errors.aaaCurrentMa = 'AAA output current must be > 0 mA.';
    if (!editingCharger.slotCount || editingCharger.slotCount <= 0) errors.slotCount = 'Slot count must be at least 1.';
    if (!editingCharger.supported_slot_types || editingCharger.supported_slot_types.length === 0) {
      errors.supported_slot_types = 'At least one supported slot type must be selected.';
    }
    if (!editingCharger.supported_battery_types || editingCharger.supported_battery_types.length === 0) {
      errors.supported_battery_types = 'At least one rechargeable battery chemistry must be selected.';
    }

    if (Object.keys(errors).length === 0) {
      const isDuplicate = chargers.some(c => {
        if (editingCharger.id && c.id === editingCharger.id) return false;
        return (
          c.name.trim().toLowerCase() === editingCharger.name.trim().toLowerCase() &&
          Number(c.aaCurrentMa) === Number(editingCharger.aaCurrentMa) &&
          Number(c.aaaCurrentMa) === Number(editingCharger.aaaCurrentMa) &&
          Number(c.outputV) === Number(editingCharger.outputV) &&
          Number(c.inputV) === Number(editingCharger.inputV) &&
          Number(c.inputVMax) === Number(editingCharger.inputVMax) &&
          Number(c.inputA) === Number(editingCharger.inputA) &&
          c.inputHz === editingCharger.inputHz &&
          Number(c.slotCount) === Number(editingCharger.slotCount) &&
          Boolean(c.isPaired) === Boolean(editingCharger.isPaired) &&
          JSON.stringify([...(c.supported_slot_types || [])].sort()) ===
            JSON.stringify([...(editingCharger.supported_slot_types || [])].sort()) &&
          JSON.stringify([...getSupportedBatteryChemistries(c)].sort()) ===
            JSON.stringify([...getSupportedBatteryChemistries(editingCharger)].sort()) &&
          JSON.stringify(Object.entries(c.slotCurrentsMa || {}).sort()) ===
            JSON.stringify(Object.entries(editingCharger.slotCurrentsMa || {}).sort())
        );
      });
      if (isDuplicate) {
        errors.name = t('errorChargerExists');
      }
    }

    if (Object.keys(errors).length > 0) {
      setChargerErrors(errors);
      return;
    }
    setChargerErrors({});

    if (editingCharger.id) {
      setChargers(prev => prev.map(c => c.id === editingCharger.id ? editingCharger : c));
    } else {
      const created = { ...editingCharger, id: 'ch-' + Date.now() };
      setChargers(prev => [...prev, created]);
      setActiveChargerId(created.id);
    }
    setIsChargerModalOpen(false);
    setEditingCharger(null);
  };

  const formatTime = (totalSeconds) => {
    if (totalSeconds < 0) totalSeconds = 0;
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const pad = (num) => String(num).padStart(2, '0');
    return `${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
  };

  const statisticsAnalytics = useMemo(() => {
    const completedHistory = history.filter(item => item.status === 'completed');
    const stoppedHistory = history.filter(item => item.status === 'stopped');
    const totalCycles = completedHistory.length;

    const profileStats = batteryProfiles.map(p => {
      const priorMonths = p.condition === 'Used' 
        ? (p.priorUsageUnit === 'Years' ? (Number(p.priorUsageValue) || 0) * 12 : (Number(p.priorUsageValue) || 0)) 
        : 0;
      const pCycles = completedHistory.filter(h => h.profileId === p.id || h.label === p.name).length;
      const soh = Math.max(15, Math.round(100 - (priorMonths * 0.65) - (pCycles * 0.18)));
      const currentCapacity = Math.round(p.capacity * (soh / 100));
      const fullRuntimeHours = ((currentCapacity / 500)).toFixed(1);
      const halfRuntimeHours = ((currentCapacity * 0.5 / 500)).toFixed(1);

      return {
        ...p,
        priorMonths,
        cycles: pCycles,
        soh,
        currentCapacity,
        fullRuntimeHours,
        halfRuntimeHours
      };
    });

    const avgSoH = profileStats.length > 0 
      ? Math.round(profileStats.reduce((acc, curr) => acc + curr.soh, 0) / profileStats.length) 
      : 100;

    return {
      totalCycles,
      stoppedTimerCount: stoppedHistory.length,
      profileStats,
      avgSoH
    };
  }, [batteryProfiles, history]);

  if (!termsAccepted) {
    const termsWereUpdated = Boolean(termsAcceptance?.version);
    return (
      <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased p-4 sm:p-8">
        <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl items-center justify-center">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="terms-dialog-title"
            aria-describedby="terms-gate-notice"
            className="flex max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl"
          >
            <header className="space-y-3 border-b border-slate-700 p-5 sm:p-7">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-6 w-6 shrink-0 text-cyan-400" />
                <h1 id="terms-dialog-title" className="text-xl font-extrabold">{t('termsTitle')}</h1>
              </div>
              <p id="terms-gate-notice" className="text-sm leading-relaxed text-slate-300">
                {termsWereUpdated ? t('termsUpdateNotice') : t('termsFirstUseNotice')}
              </p>
              <p className="text-xs text-slate-400">
                {t('termsVersion')} {TERMS_VERSION} · {t('termsEffective')} {TERMS_EFFECTIVE_DATE}
              </p>
            </header>

            {termsDeclined ? (
              <div className="space-y-5 p-5 sm:p-7">
                <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-950/40 p-4 text-sm leading-relaxed text-amber-100">
                  <h2 className="mb-2 font-bold">{t('termsDeclinedTitle')}</h2>
                  <p>{t('termsDeclinedMessage')}</p>
                </div>
                <button
                  ref={termsReviewButtonRef}
                  type="button"
                  onClick={() => {
                    setTermsDeclined(false);
                    setTermsAgreed(false);
                  }}
                  className="w-full rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  {t('termsReview')}
                </button>
              </div>
            ) : (
              <>
                <div
                  className="overflow-y-auto p-5 sm:p-7"
                  role="region"
                  aria-label={t('termsTitle')}
                  tabIndex={0}
                >
                  {renderTermsDocument()}
                </div>
                <footer className="space-y-4 border-t border-slate-700 bg-slate-900 p-5 sm:p-7">
                  <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-200">
                    <input
                      ref={termsCheckboxRef}
                      type="checkbox"
                      checked={termsAgreed}
                      onChange={event => setTermsAgreed(event.target.checked)}
                      className="mt-1 h-4 w-4 shrink-0 accent-cyan-500"
                    />
                    <span>{t('termsAgreeCheckbox')}</span>
                  </label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTermsDeclined(true);
                        setTermsAgreed(false);
                      }}
                      className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-200 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
                    >
                      {t('termsDecline')}
                    </button>
                    <button
                      type="button"
                      disabled={!termsAgreed}
                      onClick={acceptCurrentTerms}
                      className="rounded-xl bg-cyan-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                    >
                      {t('termsAccept')}
                    </button>
                  </div>
                </footer>
              </>
            )}
          </section>
        </main>
      </div>
    );
  }

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased pb-36 selection:bg-blue-500 selection:text-white pt-[env(safe-area-inset-top)]">
      
      <style>{`
        @keyframes jiggle {
          0% { transform: rotate(0deg) scale(1); }
          25% { transform: rotate(-14deg) scale(1.15); }
          50% { transform: rotate(14deg) scale(1.15); }
          75% { transform: rotate(-7deg) scale(1.08); }
          100% { transform: rotate(0deg) scale(1); }
        }
        .animate-jiggle {
          animation: jiggle 0.5s ease-in-out infinite;
        }
        @keyframes wave {
          0% { transform: translateX(0); }
          50% { transform: translateX(-25%); }
          100% { transform: translateX(-50%); }
        }
        .animate-wave {
          animation: wave 3s linear infinite;
        }
        @keyframes pulse-blue {
          0%, 100% { box-shadow: 0 0 20px rgba(59, 130, 246, 0.35); }
          50% { box-shadow: 0 0 35px rgba(59, 130, 246, 0.7); }
        }
        .timer-active-glow {
          animation: pulse-blue 2s infinite;
        }
      `}</style>

      {termsStorageError && (
        <p role="status" className="mx-auto mt-4 max-w-4xl rounded-xl border border-amber-500/40 bg-amber-950/50 p-3 text-xs leading-relaxed text-amber-100">
          {t('termsStorageError')}
        </p>
      )}

      {globalErrorMsg && (
        <div role="alert" aria-live="assertive" className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] bg-red-600 text-white font-bold text-xs sm:text-sm px-6 py-3 rounded-2xl shadow-2xl flex items-center space-x-2 rtl:space-x-reverse animate-bounce border border-red-400">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>{globalErrorMsg}</span>
        </div>
      )}

      {/* HEADER BAR */}
      <header className="sticky top-0 z-40 bg-slate-900/60 backdrop-blur-2xl border-b border-slate-800/80 px-4 py-3.5 sm:px-8 shadow-2xl">
        <div className="max-w-7xl mx-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center space-x-3.5 rtl:space-x-reverse">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/30 transform hover:scale-105 transition-all duration-300 border border-cyan-400/30">
              <Zap className="w-6 h-6 text-white animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2 rtl:space-x-reverse">
                <h1 className="text-lg font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-white via-slate-200 to-slate-400 tracking-tight">
                  {t('title')}
                </h1>
                <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">PRO</span>
              </div>
              <p className="text-xs text-slate-400 font-medium">{t('subtitle')}</p>
            </div>
          </div>

          <div className="flex min-w-0 items-center justify-end space-x-3 rtl:space-x-reverse">
            <div className="flex min-w-0 max-w-full items-center space-x-1.5 rtl:space-x-reverse bg-slate-900/80 backdrop-blur-xl px-3 py-2 rounded-2xl border border-slate-700/80 shadow-lg hover:border-cyan-500/50 transition-colors">
              <Globe className="w-4 h-4 text-cyan-400" />
              <select
                value={settings.language}
                onChange={(e) => setSettings({ ...settings, language: e.target.value })}
                className="min-w-0 max-w-full bg-transparent text-xs text-cyan-300 font-bold border-0 focus:ring-0 cursor-pointer outline-none"
              >
                <option value="en" className="bg-slate-900">EN (English)</option>
                <option value="fa" className="bg-slate-900">FA (فارسی)</option>
                <option value="it" className="bg-slate-900">IT (Italiano)</option>
                <option value="es" className="bg-slate-900">ES (Español)</option>
                <option value="zh" className="bg-slate-900">ZH (中文)</option>
                <option value="fr" className="bg-slate-900">FR (Français)</option>
                <option value="de" className="bg-slate-900">DE (Deutsch)</option>
                <option value="ar" className="bg-slate-900">AR (العربية)</option>
                <option value="ja" className="bg-slate-900">JA (日本語)</option>
                <option value="pt" className="bg-slate-900">PT (Português)</option>
                <option value="ru" className="bg-slate-900">RU (Русский)</option>
              </select>
            </div>

            <button 
              onClick={() => handleOpenAddSlotModal(null)}
              className="hidden sm:flex items-center space-x-2 rtl:space-x-reverse bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-xs font-bold px-5 py-2.5 rounded-2xl shadow-lg shadow-blue-500/30 backdrop-blur-xl border border-blue-400/30 transform hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('addSlot')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-6">
        
        {/* FLOATING MAIN TAB NAVIGATION */}
        <div className="sticky top-[73px] z-30 bg-slate-950/80 backdrop-blur-2xl py-3 mb-6 border-b border-slate-800/80 shadow-xl overflow-x-auto scrollbar-none">
          <div className="flex items-center space-x-2.5 rtl:space-x-reverse">
            {[
              { id: 'dashboard', label: t('dashboard'), icon: BatteryCharging, count: activeSlots.length },
              { id: 'statistics', label: t('statistics'), icon: TrendingUp },
              { id: 'battery-profiles', label: t('batteryProfiles'), icon: Battery, count: batteryProfiles.length },
              { id: 'chargers', label: t('chargers'), icon: Layers, count: chargers.length },
              { id: 'safety', label: t('safety'), icon: ShieldCheck },
              { id: 'history', label: t('history'), icon: Clock },
              { id: 'contact', label: t('contactUs'), icon: MessageSquare },
              { id: 'settings', label: t('settings'), icon: Settings }
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 rtl:space-x-reverse px-4 py-2.5 rounded-2xl font-semibold text-xs transition-all duration-300 whitespace-nowrap cursor-pointer backdrop-blur-xl ${
                    isActive 
                      ? 'bg-gradient-to-r from-blue-600/40 to-cyan-500/30 text-blue-200 border border-blue-500/50 shadow-xl shadow-blue-500/20 transform scale-[1.02]' 
                      : 'bg-slate-900/60 text-slate-400 border border-slate-800/80 hover:text-slate-200 hover:bg-slate-900/90'
                  }`}
                >
                  <Icon className={`w-4 h-4 transition-transform duration-300 ${isActive ? 'text-cyan-400 scale-110' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && tab.count > 0 && (
                    <span className="ml-1.5 px-2 py-0.5 text-[10px] font-black rounded-full bg-blue-500 text-slate-950 animate-pulse">{tab.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xl">
              <div className="flex items-center space-x-4 rtl:space-x-reverse">
                <div className="p-3.5 bg-slate-800/90 backdrop-blur-xl rounded-2xl text-blue-400 border border-slate-700/80 shadow-inner">
                  <Zap className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <h2 className="font-extrabold text-slate-100 text-sm sm:text-base">{currentCharger.name}</h2>
                    <span className={`text-[10px] uppercase font-extrabold px-3 py-0.5 rounded-full ${currentCharger.isPaired ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'}`}>
                      {currentCharger.isPaired ? 'Paired' : 'Independent'} ({currentCharger.slotCount || 4} Slots)
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                    <span>{t('activeCharger')} <strong className="text-blue-400">AA: {currentCharger.aaCurrentMa}mA</strong> | <strong className="text-amber-400">AAA: {currentCharger.aaaCurrentMa}mA</strong></span>
                    <span className="text-slate-600">•</span>
                    <span className="text-cyan-400 font-semibold">
                      Supported: {(currentCharger.supported_slot_types || ['AA/AAA Combined']).join(', ')}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-3 rtl:space-x-reverse w-full sm:w-auto">
                <select 
                  value={activeChargerId}
                  onChange={(e) => handleAttemptChangeCharger(e.target.value)}
                  className="bg-slate-950/90 backdrop-blur-xl border border-slate-700/80 text-xs text-cyan-300 font-bold rounded-2xl p-3 w-full sm:w-auto focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all cursor-pointer outline-none"
                >
                  {chargers.map(c => <option key={c.id} value={c.id} className="bg-slate-900">{c.name} ({c.slotCount || 4} Slots)</option>)}
                </select>
              </div>
            </div>

            <div role="note" className="rounded-2xl border border-amber-500/40 bg-amber-950/40 p-4 text-xs leading-relaxed text-amber-100">
              <ShieldAlert className="mr-2 inline h-4 w-4 align-text-bottom text-amber-300" />
              {copy.safetyNotice}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {Array.from({ length: currentCharger.slotCount || 4 }).map((_, index) => {
                const slot = activeSlots.find(s => s.slotIndex === index);
                const slotColor = SLOT_COLORS[index % SLOT_COLORS.length];

                if (!slot) {
                  return (
                    <div key={`empty-slot-${index}`} className={`rounded-3xl bg-slate-900/40 backdrop-blur-2xl border-2 border-dashed ${slotColor.border} shadow-2xl p-6 flex flex-col items-center justify-between min-h-[380px] transform hover:scale-[1.01] transition-all duration-300`}>
                      <div className="flex items-center justify-between w-full">
                        <span className={`text-[10px] font-black uppercase px-3 py-1 rounded-full ${slotColor.badge}`}>
                          Slot {index + 1} (Empty)
                        </span>
                        <span className="text-[10px] font-semibold text-cyan-400/80 bg-cyan-950/40 px-2 py-0.5 rounded-md border border-cyan-500/20">
                          {(currentCharger.supported_slot_types || ['AA/AAA Combined']).join(', ')}
                        </span>
                      </div>

                      <div className={`relative flex flex-col items-center justify-center rounded-3xl border-2 border-dashed ${slotColor.border} ${slotColor.bg} w-24 h-40 shadow-inner my-auto p-4 text-center`}>
                        <div className={`absolute -top-3 left-1/2 -translate-x-1/2 w-8 h-3 rounded-t-md ${slotColor.border.replace('border-', 'bg-').split('/')[0]}`} />
                        <Battery className={`w-8 h-8 ${slotColor.text} mb-2 opacity-60`} />
                        <span className={`text-[11px] font-bold ${slotColor.text}`}>Ready</span>
                      </div>

                      <button 
                        onClick={() => handleOpenAddSlotModal(index)}
                        className={`w-full py-3 px-4 rounded-2xl font-bold text-xs bg-gradient-to-r ${slotColor.bar} text-slate-950 shadow-lg shadow-cyan-500/20 hover:opacity-90 transition flex items-center justify-center space-x-2 rtl:space-x-reverse cursor-pointer`}
                      >
                        <Plus className="w-4 h-4" />
                        <span>{t('addSlot')}</span>
                      </button>
                    </div>
                  );
                }

                const isAA = slot.size === 'AA';
                const pct = Math.min(100, Math.floor((slot.elapsedSec / slot.totalSec) * 100));
                const isOvercharging = slot.elapsedSec > slot.totalSec;
                const isCompleted = slot.status === 'completed' || pct >= 100;
                const isRunning = slot.status === 'charging';

                return (
                  <div key={slot.id} className={`rounded-3xl bg-slate-900/70 backdrop-blur-2xl border-2 ${slotColor.border} ${isRunning ? 'timer-active-glow' : slotColor.ring} shadow-2xl p-6 flex flex-col justify-between transform hover:-translate-y-1 transition-all duration-300 relative overflow-hidden`}>
                    
                    {isCompleted && (
                      <div className="absolute inset-0 z-20 bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-fade-in space-y-3">
                        <div className="w-14 h-24 bg-red-600/90 border-4 border-red-400 rounded-2xl flex flex-col items-center justify-center shadow-2xl animate-pulse ring-8 ring-red-500/40">
                          <div className="w-3 h-2 bg-red-400 rounded-t-sm -mt-2 mb-1" />
                          <Zap className="w-6 h-6 text-white animate-bounce" />
                        </div>
                        
                        <div>
                          <h4 className="font-extrabold text-white text-sm tracking-tight">{slot.label}</h4>
                          <p className="text-[11px] text-red-300 font-medium mt-0.5">
                            Slot {index + 1}: {slot.size} • {slot.type} • {slot.capacity}mAh • {slot.voltage}V ({slot.targetMode === 'half' ? '50% Target' : '100% Target'})
                          </p>
                        </div>

                        <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                          <span className="text-[10px] font-black uppercase bg-red-500/20 text-red-400 px-3 py-1 rounded-full border border-red-500/40 animate-pulse">
                            {copy.completed}
                          </span>
                          <button 
                            onClick={() => handleRemoveSlot(slot.id, true)} 
                            className="bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-lg transition transform hover:scale-105 active:scale-95 cursor-pointer border border-red-400/50"
                          >
                            {copy.dismiss}
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="flex justify-between items-start mb-5">
                        <div className="flex items-center space-x-3.5 rtl:space-x-reverse">
                          <div className={`relative flex items-center justify-center rounded-2xl overflow-hidden mt-1.5 shadow-xl ${isAA ? 'w-11 h-18 bg-blue-950/70 backdrop-blur-md border-2 border-blue-500/80 text-blue-200' : 'w-9 h-15 bg-amber-950/70 backdrop-blur-md border-2 border-amber-500/80 text-amber-200'}`}>
                            <div className={`absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-2 rounded-t-full ${isAA ? 'bg-blue-500' : 'bg-amber-500'}`} />
                            
                            <div 
                              className={`absolute bottom-0 left-0 right-0 overflow-hidden transition-all duration-700 ease-linear ${isOvercharging ? 'bg-red-500 animate-pulse' : slotColor.bar.includes('blue') ? 'bg-blue-500/90' : slotColor.bar.includes('emerald') ? 'bg-emerald-500/90' : slotColor.bar.includes('purple') ? 'bg-purple-500/90' : slotColor.bar.includes('amber') ? 'bg-amber-500/90' : 'bg-cyan-500/90'}`}
                              style={{ height: `${pct}%` }}
                            >
                              <div className="absolute w-[200%] h-3 -top-1.5 left-0 bg-white/40 rounded-full animate-wave" />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
                            </div>

                            <span className="relative z-10 text-[10px] font-black drop-shadow-md text-white">{slot.size}</span>
                          </div>

                          <div>
                            <div className="flex items-center space-x-1.5 rtl:space-x-reverse">
                              <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${slotColor.badge}`}>Slot {index + 1}</span>
                              <h3 className="font-extrabold text-slate-100 text-sm tracking-tight">{slot.label}</h3>
                            </div>
                            <span className={`inline-block mt-1 text-[10px] font-bold px-3 py-0.5 rounded-full ${slotColor.badge}`}>
                              {slot.size} • {slot.type} • {slot.targetMode === 'half' ? '50% Mode' : '100% Mode'}
                            </span>
                          </div>
                        </div>

                        <span className={`text-[11px] font-extrabold px-3.5 py-1 rounded-full shadow-sm ${isOvercharging ? 'bg-red-950/90 text-red-400 border border-red-500/60 animate-bounce' : isCompleted ? 'bg-emerald-950/90 text-emerald-400 border border-emerald-500/60' : 'bg-blue-950/90 text-blue-400 border border-blue-500/60'}`}>
                          {isOvercharging ? t('overcharging') : isCompleted ? t('done') : `${pct}%`}
                        </span>
                      </div>

                      <div className="relative w-full bg-slate-950/90 backdrop-blur-2xl rounded-3xl p-6 border-2 border-slate-700/80 mb-5 overflow-hidden shadow-2xl flex flex-col items-center justify-center min-h-[140px]">
                        <div className={`absolute -top-3 left-1/2 -translate-x-1/2 w-12 h-3.5 rounded-t-lg ${isOvercharging ? 'bg-red-500' : slotColor.border.replace('border-', 'bg-').split('/')[0]}`} />
                        
                        <div 
                          className={`absolute bottom-0 left-0 right-0 transition-all duration-700 ease-linear opacity-25 ${isOvercharging ? 'bg-red-500 animate-pulse' : slotColor.bar.includes('blue') ? 'bg-blue-500' : slotColor.bar.includes('emerald') ? 'bg-emerald-500' : slotColor.bar.includes('purple') ? 'bg-purple-500' : slotColor.bar.includes('amber') ? 'bg-amber-500' : 'bg-cyan-500'}`}
                          style={{ height: `${pct}%` }}
                        >
                          <div className="absolute w-[200%] h-4 -top-2 left-0 bg-white/40 rounded-full animate-wave" />
                        </div>

                        <div className="relative z-10 text-center">
                          <div className="text-xs text-slate-300 font-extrabold mb-1.5 tracking-wider uppercase drop-shadow">
                            {isOvercharging ? t('timeExceeded') : t('timeRemaining')}
                          </div>
                          <div className={`text-2xl sm:text-3xl font-black font-mono tracking-tight drop-shadow-md ${isOvercharging ? 'text-red-300 animate-pulse' : 'text-white'}`}>
                            {isOvercharging ? `+${formatTime(slot.overchargeSec)}` : formatTime(slot.remainingSec)}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 mb-6">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-slate-400">{t('progress')}</span>
                          <span className={slotColor.text + ' font-bold font-mono'}>{pct}%</span>
                        </div>
                        <div className="w-full bg-slate-950/80 rounded-full h-3 overflow-hidden border border-slate-800/80 p-0.5 shadow-inner backdrop-blur-md">
                          <div className={`h-full rounded-full transition-all duration-500 bg-gradient-to-r ${slotColor.bar} shadow-lg`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2.5 rtl:space-x-reverse pt-3 border-t border-slate-800/80">
                      <button onClick={() => handleTogglePause(slot.id)} className="flex-1 bg-slate-800/80 hover:bg-slate-700/90 backdrop-blur-xl text-slate-200 font-semibold text-xs py-2.5 rounded-2xl transition-all hover:scale-[1.02] active:scale-98 cursor-pointer shadow border border-slate-700/50">
                        {slot.status === 'charging' ? t('pause') : t('resume')}
                      </button>
                      <button onClick={() => handleResetSlot(slot.id)} title="Reset Timer" className="p-2.5 bg-slate-800/80 hover:bg-slate-700/90 backdrop-blur-xl text-slate-300 rounded-2xl transition-all hover:rotate-45 cursor-pointer shadow border border-slate-700/50">
                        <RefreshCw className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleRemoveSlot(slot.id, true)} className="flex-1 bg-slate-800/80 hover:bg-red-950/90 backdrop-blur-xl text-emerald-400 hover:text-red-300 font-semibold text-xs py-2.5 rounded-2xl transition-all hover:scale-[1.02] active:scale-98 cursor-pointer shadow border border-slate-700/50">
                        {copy.stopTimer}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB: STATISTICS */}
        {activeTab === 'statistics' && (
          <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-100 flex items-center space-x-2.5 rtl:space-x-reverse">
                  <TrendingUp className="text-cyan-400 w-6 h-6 animate-pulse" />
                  <span>Battery Profile Estimates & Statistics</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">{copy.modeledHealthDescription} {copy.runtimeEstimateDescription}</p>
              </div>
              <div className="px-5 py-3 rounded-2xl bg-slate-950/90 border border-slate-700/80 shadow-inner flex items-center space-x-3 rtl:space-x-reverse">
                <span className="text-xs text-slate-400 font-semibold">{copy.modeledHealth}:</span>
                <span className={`text-lg font-black font-mono ${statisticsAnalytics.avgSoH >= 80 ? 'text-emerald-400' : statisticsAnalytics.avgSoH >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                  {statisticsAnalytics.avgSoH}%
                </span>
              </div>
            </div>

            {statisticsAnalytics.profileStats.some(p => p.soh <= 50) && (
              <div className={`p-5 rounded-3xl border shadow-2xl flex items-start space-x-4 rtl:space-x-reverse ${statisticsAnalytics.profileStats.some(p => p.soh <= 30) ? 'bg-red-950/90 border-red-500/80 text-red-200 animate-pulse' : 'bg-amber-950/90 border-amber-500/80 text-amber-200'}`}>
                {statisticsAnalytics.profileStats.some(p => p.soh <= 30) ? (
                  <ShieldAlert className="w-7 h-7 text-red-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-7 h-7 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <h4 className="font-extrabold text-sm sm:text-base">
                    {statisticsAnalytics.profileStats.some(p => p.soh <= 30) ? t('alert30Title') : t('alert50Title')}
                  </h4>
                  <p className="text-xs mt-1 leading-relaxed opacity-90">
                    {statisticsAnalytics.profileStats.some(p => p.soh <= 30) ? t('alert30Desc') : t('alert50Desc')}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 shadow-2xl space-y-2">
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{copy.completedTimerEstimates}</span>
                <div className="text-3xl font-black text-cyan-400 font-mono">{statisticsAnalytics.totalCycles}</div>
                <p className="text-[11px] text-slate-500">{copy.modeledHealthDescription}</p>
              </div>

              <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 shadow-2xl space-y-2">
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{copy.stoppedTimerEstimates}</span>
                <div className="text-3xl font-black text-slate-300 font-mono">{statisticsAnalytics.stoppedTimerCount}</div>
                <p className="text-[11px] text-slate-500">Stopped or cancelled before the estimated target; not counted as completed.</p>
              </div>

              <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 shadow-2xl space-y-2">
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{copy.modeledHealth}</span>
                <div className="text-3xl font-black text-emerald-400 font-mono">{statisticsAnalytics.avgSoH}%</div>
                <p className="text-[11px] text-slate-500">{copy.modeledHealthDescription}</p>
              </div>

              <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 shadow-2xl space-y-2">
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{t('batteryProfiles')}</span>
                <div className="text-3xl font-black text-amber-400 font-mono">{statisticsAnalytics.profileStats.length}</div>
                <p className="text-[11px] text-slate-500">{copy.profilesStoredDescription}</p>
              </div>
            </div>

            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
              <h3 className="font-bold text-slate-100 text-base flex items-center space-x-2 rtl:space-x-reverse">
                <BatteryFull className="w-5 h-5 text-blue-400" />
                <span>Profile-Specific Health & Estimated Runtime Projections</span>
              </h3>
              <p className="text-[11px] leading-relaxed text-amber-100">{copy.modeledHealthDescription} {copy.runtimeEstimateDescription}</p>

              <div className="overflow-x-auto">
                <table className="w-full text-left rtl:text-right text-xs">
                  <thead className="bg-slate-950/90 text-slate-400 uppercase font-bold border-b border-slate-800">
                    <tr>
                      <th className="p-4">Profile Name / Size</th>
                      <th className="p-4">Condition</th>
                      <th className="p-4">{t('sohTitle')}</th>
                      <th className="p-4">Current Capacity</th>
                      <th className="p-4">Full Charge Runtime (100%)</th>
                      <th className="p-4">Half Charge Runtime (50%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {statisticsAnalytics.profileStats.map(p => (
                      <tr key={p.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="p-4 font-bold text-slate-200">
                          {p.name} <span className="text-[10px] text-cyan-400 font-normal">({p.size})</span>
                        </td>
                        <td className="p-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${p.condition === 'Used' ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'}`}>
                            {p.condition} ({p.priorMonths}m)
                          </span>
                        </td>
                        <td className="p-4">
                          <span className={`font-black font-mono ${p.soh >= 80 ? 'text-emerald-400' : p.soh >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                            {p.soh}%
                          </span>
                        </td>
                        <td className="p-4 font-mono text-cyan-300 font-bold">{p.currentCapacity} mAh</td>
                        <td className="p-4 font-mono text-slate-300">{p.fullRuntimeHours} hrs</td>
                        <td className="p-4 font-mono text-slate-300">{p.halfRuntimeHours} hrs</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
              <h3 className="font-bold text-slate-100 text-base flex items-center space-x-2 rtl:space-x-reverse">
                <TrendingUp className="w-5 h-5 text-cyan-400" />
                <span>{t('healthTrend')}</span>
              </h3>
              <p className="text-xs text-slate-400">Comparing expected theoretical capacity retention curve vs. actual battery fleet utilization wear.</p>

              <div className="bg-slate-950/90 rounded-3xl p-6 border border-slate-800/90 space-y-4 shadow-inner">
                {statisticsAnalytics.profileStats.map(p => (
                  <div key={p.id} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-300">{p.name}</span>
                      <span className={`font-mono font-bold ${p.soh >= 80 ? 'text-emerald-400' : p.soh >= 50 ? 'text-amber-400' : 'text-red-400'}`}>{p.soh}% Capacity Retention</span>
                    </div>
                    <div className="w-full bg-slate-900 rounded-full h-3 overflow-hidden border border-slate-800 p-0.5 shadow-inner">
                      <div 
                        className={`h-full rounded-full transition-all duration-700 ${p.soh >= 80 ? 'bg-gradient-to-r from-emerald-600 to-teal-400' : p.soh >= 50 ? 'bg-gradient-to-r from-amber-600 to-yellow-400' : 'bg-gradient-to-r from-red-600 to-rose-400'}`}
                        style={{ width: `${p.soh}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* TAB 2: BATTERY PROFILES */}
        {activeTab === 'battery-profiles' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 p-6 rounded-3xl shadow-2xl gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-100">{t('batteryProfiles')}</h2>
                <p className="text-xs text-slate-400 mt-0.5">Save, manage, and customize battery chemistry profiles, age condition, and thermal limits.</p>
              </div>
              <button 
                onClick={() => { 
                  setEditingBatteryProfile({ 
                    name: '', 
                    size: '', 
                    type: '', 
                    capacity: '', 
                    voltage: '', 
                    maxCurrentMa: '', 
                    thermalLimitC: '',
                    condition: 'New',
                    priorUsageValue: 0,
                    priorUsageUnit: 'Months'
                  }); 
                  setBatteryProfileErrors({}); 
                  setIsBatteryProfileModalOpen(true); 
                }} 
                className="bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-xs px-6 py-3 rounded-2xl font-bold shadow-lg shadow-blue-500/30 flex items-center space-x-2 rtl:space-x-reverse transform hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-xl border border-cyan-400/30"
              >
                <Plus className="w-4 h-4" />
                <span>New Battery Profile</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {batteryProfiles.map(p => (
                <div key={p.id} className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 flex flex-col justify-between shadow-2xl hover:border-blue-500/50 transition-all duration-300">
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <h3 className="font-extrabold text-slate-100 text-sm tracking-tight">{p.name}</h3>
                      <span className="text-[10px] font-extrabold px-3 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30">{p.size}</span>
                    </div>
                    <div className="text-xs text-slate-400 space-y-2 mt-4 bg-slate-950/60 backdrop-blur-xl p-4 rounded-2xl border border-slate-800/80">
                      <div className="flex justify-between"><span>Chemistry:</span> <strong className="text-slate-200">{p.type}</strong></div>
                      <div className="flex justify-between"><span>Capacity:</span> <strong className="text-cyan-300 font-mono">{p.capacity} mAh</strong></div>
                      <div className="flex justify-between"><span>Nominal Voltage:</span> <strong className="text-slate-200 font-mono">{p.voltage}V</strong></div>
                      <div className="flex justify-between"><span>Condition:</span> <strong className={p.condition === 'Used' ? 'text-amber-400' : 'text-emerald-400'}>{p.condition} {p.condition === 'Used' ? `(${p.priorUsageValue || 0} ${p.priorUsageUnit || 'Months'})` : ''}</strong></div>
                      <div className="flex justify-between"><span>Thermal Limit:</span> <strong className="text-red-400 font-mono">{p.thermalLimitC}°C</strong></div>
                    </div>
                  </div>
                  
                  <div className="flex space-x-2.5 rtl:space-x-reverse mt-5 pt-4 border-t border-slate-800/80">
                    <button 
                      onClick={() => handleAttemptEditProfile(p)} 
                      className="flex-1 bg-slate-800/80 hover:bg-slate-700/90 backdrop-blur-xl font-semibold text-xs py-2.5 rounded-2xl text-slate-200 transition-all hover:scale-[1.02] cursor-pointer shadow border border-slate-700/50"
                    >
                      Edit
                    </button>
                    {batteryProfiles.length > 1 && (
                      <button 
                        onClick={() => handleAttemptDeleteProfile(p.id)} 
                        className="p-2.5 bg-slate-800/80 hover:bg-red-950/90 backdrop-blur-xl text-red-400 rounded-2xl transition-all hover:scale-105 cursor-pointer shadow border border-slate-700/50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: CHARGERS */}
        {activeTab === 'chargers' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 p-6 rounded-3xl shadow-2xl gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-100">{t('chargers')}</h2>
                <p className="text-xs text-slate-400 mt-0.5">Configure charger channel output currents, slot count capacity, dynamic slot types, and circuit pairing.</p>
              </div>
              <button 
                onClick={handleOpenNewCharger} 
                className="bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-xs px-6 py-3 rounded-2xl font-bold shadow-lg shadow-blue-500/30 transform hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-xl border border-cyan-400/30"
              >
                <Plus className="w-4 h-4 inline mr-1" /> Add Charger
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {chargers.map(c => {
                const isActive = c.id === activeChargerId;
                const slotTypes = c.supported_slot_types || ['AA/AAA Combined'];
                return (
                  <div key={c.id} className={`bg-slate-900/70 backdrop-blur-2xl border ${isActive ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-slate-800/80'} rounded-3xl p-6 flex flex-col justify-between shadow-2xl`}>
                    <div>
                      <div className="flex justify-between items-start mb-3">
                        <h3 className="font-extrabold text-slate-100 text-sm tracking-tight">{c.name}</h3>
                        {isActive && <span className="bg-blue-500 text-slate-950 font-black text-[10px] px-3 py-0.5 rounded-full shadow backdrop-blur-md">Active</span>}
                      </div>
                      <p className="text-xs text-slate-400 mb-4">{c.notes}</p>
                      
                      <div className="bg-slate-950/80 backdrop-blur-xl p-4 rounded-2xl border border-slate-800/80 text-xs text-slate-300 space-y-2.5 shadow-inner">
                        <div className="flex justify-between"><span>Slot Capacity:</span> <strong className="text-cyan-400 font-mono">{c.slotCount || 4} Slots</strong></div>
                        <div className="flex justify-between"><span>AA Current:</span> <strong className="text-blue-400 font-mono">{c.aaCurrentMa}mA</strong></div>
                        <div className="flex justify-between"><span>AAA Current:</span> <strong className="text-amber-400 font-mono">{c.aaaCurrentMa}mA</strong></div>
                        
                        <div className="pt-2 border-t border-slate-800/80">
                          <span className="text-[11px] font-semibold text-slate-400 block mb-1.5">Supported Slot Compatibility:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {slotTypes.map((type, idx) => (
                              <span key={idx} className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-500/15 text-cyan-300 border border-cyan-500/30">
                                {type}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div>
                          <span className="text-[11px] font-semibold text-slate-400 block mb-1.5">Supported rechargeable chemistries:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {getSupportedBatteryChemistries(c).map(chemistry => (
                              <span key={chemistry} className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                {chemistry}
                              </span>
                            ))}
                          </div>
                        </div>

                      </div>
                    </div>
                    <div className="flex space-x-2.5 rtl:space-x-reverse mt-5 pt-4 border-t border-slate-800/80">
                      {!isActive && <button onClick={() => handleAttemptChangeCharger(c.id)} className="flex-1 bg-slate-800/80 hover:bg-slate-700/90 backdrop-blur-xl text-xs py-2.5 rounded-2xl text-blue-400 font-semibold transition hover:scale-[1.02] cursor-pointer shadow border border-slate-700/50">Set Active</button>}
                      <button onClick={() => handleAttemptEditCharger(c)} className="p-2.5 bg-slate-800/80 hover:bg-slate-700/90 backdrop-blur-xl text-slate-200 rounded-2xl transition hover:scale-105 cursor-pointer shadow border border-slate-700/50"><Edit3 className="w-4 h-4" /></button>
                      {chargers.length > 1 && <button onClick={() => handleAttemptDeleteCharger(c.id)} className="p-2.5 bg-slate-800/80 hover:bg-red-950/90 backdrop-blur-xl text-red-400 rounded-2xl transition hover:scale-105 cursor-pointer shadow border border-slate-700/50"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: SAFETY */}
        {activeTab === 'safety' && (
          <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 sm:p-8 space-y-6 max-w-4xl mx-auto shadow-2xl animate-fade-in">
            <h2 className="text-lg font-bold text-slate-100 flex items-center space-x-3 rtl:space-x-reverse">
              <ShieldCheck className="text-emerald-400 w-6 h-6 animate-pulse" />
              <span>{t('safety')} & Chemical Degradation Guide</span>
            </h2>
            <p role="note" className="text-xs sm:text-sm text-amber-100 leading-relaxed bg-amber-950/50 p-5 rounded-2xl border border-amber-500/40 shadow-inner">{copy.safetyNotice}</p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed bg-slate-950/60 backdrop-blur-xl p-5 rounded-2xl border border-slate-800/80 shadow-inner">
              Standard plug-in chargers often lack individual dynamic peak detection (-ΔV). Unplugging NiMH and Li-ion rechargeable batteries promptly upon reaching 100% prevents internal electrolyte venting, high thermal pressure, and permanent capacity degradation.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-300">
              <div className="p-6 bg-slate-950/80 backdrop-blur-xl rounded-3xl border border-slate-800/80 space-y-3 shadow-xl">
                <strong className="text-blue-400 text-sm block">NiMH Thermal Pressure Venting</strong>
                <p className="leading-relaxed text-slate-400">Overcharging converts excess electrical energy directly into heat. Efficiency compensation (1.2x - 1.4x) accounts for internal electrical resistance and ambient dissipation.</p>
              </div>
              <div className="p-6 bg-slate-950/80 backdrop-blur-xl rounded-3xl border border-slate-800/80 space-y-3 shadow-xl">
                <strong className="text-amber-400 text-sm block">Li-ion Voltage Cutoff</strong>
                <p className="leading-relaxed text-slate-400">14500 and 10440 Li-ion cells must never exceed 4.20V nominal cutoff voltage to avoid severe thermal runaway and metallic lithium plating risks.</p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: HISTORY */}
        {activeTab === 'history' && (
          <div className="space-y-4 max-w-4xl mx-auto animate-fade-in">
            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 p-5 rounded-3xl flex justify-between items-center shadow-2xl">
              <h2 className="font-bold text-slate-100 text-sm">{t('history')}</h2>
              {history.length > 0 && <button onClick={() => setHistory([])} className="text-xs font-semibold text-red-400 bg-red-950/80 hover:bg-red-900/90 backdrop-blur-xl px-4 py-2 rounded-2xl transition cursor-pointer shadow border border-red-500/40">Clear History</button>}
            </div>
            {history.length === 0 ? (
              <div className="text-center py-16 text-xs text-slate-500 bg-slate-900/30 backdrop-blur-xl border-2 border-dashed border-slate-800/80 rounded-3xl">No history logged yet.</div>
            ) : (
              history.map((h, i) => (
                <div key={i} className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-2xl p-5 flex justify-between text-xs items-center shadow-xl hover:border-slate-700 transition">
                  <div>
                    <div className="font-extrabold text-slate-200 text-sm">{h.label} ({h.size})</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{h.capacity}mAh • Mode: {h.targetMode === 'half' ? '50%' : '100%'} • {new Date(h.finishedAt).toLocaleString()}</div>
                  </div>
                  <span className={`font-extrabold px-3.5 py-1 rounded-full border shadow ${h.status === 'stopped' ? 'text-slate-300 bg-slate-800/80 border-slate-600/50' : 'text-emerald-400 bg-emerald-950/80 border-emerald-500/40'}`}>
                    {h.status === 'completed' ? copy.completed : copy.stopped}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 6: CONTACT US */}
        {activeTab === 'contact' && (
          <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-4 sm:p-8 space-y-6 shadow-2xl">
              <div className="flex items-center space-x-3.5 rtl:space-x-reverse">
                <div className="p-3.5 bg-blue-600/20 text-blue-400 rounded-2xl border border-blue-500/30 backdrop-blur-xl shadow-inner">
                  <MessageSquare className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-100">{t('contactUs')}</h2>
                  <p className="text-xs text-slate-400">Reach out to our developer team or support channels anytime.</p>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                
                <a
                  href={getContactUrl('telegram')}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => triggerJiggle('telegram')}
                  className="contact-row p-4 bg-slate-950/80 backdrop-blur-xl rounded-2xl border border-slate-800/90 shadow-lg hover:border-blue-500/50 transition cursor-pointer group"
                >
                  <div className={`w-12 h-12 shrink-0 rounded-2xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 transition-transform ${selectedJiggleLogo === 'telegram' ? 'animate-jiggle' : 'group-hover:scale-110'}`}>
                      <Send className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="font-bold text-slate-200 text-sm block">Telegram ID</span>
                    <span className="contact-value text-slate-400 font-mono">@{APP_LINKS.contact.telegramHandle}</span>
                  </div>
                  <span className="contact-action text-xs bg-sky-500/20 text-sky-300 px-3 py-1.5 rounded-full border border-sky-500/30 font-semibold">Connect</span>
                </a>

                <a
                  href={getContactUrl('whatsapp')}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => triggerJiggle('whatsapp')}
                  className="contact-row p-4 bg-slate-950/80 backdrop-blur-xl rounded-2xl border border-slate-800/90 shadow-lg hover:border-emerald-500/50 transition cursor-pointer group"
                >
                  <div className={`w-12 h-12 shrink-0 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 transition-transform ${selectedJiggleLogo === 'whatsapp' ? 'animate-jiggle' : 'group-hover:scale-110'}`}>
                      <MessageSquare className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="font-bold text-slate-200 text-sm block">WhatsApp ID</span>
                    <span className="contact-value text-slate-400 font-mono">@{APP_LINKS.contact.whatsappUsername}</span>
                  </div>
                  <span className="contact-action text-xs bg-emerald-500/20 text-emerald-300 px-3 py-1.5 rounded-full border border-emerald-500/30 font-semibold">Chat Now</span>
                </a>

                <a
                  href={getContactUrl('email')}
                  onClick={() => triggerJiggle('email')}
                  className="contact-row p-4 bg-slate-950/80 backdrop-blur-xl rounded-2xl border border-slate-800/90 shadow-lg hover:border-purple-500/50 transition cursor-pointer group"
                >
                  <div className={`w-12 h-12 shrink-0 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400 transition-transform ${selectedJiggleLogo === 'email' ? 'animate-jiggle' : 'group-hover:scale-110'}`}>
                      <Mail className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="font-bold text-slate-200 text-sm block">Email Address</span>
                    <span className="contact-value text-slate-400 font-mono">{APP_LINKS.contact.email}</span>
                  </div>
                  <span className="contact-action text-xs bg-purple-500/20 text-purple-300 px-3 py-1.5 rounded-full border border-purple-500/30 font-semibold">Send Mail</span>
                </a>

              </div>
            </div>
          </div>
        )}

        {/* TAB 7: SETTINGS (INCLUDING BACKUP & RESTORE SECTION) */}
        {activeTab === 'settings' && (
          <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
            
            {/* DONATION SECTION */}
            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
              <h2 className="text-base font-bold text-slate-100 flex items-center space-x-3 rtl:space-x-reverse">
                <Heart className="w-5 h-5 text-rose-500 animate-pulse" />
                <span>{t('donateTitle')}</span>
              </h2>

              <div className="bg-slate-950/80 backdrop-blur-xl p-5 sm:p-6 rounded-3xl border border-slate-800/80 space-y-4 shadow-inner">
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{t('donateDesc')}</p>
                
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleDonationRedirect('shareTheMeal')}
                    className="w-full min-h-12 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-extrabold text-xs sm:text-sm px-4 py-3 rounded-2xl shadow-xl shadow-emerald-500/20 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer border border-emerald-400/30"
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span>{t('shareTheMeal')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPaymentModalOpen(true)}
                    className="w-full min-h-12 bg-gradient-to-r from-rose-600 via-pink-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 text-white font-extrabold text-xs sm:text-sm px-4 py-3 rounded-2xl shadow-xl shadow-rose-500/30 transform hover:scale-[1.02] active:scale-98 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer backdrop-blur-xl border border-rose-400/30"
                  >
                    <Heart className="w-4 h-4 fill-current" />
                    <span>{t('donateOptionsButton')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* NOTIFICATIONS & ALARM SECTION */}
            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
              <h2 className="text-base font-bold text-slate-100 flex items-center space-x-3 rtl:space-x-reverse">
                <Bell className="w-5 h-5 text-blue-400" />
                <span>{copy.notificationHeading}</span>
              </h2>

              <div className="space-y-5 text-xs">
                
                <div className="flex items-center justify-between p-4 sm:p-5 bg-slate-950/80 backdrop-blur-xl rounded-2xl border border-slate-800/80 shadow-inner">
                  <div>
                    <span className="font-semibold text-slate-200 text-sm block">Web Audio Completion Chime</span>
                    <span className="text-[11px] text-slate-400">Play a synthetic tone when the timer estimate reaches its target.</span>
                  </div>
                  <input 
                    type="checkbox" 
                    checked={settings.audioAlerts} 
                    onChange={(e) => { 
                      const val = e.target.checked;
                      setSettings({ ...settings, audioAlerts: val }); 
                      if (!val) stopContinuousAlarmSound();
                    }} 
                    className="w-5 h-5 accent-blue-600 rounded cursor-pointer" 
                  />
                </div>

                <div className="p-4 sm:p-5 bg-slate-950/80 backdrop-blur-xl rounded-2xl border border-slate-800/80 space-y-3 shadow-inner">
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-semibold text-slate-200 text-sm block">{t('alarmSoundLabel')}</span>
                      <span className="text-[11px] text-slate-400">Choose which alarm sound plays when the timer hits target.</span>
                    </div>
                    <button 
                      disabled={!settings.audioAlerts}
                      onClick={() => playSingleAlarmBurst(settings.selectedAlarmId)}
                      className="bg-blue-600/90 hover:bg-blue-500 backdrop-blur-xl text-white font-semibold text-[11px] px-4 py-2 rounded-xl shadow transition flex items-center space-x-1 rtl:space-x-reverse cursor-pointer border border-blue-400/30 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Test Sound</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    {ALARM_SOUND_OPTIONS.map(alarm => {
                      const isSelected = settings.selectedAlarmId === alarm.id;
                      return (
                        <button
                          key={alarm.id}
                          onClick={() => {
                            setSettings({ ...settings, selectedAlarmId: alarm.id });
                            playSingleAlarmBurst(alarm.id);
                          }}
                          className={`p-4 rounded-2xl border text-left rtl:text-right font-medium transition-all duration-200 flex items-center justify-between cursor-pointer backdrop-blur-xl ${
                            isSelected 
                              ? 'bg-blue-600/30 border-blue-500 text-blue-200 shadow-lg shadow-blue-500/20' 
                              : 'bg-slate-900/80 border-slate-800/80 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span>{alarm.name}</span>
                          {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-400" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 sm:p-5 bg-slate-950/80 backdrop-blur-xl rounded-2xl border border-slate-800/80 space-y-3 shadow-inner">
                  <div>
                    <span className="font-semibold text-slate-200 text-sm block">{t('notificationsLabel')}</span>
                    <span className="text-[11px] text-slate-400">
                      {isNativeApp ? t('nativeNotificationsDescription') : copy.notificationDescription}
                    </span>
                  </div>

                  {!notificationsAvailable && (
                    <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-[11px] text-amber-100">{copy.notificationUnavailable}</p>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      disabled={!notificationsAvailable}
                      onClick={() => requestNotificationPermission(true)}
                      className={`py-3 px-4 rounded-2xl font-bold text-xs transition-all duration-200 flex items-center justify-center space-x-2 rtl:space-x-reverse cursor-pointer shadow-lg backdrop-blur-xl ${
                        settings.pushNotifications && notificationsGranted
                          ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white ring-2 ring-cyan-400/50 shadow-blue-500/30 scale-[1.02] border border-cyan-300/40' 
                          : 'bg-slate-900/90 text-slate-400 border border-slate-800/90 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-50'
                      }`}
                    >
                      <Bell className="w-4 h-4" />
                      <span>{t('enable')}</span>
                      {settings.pushNotifications && notificationsGranted && <CheckCircle2 className="w-3.5 h-3.5 ml-1 text-white" />}
                    </button>

                    <button
                      onClick={() => requestNotificationPermission(false)}
                      className={`py-3 px-4 rounded-2xl font-bold text-xs transition-all duration-200 flex items-center justify-center space-x-2 rtl:space-x-reverse cursor-pointer shadow-lg backdrop-blur-xl ${
                        !(settings.pushNotifications && notificationsGranted)
                          ? 'bg-gradient-to-r from-slate-700 to-slate-800 text-white ring-2 ring-slate-500/50 shadow-slate-900/50 scale-[1.02] border border-slate-500/40' 
                          : 'bg-slate-900/90 text-slate-400 border border-slate-800/90 hover:text-slate-200'
                      }`}
                    >
                      <X className="w-4 h-4" />
                      <span>{t('disable')}</span>
                      {!(settings.pushNotifications && notificationsGranted) && <CheckCircle2 className="w-3.5 h-3.5 ml-1 text-white" />}
                    </button>
                  </div>
                </div>

              </div>
            </div>

            {/* APP VERSION AND RELEASE NOTES */}
            <section className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-5 sm:p-6 shadow-2xl" aria-labelledby="settings-app-updates-title">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 id="settings-app-updates-title" className="flex items-center gap-3 text-base font-bold text-slate-100">
                    <Info className="h-5 w-5 shrink-0 text-cyan-400" />
                    <span>{t('appUpdateTitle')}</span>
                  </h2>
                  <p className="mt-2 text-xs text-slate-400 leading-relaxed">{t('appUpdateDescription')}</p>
                  <p className="mt-3 text-sm font-bold text-slate-100">
                    {t('appUpdateCurrentVersion')}: <span className="text-cyan-300">{APP_VERSION}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAppUpdate}
                  disabled={appUpdateChecking}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-3 text-xs font-bold text-white hover:bg-cyan-500 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  <RefreshCw className={`h-4 w-4 ${appUpdateChecking ? 'animate-spin' : ''}`} />
                  <span>{appUpdateChecking ? t('appUpdateChecking') : t('appUpdateNow')}</span>
                </button>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                {isNativeApp ? t('appUpdateNativeHint') : t('appUpdatePwaHint')}
              </p>
              {appUpdateFeedback && (
                <p role="alert" className="mt-3 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
                  {appUpdateFeedback}
                </p>
              )}
              <div ref={updateHistoryRef} className="mt-5 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  aria-expanded={updateHistoryExpanded}
                  aria-controls="app-update-history-content"
                  onClick={() => setUpdateHistoryExpanded(expanded => !expanded)}
                  className="flex w-full items-center justify-between gap-4 rounded-xl text-left rtl:text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-300">{t('appUpdateHistory')}</span>
                  <ChevronRight className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${updateHistoryExpanded ? 'rotate-90' : 'rtl:rotate-180'}`} />
                </button>
                <div id="app-update-history-content" hidden={!updateHistoryExpanded}>
                  <ol className="mt-3 space-y-3">
                    {APP_RELEASE_HISTORY.map(release => (
                      <li key={release.version} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-xs font-bold text-cyan-300">{release.version}</p>
                        {release.changes ? (
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-400">
                            {release.changes.map(change => <li key={change}>{change}</li>)}
                          </ul>
                        ) : (
                          <p className="mt-1 text-xs leading-relaxed text-slate-400">{release.summary}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </section>

            {/* TERMS AND CONDITIONS */}
            <section ref={termsSectionRef} className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-5 sm:p-6 shadow-2xl" aria-labelledby="settings-terms-title">
              <button
                type="button"
                id="settings-terms-title"
                aria-expanded={termsExpanded}
                aria-controls="settings-terms-content"
                onClick={() => setTermsExpanded(expanded => !expanded)}
                className="flex w-full items-center justify-between gap-4 rounded-xl text-left rtl:text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                <span className="flex items-center gap-3 text-base font-bold text-slate-100">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-cyan-400" />
                  <span>{t('termsTitle')}</span>
                </span>
                <ChevronRight className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${termsExpanded ? 'rotate-90' : 'rtl:rotate-180'}`} />
              </button>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">{t('termsSettingsDescription')}</p>
              <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-xs text-slate-300">
                <span className="font-bold text-slate-100">{t('termsVersion')} {TERMS_VERSION}</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>{t('termsEffective')} {TERMS_EFFECTIVE_DATE}</span>
                {termsAcceptance?.acceptedAt && (
                  <p className="mt-2 text-slate-400">
                    Accepted on this device: {new Date(termsAcceptance.acceptedAt).toLocaleString(settings.language)}
                  </p>
                )}
              </div>
              <div id="settings-terms-content" hidden={!termsExpanded} className="mt-6 border-t border-slate-800 pt-6">
                {renderTermsDocument()}
              </div>
            </section>

            {/* TUTORIAL REPLAY */}
            <section className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-5 sm:p-6 shadow-2xl" aria-labelledby="settings-tutorial-title">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 id="settings-tutorial-title" className="flex items-center gap-3 text-base font-bold text-slate-100">
                    <Sparkles className="h-5 w-5 shrink-0 text-cyan-400" />
                    <span>{getTutorialCopy(settings.language).title}</span>
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('voltguard:replay-tutorial', { detail: { locale: settings.language } }))}
                  className="flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-cyan-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{getTutorialCopy(settings.language).open}</span>
                </button>
              </div>
            </section>

            {/* BACKUP & RESTORE SECTION */}
            <div className="bg-slate-900/70 backdrop-blur-2xl border border-slate-800/80 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
              <h2 className="text-base font-bold text-slate-100 flex items-center space-x-3 rtl:space-x-reverse">
                <Cloud className="w-5 h-5 text-cyan-400 animate-pulse" />
                <span>{t('backupRestoreTitle')}</span>
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">{t('backupRestoreDesc')}</p>

              {backupFeedbackMsg.text && (
                <div className={`p-4 rounded-2xl text-xs font-bold border flex items-center space-x-2 ${backupFeedbackMsg.type === 'error' ? 'bg-red-950/90 border-red-500 text-red-200' : 'bg-emerald-950/90 border-emerald-500 text-emerald-200'}`}>
                  {backupFeedbackMsg.type === 'error' ? <ShieldAlert className="w-4 h-4 shrink-0 text-red-400" /> : <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />}
                  <span>{backupFeedbackMsg.text}</span>
                </div>
              )}

              <div className="bg-slate-950/80 backdrop-blur-xl p-5 sm:p-6 rounded-3xl border border-slate-800/80 space-y-4 shadow-inner">
                
                <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
                  <span className="text-xs font-semibold text-slate-300">{t('includeStats')}</span>
                  <input 
                    type="checkbox" 
                    checked={includeStatsInBackup} 
                    onChange={(e) => setIncludeStatsInBackup(e.target.checked)} 
                    className="w-4 h-4 accent-blue-600 rounded cursor-pointer" 
                  />
                </div>

                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileImportUpload} 
                  accept=".json" 
                  className="hidden" 
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button 
                    onClick={handleExportLocalBackup}
                    className="bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-xs py-3 px-4 rounded-2xl shadow-lg shadow-blue-500/30 flex items-center justify-center space-x-2 rtl:space-x-reverse cursor-pointer transition transform hover:scale-[1.02]"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t('exportLocal')}</span>
                  </button>

                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs py-3 px-4 rounded-2xl shadow-lg border border-slate-700 flex items-center justify-center space-x-2 rtl:space-x-reverse cursor-pointer transition transform hover:scale-[1.02]"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{t('importLocal')}</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                  <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider block">Cloud Sync (Google Drive & iCloud)</span>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button 
                      onClick={() => handleCloudExportSync('Google Drive')}
                      className="bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-cyan-300 font-semibold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center space-x-2 transition cursor-pointer shadow"
                    >
                      <CloudUpload className="w-3.5 h-3.5 text-blue-400" />
                      <span>{t('exportGDrive')}</span>
                    </button>

                    <button 
                      onClick={() => handleCloudImportRestore('Google Drive')}
                      className="bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-cyan-300 font-semibold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center space-x-2 transition cursor-pointer shadow"
                    >
                      <CloudDownload className="w-3.5 h-3.5 text-blue-400" />
                      <span>{t('importGDrive')}</span>
                    </button>

                    <button 
                      onClick={() => handleCloudExportSync('Apple iCloud')}
                      className="bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-cyan-300 font-semibold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center space-x-2 transition cursor-pointer shadow"
                    >
                      <CloudUpload className="w-3.5 h-3.5 text-indigo-400" />
                      <span>{t('exportICloud')}</span>
                    </button>

                    <button 
                      onClick={() => handleCloudImportRestore('Apple iCloud')}
                      className="bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-cyan-300 font-semibold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center space-x-2 transition cursor-pointer shadow"
                    >
                      <CloudDownload className="w-3.5 h-3.5 text-indigo-400" />
                      <span>{t('importICloud')}</span>
                    </button>
                  </div>
                </div>

              </div>
            </div>


          </div>
        )}

      </main>

      {notificationOnboardingVisible && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xl">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="notification-onboarding-title"
            aria-describedby="notification-onboarding-description"
            className="w-full max-w-lg space-y-5 rounded-3xl border border-blue-500/30 bg-slate-900 p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start gap-3">
              <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-3 text-blue-300">
                <Bell className="h-6 w-6" />
              </div>
              <div>
                <h2 id="notification-onboarding-title" className="text-lg font-extrabold text-slate-100">
                  {t('notificationOnboardingTitle')}
                </h2>
                <p id="notification-onboarding-description" className="mt-1 text-sm leading-relaxed text-slate-300">
                  {t('notificationOnboardingDescription')}
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                autoFocus
                disabled={notificationOnboardingBusy || !notificationsAvailable}
                onClick={handleNotificationOnboardingEnable}
                className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-500 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
              >
                {t('notificationOnboardingEnable')}
              </button>
              <button
                type="button"
                disabled={notificationOnboardingBusy}
                onClick={finishNotificationOnboarding}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
              >
                {t('notificationOnboardingLater')}
              </button>
            </div>
          </section>
        </div>
      )}

      {appUpdateNotice && !notificationOnboardingVisible && (
        <aside
          role="status"
          aria-live="polite"
          aria-labelledby="app-update-banner-title"
          className="fixed inset-x-0 top-3 z-[70] mx-auto w-[calc(100%-1.5rem)] max-w-3xl rounded-2xl border border-cyan-500/30 bg-slate-900/95 p-4 shadow-2xl backdrop-blur-xl sm:p-5"
        >
          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-2 text-cyan-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 id="app-update-banner-title" className="text-sm font-extrabold text-slate-100">{t('appUpdateTitle')}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {t('appUpdateAvailable')} {t('appUpdateCurrentVersion')}: {APP_VERSION}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t('appUpdateLater')}
                  onClick={() => setAppUpdateNotice(null)}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                <span className="font-bold text-cyan-300">{appUpdateNotice.version}</span>
                {' — '}
                {appUpdateNotice.summary}
              </p>
              {appUpdateFeedback && <p role="alert" className="mt-2 text-xs text-red-300">{appUpdateFeedback}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleAppUpdate}
                  disabled={appUpdateChecking}
                  className="min-h-12 rounded-xl bg-cyan-600 px-4 py-3 text-sm font-bold text-white hover:bg-cyan-500 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  {appUpdateChecking ? t('appUpdateChecking') : t('appUpdateNow')}
                </button>
                <button
                  type="button"
                  onClick={() => setAppUpdateNotice(null)}
                  className="min-h-12 rounded-xl px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  {t('appUpdateLater')}
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* --- MODAL: ADD BATTERY SLOT --- */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-2xl flex items-center justify-center p-4 animate-fade-in">
          <div
            ref={addSlotModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-battery-dialog-title"
            aria-describedby="battery-safety-notice"
            className="bg-slate-900/90 backdrop-blur-3xl border border-slate-800/90 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="add-battery-dialog-title" className="text-base font-bold text-slate-100 mb-1">{t('addSlot')}</h2>
              <button type="button" onClick={handleCloseAddSlotModal} aria-label={copy.cancel} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-cyan-400 font-medium mb-5">
              {copy.chargerCompatible}: {(currentCharger.supported_slot_types || ['AA/AAA Combined']).join(', ')} · {getSupportedBatteryChemistries(currentCharger).join(', ')}
            </p>
            <p id="battery-safety-notice" role="note" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 text-[11px] leading-relaxed text-amber-100">{copy.safetyNotice}</p>
            {!getChargerCurrentMa(currentCharger, newSlotForm) && (
              <p role="status" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 text-[11px] leading-relaxed text-amber-100">
                {t('errorChargerCurrentMissing')}
              </p>
            )}
            
            {addSlotError && (
              <div role="alert" className="mb-4 p-3 bg-red-950/90 border border-red-500 text-red-300 text-xs rounded-2xl flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{addSlotError}</span>
              </div>
            )}

            <form onSubmit={handleAddSlotSubmit} className="space-y-4">
              <div>
                <label htmlFor="saved-battery-profile" className="block text-xs font-semibold text-slate-300 mb-1.5">{copy.selectProfile}</label>
                <select id="saved-battery-profile" value={selectedBatteryProfileId} onChange={handleBatteryProfileSelect} className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-3 text-xs text-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none">
                  <option value="">{copy.chooseProfile}</option>
                  {compatibleBatteryProfiles.map(p => <option key={p.id} value={p.id}>{p.name} ({p.size}, {p.capacity}mAh)</option>)}
                </select>
              </div>

              <div>
                <label htmlFor="battery-slot-label" className="block text-xs font-semibold text-slate-300 mb-1.5">{copy.slotLabel} *</label>
                <input 
                  id="battery-slot-label"
                  type="text" 
                  value={newSlotForm.slotLabel} 
                  onChange={(e) => handleSlotFormChange('slotLabel', e.target.value)} 
                  className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-3 text-xs text-slate-200 focus:border-blue-500 outline-none" 
                  placeholder="e.g. Living Room Remote Battery"
                  readOnly={Boolean(selectedBatteryProfileId)}
                  required 
                />
              </div>

              <div className="p-4 bg-slate-950/80 border border-slate-800/90 rounded-2xl space-y-2">
                <label className="block text-xs font-bold text-cyan-400">{t('targetChargeMode')}</label>
                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={newSlotForm.targetMode === 'full'}
                    onClick={() => handleSlotFormChange('targetMode', 'full')}
                    className={`flex min-h-12 items-center justify-center space-x-2 rounded-xl border p-3 text-xs font-bold transition ${newSlotForm.targetMode === 'full' ? 'bg-blue-600/35 border-blue-500 text-blue-200 shadow-lg' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'}`}
                  >
                    <span>{t('fullCharge100')}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={newSlotForm.targetMode === 'half'}
                    onClick={() => handleSlotFormChange('targetMode', 'half')}
                    className={`flex min-h-12 items-center justify-center space-x-2 rounded-xl border p-3 text-xs font-bold transition ${newSlotForm.targetMode === 'half' ? 'bg-amber-600/35 border-amber-500 text-amber-200 shadow-lg' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'}`}
                  >
                    <span>{t('halfCharge50')}</span>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="battery-chemistry" className="block text-xs font-semibold text-slate-300 mb-1.5">{copy.chemistry} *</label>
                <select
                  id="battery-chemistry"
                  value={newSlotForm.type}
                  onChange={(e) => handleSlotFormChange('type', e.target.value)}
                  disabled={Boolean(selectedBatteryProfileId)}
                  className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-3 text-xs text-slate-200 outline-none disabled:opacity-60"
                >
                  {getSupportedBatteryChemistries(currentCharger).map(chemistry => <option key={chemistry} value={chemistry}>{chemistry}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                <div>
                  <label htmlFor="battery-capacity" className="block text-xs font-semibold text-slate-300 mb-1.5">{copy.capacity} *</label>
                  <input 
                    id="battery-capacity"
                    type="number" 
                    min="100" 
                    max="50000" 
                    value={newSlotForm.capacity} 
                    onChange={(e) => handleSlotFormChange('capacity', e.target.value)} 
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-3 text-xs text-slate-200 focus:border-blue-500 outline-none" 
                    readOnly={Boolean(selectedBatteryProfileId)}
                    required 
                  />
                </div>
                <div>
                  <label htmlFor="battery-initial-charge" className="block text-xs font-semibold text-slate-300 mb-1.5">{copy.initialCharge}</label>
                  <input 
                    id="battery-initial-charge"
                    type="number" 
                    min="0" 
                    max="95" 
                    value={newSlotForm.initialCharge} 
                    onChange={(e) => handleSlotFormChange('initialCharge', Number(e.target.value))} 
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-3 text-xs text-slate-200 focus:border-blue-500 outline-none" 
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="battery-voltage" className="block text-xs font-semibold text-slate-300 mb-1.5">{copy.voltage} *</label>
                  <input 
                    id="battery-voltage"
                    type="number" 
                    step="0.1" 
                    min={getNominalVoltageRange(newSlotForm.type).min}
                    max={getNominalVoltageRange(newSlotForm.type).max}
                    value={newSlotForm.voltage} 
                    onChange={(e) => handleSlotFormChange('voltage', e.target.value)} 
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-3 text-xs text-slate-200 focus:border-blue-500 outline-none" 
                    readOnly={Boolean(selectedBatteryProfileId)}
                    required 
                  />
                </div>
                <div>
                  <label htmlFor="battery-size" className="block text-xs font-semibold text-slate-300 mb-1.5">{copy.batterySize} *</label>
                  <select 
                    id="battery-size"
                    value={newSlotForm.size} 
                    onChange={(e) => handleSlotFormChange('size', e.target.value)}
                    disabled={Boolean(selectedBatteryProfileId)}
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-3 text-xs text-slate-200 outline-none"
                  >
                    {AVAILABLE_SLOT_TYPES
                      .filter(size => size !== 'AA/AAA Combined' && isBatteryCompatibleWithCharger({ size, type: newSlotForm.type, voltage: newSlotForm.voltage }, currentCharger))
                      .map(size => <option key={size} value={size}>{size}</option>)}
                  </select>
                </div>
              </div>

              <div className="flex justify-end space-x-3 rtl:space-x-reverse pt-4 border-t border-slate-800/90">
                <button type="button" onClick={handleCloseAddSlotModal} className="min-h-12 px-5 py-2.5 bg-slate-800/80 backdrop-blur-xl text-xs text-slate-300 font-semibold rounded-2xl hover:bg-slate-700 transition cursor-pointer border border-slate-700/50">{copy.cancel}</button>
                <button type="submit" className="min-h-12 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-cyan-500 text-xs text-white font-bold rounded-2xl shadow-lg shadow-blue-500/30 hover:from-blue-500 hover:to-cyan-400 transition cursor-pointer backdrop-blur-xl">{copy.startTimer}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: BATTERY PROFILE EDITOR --- */}
      {isBatteryProfileModalOpen && editingBatteryProfile && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-2xl flex items-start sm:items-center justify-center overflow-y-auto p-3 sm:p-4 animate-fade-in">
          <div className="bg-slate-900/90 backdrop-blur-3xl border border-slate-800/90 rounded-3xl max-w-lg w-full p-4 sm:p-8 shadow-2xl relative max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain">
            <h2 className="text-base font-bold text-slate-100 mb-5">
              {editingBatteryProfile.id ? 'Edit Battery Profile' : 'New Battery Profile'}
            </h2>
            
            <form onSubmit={handleSaveBatteryProfile} className="space-y-4">
              <input ref={batteryScanInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { handleProfilePhotoSelected(e.target.files?.[0], 'battery'); e.target.value = ''; }} />
              <button type="button" onClick={() => { setProfileScanStatus({ type: '', message: '' }); openProfileScanPicker(batteryScanInputRef); }} className="w-full flex items-center justify-center gap-2 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 transition">
                <ImageIcon className="w-4 h-4" /> Scan Battery Label with Camera
              </button>
              {profileScanStatus.message && <p role="status" className={`text-[11px] rounded-xl p-3 ${profileScanStatus.type === 'error' ? 'bg-red-950/50 text-red-300' : profileScanStatus.type === 'success' ? 'bg-emerald-950/50 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}>{profileScanStatus.message}</p>}
              <div>
                <label className="block text-xs font-semibold text-cyan-400 mb-1.5">Global Battery Preset Database (Searchable)</label>
                <select 
                  onChange={(e) => {
                    const preset = GLOBAL_BATTERY_PRESETS.find(p => p.name === e.target.value);
                    if (preset) {
                      setEditingBatteryProfile({
                        ...editingBatteryProfile,
                        name: preset.name,
                        size: preset.size,
                        type: preset.type,
                        capacity: preset.capacity,
                        voltage: preset.voltage,
                        thermalLimitC: preset.thermalLimitC,
                        condition: preset.condition || 'New',
                        priorUsageValue: preset.priorUsageValue || 0,
                        priorUsageUnit: preset.priorUsageUnit || 'Months'
                      });
                    }
                  }}
                  className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-cyan-300 focus:border-blue-500 outline-none"
                >
                  <option value="">-- Select from Global Standard Battery Database --</option>
                  {GLOBAL_BATTERY_PRESETS.map((p, idx) => (
                    <option key={idx} value={p.name}>{p.name} ({p.size}, {p.capacity}mAh)</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Battery Name / Brand *</label>
                <input 
                  type="text" 
                  value={editingBatteryProfile.name} 
                  onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, name: e.target.value })} 
                  className={`w-full bg-slate-950/90 backdrop-blur-xl border ${batteryProfileErrors.name ? 'border-red-500' : 'border-slate-800'} rounded-2xl p-3 text-xs text-slate-200 focus:border-blue-500 outline-none`} 
                  placeholder="e.g. Panasonic Eneloop"
                />
                {batteryProfileErrors.name && <span className="text-[10px] text-red-400 mt-1 block">{batteryProfileErrors.name}</span>}
              </div>

              <div className="grid grid-cols-1 min-[520px]:grid-cols-2 gap-3">
                <div className={editingBatteryProfile.condition === 'Used' ? '' : 'min-[520px]:col-span-2'}>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">{t('condition')} *</label>
                  <select 
                    value={editingBatteryProfile.condition || 'New'} 
                    onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, condition: e.target.value })}
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 outline-none"
                  >
                    <option value="New">{t('newBattery')}</option>
                    <option value="Used">{t('usedBattery')}</option>
                  </select>
                </div>

                {editingBatteryProfile.condition === 'Used' && (
                  <div className="grid grid-cols-1 min-[520px]:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-amber-400 mb-1.5">Prior Duration *</label>
                      <input 
                        type="number" 
                        min="1" 
                        max="120"
                        value={editingBatteryProfile.priorUsageValue || ''} 
                        onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, priorUsageValue: Number(e.target.value) })} 
                        className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 outline-none" 
                        placeholder="e.g. 12"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-amber-400 mb-1.5">Unit</label>
                      <select 
                        value={editingBatteryProfile.priorUsageUnit || 'Months'} 
                        onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, priorUsageUnit: e.target.value })}
                        className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 outline-none"
                      >
                        <option value="Months">{t('months')}</option>
                        <option value="Years">{t('years')}</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Size *</label>
                  <select 
                    value={editingBatteryProfile.size} 
                    onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, size: e.target.value })}
                    className={`w-full bg-slate-950/90 backdrop-blur-xl border ${batteryProfileErrors.size ? 'border-red-500' : 'border-slate-800'} rounded-2xl p-3 text-xs text-slate-200 outline-none`}
                  >
                    <option value="">-- Select Size --</option>
                    <option value="AA">AA</option>
                    <option value="AAA">AAA</option>
                    <option value="18650">18650</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                  </select>
                  {batteryProfileErrors.size && <span className="text-[10px] text-red-400 mt-1 block">{batteryProfileErrors.size}</span>}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Chemistry Type *</label>
                  <select 
                    value={editingBatteryProfile.type} 
                    onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, type: e.target.value })}
                    className={`w-full bg-slate-950/90 backdrop-blur-xl border ${batteryProfileErrors.type ? 'border-red-500' : 'border-slate-800'} rounded-2xl p-3 text-xs text-slate-200 outline-none`}
                  >
                    <option value="">-- Select Chemistry --</option>
                    <option value="NiMH">NiMH</option>
                    <option value="Li-ion">Li-ion</option>
                    <option value="Alkaline">Alkaline</option>
                  </select>
                  {batteryProfileErrors.type && <span className="text-[10px] text-red-400 mt-1 block">{batteryProfileErrors.type}</span>}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 min-[600px]:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Capacity (mAh) *</label>
                  <input 
                    type="number" 
                    min="100" 
                    max="50000"
                    value={editingBatteryProfile.capacity} 
                    onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, capacity: Number(e.target.value) })} 
                    className={`w-full bg-slate-950/90 backdrop-blur-xl border ${batteryProfileErrors.capacity ? 'border-red-500' : 'border-slate-800'} rounded-2xl p-3 text-xs text-slate-200 outline-none`} 
                    placeholder="e.g. 2000"
                  />
                  {batteryProfileErrors.capacity && <span className="text-[10px] text-red-400 mt-1 block">{batteryProfileErrors.capacity}</span>}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Voltage (V) *</label>
                  <input 
                    type="number" 
                    step="0.1"
                    min="0.5"
                    max="5.0"
                    value={editingBatteryProfile.voltage} 
                    onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, voltage: Number(e.target.value) })} 
                    className={`w-full bg-slate-950/90 backdrop-blur-xl border ${batteryProfileErrors.voltage ? 'border-red-500' : 'border-slate-800'} rounded-2xl p-3 text-xs text-slate-200 outline-none`} 
                    placeholder="e.g. 1.2"
                  />
                  {batteryProfileErrors.voltage && <span className="text-[10px] text-red-400 mt-1 block">{batteryProfileErrors.voltage}</span>}
                </div>
                <div className="min-[360px]:col-span-2 min-[600px]:col-span-1">
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Thermal Limit (°C)</label>
                  <input 
                    type="number" 
                    min="30"
                    max="80"
                    value={editingBatteryProfile.thermalLimitC} 
                    onChange={(e) => setEditingBatteryProfile({ ...editingBatteryProfile, thermalLimitC: Number(e.target.value) })} 
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 outline-none" 
                    placeholder="e.g. 50"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 rtl:space-x-reverse pt-4 border-t border-slate-800/90">
                <button type="button" onClick={() => setIsBatteryProfileModalOpen(false)} className="min-h-12 px-5 py-2.5 bg-slate-800/80 backdrop-blur-xl text-xs text-slate-300 font-semibold rounded-2xl hover:bg-slate-700 transition cursor-pointer border border-slate-700/50">Cancel</button>
                <button type="submit" className="min-h-12 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-cyan-500 text-xs text-white font-bold rounded-2xl shadow-lg shadow-blue-500/30 hover:from-blue-500 hover:to-cyan-400 transition cursor-pointer backdrop-blur-xl">Save Profile</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: CHARGER EDITOR --- */}
      {isChargerModalOpen && editingCharger && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-2xl flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-slate-900/90 backdrop-blur-3xl border border-slate-800/90 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h2 className="text-base font-bold text-slate-100 mb-5">
              {editingCharger.id ? 'Edit Charger Profile' : 'New Charger Profile'}
            </h2>
            
            <form onSubmit={handleSaveCharger} className="space-y-4">
              <input ref={chargerScanInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { handleProfilePhotoSelected(e.target.files?.[0], 'charger'); e.target.value = ''; }} />
              <button type="button" onClick={() => { setProfileScanStatus({ type: '', message: '' }); openProfileScanPicker(chargerScanInputRef); }} className="w-full flex items-center justify-center gap-2 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 transition">
                <ImageIcon className="w-4 h-4" /> Scan Charger Label / Bay Layout with Camera
              </button>
              {profileScanStatus.message && <p role="status" className={`text-[11px] rounded-xl p-3 ${profileScanStatus.type === 'error' ? 'bg-red-950/50 text-red-300' : profileScanStatus.type === 'success' ? 'bg-emerald-950/50 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}>{profileScanStatus.message}</p>}
              <div>
                <label className="block text-xs font-semibold text-cyan-400 mb-1.5">Global Charger Preset Database (Searchable)</label>
                <select 
                  onChange={(e) => {
                    const preset = GLOBAL_CHARGER_PRESETS.find(c => c.name === e.target.value);
                    if (preset) {
                      setEditingCharger({
                        ...editingCharger,
                        name: preset.name,
                        aaCurrentMa: preset.aaCurrentMa,
                        aaaCurrentMa: preset.aaaCurrentMa,
                        slotCurrentsMa: preset.slotCurrentsMa || {},
                        slotCount: preset.slotCount,
                        isPaired: preset.isPaired,
                        supported_slot_types: preset.supported_slot_types || ['AA/AAA Combined'],
                        supported_battery_types: preset.supported_battery_types || ['NiMH'],
                        notes: preset.notes
                      });
                    }
                  }}
                  className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-cyan-300 focus:border-blue-500 outline-none"
                >
                  <option value="">-- Select from Global Standard Charger Database --</option>
                  {GLOBAL_CHARGER_PRESETS.map((c, idx) => (
                    <option key={idx} value={c.name}>{c.name} ({c.slotCount} Slots, AA: {c.aaCurrentMa}mA)</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Charger Name / Model *</label>
                <input 
                  type="text" 
                  value={editingCharger.name} 
                  onChange={(e) => setEditingCharger({ ...editingCharger, name: e.target.value })} 
                  className={`w-full bg-slate-950/90 backdrop-blur-xl border ${chargerErrors.name ? 'border-red-500' : 'border-slate-800'} rounded-2xl p-3 text-xs text-slate-200 outline-none`} 
                  placeholder="e.g. Universal Smart Charger"
                  required 
                />
                {chargerErrors.name && <span className="text-[10px] text-red-400 mt-1 block">{chargerErrors.name}</span>}
              </div>

              <div className="p-4 bg-slate-950/80 border border-slate-800/90 rounded-2xl space-y-2.5">
                <label className="block text-xs font-bold text-cyan-400">Supported Slot Compatibility Types *</label>
                <p className="text-[11px] text-slate-400">Select supported battery form factors (dedicated sizes or hybrid AA/AAA combined).</p>
                
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  {AVAILABLE_SLOT_TYPES.map((slotType) => {
                    const isSelected = (editingCharger.supported_slot_types || []).includes(slotType);
                    return (
                      <button
                        type="button"
                        key={slotType}
                        onClick={() => handleToggleChargerSlotType(slotType)}
                        className={`flex min-h-11 items-center justify-between rounded-xl border p-2.5 text-xs font-bold transition cursor-pointer ${
                          isSelected 
                            ? 'bg-blue-600/35 border-blue-500 text-cyan-200 shadow-md' 
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="truncate">{slotType}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                </div>
                {chargerErrors.supported_slot_types && <span className="text-[10px] text-red-400 mt-1 block">{chargerErrors.supported_slot_types}</span>}
              </div>

              <div className="p-4 bg-slate-950/80 border border-slate-800/90 rounded-2xl space-y-2.5">
                <label className="block text-xs font-bold text-cyan-400">Supported rechargeable chemistries *</label>
                <p className="text-[11px] text-slate-400">Select only chemistries explicitly supported by the charger manufacturer. Primary/alkaline cells are never offered for charging.</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  {AVAILABLE_BATTERY_CHEMISTRIES.map(chemistry => {
                    const isSelected = (editingCharger.supported_battery_types || []).includes(chemistry);
                    return (
                      <button
                        type="button"
                        key={chemistry}
                        onClick={() => handleToggleChargerChemistry(chemistry)}
                        aria-pressed={isSelected}
                        className={`flex min-h-11 items-center justify-between rounded-xl border p-2.5 text-xs font-bold transition cursor-pointer ${
                          isSelected
                            ? 'bg-blue-600/35 border-blue-500 text-cyan-200 shadow-md'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                        }`}
                      >
                        <span>{chemistry}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {chargerErrors.supported_battery_types && <span className="text-[10px] text-red-400 mt-1 block">{chargerErrors.supported_battery_types}</span>}
              </div>

              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-cyan-400 mb-1.5">Slot Number / Capacity *</label>
                  <input 
                    type="number" 
                    min="1"
                    max="16"
                    value={editingCharger.slotCount ?? ''}
                    onChange={(e) => setEditingCharger({ ...editingCharger, slotCount: e.target.value === '' ? '' : Number(e.target.value) })}
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 outline-none" 
                    required 
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-blue-400 mb-1.5">AA Output (mA) *</label>
                  <input 
                    type="number" 
                    min="50"
                    max="3000"
                    value={editingCharger.aaCurrentMa} 
                    onChange={(e) => setEditingCharger({ ...editingCharger, aaCurrentMa: Number(e.target.value) })} 
                    className={`w-full bg-slate-950/90 backdrop-blur-xl border ${chargerErrors.aaCurrentMa ? 'border-red-500' : 'border-slate-800'} rounded-2xl p-3 text-xs text-slate-200 outline-none`} 
                    placeholder="e.g. 500"
                    required 
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-400 mb-1.5">AAA Output (mA) *</label>
                  <input 
                    type="number" 
                    min="50"
                    max="2000"
                    value={editingCharger.aaaCurrentMa} 
                    onChange={(e) => setEditingCharger({ ...editingCharger, aaaCurrentMa: Number(e.target.value) })} 
                    className={`w-full bg-slate-950/90 backdrop-blur-xl border ${chargerErrors.aaaCurrentMa ? 'border-red-500' : 'border-slate-800'} rounded-2xl p-3 text-xs text-slate-200 outline-none`} 
                    placeholder="e.g. 250"
                    required 
                  />
                </div>
              </div>

              {chargerCurrentConfigs.length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-bold text-cyan-300">Other per-slot charging currents</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      Enter only the per-slot output current specified by the charger manufacturer for each chemistry and size. Leave a field blank to disable time estimates for that combination.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {chargerCurrentConfigs.map(({ chemistry, size, key }) => (
                      <label key={key} className="block text-xs font-semibold text-slate-300">
                        {chemistry} {size} output (mA)
                        <input
                          type="number"
                          min="1"
                          max="5000"
                          step="1"
                          value={editingCharger.slotCurrentsMa?.[key] ?? ''}
                          onChange={event => setEditingCharger({
                            ...editingCharger,
                            slotCurrentsMa: {
                              ...editingCharger.slotCurrentsMa,
                              [key]: event.target.value === '' ? '' : Number(event.target.value)
                            }
                          })}
                          className="mt-1.5 w-full rounded-2xl border border-slate-800 bg-slate-950/90 p-3 text-xs text-slate-200 outline-none"
                          placeholder="From charger manual"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Channel Architecture</label>
                  <select 
                    value={editingCharger.isPaired ? 'paired' : 'independent'} 
                    onChange={(e) => setEditingCharger({ ...editingCharger, isPaired: e.target.value === 'paired' })}
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 outline-none"
                  >
                    <option value="independent">Independent Slots</option>
                    <option value="paired">Paired Channels (1&2, 3&4)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Notes / Description</label>
                  <input 
                    type="text" 
                    value={editingCharger.notes || ''} 
                    onChange={(e) => setEditingCharger({ ...editingCharger, notes: e.target.value })} 
                    className="w-full bg-slate-950/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 outline-none" 
                    placeholder="e.g. Smart peak detection"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 rtl:space-x-reverse pt-4 border-t border-slate-800/90">
                <button type="button" onClick={() => setIsChargerModalOpen(false)} className="min-h-12 px-5 py-2.5 bg-slate-800/80 backdrop-blur-xl text-xs text-slate-300 font-semibold rounded-2xl hover:bg-slate-700 transition cursor-pointer border border-slate-700/50">Cancel</button>
                <button type="submit" className="min-h-12 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-cyan-500 text-xs text-white font-bold rounded-2xl shadow-lg shadow-blue-500/30 hover:from-blue-500 hover:to-cyan-400 transition cursor-pointer backdrop-blur-xl">Save Charger</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingProfilePhoto && (
        <ProfilePhotoCropModal
          file={pendingProfilePhoto.file}
          profileType={pendingProfilePhoto.profileType}
          onCancel={handleProfilePhotoCropCancel}
          onScan={handleProfilePhotoCropScan}
        />
      )}

      {/* --- DONATION OPTIONS MODAL --- */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-2xl flex items-start sm:items-center justify-center overflow-y-auto p-3 sm:p-4 animate-fade-in">
          <div className="bg-slate-900/95 backdrop-blur-3xl border border-slate-800/90 rounded-3xl max-w-lg w-full p-4 sm:p-8 shadow-2xl relative space-y-5 max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain">
            <button 
              type="button"
              onClick={() => setIsPaymentModalOpen(false)}
              aria-label="Close donation options"
              className="absolute top-4 right-4 flex h-12 w-12 items-center justify-center rounded-full border border-slate-700/50 bg-slate-800/80 text-slate-400 backdrop-blur-xl transition hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center space-x-3.5 rtl:space-x-reverse">
              <div className="p-3 bg-rose-500/20 text-rose-400 rounded-2xl border border-rose-500/30 backdrop-blur-xl shadow-inner">
                <Heart className="w-6 h-6 fill-current animate-pulse" />
              </div>
              <div>
                <h2 className="pr-12 text-base font-bold text-slate-100">{t('donateTitle')}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{t('donationOptionsHelp')}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleDonationRedirect('shareTheMeal')}
                  className="w-full min-h-12 rounded-2xl border border-emerald-400/30 bg-gradient-to-r from-emerald-600 to-green-600 px-4 py-3 text-xs font-bold text-white shadow-lg shadow-emerald-500/20 transition hover:from-emerald-500 hover:to-green-500 flex items-center justify-center gap-2"
                >
                  <Globe className="w-4 h-4 shrink-0" />
                  <span>{t('shareTheMeal')}</span>
                </button>
                {APP_LINKS.payments.revolut && (
                  <button
                    type="button"
                    onClick={() => handleDonationRedirect('revolut')}
                    className="w-full min-h-12 rounded-2xl border border-cyan-400/30 bg-gradient-to-r from-cyan-600 to-teal-600 px-4 py-3 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 transition hover:from-cyan-500 hover:to-teal-500 flex items-center justify-center gap-2"
                  >
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span>{t('payWithRevolut')}</span>
                  </button>
                )}
              </div>

              <div className="space-y-3 border-t border-slate-800/90 pt-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('cryptoDonationLabel')}</h3>
                  
                  <div 
                    onClick={() => triggerJiggle('btc')}
                    className="p-3.5 bg-slate-950/90 backdrop-blur-xl rounded-2xl border border-slate-800 flex items-center justify-between text-xs shadow-inner"
                  >
                    <div className="flex items-center space-x-3 rtl:space-x-reverse overflow-hidden">
                      <div className={`w-8 h-8 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-black shrink-0 ${selectedJiggleLogo === 'btc' ? 'animate-jiggle' : ''}`}>
                        ₿
                      </div>
                      <div className="truncate">
                        <span className="font-bold text-slate-200 block text-[11px]">BTC (Bitcoin)</span>
                        <span className="text-[10px] text-slate-400 font-mono truncate">{APP_LINKS.wallets.bitcoin}</span>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleCopyCrypto(APP_LINKS.wallets.bitcoin, 'btc'); }}
                      aria-label="Copy Bitcoin wallet address"
                      className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-300 transition hover:bg-slate-700 cursor-pointer"
                    >
                      {copiedCrypto === 'btc' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div 
                    onClick={() => triggerJiggle('usdt')}
                    className="p-3.5 bg-slate-950/90 backdrop-blur-xl rounded-2xl border border-slate-800 flex items-center justify-between text-xs shadow-inner"
                  >
                    <div className="flex items-center space-x-3 rtl:space-x-reverse overflow-hidden">
                      <div className={`w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-black shrink-0 ${selectedJiggleLogo === 'usdt' ? 'animate-jiggle' : ''}`}>
                        ₮
                      </div>
                      <div className="truncate">
                        <span className="font-bold text-slate-200 block text-[11px]">USDT (TRC20)</span>
                        <span className="text-[10px] text-slate-400 font-mono truncate">{APP_LINKS.wallets.usdtTrc20}</span>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleCopyCrypto(APP_LINKS.wallets.usdtTrc20, 'usdt'); }}
                      aria-label="Copy USDT wallet address"
                      className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-300 transition hover:bg-slate-700 cursor-pointer"
                    >
                      {copiedCrypto === 'usdt' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}