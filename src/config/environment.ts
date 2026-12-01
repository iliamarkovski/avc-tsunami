const isDev = import.meta.env.IS_DEV;

export const environment = {
  firebase: {
    apiKey: isDev ? import.meta.env.VITE_FIREBASE_API_DEV : import.meta.env.VITE_FIREBASE_API,
    authDomain: isDev ? import.meta.env.VITE_FIREBASE_DOMAIN_DEV : import.meta.env.VITE_FIREBASE_DOMAIN,
    projectId: isDev ? import.meta.env.VITE_FIREBASE_PROJECT_ID_DEV : import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: isDev
      ? import.meta.env.VITE_FIREBASE_STORAGE_BUCKET_DEV
      : import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: isDev
      ? import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID_DEV
      : import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: isDev ? import.meta.env.VITE_FIREBASE_APP_ID_DEV : import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: isDev
      ? import.meta.env.VITE_FIREBASE_MEASUREMENT_ID_DEV
      : import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
  },
  firebaseVapidKey: isDev ? import.meta.env.VITE_FIREBASE_VAPID_KEY_DEV : import.meta.env.VITE_FIREBASE_VAPID_KEY,
  resetWatchwordUrl: isDev ? import.meta.env.VITE_RESET_WATCHWORD_URL_DEV : import.meta.env.VITE_RESET_WATCHWORD_URL,
  superAdminId: isDev ? import.meta.env.VITE_SUPER_ADMIN_ID_DEV : import.meta.env.VITE_SUPER_ADMIN_ID,
  defaultHallId: isDev ? import.meta.env.VITE_DEFAULT_HALL_ID_DEV : import.meta.env.VITE_DEFAULT_HALL_ID,
};
