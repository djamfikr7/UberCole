/**
 * app.config.js — Dynamic Expo config (takes precedence over app.json).
 *
 * Injects the Google Maps SDK for Android API key from the environment at
 * prebuild/build time, so the key is never committed to source control.
 * The key must be app-restricted (com.ubercole.driver) in Google Cloud Console.
 *
 *   GOOGLE_API_KEY       → server key (reused for Android Maps SDK in dev)
 *   GOOGLE_MAPS_WEB_KEY  → browser key (unused on Android; kept for parity)
 */
module.exports = ({ config }) => {
  const apiKey =
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_MAPS_WEB_KEY ||
    '';

  return {
    ...config,
    android: {
      ...(config.android || {}),
      config: {
        ...((config.android && config.android.config) || {}),
        googleMaps: {
          apiKey,
        },
      },
    },
  };
};
