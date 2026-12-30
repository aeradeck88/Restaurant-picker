import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Everything that changes between "testing" and "live" in one place.
 * IDs here are public identifiers (safe to ship), not secrets.
 */

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

/** Expo Go can't load ad or purchase native code. */
export const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const SUPPORT_EMAIL = 'squirrelsnesthq@gmail.com';

/** Public pages the stores require (one page, share it publicly before submitting). */
const LEGAL = 'https://claude.ai/artifact/KiUAigJsTXvKyrvx3bcaEj';
export const LINKS = {
  privacy: `${LEGAL}#privacy`,
  terms: `${LEGAL}#terms`,
  support: `${LEGAL}#support`,
  deleteAccount: `${LEGAL}#delete`,
};

// ───────────── ads (AdMob) ─────────────
// Google's official TEST unit IDs until the AdMob account exists. Replace with real banner unit IDs.
export const ADS = {
  enabled: true,
  bannerUnitId: Platform.select({
    ios: 'ca-app-pub-3940256099942544/2435281174',
    android: 'ca-app-pub-3940256099942544/9214589741',
    default: '',
  }),
  /** set false once real unit IDs are in */
  testMode: true,
};

// ───────────── Eeny Meeny Plus (RevenueCat) ─────────────
// Public SDK keys from RevenueCat → Project → API keys. Empty = Plus hidden.
export const PLUS = {
  iosKey: '',
  androidKey: '',
  entitlement: 'plus',
  freeGroupLimit: 2,
  freeEventDays: 7,
  plusEventDays: 30,
};

// ───────────── affiliate programs ─────────────
// Fill in once each program approves you. Empty = plain links (still work, just don't earn).
export const AFFILIATE = {
  doordash: '', // Impact tracking link base, e.g. https://doordash.sjv.io/XXXX
  ubereats: '', // Uber Eats affiliate link base
  fandango: '', // Fandango affiliate link base
  viator: '', // Viator partner id (pid)
  getyourguide: '', // GetYourGuide partner_id
  ticketmaster: '', // Impact tracking link base for Ticketmaster
};
