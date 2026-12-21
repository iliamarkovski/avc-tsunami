# React + TypeScript + Vite

## Firestore security rules

The default Firestore policy denies access unless a user is signed in. Admin-only writes are checked against the `isAdmin` or `isSuperAdmin` fields in `users/{uid}`. Users can update only their own event response; profile image updates are limited to their own member record.

The `members` collection is intentionally readable without authentication because the account-registration form needs the roster before sign-in. Firestore rules cannot hide selected fields from documents returned by a read, so all fields in these member documents are public. To remove this exception, move registration roster lookup to a trusted backend endpoint.

Deploy the rules with `firebase deploy --only firestore:rules --project <firebase-project-id>` after selecting the intended Firebase project.

## Event loading and Firestore reads

The homepage queries events with `dateTime >=` the start of the current local day. The cutoff updates at midnight and when the app resumes, so yesterday's events do not remain in the live query. Full event history is still available in the admin management pages, and attendance reports retain their selected-month queries.

Past matches are fetched only after opening **Архив**, using a one-time query with `dateTime <` today's cutoff, rather than a live subscription. Results are cached in memory per user, competition, and day for five minutes; reopening a fresh archive does not fetch it again. Archives do not refetch automatically on window focus or reconnection.

Each cold start still reads the matching event documents and the roster, users, teams, halls, and version needed by the UI. Firestore counts document reads, not just network requests; initial listener snapshots and subsequent document changes contribute to usage. Fresh notification status is reused for one minute between menu openings. Calendar links use explicit plain-text titles so the startup bundle does not need React's server renderer.

Run data-loading and notification regression tests with `node --test tests/eventLoading.test.cjs tests/pushNotifications.test.cjs`.

## Push notifications

Signed-in users can enable push notifications with the **Известия** switch in the account menu, directly below **Присъствия**. Enabling the switch requests the browser or device's notification permission. Notifications are sent only to devices that opt in: training and IVL events go to all opted-in users, while Volley Mania events go only to users linked to a member record.

The homepage also shows signed-in users a reminder with an enable button when notifications are off. The last confirmed setting is cached per user in local storage so the menu switch appears without a status loader on subsequent visits, while the app refreshes the subscription status in the background. Browser permission remains authoritative; signing out clears the local cache.

New-event and event-update notifications link to `/?source=push#event-<collection>-<eventId>`. Event cards use the matching HTML ID and scroll into view after rendering below the sticky header, without a highlight. When the saved view is tabs, it automatically opens the event's category and saves that tab selection in local storage without changing the preferred view. The link is retained through sign-in. Foreground messages also display a device notification. Notification clicks focus an existing app window and ask its router to navigate without a page reload or restarting all Firestore listeners. Repeated clicks on the same event also select its tab and scroll again. An acknowledgment confirms the router handled the click; older or still-loading pages fall back to a full navigation. With no existing window, the notification opens the event URL. Cancellation notifications open the homepage because the deleted event no longer has a card.

Run notification regression tests with `node --test tests/pushNotifications.test.cjs`.

To enable push notifications in a Firebase project:

1. Enable Firebase Cloud Messaging and create a Web Push certificate in **Project settings → Cloud Messaging**.
2. Set `VITE_FIREBASE_VAPID_KEY` (and `VITE_FIREBASE_VAPID_KEY_DEV` for the development Firebase project) to the corresponding public key in the frontend build environment, then rebuild and deploy the app.
3. Deploy the Cloud Functions with `firebase deploy --only functions --project <firebase-project-id>`. The Firebase CLI must be installed and authenticated, and the project must be on the Blaze plan.
4. Users must open the app, sign in, and enable notifications on each device. On iOS/iPadOS, the app must be installed on the Home Screen.
The app's web service worker uses the public Firebase web-app configuration and Firebase Messaging's compat scripts. Push permissions are device/browser-specific. The Cloud Functions keep device tokens in the `pushSubscriptions` collection; Firestore rules should deny client reads and writes to that collection because only the Functions need access to it.
The app's web service worker uses the public Firebase web-app configuration and Firebase Messaging's compat scripts. Push permissions are device/browser-specific. The Cloud Functions keep device tokens in the `pushSubscriptions` collection; Firestore rules should deny client reads and writes to that collection because only the Functions need access to it.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type aware lint rules:

- Configure the top-level `parserOptions` property like this:

```js
export default tseslint.config({
  languageOptions: {
    // other options...
    parserOptions: {
      project: ['./tsconfig.node.json', './tsconfig.app.json'],
      tsconfigRootDir: import.meta.dirname,
    },
  },
})
```

- Replace `tseslint.configs.recommended` to `tseslint.configs.recommendedTypeChecked` or `tseslint.configs.strictTypeChecked`
- Optionally add `...tseslint.configs.stylisticTypeChecked`
- Install [eslint-plugin-react](https://github.com/jsx-eslint/eslint-plugin-react) and update the config:

```js
// eslint.config.js
import react from 'eslint-plugin-react'

export default tseslint.config({
  // Set the react version
  settings: { react: { version: '18.3' } },
  plugins: {
    // Add the react plugin
    react,
  },
  rules: {
    // other rules...
    // Enable its recommended rules
    ...react.configs.recommended.rules,
    ...react.configs['jsx-runtime'].rules,
  },
})
```
