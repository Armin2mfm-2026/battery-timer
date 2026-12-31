import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ShieldCheck, Zap } from 'lucide-react';
import App from './App.jsx';
import TutorialModal from './TutorialModal.jsx';

// —————— Onboarding state machine ——————
const OnboardingState = {
  LanguageSelect: 'LanguageSelect',
  TermsReview: 'TermsReview',
  TutorialWalkthrough: 'TutorialWalkthrough',
  Completed: 'Completed',
  Declined: 'Declined',
};

// —————— Current legal & tutorial document versions ——————
const TERMS_VERSION = '1.0.0';
const TERMS_EFFECTIVE_DATE = '2026-11-10';
const TUTORIAL_VERSION = '1.0.0';

// —————— Persistence keys ——————
const LOCALE_STORAGE_KEY = 'voltguard_locale_selected';
const TERMS_VERSION_STORAGE_KEY = 'voltguard_terms_accepted_version';
const TERMS_ACCEPTED_AT_STORAGE_KEY = 'voltguard_terms_accepted_at';
const TERMS_CONTENT_SHA256_STORAGE_KEY = 'voltguard_terms_content_sha256';
const ONBOARDING_COMPLETED_KEY = 'voltguard_onboarding_completed';
const TERMS_DECLINED_KEY = 'voltguard_terms_declined';
const TUTORIAL_COMPLETED_KEY = 'tutorial_completed';
const TUTORIAL_COMPLETED_VERSION_KEY = 'tutorial_completed_version';
const TUTORIAL_REPLAY_EVENT = 'voltguard:replay-tutorial';

// —————— Bridge to the existing in-app language setting ——————
// The existing App stores settings under "batt_settings" and mirrors them into
// the VoltGuardProDB IndexedDB snapshot. Onboarding writes the chosen locale into
// both stores only at selection/acceptance time, so the App opens in the selected
// language while later in-app language changes remain authoritative.
const APP_SETTINGS_STORAGE_KEY = 'batt_settings';
const APP_DB_NAME = 'VoltGuardProDB';
const APP_DB_VERSION = 1;
const APP_STORE_NAME = 'appState';
const DEFAULT_APP_SETTINGS = {
  audioAlerts: true,
  pushNotifications: false,
  selectedAlarmId: 'chime',
  defaultEfficiency: 1.3,
  language: 'en',
  autoArchiveFinished: false,
};

// —————— Supported languages (BCP 47 base tags) ——————
const LANGUAGE_DIR_MAP = {
  en: 'ltr',
  de: 'ltr',
  fr: 'ltr',
  es: 'ltr',
  it: 'ltr',
  pt: 'ltr',
  zh: 'ltr',
  ja: 'ltr',
  ar: 'rtl',
  fa: 'rtl',
};

const LOCALE_NAMES = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  pt: 'Português',
  zh: '中文 (Chinese)',
  ja: '日本語 (Japanese)',
  ar: 'العربية (Arabic)',
  fa: 'فارسی (Persian)',
};

const SUPPORTED_LOCALES = Object.keys(LANGUAGE_DIR_MAP);

// —————— Default (English) translations — always available synchronously ——————
const DEFAULT_TRANSLATIONS = {
  appName: 'VoltGuard Pro',
  selectLanguage: 'Select Language',
  detectedLanguages: 'Detected languages from your browser',
  suggested: 'Suggested',
  selected: 'Selected',
  chooseLanguage: 'Please choose your language to continue',
  changeLanguage: 'Change Language',
  termsAndConditions: 'Terms and Conditions',
  accept: 'I agree and continue',
  decline: 'Decline',
  declinedTitle: 'Terms not accepted',
  declinedMessage:
    'You cannot use the app without accepting the current Terms. Close this app or browser window, or review the Terms and choose again.',
  reviewTerms: 'Review Terms',
  andTryAgain: 'and try again',
  openSettings: 'Open Settings',
  storageError:
    'Your acceptance could not be saved. You can continue this session, but these Terms will be shown again next time. Enable browser storage to remember your acceptance.',
  firstLaunch: 'First Launch',
  termsVersion: 'Version',
  termsEffective: 'Effective',
  termsFirstUseNotice: 'Please review and accept these Terms and Conditions to use the app.',
  termsUpdateNotice:
    'Our Terms have been updated since the version previously accepted on this device. Review and accept the current version to continue.',
  termsAgreeCheckbox: 'I have read and agree to these Terms and Conditions.',
  termsAccept: 'Agree and continue',
  termsReview: 'Review Terms',
  termsLoading: 'Loading Terms…',
  termsLoadError:
    'The Terms document could not be loaded. Please check your connection and try again.',
  termsRetry: 'Retry',
  privacyNotice: 'No personal data is collected during language or Terms selection.',
  // Post-T&C tutorial walkthrough copy (English fallback; localized bundles override)
  tutorialTitle: 'Quick Tour',
  tutorialStepOf: 'Step {current} of {total}',
  tutorialSkip: 'Skip tutorial',
  tutorialBack: 'Back',
  tutorialNext: 'Next',
  tutorialEnterApp: 'Enter App',
  tutorialClose: 'Close',
  tutorialButton: 'Tutorial',
  tutorialOpenHelp: 'Open tutorial',
  tutorialStep1Title: 'Plan safer battery charging',
  tutorialStep1Body:
    'VoltGuard Pro turns your battery details, charger specs, and charging goal into time estimates, reminders, and a live countdown. It is a planning aid — it does not measure, control, or disconnect your charger.',
  tutorialStep2Title: 'From specs to live timer',
  tutorialPhase1Title: '1. Enter charger specs and battery details',
  tutorialPhase1Body:
    'Add your charger, its slots, the battery chemistry and capacity, and the charging current.',
  tutorialPhase2Title: '2. Seat the battery in the charger slot',
  tutorialPhase2Body:
    'Place the battery in the matching charger slot and confirm the charger settings on the device.',
  tutorialPhase3Title: '3. Start and monitor the live timer',
  tutorialPhase3Body:
    'Start the timer in the app, then follow the remaining time and alerts while charging.',
  tutorialTimerStart: 'Start demo timer',
  tutorialTimerPause: 'Pause',
  tutorialTimerReset: 'Reset',
  tutorialTimerHint: 'Demo only — your real timers stay in the dashboard.',
  tutorialPlay: 'Resume animation',
  tutorialPause: 'Pause animation',
  tutorialReducedMotionNote:
    'Reduced motion is on, so the sequence stays static. Use the phase buttons to review each step.',
};

const normalizeLocale = (value) => {
  if (typeof value !== 'string') return null;
  const base = value.trim().toLowerCase().split(/[-_]/)[0];
  return SUPPORTED_LOCALES.includes(base) ? base : null;
};

// —————— Safe localStorage access ——————
const getStored = (key) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const setStored = (key, value) => {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

const removeStored = (key) => {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
};

const syncAppLanguageToSnapshot = (normalizedLocale) =>
  new Promise((resolve) => {
    try {
      if (typeof window === 'undefined' || !window.indexedDB) {
        resolve(false);
        return;
      }
      const request = window.indexedDB.open(APP_DB_NAME, APP_DB_VERSION);
      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(APP_STORE_NAME)) {
            db.createObjectStore(APP_STORE_NAME, { keyPath: 'id' });
          }
        } catch {
          // ignore schema upgrade errors; localStorage handoff still applies
        }
      };
      request.onerror = () => resolve(false);
      request.onblocked = () => resolve(false);
      request.onsuccess = () => {
        const db = request.result;
        try {
          const tx = db.transaction(APP_STORE_NAME, 'readwrite');
          const store = tx.objectStore(APP_STORE_NAME);
          const getRequest = store.get('main');
          getRequest.onsuccess = () => {
            const record = getRequest.result;
            if (!record || typeof record !== 'object' || !record.data || typeof record.data !== 'object') {
              // No snapshot yet: App will create one from the synced localStorage settings.
              return;
            }
            const existingSettings =
              record.data.settings && typeof record.data.settings === 'object'
                ? record.data.settings
                : {};
            store.put({
              ...record,
              data: {
                ...record.data,
                settings: {
                  ...DEFAULT_APP_SETTINGS,
                  ...existingSettings,
                  language: normalizedLocale,
                },
              },
              updatedAt: record.updatedAt || new Date().toISOString(),
            });
          };
          tx.oncomplete = () => {
            try { db.close(); } catch { /* ignore */ }
            resolve(true);
          };
          tx.onerror = () => {
            try { db.close(); } catch { /* ignore */ }
            resolve(false);
          };
          tx.onabort = () => {
            try { db.close(); } catch { /* ignore */ }
            resolve(false);
          };
        } catch {
          try { db.close(); } catch { /* ignore */ }
          resolve(false);
        }
      };
    } catch {
      resolve(false);
    }
  });

const syncAppLanguage = async (selectedLocale) => {
  const normalized = normalizeLocale(selectedLocale);
  if (!normalized) return false;
  let localOk = false;
  try {
    let saved = {};
    const raw = window.localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed;
    }
    window.localStorage.setItem(
      APP_SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_APP_SETTINGS, ...saved, language: normalized })
    );
    localOk = true;
  } catch {
    localOk = false;
  }
  const snapshotOk = await syncAppLanguageToSnapshot(normalized);
  return localOk || snapshotOk;
};

// —————— Safe browser language detection (suggestion only) ——————
const detectBrowserLanguage = () => {
  try {
    if (typeof navigator === 'undefined') return 'en';
    const candidates = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ];
    for (const candidate of candidates) {
      const normalized = normalizeLocale(candidate);
      if (normalized) return normalized;
    }
    return 'en';
  } catch {
    return 'en';
  }
};

const getBrowserLanguages = () => {
  try {
    if (typeof navigator === 'undefined') return [];
    const list = Array.isArray(navigator.languages) ? navigator.languages : [navigator.language];
    return list.filter((l) => typeof l === 'string' && l.length > 0);
  } catch {
    return [];
  }
};

const assetUrl = (path) => {
  try {
    const base = import.meta.env.BASE_URL || '/';
    return `${base.replace(/\/?$/, '/')}${path.replace(/^\//, '')}`;
  } catch {
    return `/${path.replace(/^\//, '')}`;
  }
};

// —————— SHA-256 hex digest (browser-safe, Web Crypto with fallback) ——————
const sha256Hex = async (text) => {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall back to deterministic non-crypto hash below
  }
  // FNV-1a 32-bit (stable fallback when subtle crypto is unavailable)
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

// —————— Safe markdown rendering (no raw HTML injection) ——————
const renderInline = (text, keyPrefix) => {
  const nodes = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;
  let index = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-bold text-slate-100">
          {token.slice(2, -2)}
        </strong>
      );
    } else {
      nodes.push(
        <code key={key} className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-300">
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
    index += 1;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
};

const renderMarkdown = (markdown) => {
  if (!markdown) return null;
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let listItems = [];
  let key = 0;

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`list-${key++}`} className="list-disc pl-5 space-y-1">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item, `li-${key}-${i}`)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (line.trim() === '') {
      flushList();
      continue;
    }
    const listMatch = line.match(/^\s*[-*]\s+(.*)$/);
    if (listMatch) {
      listItems.push(listMatch[1]);
      continue;
    }
    flushList();
    if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={`h-${key++}`} className="text-base font-semibold text-slate-100 mt-4">
          {renderInline(line.slice(4), `h4-${key}`)}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={`h-${key++}`} className="text-lg font-semibold text-slate-100 mt-5">
          {renderInline(line.slice(3), `h3-${key}`)}
        </h3>
      );
    } else if (line.startsWith('# ')) {
      blocks.push(
        <h2 key={`h-${key++}`} className="text-xl font-bold text-slate-100 mb-2">
          {renderInline(line.slice(2), `h2-${key}`)}
        </h2>
      );
    } else {
      blocks.push(
        <p key={`p-${key++}`} className="leading-relaxed">
          {renderInline(line, `p-${key}`)}
        </p>
      );
    }
  }
  flushList();
  return blocks;
};

// —————— OnboardingGate component ——————
const OnboardingGate = () => {
  const [state, setState] = useState(() => {
    const completed = getStored(ONBOARDING_COMPLETED_KEY);
    const storedLocale = normalizeLocale(getStored(LOCALE_STORAGE_KEY));
    const acceptedVersion = getStored(TERMS_VERSION_STORAGE_KEY);
    const tutorialVersion = getStored(TUTORIAL_COMPLETED_VERSION_KEY);

    // Locale + current terms accepted: show tutorial if unset/outdated, else app
    if (storedLocale && acceptedVersion === TERMS_VERSION) {
      if (tutorialVersion === TUTORIAL_VERSION) return OnboardingState.Completed;
      return OnboardingState.TutorialWalkthrough;
    }
    // Locale chosen previously but terms are outdated or missing
    if (storedLocale) {
      return OnboardingState.TermsReview;
    }
    // Legacy flag without the required keys should not bypass the gate
    if (completed === 'true' && storedLocale && acceptedVersion === TERMS_VERSION) {
      return tutorialVersion === TUTORIAL_VERSION
        ? OnboardingState.Completed
        : OnboardingState.TutorialWalkthrough;
    }
    return OnboardingState.LanguageSelect;
  });

  const [locale, setLocale] = useState(() => {
    return normalizeLocale(getStored(LOCALE_STORAGE_KEY)) || detectBrowserLanguage();
  });

  const dir = LANGUAGE_DIR_MAP[locale] === 'rtl' ? 'rtl' : 'ltr';
  const isRTL = dir === 'rtl';

  const [localeMessages, setLocaleMessages] = useState({});
  const translations = useMemo(
    () => ({ ...DEFAULT_TRANSLATIONS, ...localeMessages }),
    [localeMessages]
  );
  // Never throws: always falls back to default English dictionary, then key name
  const t = (key) => translations[key] ?? DEFAULT_TRANSLATIONS[key] ?? key;

  const [termsAccepted, setTermsAccepted] = useState(
    () => getStored(TERMS_VERSION_STORAGE_KEY) === TERMS_VERSION
  );
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [termsStorageError, setTermsStorageError] = useState(false);
  const [termsContent, setTermsContent] = useState(null);
  const [termsLoadError, setTermsLoadError] = useState(false);
  const [termsReloadToken, setTermsReloadToken] = useState(0);
  const [priority, setPriority] = useState(() => {
    const acceptedVersion = getStored(TERMS_VERSION_STORAGE_KEY);
    return acceptedVersion && acceptedVersion !== TERMS_VERSION ? 'update' : 'firstUse';
  });

  const browserLanguages = useMemo(() => getBrowserLanguages(), []);
  const dialogRef = useRef(null);
  const [tutorialReplayOpen, setTutorialReplayOpen] = useState(false);

  // Update document language + direction during onboarding only.
  // Once Completed, the App owns document lang/dir from its own "batt_settings"
  // language (which the user can change at any time inside the App).
  useEffect(() => {
    if (state === OnboardingState.Completed) return;
    try {
      document.documentElement.lang = locale;
      document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
    } catch {
      // ignore non-browser environments
    }
  }, [locale, isRTL, state]);

  // Move focus into the active dialog when the step changes
  useEffect(() => {
    if (state === OnboardingState.Completed) return;
    try {
      dialogRef.current?.focus();
    } catch {
      // ignore
    }
  }, [state]);

  // Load locale bundle; on failure keep default English fallback
  useEffect(() => {
    let cancelled = false;
    setLocaleMessages({});
    fetch(assetUrl(`locales/${locale}/common.json`), { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data === 'object') {
          setLocaleMessages(data);
        }
      })
      .catch(() => {
        // Keep default translations
      });
    return () => {
      cancelled = true;
    };
  }, [locale]);

  // Load versioned T&C markdown for the selected locale (fallback to English)
  useEffect(() => {
    if (state !== OnboardingState.TermsReview) return undefined;
    let cancelled = false;
    setTermsLoadError(false);
    setTermsContent(null);

    const load = async () => {
      const tryUrls = [
        assetUrl(`legal/terms.${locale}.v${TERMS_VERSION}.md`),
        assetUrl(`legal/terms.en.v${TERMS_VERSION}.md`),
      ];
      for (const url of tryUrls) {
        try {
          const response = await fetch(url, { cache: 'no-store' });
          if (response.ok) {
            const text = await response.text();
            if (!cancelled) setTermsContent(text);
            return;
          }
        } catch {
          // try next URL
        }
      }
      if (!cancelled) setTermsLoadError(true);
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [state, locale, termsReloadToken]);

  const handleLanguageSelect = (selectedLocale) => {
    const normalized = normalizeLocale(selectedLocale);
    if (!normalized) return;
    setLocale(normalized);
    setTermsAgreed(false);
    setTermsStorageError(false);
    setTermsContent(null);
    setStored(LOCALE_STORAGE_KEY, normalized);
    // Apply the selected language to the in-app settings immediately; the user
    // can still change it inside the App later.
    syncAppLanguage(normalized);

    const previouslyAccepted = getStored(TERMS_VERSION_STORAGE_KEY);
    setPriority(
      previouslyAccepted && previouslyAccepted !== TERMS_VERSION ? 'update' : 'firstUse'
    );
    setState(OnboardingState.TermsReview);
  };

  const handleTermsAccept = async () => {
    if (!termsAgreed) return;

    const acceptedAt = new Date().toISOString();
    const contentSha256 = termsContent ? await sha256Hex(termsContent) : '';

    const okVersion = setStored(TERMS_VERSION_STORAGE_KEY, TERMS_VERSION);
    const okAt = setStored(TERMS_ACCEPTED_AT_STORAGE_KEY, acceptedAt);
    const okHash = setStored(TERMS_CONTENT_SHA256_STORAGE_KEY, contentSha256);
    const okLocale = setStored(LOCALE_STORAGE_KEY, locale);
    const okCompleted = setStored(ONBOARDING_COMPLETED_KEY, 'true');
    // Keep the existing in-app terms gate in sync (same version/timestamp)
    const okLegacy = setStored(
      'voltguard_terms_acceptance',
      JSON.stringify({ version: TERMS_VERSION, acceptedAt })
    );
    // Ensure the in-app language matches the language accepted in the T&C step.
    const okAppLocale = await syncAppLanguage(locale);
    removeStored(TERMS_DECLINED_KEY);

    setTermsAccepted(true);
    if (!(okVersion && okAt && okHash && okLocale && okCompleted && okLegacy && okAppLocale)) {
      // Storage unavailable: continue this session, gate will re-appear next load
      setTermsStorageError(true);
      console.warn('[OnboardingGate] Acceptance could not be fully persisted.');
    }
    const tutorialDone = getStored(TUTORIAL_COMPLETED_VERSION_KEY) === TUTORIAL_VERSION;
    setState(tutorialDone ? OnboardingState.Completed : OnboardingState.TutorialWalkthrough);
  };

  const handleTermsDecline = () => {
    setStored(TERMS_DECLINED_KEY, 'true');
    setState(OnboardingState.Declined);
  };

  const handleReOpenOnboarding = () => {
    removeStored(TERMS_DECLINED_KEY);
    setTermsAgreed(false);
    setTermsStorageError(false);
    setState(OnboardingState.LanguageSelect);
  };

  const handleBackToLanguage = () => {
    setTermsAgreed(false);
    setTermsStorageError(false);
    setState(OnboardingState.LanguageSelect);
  };

  const handleRetryTerms = () => {
    setTermsLoadError(false);
    setTermsReloadToken((n) => n + 1);
  };

  const handleTutorialComplete = () => {
    setStored(TUTORIAL_COMPLETED_KEY, 'true');
    setStored(TUTORIAL_COMPLETED_VERSION_KEY, TUTORIAL_VERSION);
    setTutorialReplayOpen(false);
    setState(OnboardingState.Completed);
  };

  const handleTutorialReplayClose = () => {
    setStored(TUTORIAL_COMPLETED_KEY, 'true');
    setStored(TUTORIAL_COMPLETED_VERSION_KEY, TUTORIAL_VERSION);
    setTutorialReplayOpen(false);
  };

  // Replay hook for the in-app Settings/Help control.
  useEffect(() => {
    const onReplayRequest = (event) => {
      if (getStored(TERMS_VERSION_STORAGE_KEY) !== TERMS_VERSION) return;
      const requestedLocale = normalizeLocale(event?.detail?.locale);
      if (requestedLocale) setLocale(requestedLocale);
      setTutorialReplayOpen(true);
    };
    window.addEventListener(TUTORIAL_REPLAY_EVENT, onReplayRequest);
    return () => window.removeEventListener(TUTORIAL_REPLAY_EVENT, onReplayRequest);
  }, []);

  const renderLanguageCardClass = (lang) => {
    const base =
      'rounded-2xl border p-4 text-start transition-all duration-200 cursor-pointer focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400';
    const selected =
      locale === lang
        ? ' border-cyan-500/60 bg-cyan-500/10 shadow-lg shadow-cyan-500/10'
        : ' border-slate-700 bg-slate-800/70 hover:border-cyan-500/50 hover:bg-slate-800';
    const rtlText = LANGUAGE_DIR_MAP[lang] === 'rtl' ? ' text-right' : '';
    return base + selected + rtlText;
  };

  // —————— Declined state ——————
  if (state === OnboardingState.Declined) {
    return (
      <div
        dir={dir}
        className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased selection:bg-blue-500 selection:text-white p-4 sm:p-8"
      >
        <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl items-center justify-center">
          <section
            ref={dialogRef}
            tabIndex={-1}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="onboarding-declined-title"
            className="w-full space-y-5 rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl outline-none sm:p-7"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/30 bg-gradient-to-tr from-blue-600 via-indigo-500 to-cyan-400 shadow-lg shadow-blue-500/30">
                <ShieldCheck className="h-5 w-5 text-white" />
              </div>
              <h1 id="onboarding-declined-title" className="text-xl font-extrabold">
                {t('declinedTitle')}
              </h1>
            </div>

            <div
              role="alert"
              className="rounded-2xl border border-amber-500/40 bg-amber-950/40 p-4 text-sm leading-relaxed text-amber-100"
            >
              {t('declinedMessage')}
            </div>

            <button
              type="button"
              onClick={handleReOpenOnboarding}
              className="w-full rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              {t('reviewTerms')}
            </button>
          </section>
        </main>
      </div>
    );
  }

  // —————— Step 1: Language Selection ——————
  if (state === OnboardingState.LanguageSelect) {
    return (
      <div
        dir={dir}
        className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased selection:bg-blue-500 selection:text-white p-4 sm:p-8"
      >
        <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl items-center justify-center">
          <section
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="onboarding-language-title"
            className="flex max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl outline-none"
          >
            <header className="space-y-3 border-b border-slate-700 p-5 sm:p-7">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/30 bg-gradient-to-tr from-blue-600 via-indigo-500 to-cyan-400 shadow-lg shadow-blue-500/30">
                  <Zap className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h1 id="onboarding-language-title" className="text-xl font-extrabold">
                    {t('selectLanguage')}
                  </h1>
                  <p className="text-xs font-medium text-slate-400">{t('appName')}</p>
                </div>
              </div>
              <p id="onboarding-language-desc" className="text-sm leading-relaxed text-slate-300">
                {t('detectedLanguages')}
              </p>
            </header>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-7">
              {browserLanguages.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {browserLanguages.map((lang, idx) => {
                    const normalized = normalizeLocale(lang);
                    const isActive = normalized === locale;
                    return (
                      <button
                        type="button"
                        key={`${lang}-${idx}`}
                        onClick={() => handleLanguageSelect(lang)}
                        disabled={!normalized}
                        title={lang}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          isActive
                            ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-300'
                            : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-cyan-500/50 hover:bg-slate-700'
                        } ${!normalized ? 'cursor-not-allowed opacity-50' : ''}`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {SUPPORTED_LOCALES.map((lang) => (
                  <button
                    type="button"
                    key={lang}
                    onClick={() => handleLanguageSelect(lang)}
                    className={renderLanguageCardClass(lang)}
                    aria-label={`${LOCALE_NAMES[lang]} (${lang})`}
                    aria-pressed={locale === lang}
                  >
                    <div
                      className={`mb-1 text-xs font-extrabold tracking-wider ${
                        locale === lang ? 'text-cyan-300' : 'text-cyan-400/70'
                      }`}
                    >
                      {lang.toUpperCase()}
                    </div>
                    <div className="text-sm font-bold text-slate-100">{LOCALE_NAMES[lang]}</div>
                    {locale === lang && (
                      <div className="mt-2 text-xs font-bold text-cyan-300">
                        ✓ {t('selected')}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <footer className="border-t border-slate-700 bg-slate-900 px-5 py-4 sm:px-7">
              <p className="text-center text-xs text-slate-400">{t('chooseLanguage')}</p>
            </footer>
          </section>
        </main>
      </div>
    );
  }

  // —————— Step 2: Terms & Conditions Gate ——————
  if (state === OnboardingState.TermsReview) {
    return (
      <div
        dir={dir}
        className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased selection:bg-blue-500 selection:text-white p-4 sm:p-8"
      >
        <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl items-center justify-center">
          <section
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="onboarding-terms-title"
            className="flex max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl outline-none"
          >
            <header className="space-y-3 border-b border-slate-700 p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-6 w-6 shrink-0 text-cyan-400" />
                  <h1 id="onboarding-terms-title" className="text-xl font-extrabold">
                    {t('termsAndConditions')}
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={handleBackToLanguage}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-cyan-500/50 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                  {t('changeLanguage')}
                </button>
              </div>
              <p className="text-sm leading-relaxed text-slate-300">
                {priority === 'update' ? t('termsUpdateNotice') : t('termsFirstUseNotice')}
              </p>
              <p className="text-xs text-slate-400">
                {t('termsVersion')} {TERMS_VERSION} · {t('termsEffective')} {TERMS_EFFECTIVE_DATE}
              </p>
            </header>

            <div
              className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7"
              role="region"
              aria-label={t('termsAndConditions')}
              tabIndex={0}
            >
              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-xs leading-relaxed text-slate-300 sm:p-5 sm:text-sm">
                {termsLoadError ? (
                  <div className="space-y-3">
                    <p className="text-amber-300">{t('termsLoadError')}</p>
                    <button
                      type="button"
                      onClick={handleRetryTerms}
                      className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
                    >
                      {t('termsRetry')}
                    </button>
                  </div>
                ) : termsContent ? (
                  renderMarkdown(termsContent)
                ) : (
                  <p className="text-slate-400">{t('termsLoading')}</p>
                )}
              </div>
            </div>

            <footer className="space-y-4 border-t border-slate-700 bg-slate-900 p-5 sm:p-7">
              <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-200">
                <input
                  type="checkbox"
                  checked={termsAgreed}
                  onChange={(e) => setTermsAgreed(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-cyan-500"
                />
                <span>{t('termsAgreeCheckbox')}</span>
              </label>

              {termsStorageError && (
                <p
                  className="rounded-2xl border border-amber-500/40 bg-amber-950/40 p-3 text-xs leading-relaxed text-amber-100"
                  role="status"
                  aria-live="polite"
                >
                  {t('storageError')}
                </p>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleTermsDecline}
                  className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-200 transition-colors hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  {t('decline')}
                </button>
                <button
                  type="button"
                  onClick={handleTermsAccept}
                  disabled={!termsAgreed}
                  className="rounded-xl bg-cyan-600 px-4 py-3 text-sm font-extrabold text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  {t('accept')}
                </button>
              </div>

              <p className="text-center text-xs text-slate-500">{t('privacyNotice')}</p>
            </footer>
          </section>
        </main>
      </div>
    );
  }

  // —————— Tutorial walkthrough (post-T&C, before app entry) ——————
  if (state === OnboardingState.TutorialWalkthrough) {
    return (
      <TutorialModal
        open
        locale={locale}
        dir={dir}
        t={t}
        isReplay={false}
        onClose={handleTutorialComplete}
      />
    );
  }

  // —————— Completed: render the main app untouched ——————
  if (state === OnboardingState.Completed) {
    return (
      <>
        <App />
        {tutorialReplayOpen && (
          <TutorialModal
            open
            locale={locale}
            dir={dir}
            t={t}
            isReplay
            onClose={handleTutorialReplayClose}
          />
        )}
      </>
    );
  }

  return <div>{t('firstLaunch')}</div>;
};

export default OnboardingGate;
export {
  OnboardingState,
  LOCALE_STORAGE_KEY,
  TERMS_VERSION_STORAGE_KEY,
  TERMS_VERSION,
  TUTORIAL_VERSION,
  TUTORIAL_COMPLETED_KEY,
  TUTORIAL_COMPLETED_VERSION_KEY,
  TUTORIAL_REPLAY_EVENT,
  getStored,
  setStored,
  normalizeLocale,
  detectBrowserLanguage,
};
