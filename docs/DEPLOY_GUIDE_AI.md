# Deploy Guide (PT-BR & EN-US Bilingual Production)

Order of deployment: **1. Supabase → 2. Vercel (Web + Protected API) → 3. Google Play Store**

## Step 1 — Supabase (Database, Auth & Storage — Free Tier)
1. Create a free project at https://supabase.com.
2. Open **SQL Editor**, paste and run `supabase/schema.sql` (includes `lang_pref`, `price_usd`, `price_brl`, RLS, Storage buckets, and RPCs).
3. In **Authentication → Providers**, keep **Email** enabled and enable **Google** OAuth.
4. In **Authentication → URL Configuration**, add your Vercel domain to *Site URL* and *Redirect URLs*.
5. Promote your admin account after first sign-in:
   ```sql
   update public.profiles set is_admin = true where email = 'YOUR_EMAIL@gmail.com';
   ```

## Step 2 — Vercel (Free Hosting + Secure API Routes)
1. Push this folder to GitHub and import into https://vercel.com.
2. Add all variables from `.env.example` under **Project Settings → Environment Variables**.
3. Optionally fill `VANTIVO_ENV.DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_ANON_KEY` inside `public/index.html` so every user connects automatically on launch.
4. Deploy! All routes (`/api/chat`, `/api/image`, `/api/verify-play-purchase`, `/api/admin-approve`) go live immediately and respect the user's active language (`pt` or `en`).

## Step 3 — Google Play Store (Global Distribution: EN-US + PT-BR)
- Build `.aab` via **PWABuilder / Bubblewrap (TWA)** or **Capacitor** (`npm install && npm run android:init && npm run android:sync`).
- Paste your Play App Signing SHA-256 into `public/.well-known/assetlinks.json` and redeploy.
- Create the 5 consumable in-app products from `android-playstore/skus.json` (Google Play automatically converts USD/BRL prices to every country's local currency).
- Add both **English (en-US)** and **Portuguese (pt-BR)** store listings and publish both privacy policies (`docs/PRIVACY_POLICY_EN.md` and `docs/PRIVACY_POLICY_PT.md`).
