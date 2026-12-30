import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Platform, View } from 'react-native';
import MapView, { Callout, Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import { ThemedText } from '@/components/themed-text';
import { Empty } from '@/components/ui';
import { Brand } from '@/constants/theme';
import { activityInfo } from '@/lib/activities';
import { cuisineLabel, mainCuisine } from '@/lib/cuisines';
import { remember } from '@/lib/place-cache';
import type { Kind, Restaurant } from '@/lib/types';
import { useData, useKind } from '@/providers/data';

/** Current Explore results on a Google map (Google's terms: Places data on a map must be a Google map). */
export default function MapScreen() {
  const { kind = 'food' } = useLocalSearchParams<{ kind?: Kind }>();
  const d = useData();
  const k = useKind(kind);
  const pins = useMemo(() => k.filtered.filter((r) => r.lat != null && r.lng != null).slice(0, 150), [k.filtered]);

  const region = useMemo(() => {
    const pts = pins.map((r) => ({ lat: r.lat!, lng: r.lng! }));
    if (d.origin && !d.area) pts.push(d.origin);
    if (!pts.length) return null;
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta: Math.max((maxLat - minLat) * 1.3, 0.02),
      longitudeDelta: Math.max((maxLng - minLng) * 1.3, 0.02),
    };
  }, [pins, d.origin, d.area]);

  if (Platform.OS === 'web') return <Empty icon="map-outline" title="Maps work in the phone app" />;
  if (!region) return <Empty mo="shrugging" title="Nothing to map yet" body="Search on Explore first." />;

  const open = (r: Restaurant) => {
    remember(r);
    router.push({ pathname: '/place/[id]', params: { id: r.id, kind } });
  };

  return (
    <View style={{ flex: 1 }}>
      <MapView style={{ flex: 1 }} provider={PROVIDER_GOOGLE} initialRegion={region} showsUserLocation={!d.area} showsMyLocationButton>
        {pins.map((r) => (
          <Marker key={r.id} coordinate={{ latitude: r.lat!, longitude: r.lng! }} pinColor={Brand.acorn}>
            <Callout onPress={() => open(r)}>
              <View style={{ maxWidth: 220, padding: 4 }}>
                <ThemedText type="smallBold" style={{ color: '#24160D' }}>
                  {r.name}
                </ThemedText>
                <ThemedText type="small" style={{ color: '#5c4636' }}>
                  {kind === 'fun' ? activityInfo(r).label : cuisineLabel(mainCuisine(r.types, r.primaryType))}
                  {r.rating ? ` · ${r.rating.toFixed(1)}★` : ''} · tap for details
                </ThemedText>
              </View>
            </Callout>
          </Marker>
        ))}
      </MapView>
    </View>
  );
}
