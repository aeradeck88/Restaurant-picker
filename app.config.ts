import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the app's settings. This adds the Google Maps SDK keys for store builds,
 * read from EAS environment variables so they never live in the code:
 *   eas env:create --name GOOGLE_MAPS_ANDROID_KEY ...   (and GOOGLE_MAPS_IOS_KEY)
 * Expo Go uses its own key, so local testing works without them.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    config: { ...config.android?.config, googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY ?? '' } },
  },
  ios: {
    ...config.ios,
    config: { ...config.ios?.config, googleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY ?? '' },
  },
});
