import { activityInfo } from './activities';
import { AFFILIATE } from './config';
import type { Kind, Place } from './types';

export type Offer = { id: string; label: string; icon: 'bicycle' | 'car' | 'film' | 'ticket' | 'compass'; url: string; partner: boolean };

const wrap = (base: string, dest: string) => (base ? `${base}${base.includes('?') ? '&' : '?'}u=${encodeURIComponent(dest)}` : dest);

/**
 * Booking / ordering links for a place. When an affiliate ID is set the link earns a commission;
 * otherwise it's a plain link, so the button is useful either way.
 */
export function offersFor(p: Place, kind: Kind): Offer[] {
  const q = encodeURIComponent(p.name);
  const city = p.address.split(',').slice(-2, -1)[0]?.trim() ?? '';
  const out: Offer[] = [];

  if (p.event?.url) {
    out.push({ id: 'tickets', label: 'Get tickets', icon: 'ticket', url: wrap(AFFILIATE.ticketmaster, p.event.url), partner: !!AFFILIATE.ticketmaster });
    return out;
  }

  if (kind === 'food') {
    out.push({
      id: 'doordash',
      label: 'DoorDash',
      icon: 'bicycle',
      url: wrap(AFFILIATE.doordash, `https://www.doordash.com/search/store/${q}/`),
      partner: !!AFFILIATE.doordash,
    });
    out.push({
      id: 'ubereats',
      label: 'Uber Eats',
      icon: 'car',
      url: wrap(AFFILIATE.ubereats, `https://www.ubereats.com/search?q=${q}`),
      partner: !!AFFILIATE.ubereats,
    });
    return out;
  }

  const key = activityInfo(p).key;
  if (key === 'movie_theater') {
    out.push({
      id: 'fandango',
      label: 'Showtimes',
      icon: 'film',
      url: wrap(AFFILIATE.fandango, `https://www.fandango.com/search?q=${q}`),
      partner: !!AFFILIATE.fandango,
    });
  } else if (['amusement_park', 'water_park', 'zoo', 'aquarium', 'museum', 'observation_deck', 'historical_landmark', 'national_park', 'adventure_sports_center', 'off_roading_area'].includes(key)) {
    const dest = `${p.name} ${city}`.trim();
    if (AFFILIATE.getyourguide) {
      out.push({
        id: 'gyg',
        label: 'Tickets & tours',
        icon: 'compass',
        url: `https://www.getyourguide.com/s/?q=${encodeURIComponent(dest)}&partner_id=${AFFILIATE.getyourguide}`,
        partner: true,
      });
    } else {
      out.push({
        id: 'viator',
        label: 'Tickets & tours',
        icon: 'compass',
        url: `https://www.viator.com/searchResults/all?text=${encodeURIComponent(dest)}${AFFILIATE.viator ? `&pid=${AFFILIATE.viator}&mcid=42383&medium=link` : ''}`,
        partner: !!AFFILIATE.viator,
      });
    }
  }
  return out;
}
