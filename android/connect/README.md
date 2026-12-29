# OnWatch Connect for Android

This standalone launcher uses the device browser and Custom Tabs so that Cloudflare Access can reuse the browser's verified session. It has no network, file or device permissions and does not read local OnWatch records. The package com.thawthorne.onwatch.connect is separate from the original APK. Keep both installed to retain local drafts.

Build from the repository root with JDK 21 and Android 35 SDK build tools. Set BT to the build-tools directory, PLATFORM to the absolute android.jar path and SIGNING_DIR to a protected directory with release.p12 and a password file named password. Run sh android/connect/build.sh. Keep the signing material private and outside source control. Use the same signing certificate for subsequent releases and increment the manifest version code.
