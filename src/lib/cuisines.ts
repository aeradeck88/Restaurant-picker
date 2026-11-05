// Google Places "Table A" food types we expose as cuisine filters.
export const CUISINES: { type: string; label: string }[] = [
  { type: 'american_restaurant', label: 'American' },
  { type: 'barbecue_restaurant', label: 'BBQ' },
  { type: 'breakfast_restaurant', label: 'Breakfast' },
  { type: 'brunch_restaurant', label: 'Brunch' },
  { type: 'cafe', label: 'Café' },
  { type: 'chinese_restaurant', label: 'Chinese' },
  { type: 'fast_food_restaurant', label: 'Fast food' },
  { type: 'french_restaurant', label: 'French' },
  { type: 'greek_restaurant', label: 'Greek' },
  { type: 'hamburger_restaurant', label: 'Burgers' },
  { type: 'indian_restaurant', label: 'Indian' },
  { type: 'italian_restaurant', label: 'Italian' },
  { type: 'japanese_restaurant', label: 'Japanese' },
  { type: 'korean_restaurant', label: 'Korean' },
  { type: 'mediterranean_restaurant', label: 'Mediterranean' },
  { type: 'mexican_restaurant', label: 'Mexican' },
  { type: 'middle_eastern_restaurant', label: 'Middle Eastern' },
  { type: 'pizza_restaurant', label: 'Pizza' },
  { type: 'ramen_restaurant', label: 'Ramen' },
  { type: 'sandwich_shop', label: 'Sandwiches' },
  { type: 'seafood_restaurant', label: 'Seafood' },
  { type: 'steak_house', label: 'Steak' },
  { type: 'sushi_restaurant', label: 'Sushi' },
  { type: 'thai_restaurant', label: 'Thai' },
  { type: 'vegan_restaurant', label: 'Vegan' },
  { type: 'vegetarian_restaurant', label: 'Vegetarian' },
  { type: 'vietnamese_restaurant', label: 'Vietnamese' },
];

const LABELS = Object.fromEntries(CUISINES.map((c) => [c.type, c.label]));

export function cuisineLabel(type: string | null | undefined): string {
  if (!type) return 'Restaurant';
  if (LABELS[type]) return LABELS[type];
  const t = type.replace(/_restaurant$/, '').replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** The most specific cuisine type in a place's type list. */
export function mainCuisine(types: string[], primary?: string | null): string | null {
  if (primary && primary !== 'restaurant' && primary !== 'food') return primary;
  return types.find((t) => LABELS[t]) ?? types.find((t) => t.endsWith('_restaurant')) ?? primary ?? null;
}

export function priceLabel(level: number | null | undefined): string {
  if (level == null) return '';
  if (level === 0) return 'Free';
  return '$'.repeat(level);
}

export const DIET_LABELS: Record<string, string> = {
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  gluten_free: 'Gluten-free',
  halal: 'Halal',
  kosher: 'Kosher',
  dairy_free: 'Dairy-free',
  nut_free: 'Nut-free',
  doordash: 'On DoorDash',
};
