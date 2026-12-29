# Building the phone app

There are two copies of the same app. They differ in one line, `mobile/src/lib/channel.ts`:

| Copy | `CHANNEL` | Goes to | Discount alerts |
|---|---|---|---|
| APK | `site-download` | `/app` on the website | yes |
| AAB, iPhone | `store` | Google Play, App Store | never, the stores do not allow them |

The repository always keeps `store`. Change the line in the build folder only, before building the APK.
Raise `version`, `versionCode` and `buildNumber` in `mobile/app.json` for every build people receive.

To put a new APK on the website: copy it to the path in `APP_APK_FILE` on the server, set
`APP_LATEST_VERSION` in `.env`, and restart the site. To make older copies ask for the update, set
`APP_MIN_VERSION` too.
