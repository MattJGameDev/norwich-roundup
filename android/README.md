# Norwich Round-Up for Android
Shows the web app in `../site` as an Android app, so changes to the web app appear here without a new APK. It needs its own update only when something in this folder changes.

Build with `gradle testReleaseUnitTest assembleRelease`. Updates install over the old app only if they're signed with the same key: put `norwich.jks` and `keystore.properties` in this folder. Neither belongs on GitHub.
