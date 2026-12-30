import { Platform } from 'react-native';

import { ADS, IS_EXPO_GO } from './config';

type AdsLib = typeof import('react-native-google-mobile-ads');

let lib: AdsLib | null | undefined;
/** The ads SDK, or null in Expo Go / web / when ads are off. */
export function adsLib(): AdsLib | null {
  if (lib !== undefined) return lib;
  try {
    lib = ADS.enabled && !IS_EXPO_GO && Platform.OS !== 'web' ? (require('react-native-google-mobile-ads') as AdsLib) : null;
  } catch {
    lib = null;
  }
  return lib;
}

let started: Promise<boolean> | null = null;
let personalized = false;

/**
 * Consent first (Google's UMP form where the law needs it, then Apple's tracking prompt on iOS),
 * then start the SDK. Returns whether ads may be requested.
 */
export function startAds(): Promise<boolean> {
  started ??= (async () => {
    const A = adsLib();
    if (!A) return false;
    try {
      const consent = await A.AdsConsent.gatherConsent();
      if (!consent.canRequestAds) return false;
      if (Platform.OS === 'ios') {
        const att = require('expo-tracking-transparency') as typeof import('expo-tracking-transparency');
        const { granted } = await att.requestTrackingPermissionsAsync();
        personalized = granted;
      } else {
        const choices = await A.AdsConsent.getUserChoices();
        personalized = choices.selectPersonalisedAds !== false;
      }
      await A.default().initialize();
      return true;
    } catch (e) {
      if (__DEV__) console.warn('Ads start failed', e);
      return false;
    }
  })();
  return started;
}

export const adsPersonalized = () => personalized;

/** Opens Google's "privacy options" form (required to be reachable where consent applies). */
export async function showAdPrivacyOptions(): Promise<boolean> {
  const A = adsLib();
  if (!A) return false;
  try {
    const info = await A.AdsConsent.getConsentInfo();
    if (info.privacyOptionsRequirementStatus !== A.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED) return false;
    await A.AdsConsent.showPrivacyOptionsForm();
    return true;
  } catch {
    return false;
  }
}
