# Google Play Store Approval Checklist — Vantivo AI (Bilingual PT-BR / EN-US)

- [x] **Full Bilingual App (PT-BR & EN-US)** with auto browser/device language detection + 1-click language switcher on Entry Screen & Header
- [x] **PWA Manifest + Service Worker + 192x192 & 512x512 PNG Icons** (`public/manifest.json`, `public/sw.js`, `public/icons/`)
- [x] **Digital Asset Links** (`public/.well-known/assetlinks.json` — insert your Play App Signing SHA-256)
- [x] **In-App Account Deletion** (`Account → Delete my account` + Supabase `delete_my_account()` RPC)
- [x] **Privacy Policies in English & Portuguese** (`docs/PRIVACY_POLICY_EN.md` & `docs/PRIVACY_POLICY_PT.md`)
- [x] **5 Mizuki Consumable SKUs** with BRL & USD pricing in `android-playstore/skus.json`
- [x] **Server-side Purchase Verification Route** (`api/verify-play-purchase.js`) with unique token idempotency
- [ ] **Google Play Billing Compliance:** inside the Android app installed from Google Play, keep Google Play Billing as the primary checkout for digital points (PIX stays for Web/Brazil).
