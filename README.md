# Restaurant Picker

Find every restaurant around you, filter it down, and let the app (or your group) pick.

**Stack:** Expo SDK 58 (React Native, Expo Router) · Supabase (auth, Postgres, realtime, edge function) · Google Places API (New)

## Features

- **Explore** – every restaurant within 1–25 mi of you, or in any typed area. Sort by distance, rating, name.
- **Filters** – cuisine, price ($–$$$$), open now, delivers / on DoorDash, dietary (vegetarian, vegan, gluten-free, halal, kosher, dairy-free, nut-free), minimum rating. Filtering is local, so changing filters costs no API calls.
- **Pick for me** – four modes:
  - *Surprise me* – random from whatever matches
  - *Somewhere new* – never-visited places
  - *Old reliable* – favorites, 4★+ places, or places you keep going back to
  - *New, but my style* – unvisited places scored against your history (cuisine affinity, usual price, rating)
- **Groups** – create a group, share a 6-character code, then vote 👍/👎 on 8 options live, or let it pick one at random.
- **History** – every visit, per-place rollup, ratings, favorites.
- **Community tags** – Google has no DoorDash or vegan/gluten-free data, so users vote yes/no on each place. Filters use the majority.

## Layout

```
src/app/            screens (Expo Router)
  (tabs)/           Explore, Pick, Groups, History, Me
  place/[id].tsx    restaurant detail, log visit, tags
  group/[id].tsx    group voting
  filters.tsx       filter modal
  sign-in.tsx       email one-time code sign-in
src/lib/            api, picker logic, filters, groups
src/providers/      auth + data context
supabase/
  migrations/       schema + row level security
  functions/places/ Google Places proxy (keeps the API key server-side)
```

## One-time setup

You do the account/key steps yourself; nothing secret lives in this repo.

### 1. Supabase
1. Create a project at supabase.com.
2. Install the CLI (`npm i -g supabase`), then from this folder:
   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```
3. **Auth → Email templates → Magic Link**: include `{{ .Token }}` in the body so users get a 6-digit code (the app signs in with the code, no links).
4. The production project URL and publishable key are baked into `src/lib/supabase.ts`. Use `.env` only to point at a different project.

### 2. Google Places
1. In Google Cloud Console, create a project, enable **Places API (New)**, and create an API key restricted to that API.
2. Set a budget alert on the billing account.
3. Store the key as a Supabase secret and deploy the function:
   ```bash
   supabase secrets set GOOGLE_PLACES_API_KEY=<your key>
   supabase functions deploy places
   ```

One search = up to 3 Text Search calls (60 places). Photos load only on the detail screen.

### 3. Run it
```bash
npm install
npx expo start
```
Scan the QR code with Expo Go on your phone.

## Shipping to the stores

Builds run in Expo's cloud (EAS), so no Mac is needed for iOS.

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure      # sets bundle id / package name
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

Needs an Apple Developer account and a Google Play Console account. Both stores require a privacy policy URL (the app collects email, location while in use, and visit history).
