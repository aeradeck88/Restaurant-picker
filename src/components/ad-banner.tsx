import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { adsLib, adsPersonalized, startAds } from '@/lib/ads';
import { ADS } from '@/lib/config';
import { usePlus } from '@/providers/plus';

/** One small banner. Hidden for Plus members, in Expo Go, and until consent allows ads. */
export function AdBanner() {
  const { isPlus } = usePlus();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const A = adsLib();

  useEffect(() => {
    if (A && !isPlus) startAds().then(setReady);
  }, [A, isPlus]);

  if (!A || isPlus || !ready || failed) return null;
  const unit = ADS.testMode ? A.TestIds.ADAPTIVE_BANNER : ADS.bannerUnitId!;
  return (
    <View style={{ alignItems: 'center', marginVertical: 4 }}>
      <A.BannerAd
        unitId={unit}
        size={A.BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{ requestNonPersonalizedAdsOnly: !adsPersonalized() }}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}
