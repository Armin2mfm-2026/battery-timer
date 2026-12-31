# Native iOS and Android apps

The PWA and native apps use the same React source in `src/`. Capacitor packages
the production web build in `dist/` into the native projects; native code should
be limited to platform integrations and project configuration.

## Requirements

- Node.js supported by Capacitor 8 and npm.
- Android Studio with its Android SDK and a compatible JDK to build Android.
- macOS with Xcode to build and sign iOS.

Capacitor 8 targets current platform toolchains. Check the Capacitor platform
requirements before upgrading Xcode, Android Gradle Plugin, or the SDK.
The generated Android project currently uses minimum SDK 24 and compile/target
SDK 36; the iOS deployment target is 15.0.

## Build and sync

After changing shared React code, run:

```sh
npm run build:native
```

This builds the shared source using relative asset paths and runs `cap sync` for
both native projects. To sync only one platform, use `npm run sync:android` or
`npm run sync:ios`. Open the generated projects with `npm run open:android` or
`npm run open:ios`, then build, sign, and distribute them using the respective
platform tooling.

The shared artwork in `assets/logo.png` is used to generate native app icons
and splash screens. Regenerate those assets after changing the artwork with
`npm run assets:native`.

The PWA continues to use `npm run build` and its deployment workflow. A native
store release is a separate signed binary, so changes do not appear in already
installed store apps until the updated iOS/Android builds are released and users
install those updates. This is required by the app stores; there is no silent
web-code update mechanism for the native binaries.

## Offline label OCR

The build scripts copy the Tesseract worker, WebAssembly core, and English
trained-data model from the installed npm dependencies into the app assets.
They are bundled locally, so label scanning does not depend on a third-party
CDN. Native builds use the uncompressed model filename expected by Android's
asset packaging; PWA builds retain the smaller gzip model. `public/ocr/` is
generated during builds and should not be committed.

For the recognized Amazon Basics AAA NiMH label, if OCR misses the tiny
capacity print after identifying the brand, size, and chemistry, the app
suggests 850 mAh and explicitly asks the user to verify it against the label.
Charger scans also retry a rotated, contrast-sharpened label crop and convert
explicit output ratings in amps to milliamps. Slot count is left for the user
to enter when it is not printed on the label.

## Release checklist

1. Update `version` in `package.json` and `package-lock.json`.
2. Add the user-facing summary and bullet-point changes for that version to
   `APP_RELEASE_HISTORY` in `src/config/appReleases.js`, and update
   `public/app-version.json`. The settings page reads its version history from
   this file.
3. Run `node scripts/sync-native-version.mjs` to map the package version to
   Android's `versionName`/`versionCode` and iOS's `MARKETING_VERSION`/
   `CURRENT_PROJECT_VERSION`. The build number is calculated as
   `major * 1,000,000 + minor * 1,000 + patch`.
4. Build and sync with `npm run build:native`.
5. Build and test both native projects, sign, and upload the release binaries.
6. Deploy the PWA and the version manifest from the same release.

The PWA checks `public/app-version.json` on its own origin. Native builds need
`VITE_APP_UPDATE_MANIFEST_URL` set to the publisher's HTTPS manifest URL before
building; ensure that endpoint permits cross-origin reads if hosted on a
different origin. The app checks at launch and when it returns to the foreground.
When a higher version is found, it shows a dismissible update banner. The update
action reloads the PWA or opens the configured native store link. If notifications
are enabled and permitted, the app also sends a local device notification. This
is not remote push delivery; remote push requires a separately configured push
provider and backend.

Native timer-completion notifications are scheduled with the operating system
when a timer starts, so they can appear in the system notification center while
the app is backgrounded or the screen is locked. Users must grant notification
permission and leave notifications enabled. Android may still delay inexact
alarms due to device power policies. A browser/PWA cannot schedule a local
notification after its page is suspended; background PWA delivery requires a
remote push service and backend.

Set `VITE_IOS_APP_STORE_URL` and `VITE_ANDROID_PLAY_STORE_URL` to the published
store listing URLs before building store binaries. Until then, the update action
uses store search links. Replace `com.voltguardpro.batterytimer` in
`capacitor.config.json` with the publisher-owned application ID before the first
store submission; changing it after publication creates a different app. Set
the iOS team/signing and Android release signing configuration in their native
IDE projects before distribution.

## Contact, payment, and external links

Client-visible URLs and contact details are centralized in `src/config/links.js`.
Copy `.env.example` to `.env.local` and set the `VITE_*` values for a deployment;
Vite embeds these values at build time, so rebuild and sync native apps after
changing them. Do not put secret keys or private credentials in these variables.
The ShareTheMeal button opens its campaign page; Revolut and cryptocurrency
options are configured for VoltGuard Pro support. Replace example contact
details, payment destinations, and wallet addresses with publisher-owned values
before release.

## Platform limitations

The native project folders can be generated and synced on Windows, but Android
builds require Android Studio/SDK and Java. iOS builds, signing, simulators, and
device testing require macOS and Xcode. These tools were not available in the
Windows environment used to create the project scaffolds.
