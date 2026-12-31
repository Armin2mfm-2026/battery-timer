# VoltGuard Pro — Post-T&C Tutorial Walkthrough & HITL Media Approval Gate

## 0. ADR: Domain Alignment Check

This repository is **VoltGuard Pro**, a battery-charging timer / safety-manager PWA
(React 18 + Vite + Capacitor). A repository search found **no EuroJackpot/lottery
code, no wallet/ledger or PQC contracts, no Rust, and no WASM** (the only wallet
references are voluntary donation addresses in `src/config/links.js`).

- **Decision:** The battery/charger walkthrough is the **actual product flow**, not
  a conceptual metaphor for a lottery/crypto product and not a product-scope shift.
- **Existing contracts preserved:** `src/App.jsx`, routes, localStorage/IndexedDB
  data, timers, notifications, Capacitor integration, donation links, and the
  Language + Terms onboarding flow are unchanged except for one additive Settings
  replay card and the extended onboarding state machine.
- **No migrations** were added or required.
- **Rust/WASM note:** There is no Rust/WASM runtime in this repository. The
  accessible tutorial carousel/stepper, reduced-motion handling, localization,
  and Service Worker rules are implemented in React/JavaScript. If a Rust/WASM
  core is added later, the `TutorialModal` boundary and generated media map remain
  framework-agnostic.

## 1. Onboarding State Machine Extension

```
LanguageSelect ──▶ TermsReview ──▶ TutorialWalkthrough ──▶ Completed (App)
      ▲                │                    │
      │                ▼                    ▼ (skip/finish)
      └──────────── Declined         tutorial_completed_version = "1.0.0"

Completed (App) ── Settings "Open tutorial" / Help event ──▶ TutorialModal overlay ──▶ Completed
```

| State | Meaning | Exit |
|---|---|---|
| `LanguageSelect` | First launch; browser languages are suggestions only | language card click → `TermsReview` |
| `TermsReview` | Versioned localized T&C + checkbox + decline | Accept → `TutorialWalkthrough` (or `Completed` if tutorial version already current); Decline → `Declined` |
| `TutorialWalkthrough` | Post-T&C walkthrough; skippable | Skip/Close/Esc/finish → `Completed` |
| `Completed` | Existing `<App />` renders untouched; replay overlay possible | replay event opens modal over App |
| `Declined` | Terms declined | Review Terms → `LanguageSelect` |

### Persistence keys (local-only, pseudonymous, no PII)

| Key | Value | Notes |
|---|---|---|
| `voltguard_locale_selected` | BCP 47 base tag (`en`, `ar`, …) | Existing preferred-locale flag |
| `voltguard_terms_accepted_version` | `1.0.0` | Existing legal consent version |
| `voltguard_terms_accepted_at` | ISO-8601 timestamp | Existing local consent timestamp |
| `voltguard_terms_content_sha256` | SHA-256 of displayed T&C | Existing local content digest |
| `voltguard_onboarding_completed` | `"true"` | Existing gate flag |
| `voltguard_terms_acceptance` | `{ version, acceptedAt }` | Existing App.jsx legacy gate sync key |
| `tutorial_completed` | `"true"` | Tutorial dismissed/completed flag |
| `tutorial_completed_version` | `1.0.0` | If unset or outdated (`!== TUTORIAL_VERSION`), tutorial re-appears once after T&C acceptance |

### Language handoff to the App

- The locale chosen on the onboarding/T&C page is applied automatically when the
  user enters the App: `syncAppLanguage()` updates the App's `batt_settings`
  localStorage record and, if an IndexedDB snapshot already exists in
  `VoltGuardProDB.appState` (`id: "main"`), its `settings.language` too.
- This runs on language selection and again (awaited) on Terms acceptance, so the
  language used to review the T&C is exactly the language the App opens with.
- The in-App Settings language selector remains an ordinary controlled setting:
  changes there update `batt_settings` + IndexedDB and stay authoritative on
  reload. Once onboarding is `Completed`, `OnboardingGate` no longer writes
  `document.documentElement.lang/dir`, so the App's chosen language controls the
  document (and RTL/LTR) rather than the onboarding selection.
- Replay opens the tutorial in the App's current language via
  `detail.locale` from the Settings button without changing the App language.

### Replay hooks

- Settings → **Quick Tour / Open tutorial** card dispatches:
  ```js
  window.dispatchEvent(new CustomEvent('voltguard:replay-tutorial', {
    detail: { locale: settings.language }
  }));
  ```
- `OnboardingGate` listens for `voltguard:replay-tutorial`, syncs the tutorial
  locale/direction to the requested locale, and renders `<TutorialModal isReplay />`
  over the mounted `<App />` without unmounting app state.
- `Esc` or Skip/Close closes the replay overlay; no storage keys are cleared.
- Replay works from any Settings/Help slot that dispatches the same event.

## 2. `TutorialModal` Component Documentation

File: `src/TutorialModal.jsx`

### Purpose & Steps
- **Step 1 — App Goal:** localized overview from `tutorialStep1Title` /
  `tutorialStep1Body`; explains value proposition and safety boundary (planning aid
  only, does not control/disconnect a charger).
- **Step 2 — Mental-Model / Charging Sequence:** three sub-phases driven by localized
  copy and matched media IDs:
  1. `tutorial-step2-phase1-specs` — enter charger specs + battery details.
  2. `tutorial-step2-phase2-slot` — seat the battery in the charger slot.
  3. `tutorial-step2-phase3-timer` — start and monitor the live timer.
- Controls: step indicator dots (2 steps), phase buttons (3 phases), Back/Next,
  phase-aware final **Enter App** (or **Close** in replay), Skip/Close,
  Escape key, focus trap, demo timer (Start / Pause / Reset, 30 s, demo only),
  and animation Pause/Resume.
- **Localization:** all 25 tutorial keys exist in all 10 locale bundles
  (`public/locales/{en,ar,de,es,fa,fr,it,ja,pt,zh}/common.json`), with
  `{current}` / `{total}` interpolation in `tutorialStepOf`. The modal applies
  `dir="rtl"` for `ar`/`fa` and mirrors arrows with `rtl:rotate-180`.
- **Reduced motion:** honors `prefers-reduced-motion: reduce` via
  `matchMedia('(prefers-reduced-motion: reduce)')` and pauses CSS fallback
  animation via `.tutorial-motion-paused`; a localized note is shown. The global
  reduced-motion rule in `src/index.css` also caps animation duration.

### State invariants
- `step ∈ {0, 1}`; `phase ∈ {0, 1, 2}`; phase is only active on Step 2.
- On every open, state resets to Step 1 / phase 0 / 30 s demo timer / motion unpaused.
- Back is disabled on Step 1. Next advances phases before finishing.
- Onboarding finish/skip writes `tutorial_completed` and
  `tutorial_completed_version`; replay close does not alter App state.
- `TutorialModal` is only rendered after Terms acceptance in onboarding, or as a
  replay overlay over the already-accepted App.
- Focus moves into the dialog on open, cycles within the dialog on `Tab`/`Shift+Tab`,
  and restores the previously focused element on close.

### Failure modes
| Failure | Behavior |
|---|---|
| No approved media / pending asset | No image request is made; built-in CSS/React fallback illustration renders. Build gate blocks any app reference to pending/rejected assets. |
| Approved image fails to load (offline/404) | `onError` hides the image and shows the same safe CSS fallback. |
| Offline first run | Tutorial copy uses bundled defaults + cached locale bundle; fallback visuals require no network; T&C gate has its own offline fallback chain. |
| Missing/corrupt locale bundle | `t()` falls back to English defaults then key name; never throws. |
| RTL layout (`ar`, `fa`) | `dir="rtl"` on modal/document, logical spacing, mirrored chevrons, phase text aligns start. |
| localStorage unavailable | Safe `getStored`/`setStored` wrappers swallow errors; session still works; onboarding re-prompts next launch. |
| Reduced motion | Animations paused/static; phase buttons remain usable. |

### Security boundaries
- No `dangerouslySetInnerHTML`, no raw SVG injection, no remote/untrusted media.
- Approved raster assets render only through `<img>` using entries from
  `src/generated/tutorialMedia.json`; entries must match
  `^tutorial/[A-Za-z0-9._-]+$` and carry a 64-char lowercase SHA-256.
- The generated map is produced only by the approval CLI from `approved` manifest
  entries; pending/rejected assets never enter it.
- Service Worker (`public/sw.js`) rejects direct requests for tutorial paths not in
  the build-generated `public/tutorial/manifest.json`, and precaches only approved
  assets in a versioned cache (`voltguard-pro-tutorial-<version>`).
- No PII collected; only local pseudonymous onboarding flags are stored.

### Config points
| Location | Purpose |
|---|---|
| `src/OnboardingGate.jsx` | `TERMS_VERSION`, `TUTORIAL_VERSION`, storage keys, `TUTORIAL_REPLAY_EVENT` |
| `src/TutorialModal.jsx` | `DEMO_TIMER_SECONDS`, step/phase definitions |
| `public/locales/*/common.json` | Localized onboarding + tutorial copy (25 tutorial keys each) |
| `assets/i18n_tutorial/en.json` | English tutorial copy source |
| `assets/media_staging/media-manifest.json` | HITL approval manifest |
| `src/generated/tutorialMedia.json` | Build-generated approved-media map (app reads only this) |
| `VITE_BASE_PATH` | Deployment base path (all asset URLs honor `import.meta.env.BASE_URL`) |

### Recommended CSP for media
```
Content-Security-Policy: default-src 'self'; img-src 'self' data:; media-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'
```
No tutorial media requires `blob:`, external origins, or inline scripts.

## 3. HITL Media Approval Workflow

### Staging layout
```
assets/media_staging/
  media-manifest.json          # reviewable approval manifest (source of truth)
  pending/                     # newly generated candidates — never bundled
    tutorial-step1-overview.png
    tutorial-step2-phase1-specs.png
    tutorial-step2-phase2-slot.png
    tutorial-step2-phase3-timer.png
  approved/                    # moved here only after explicit approval
  rejected/                    # moved here after explicit rejection
public/tutorial/
  manifest.json                # generated: approved assets only (SW consumes)
  <approved assets>            # generated copies with verified sha256
src/generated/tutorialMedia.json  # generated: approved media map imported by app
```

### `media-manifest.json` schema
```json
{
  "schemaVersion": 1,
  "tutorialVersion": "1.0.0",
  "generatedAt": "ISO-8601",
  "assets": [
    {
      "id": "tutorial-step1-overview",
      "step": 1,
      "phase": null,
      "type": "image",
      "format": "png",
      "path": "pending/tutorial-step1-overview.png",
      "preview": "pending/tutorial-step1-overview.png",
      "width": 1280,
      "height": 720,
      "bytes": 111115,
      "sha256": "<64-char lowercase hex>",
      "altKey": "tutorialStep1Title",
      "captionsKey": "tutorialStep1Body",
      "status": "pending",
      "approved_by": null,
      "approved_at": null,
      "rejection_reason": null,
      "motion": { "reducedMotionFallback": "static", "fallbackRenderer": "built-in React/CSS illustration" }
    }
  ]
}
```
- `status`: `pending` | `approved` | `rejected`.
- `approved` requires non-empty `approved_by`, valid ISO `approved_at`, `sha256`,
  and the file must live under `approved/` and match its digest both in staging and
  `public/tutorial/<id>.<format>`.
- `pending`/`rejected` must have null approval fields, live under the matching
  staging folder, and must not appear in `public/tutorial/` or the generated map.
- Paths are validated as safe relative paths (no `..`, no absolute paths).

### CLI / CI commands
```bash
npm run media:list
node scripts/approve-tutorial-media.mjs --list

# Explicit sign-off (required before any media ships)
npm run media:approve -- tutorial-step1-overview --by "Your Name"
npm run media:reject  -- tutorial-step2-phase1-specs --by "Your Name" --reason "needs style revision"

npm run media:sync          # re-verify + regenerate public copies and source map
npm run media:verify        # normal build gate
npm run media:verify:release # fails while any staged asset is still pending review
npm run test:tutorial       # unit/SIT tests for schema, hashes, gates, locales
```
To reset staged candidates (destructive to staging only):
```bash
node scripts/generate-tutorial-staging.mjs --force
```

### Build / CI enforcement
- `npm run build`, `npm run build:embedded` run `scripts/verify-tutorial-media.mjs`
  before Vite. The build fails if:
  - the manifest is missing/invalid;
  - any staged file digest/byte size differs from the manifest or is missing;
  - an approved asset is missing from or substituted in `public/tutorial/`;
  - `public/tutorial/` contains any file not in the approved set;
  - the app's `src/generated/tutorialMedia.json` references a pending/rejected or
    unknown asset, or a hash/URL mismatch;
  - the Service Worker manifest lists an unapproved asset or mismatched hash.
- `npm run media:verify:release` additionally fails while any asset is `pending`.
  `rejected` assets are excluded from the app/SW and use the built-in fallback;
  they do not block release.
- Current staged status: **4 assets pending** in
  `assets/media_staging/pending/`; app references **0** tutorial media and uses the
  built-in fallback visuals. `npm run build` passes; release mode is intentionally
  blocked until each asset is approved or rejected.

### User sign-off checklist
Before approving each asset in `assets/media_staging/pending/` (and before
`npm run build` / release):
- [ ] Open the preview path in `media-manifest.json` and verify subject matches the
      mapped step/phase (Step 1 overview; Step 2 phases 1–3).
- [ ] Confirm dimensions/aspect (1280×720, 16:9), format, file size within budget.
- [ ] Confirm visual style/theme matches VoltGuard Pro (slate/cyan/blue), no
      text/logos that break localization or RTL, no unsafe/off-brand content.
- [ ] Confirm alt text/caption localization keys map to the right copy.
- [ ] Run `npm run media:approve -- <id> --by "<reviewer>"` (or `media:reject`).
- [ ] Run `npm run media:sync`, `npm run media:verify`, and
      `npm run media:verify:release`.
- [ ] Run `npm run build`; confirm `dist/tutorial/` contains only approved files and
      `dist/tutorial/manifest.json` lists only approved hashes.
- [ ] Spot-check the app: Tutorial Step 1 + Step 2 render approved images; offline
      reload serves them from the versioned tutorial cache; RTL locale still wraps
      correctly.

## 4. Test Plan & Verification

### Unit (automated — `npm run test:tutorial`, Node built-in test runner)
- Step/phase mapping covers Step 1 and Step 2 phases 1, 2, 3; bounds reject
  `step <= 0` / `phase <= 0`.
- Manifest schema validation: approval provenance required, duplicate IDs rejected,
  path traversal rejected, directory must match status.
- SHA-256 / byte-size integrity and tamper detection.
- All 10 locale bundles contain all 25 tutorial keys with placeholders intact and
  no encoding corruption.
- Tutorial copy defaults live in `src/OnboardingGate.jsx` so English never throws.

### SIT (automated / CI)
- Normal build gate fails when `src/generated/tutorialMedia.json` references a
  pending/rejected asset (tested in `tests/tutorial-media.test.mjs`).
- Build gate fails when unapproved media is dropped into `public/tutorial/`
  (tested).
- `npm run media:verify:release` fails with exit code 1 while staged assets are
  pending; passes after all assets are approved or rejected.
- `public/sw.js` approves-gating: `loadApprovedTutorialAssets()` reads only
  `status === "approved"` entries, cache name is versioned
  (`voltguard-pro-tutorial-<version>`), stale tutorial caches are deleted on
  activate, and fetch returns 404 for tutorial paths absent from the approved set.
- `dist/tutorial/` after build contains only `manifest.json` + approved assets.

### UAT (Playwright scenario checklist)
1. Clear onboarding keys → load app → Language Selection modal appears.
2. Select language (e.g. English) → T&C gate appears with version/effective date.
3. Check consent checkbox → Accept → Tutorial Step 1 renders localized title/body
   and fallback/approved visual; then Next → Step 2 phase 1 renders.
4. Advance phase 2, phase 3; start demo timer, verify countdown changes; pause →
   value stops changing; reset → `00:30`.
5. Finish via **Enter App** (or Skip/Close/Escape) → app dashboard/settings renders.
6. Reload page → tutorial does **not** reappear; `tutorial_completed_version` is
   `1.0.0`.
7. Settings → Open tutorial → TutorialModal opens over App; Escape closes it; App
   state remains mounted.
8. RTL check (`ar`/`fa`): document `dir="rtl"`, modal `dir="rtl"`, Arabic/Persian
   copy, mirrored navigation icons.
9. Reduced-motion emulation (`prefers-reduced-motion: reduce`): fallback visuals
   static, localized note shown, controls still work.
10. Offline reload after approval: approved tutorial image served from
    `voltguard-pro-tutorial-1.0.0` cache.

### Security / review checks
- Post-approval substitution: modify an approved staged or public file → `npm run
  media:verify` fails with hash mismatch (covered by unit/integrity test).
- Ensure no `dangerouslySetInnerHTML` or raw SVG `<img src="data:image/svg+xml">`
  exists in tutorial code; only generated approved raster paths are rendered.
- Verify CSP `media-src 'self'` / `img-src 'self'` compatibility (no blob/external
  media).
- Search onboarding/tutorial storage keys and confirm no PII fields are persisted
  (`tutorial_completed`, `tutorial_completed_version`, `voltguard_locale_selected`,
  existing consent hashes/timestamps only).
- Service Worker inspection in DevTools → Cache Storage: only
  `voltguard-pro-tutorial-1.0.0` contains approved assets; pending/rejected files
  never appear.

### Verified in this implementation
- Manual browser run on `http://localhost:5175/battery-timer/`:
  Language → Terms accept → Step 1 → Step 2 (all 3 phases) → demo timer
  start/pause/reset → Enter App → reload stays in App → Settings Open tutorial →
  modal reopens → Escape closes; Arabic locale renders RTL with localized copy.
- `npm run test:tutorial` → 11/11 passing.
- `npm run media:verify` passes normal gate; `npm run media:verify:release`
  intentionally blocks on 4 pending staged assets.
- `npm run build` succeeds after the media gate; `dist/` contains generated **no**
  unapproved tutorial media (only `public/tutorial/manifest.json` with zero approved
  assets and fallback visuals in the bundle).
