import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { IS_EXPO_GO, PLUS } from '@/lib/config';
import { useAuth } from './auth';

type Purchases = typeof import('react-native-purchases').default;
type Pkg = import('react-native-purchases').PurchasesPackage;

export type PlusOption = { id: string; title: string; price: string; period: string; pkg: Pkg };

type PlusState = {
  /** Plus can be bought in this build (keys set, real build) */
  available: boolean;
  isPlus: boolean;
  options: PlusOption[];
  buy: (o: PlusOption) => Promise<boolean>;
  restore: () => Promise<boolean>;
};

const Ctx = createContext<PlusState>({ available: false, isPlus: false, options: [], buy: async () => false, restore: async () => false });

const KEY = Platform.select({ ios: PLUS.iosKey, android: PLUS.androidKey, default: '' });

function sdk(): Purchases | null {
  if (!KEY || IS_EXPO_GO || Platform.OS === 'web') return null;
  try {
    return require('react-native-purchases').default as Purchases;
  } catch {
    return null;
  }
}

const PERIOD: Record<string, string> = { MONTHLY: 'month', ANNUAL: 'year', WEEKLY: 'week', LIFETIME: 'forever' };

export function PlusProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const [isPlus, setIsPlus] = useState(false);
  const [options, setOptions] = useState<PlusOption[]>([]);
  const P = sdk();

  const apply = useCallback((info: { entitlements: { active: Record<string, unknown> } }) => {
    setIsPlus(!!info.entitlements.active[PLUS.entitlement]);
  }, []);

  useEffect(() => {
    if (!P || !userId) return;
    let alive = true;
    (async () => {
      try {
        if (!(await P.isConfigured())) P.configure({ apiKey: KEY!, appUserID: userId });
        else await P.logIn(userId);
        P.addCustomerInfoUpdateListener(apply);
        apply(await P.getCustomerInfo());
        const off = await P.getOfferings();
        if (!alive) return;
        setOptions(
          (off.current?.availablePackages ?? []).map((pkg) => ({
            id: pkg.identifier,
            title: pkg.product.title,
            price: pkg.product.priceString,
            period: PERIOD[pkg.packageType] ?? '',
            pkg,
          })),
        );
      } catch (e) {
        if (__DEV__) console.warn('Plus setup failed', e);
      }
    })();
    return () => {
      alive = false;
      P.removeCustomerInfoUpdateListener(apply);
    };
  }, [P, userId, apply]);

  const buy = useCallback(
    async (o: PlusOption) => {
      if (!P) return false;
      try {
        const res = await P.purchasePackage(o.pkg);
        apply(res.customerInfo);
        return !!res.customerInfo.entitlements.active[PLUS.entitlement];
      } catch (e) {
        if ((e as { userCancelled?: boolean }).userCancelled) return false;
        throw e;
      }
    },
    [P, apply],
  );

  const restore = useCallback(async () => {
    if (!P) return false;
    const info = await P.restorePurchases();
    apply(info);
    return !!info.entitlements.active[PLUS.entitlement];
  }, [P, apply]);

  return <Ctx.Provider value={{ available: !!P && options.length > 0, isPlus, options, buy, restore }}>{children}</Ctx.Provider>;
}

export const usePlus = () => useContext(Ctx);
