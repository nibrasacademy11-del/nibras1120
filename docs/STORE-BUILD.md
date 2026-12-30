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

## iPhone

- **Trying it without a Mac:** push the code to the branch `iphone-try`. GitHub builds the app on a Mac
  and opens it on the smallest and the largest pretend iPhone, with the made-up data of
  `tools/seed-demo.js`. The pictures come back on the branch `iphone-pictures`
  (`.github/workflows/iphone-try.yml`, tours in `.github/iphone`).
- **Real iPhones:** needs the Apple Developer account and an Expo account. In `mobile/`:
  `npx eas-cli build --platform ios --profile production`, then `npx eas-cli submit --platform ios`;
  the build shows in TestFlight. Raise `ios.buildNumber` in `app.json` every time.
- **Alerts:** in the Apple account make a key with "Apple Push Notifications service", put the `.p8` file
  on the server in `/home/nibras/private`, and set `APNS_KEY_FILE`, `APNS_KEY_ID` and `APNS_TEAM_ID` in
  `.env`. Until then an iPhone asks for its alerts by itself.
- **After it is in the store:** set `APP_STORE_URL` in the server's `.env`.
- Sheets are drawn inside the app on an iPhone (`mobile/src/kit/sheet-host.tsx`), because an iPhone shows
  one window at a time. To see that in a browser build: `EXPO_PUBLIC_SHEETS=inside`.
