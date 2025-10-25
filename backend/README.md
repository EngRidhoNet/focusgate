# FocusPay Backend (Stripe)
1) `cp .env.example .env` lalu isi STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, PUBLIC_BASE_URL, PRICE_*
2) `npm i`
3) Dev run: `npm run dev` (port default 8787)
4) Daftarkan endpoint webhook di Stripe ke: `POST {PUBLIC_BASE_URL}/api/stripe/webhook`
5) Extension akan memanggil:
   - POST /api/unlock/request
   - GET  /api/entitlements?clientId=...
