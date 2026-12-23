# Anime Clash on Android

The Android app is portrait-first, offline and solo-only. The website retains online rooms, the API and the admin editor. The two builds share the pages in app, the bot, components, the engine in socket-server/src/battleEngine and prisma/backup-db.json.

## Windows setup

1. Use Node 22 or later. Run `npm ci` in the project root after a fresh checkout.
2. Install [Android Studio](https://developer.android.com/studio) 2025.2.1 or newer. In SDK Manager install Android SDK Platform 36, Platform-Tools and Build-Tools 36. Accept the SDK licenses in Studio. Use Studio's bundled Gradle JDK. The project supplies its Gradle wrapper.
3. Run `npm run android:sync`, then `npm run android:open`. Let Studio sync the project and locate the SDK. For command-line builds, set ANDROID_HOME to the SDK directory if Studio has not written android/local.properties.
4. Test on a phone with USB debugging enabled or an Android virtual device running API 24 or later. Use Run in Studio, or run `npm run android:apk` from the project root. The debug APK goes to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Everyday changes

- Edit the original game files once. Use `npm run dev` and `npm run build` for the website.
- Run `npm run android:sync` after changes to refresh the native project. The script makes a temporary Next project under .android-web, exports static routes and snapshots roster stats and battle stats separately. No game server runs on the phone.
- The mobile build reads local images in public/images/fighters named by integer fighter ID, for example 1.webp. Supported extensions in preference order are webp, png, jpg, jpeg and avif. Existing local roster image paths also work. Remote-only entries get colored badges. The website keeps its original URLs.
- Run `npm run android:test` after sync for a portrait Chrome smoke test with external requests blocked. This tests the copied game assets, not Android WebView or the native launcher.
- Installed apps retain the data bundled at build time. Rebuild and install an update to ship roster edits or engine changes. Leave .android-web and android/app/src/main/assets/public untouched. Keep the android project under version control.
- The application ID is com.animeclash.arena. Confirm this ID and configure release signing before distribution. Keep signing credentials and keys out of Git.

[Capacitor 8 setup requirements](https://capacitorjs.com/docs/updating/8-0)
