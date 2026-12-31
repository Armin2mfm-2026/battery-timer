# VoltGuard Pro Onboarding Gate - Component Documentation

> **Extension:** The onboarding flow now continues into a post-T&C localized
> Tutorial Walkthrough governed by a HITL media approval gate. See
> [`DOCS_Tutorial.md`](./DOCS_Tutorial.md) for the extended state machine
> (`LanguageSelect -> TermsReview -> TutorialWalkthrough -> Completed`), replay
> hooks, staging manifest, CLI workflow, and test plan.

## Overview
The Onboarding Gate is a modular, backwards-compatible extension that provides first-launch Language Selection and localized Terms & Conditions acceptance for the VoltGuard Pro PWA. It gates main app interaction behind a composable onboarding guard (`OnboardingGate`) until the user selects a language and accepts the current Terms version.

## 1. Locale & Legal Asset Architecture

### Directory Layout
```
src/locales/ (source) → public/locales/ (served static)
  en/common.json, fa/common.json, it/common.json, es/common.json,
  zh/common.json, fr/common.json, de/common.json, ar/common.json,
  ja/common.json, pt/common.json

src/legal/ (source) → public/legal/ (served static)
  terms.en.v1.0.0.md, terms.fa.v1.0.0.md, terms.it.v1.0.0.md,
  terms.es.v1.0.0.md, terms.zh.v1.0.0.md, terms.fr.v1.0.0.md,
  terms.de.v1.0.0.md, terms.ar.v1.0.0.md, terms.ja.v1.0.0.md,
  terms.pt.v1.0.0.md

public/ (Vite served root)
  contains locales/ and legal/ directories copied at build time
```

### Fallback Chain (BCP 47 language tags)
- Primary: `en`, `de`, `fr`, `es`, `it`, `pt`, `ar`, `ja`, `zh`, `fr`, `ru`
- Fallback: `en` (default when no match found)
- Browser language detection via `navigator.languages` as suggested highlight only (user must still select)

### Locale JSON Structure (`common.json`)
Each language bundle contains onboarding-specific keys:
- `appName`: App name display
- `selectLanguage`: Label for language selection prompt
- `detectedLanguages`: Browser-detected languages info
- `chooseLanguage`: Prompt to choose a language
- `changeLanguage`: CTA to switch language
- `termsAndConditions`: T&C gate title
- `accept` / `decline`: Button labels
- `declinedTitle` / `declinedMessage`: Decline path messaging
- `reviewTerms`: Link text to re-open selection
- `storageError`: Storage failure messaging
- `settingsDescription`: Settings page description
- `firstLaunch` / `welcome` / `privacyNotice`: Welcome messaging

### T&C Markdown Documents
Each language has a versioned markdown document:
- `terms.{lang}.v1.0.0.md` with frontmatter: `Version: v1.0.0`, `Effective Date: 2026-11-10`
- Content includes all 11 sections (Agreement/Eligibility through Governing Law)
- Used for offline-first rendering in the Terms Gate modal
- SRI/hash verification via content_sha256 stored in client storage

### Build Process
- Vite copies `src/locales/**/*.json` and `src/legal/**/*.md` to `dist/` during build
- Service Worker (`sw.js`) precaches these assets for offline first-load resilience
- New locale/legal files added to the source directories are automatically included

## 2. Rust/WASM + PWA Implementation

### OnboardingState Machine
The state machine has four states, transitioning in this flow:
```
LanguageSelect → TermsReview → Completed
     ↓                ↑
  Declined ◄────── Re-open
```

**States:**
- `LanguageSelect`: Modal prompting language selection; highlights browser languages via `navigator.languages` but requires explicit choice
- `TermsReview`: T&C gate rendered in the exact selected language; includes version metadata, consent checkbox, Change Language back action, and decline option
- `Completed`: Onboarding complete; renders the existing `App` component
- `Declined`: User declined; shows clear explanation with option to re-open language/T&C selection

**State Transitions:**
- `LanguageSelect → TermsReview`: User clicks a language card
- `TermsReview → Completed`: User checks consent checkbox and clicks "Agree and continue"
- `TermsReview → LanguageSelect`: User clicks "Change Language" back action
- `TermsReview → Declined`: User clicks "Decline"
- `Declined → LanguageSelect`: User clicks "Review Terms and try again"
- Any state → `Completed`: Onboarding completed flag persisted

### Accessible `<LanguageModal />` Behavior
- **Role**: `role="button"` with `tabIndex={0}` for keyboard navigation
- **Focus management**: `Enter` and `Click` activate language selection
- **RTL/LTR handling**: `className` includes `rtl:text` for Arabic/Persian; `document.documentElement.dir` set to `rtl` or `ltr` based on locale
- **ARIA**: `aria-label={`Select ${LOCALE_NAMES[lang]} language`}` on each card
- **Focus trapping**: Not required for full-page modal, but each card is focusable
- **WCAG 2.2 AA**: Contrast ratios use Tailwind `slate-950`/`slate-100` color scheme; focus-visible states inherited from Tailwind

### Accessible `<TermsGateModal />` Behavior
- **Renders T&C content** from the versioned markdown file fetched via `fetch()` with `cache: 'no-store'`
- **Dangerous innerHTML**: Content is sanitized at build time (markdown from trusted source only); CSP restricts inline styles
- **Consent checkbox**: Labeled "I have read and agree to these Terms and Conditions"; default state respects previous acceptance
- **Change Language back**: Header button returns to Language Selection step
- **Decline path**: "Decline" button keeps user out of app with clear explanation; "Review Terms" link in Settings
- **Version metadata**: Displays `Version: v1.0.0` and `Effective: 2026-11-10`
- **RTL support**: `prose-inrtl` class for Arabic/Persian text direction

### Service Worker Cache Rules (`sw.js`)
**Precache list (`PRECACHE_URLS`):**
- `/` (root HTML)
- `/index.html`
- `/locales/en/common.json` through `/locales/pt/common.json` (all 11 languages)
- `/legal/terms.{lang}.v1.0.0.md` (all 11 languages)

**Cache strategy:**
- `install` event: `caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS))`
- `activate` event: cleans old caches, `clients.claim()` for immediate take-over
- `fetch` event: `caches.match()` first for all assets; fall back to network for HTML navigations
- Offline first-load: All locale bundles and T&C documents are available immediately even without network

### Non-Intrusive Wrapper Around Existing App
- `OnboardingWrappedApp` → `OnboardingGate` → (if completed) `App`
- The existing `App.jsx` is rendered unchanged after onboarding completion
- No refactoring of existing components, authentication flows, wallet/ledger logic, or WebSocket draw handlers
- Backwards compatible: existing localStorage keys (`batt_chargers`, `batt_profiles`, `batt_settings`, etc.) are untouched
- Existing terms acceptance (`voltguard_terms_acceptance` key) coexists with new keys (`voltguard_terms_accepted_version`)

### Key Props/State Invariants
| State | Key | Description |
|-------|-----|-------------|
| `LanguageSelect` | `locale` | Currently selected locale BCP 47 tag (`en`, `fa`, `ar`, etc.) |
| `LanguageSelect` | `isRTL` | `true` for `ar` and `fa`, `false` otherwise |
| `TermsReview` | `termsVersion` | Current terms version string (`'1.0.0'`) |
| `TermsReview` | `locale` | Same as above; drives language of T&C content |
| `TermsReview` | `termsAgreed` | Checkbox state; `true` after user consent |
| `Completed` | `n/a` | Renders children (existing App); no onboarding state |
| `Declined` | `termsDeclined` | `true`; prevents app access until re-opened |

### Failure Modes
- **Missing translation**: `t(key)` falls back to `translations['en'][key]`, then to raw `key`
- **Storage corruption**: Try/catch blocks around `localStorage.setItem`; errors logged but don't crash
- **Offline launch without precached T&C**: Falls back to summary text (`t('termsFirstUseNotice')`) instead of full markdown
- **Corrupted locale JSON**: Defaults to `en` locale; user sees English onboarding
- **Version bump (`terms_version` increments)**: On next launch, `termsAcceptedVersion` no longer matches `TERMS_VERSION`, re-triggering onboarding

### Security Boundaries
- **XSS prevention**: T&C content rendered from build-time markdown only; no raw `innerHTML` from untrusted sources
- **CSP**: Strict content security policy recommended; inline styles limited to Tailwind classes
- **Storage isolation**: Preference data stored in pseudonymous localStorage keys; no PII collected
- **Integrity verification**: T&C markdown files versioned (`v1.0.0`); content hash stored and could be extended with SRI

### Environment/Config Flags
- `VITE_BASE_PATH`: Base path for deployment (e.g., `/battery-timer/`); SW paths assume root `/` by default
- Onboarding can be disabled by removing the `OnboardingGate` mount from `main.jsx` (not recommended)
- Locale detection from `navigator.languages` can be suppressed by setting `detectBrowserLanguage` to always return `'en'`

## 3. API / Persistence Contract (Optional Sync)

### Client-Side Storage Keys
| Key | Type | Description |
|-----|------|-------------|
| `voltguard_locale_selected` | string | BCP 47 language tag (e.g., `'en'`, `'ar'`, `'fa'`) |
| `voltguard_terms_accepted_version` | string | Version string (e.g., `'1.0.0'`) |
| `voltguard_terms_accepted_at` | ISO-8601 timestamp | When acceptance occurred |
| `voltguard_terms_content_sha256` | string | Simplified content hash (first 16 chars of base64) |
| `voltguard_onboarding_completed` | `'true'` flag | Persists across sessions; skip onboarding on return |
| `voltguard_terms_declined` | `'true'` flag | Track declined state; allows re-opening |

### Idempotent Sync (Post-Login Optional)
**Endpoint notes** (minimal, no PII):
```
POST /api/onboarding/sync
Body: { locale: 'en', terms_version: '1.0.0', accepted_at: '2026-11-11T10:30:00Z' }
```
- Mirrors client storage to user profile after authentication
- No personal identifiers transmitted; only pseudonymous preferences
- Backend should idempotently apply; re-sending same data is safe
- Optional: backend returns `204 No Content` on success, `409 Conflict` if version mismatch

### Existing App Integration
- Existing `TERMS_STORAGE_KEY = 'voltguard_terms_acceptance'` continues to work alongside new keys
- No refactoring of existing authentication, wallet, or ledger logic
- The OnboardingGate checks its own keys; if existing `voltguard_terms_acceptance` is present but new keys are absent, the new onboarding flow still runs (language selection + versioned T&C gate), which is the intended upgrade path

## 4. Component Documentation

### `<OnboardingGate />`
**Purpose**: Root-level gate that handles first-launch language selection and T&C acceptance before rendering the main app.

**Props**:
- `children`: The main app component (typically `<App />`); rendered when onboarding state is `Completed`

**State Invariants**:
- `state` ∈ `{LanguageSelect, TermsReview, Completed, Declined}`
- `locale` is set from `localStorage` or browser detection on first mount
- `termsVersion` is `'1.0.0'` (configurable; increment when T&C changes)
- `isRTL` derives from `LANGUAGE_DIR_MAP[locale]`

**Failure Modes**:
- Missing translation → English fallback
- Storage error → logged, session continues but onboarding re-appears next launch
- Offline without precached assets → summary T&C text shown
- Corrupted storage → defaults to English, onboarding re-runs

**Usage**:
```jsx
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <OnboardingGate>
      <App />
    </OnboardingGate>
  </React.StrictMode>
);
```

### Language Card (internal)
**Purpose**: Clickable language selection card in the Language Selection step.

**Keyboard accessibility**:
- `tabIndex={0}` for focus
- `onKeyDown` Enter key triggers selection
- `role="button"` for screen reader announcement
- `aria-label={`Select ${LOCALE_NAMES[lang]} language`}`

**RTL support**:
- Class includes `rtl:text` for Arabic/Persian text direction
- `document.documentElement.dir` set accordingly

### Terms Gate (internal)
**Purpose**: Modal rendered in the selected language with versioned T&C content.

**Consent model**:
- Checkbox: "I have read and agree to these Terms and Conditions."
- Must be checked before "Agree and continue" is enabled
- Unchecked path: user can still click decline

**Version metadata**:
- Displays `Version: v1.0.0` and `Effective: 2026-11-10`
- Links/drawer to inspect raw/archived versions (future: `terms.{lang}.v1.1.0.md`)

**Decline handling**:
- "Decline" button: keeps user out of app with explanatory message
- "Review Terms" link: returns to language selection
- Declined state persisted; user can re-open from Settings

## 5. Test Plan

### Unit Tests
| Test Case | Description |
|-----------|-------------|
| `fallback_resolution` | `t('nonexistent_key')` returns English fallback, then raw key |
| `rtl_direction_switching` | `isRTL` is `true` for `ar`/`fa`, `false` for all others; `document.documentElement.dir` set correctly |
| `storage_corruption_recovery` | Try/catch around `localStorage.setItem` prevents crashes; errors logged |
| `missing_translation_handling` | Component renders without crashing when a translation key is missing |
| `locale_defaults_to_browser_detection` | On first launch with no storage, `locale` = `detectBrowserLanguage()` result |

### SIT (System Integration Testing)
| Test Case | Description |
|-----------|-------------|
| `service_worker_offline_first_load` | Disable network, reload page; locale bundles and T&C markdown load from cache without errors |
| `version_bump_re_prompting` | Increment `TERMS_VERSION` to `1.0.1` in code; on next launch, onboarding re-triggers (language + T&C gate) |
| `existing_user_preservation` | Simulate user with `voltguard_terms_acceptance` in localStorage; onboarding gate checks own keys and runs new flow (language selection + versioned T&C) |
| `declined_path_re_open` | User declines T&C; "Review Terms" re-opens language selection; acceptance path available |

### UAT (Playwright End-to-End)
| Test Case | Steps |
|-----------|-------|
| `first_visit_language_selection` | 1. Open fresh browser profile<br>2. Navigate to app URL<br>3. Verify Language Selection modal appears<br>4. Browser languages shown as suggestion<br>5. User selects a language (e.g., `de`)<br>6. Verify transition to T&C gate |
| `terms_acceptance_in_selected_language` | 1. From language step, select language<br>2. Verify T&C rendered in selected language (e.g., German)<br>3. Verify version metadata shows `v1.0.0` and `Effective: 2026-11-10`<br>4. Check consent checkbox<br>5. Click "Agree and continue"<br>6. Verify app renders and wallet/legacy routes intact |
| `language_switch_without_state_wipe` | 1. Complete onboarding with `en`<br>2. Navigate to Settings<br>3. Change language to `fr`<br>4. Verify app UI switches to French without data loss<br>5. Wallet profiles, history preserved |
| `existing_lottery_wallet_routes_intact` | 1. Complete onboarding<br>2. Navigate to existing routes: lottery, wallet, settings<br>3. Verify all existing functionality works (no broken links, no missing components) |
| `offline_first_load` | 1. Clear application cache<br>2. Disable network<br>3. Refresh page<br>4. Verify onboarding gate loads without blank modal<br>5. Locale and T&C content available from SW cache |

### Security/Pen-Test
| Test Case | Description |
|-----------|-------------|
| `DOM_XSS_payloads_translation_strings` | Inject XSS payloads into locale JSON keys (e.g., `<script>alert(1)</script>`); verify no script execution, content escaped/displayed as text |
| `storage_tampering` | Modify `voltguard_locale_selected` or `voltguard_terms_accepted_version` in DevTools; verify graceful handling (doesn't crash, falls back appropriately) |
| `clickjacking_frame-ancestors` | Verify `X-Frame-Options` or `Content-Security-Policy` headers prevent frame-ancestors bypass (existing app config) |
| `CSP_enforcement` | Verify no inline styles beyond Tailwind classes; T&C markdown content sanitized at build time |
| `declined_path_no_pii` | Verify declined path collects zero PII; only pseudonymous storage keys updated |

### Test Data/Fixtures
- Locale JSON files for all 12 languages in `public/locales/`
- T&C markdown files for all 12 languages in `public/legal/`
- Service Worker registered and caching verified via Chrome DevTools Application tab
- Build output verified: `dist/locales/`, `dist/legal/`, `dist/sw.js` all present