# Polar Lights for Android

The Android app is a [Capacitor](https://capacitorjs.com) shell: a native Android app that loads
https://www.polarlights.io, so every website release reaches the app without a Play Store update.
Native features are added to the shell where the web can't do the job (saving photos to an album,
push notifications, Google Play Billing).

- App ID (package name): `io.polarlights.app` (permanent once uploaded to Google Play)
- `capacitor.config.ts`: the site URL, which hosts stay inside the app, splash and system bars
- `www/offline.html`: shown when the site can't be reached
- `assets/`: sources for the launcher icon and splash; regenerate with
  `npx @capacitor/assets@3.0.5 generate --android --iconBackgroundColor '#000000' --iconBackgroundColorDark '#000000' --splashBackgroundColor '#000000' --splashBackgroundColorDark '#000000'`
- `android/`: the Android Studio project

### Launch screen

- **Android 12 and later:** the system launch screen draws the ring in on the night-sky colour of the website's loading screen: the bright centre swells in and the ring traces itself around it (`res/drawable/splash_icon.xml`, animated by `splash_icon_animated.xml` and `res/animator/splash_*.xml`; background `splash_background` in `res/values/splash.xml`). The website's loading screen (`app/src/components/LaunchScreen.tsx`) puts its ring at the same place and size, so the hand-over doesn't jump: the aurora, stars and name then appear around it.
- **Android 7 to 11:** a full-screen still of the website's loading screen shows instead (`drawable*/splash.png`, and `assets/splash.png` / `splash-dark.png`). They are screenshots of `/en?launch=hold` with reduced motion at each image's size, so regenerate them the same way if the loading screen changes (not with the `@capacitor/assets` command above, which would replace them with a plain icon on black).
- **How long it stays:** until the website has drawn its first screen. The site calls `SplashScreen.hide()` from `app/src/components/NativeSplash.tsx`, and `www/offline.html` does the same when there's no connection. If neither reports in, the splash hides after 3 seconds and fades out over 0.25 seconds (`launchShowDuration` and `launchFadeOutDuration` in `capacitor.config.ts`).

## First run (Windows)

Needs Android Studio (with the Android SDK from its Standard setup), Node.js 22 LTS and Git.

1. Get the latest code: in Android Studio, **Git → Pull** (or `git pull` in the repository folder).
2. In a terminal (Android Studio's **Terminal** tab works), from the repository folder:

   ```
   cd mobile
   npm install
   npx cap sync android
   ```

3. In Android Studio, **File → Open** and choose the `mobile\android` folder (not the repository
   root). Let Gradle sync finish; accept any SDK component it offers to install.
4. Pick a device in the toolbar (an emulator from **Device Manager**, or your phone with USB
   debugging on) and press **Run ▶**.

After changing `capacitor.config.ts`, `www/` or the plugins, run `npx cap sync android` again.

## What works in the app now, and what's next

| Feature | Status |
| --- | --- |
| All pages, maps, globe, forecasts, alerts settings | Works (the live site) |
| Sign in with email and password | Works |
| Sign in with Google | Android's account picker (`GoogleSignInPlugin.java`), then Supabase `signInWithIdToken`. Needs Google switched on in Supabase, an Android OAuth client (package + SHA-1) and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` on Vercel. Apple sign-in is hidden in the app. |
| Location (Your sky) | Works (Android asks for permission) |
| Sky view camera | Paused: no camera permission, and `LongExposurePlugin.java` is not registered (see `MainActivity.java`). The web code (`SkyView.tsx`) stays for later. |
| Gallery: Save to Photos / Share | Works: saves into a **Polar Lights** album (Pictures/Polar Lights) and opens Android's share sheet (`PhotoLibraryPlugin.java`) |
| Push notifications | Works: Firebase Cloud Messaging (`@capacitor/push-notifications`; alert icon `ic_stat_aurora`, channel `aurora`, shown as a banner). Uses `android/app/google-services.json` (Firebase project io-polarlights-app), and on Vercel `FCM_SERVICE_ACCOUNT` (secret) and `NEXT_PUBLIC_APP_PUSH=1`. |
| Links to www.polarlights.io | Android App Links: the home page (alert emails), map, Sky, Alerts and gallery links open in the app (`AndroidManifest.xml` intent filter; `AppLinks.tsx` opens the page). Verified by `/.well-known/assetlinks.json`, from `ANDROID_PACKAGE_NAME` and `ANDROID_CERT_SHA256` on Vercel: the SHA-256 of the debug key (Run ▶ builds) and of Play's app signing key, comma-separated. Sign-in, checkout, dashboard and password reset stay in the browser. |
| Chaser subscription | Google Play Billing (`PlayBillingPlugin.java`, Play Billing Library 8). Needs the setup below, then `NEXT_PUBLIC_PLAY_BILLING=1` on Vercel. Until then, upgrading in the app shows that it isn't available in this version (Stripe can't be used for purchases inside a Google Play app). |

## Google Play Billing setup

The app sells the Chaser plan with Google Play Billing; the website keeps Stripe. A purchase is tagged
with the user's ID, checked and acknowledged by `/api/play/verify` (Google Play Developer API), and kept
current by Play's real-time developer notifications at `/api/play/rtdn`. Steps, once:

1. **Play Console:** create the app (`io.polarlights.app`) and upload a signed release (AAB) to the
   *Internal testing* track. Play only allows subscriptions once a build with billing has been uploaded.
2. **Subscription:** *Monetize → Products → Subscriptions → Create subscription*, product ID `chaser`.
   Chaser is sold yearly only: an auto-renewing base plan with ID `annual` (1 year, US$6.99), active,
   with local prices converted from the US price. The older `monthly` base plan (US$3.99) is
   deactivated; no one was subscribed to it. For the trial,
   the `annual` base plan has an offer (ours is `7-day-trial-annual`):
   *New customer acquisition*, eligibility *New customer never had this subscription*, one free-trial
   phase. The app finds the offer by its free phase and shows its length at checkout.
3. **API access:** in Google Cloud (project `io-polarlights-app`) enable the *Google Play Android
   Developer API* and create a service account (no Cloud roles needed) with a JSON key. In Play Console
   → *Users and permissions → Invite new users*, invite the service account's email with *View
   financial data* and *Manage orders and subscriptions* for this app. Put the whole JSON key in Vercel
   as `PLAY_SERVICE_ACCOUNT` (sensitive, production). Permission can take up to a day to start working.
4. **Notifications:** in Google Cloud Pub/Sub create a topic (e.g. `play-billing`), give
   `google-play-developer-notifications@system.gserviceaccount.com` the *Pub/Sub Publisher* role on it,
   and add a *push* subscription to `https://www.polarlights.io/api/play/rtdn?token=SECRET`, where
   SECRET is a long random string also saved in Vercel as `PLAY_RTDN_TOKEN` (sensitive). In Play Console
   → *Monetize → Monetization setup*, enter the topic name and send a test notification.
5. **Testers:** Play Console → *Settings → License testing*: add the Google accounts that test purchases
   (they're never charged; renewals happen every few minutes).
6. **Switch on:** set `NEXT_PUBLIC_PLAY_BILLING=1` in Vercel and redeploy.

**Managing a Play subscription in the app.** Account → Billing shows the plan and its renewal date, and
*Cancel subscription* stops renewal from inside the app: `POST /api/play/cancel` calls
`purchases.subscriptionsv2.cancel` with `USER_REQUESTED_STOP_RENEWALS`, so the member keeps Chaser to the end
of the paid period. This needs the service account's *Manage orders and subscriptions* permission (step 3).
Google has no API for turning renewal back on or changing the payment method, so those two links open the
subscription's page in Google Play.
