# FocusPay Chrome Extension

A Manifest V3 extension for site blocking based on schedules, Pomodoro timer, and paid temporary unlocks via PayPal.

## Prerequisites
- Node.js >=18
- Chrome browser
- PayPal Sandbox account for backend testing (get CLIENT_ID and CLIENT_SECRET from developer.paypal.com)

## Build & Run Extension
1. `npm install`
2. `npm run build:ext` (builds to `extension/dist`)
3. Open `chrome://extensions/`, enable Developer mode, click "Load unpacked", select `extension/dist`

For development: `npm run dev:ext` (opens Vite dev server; manually load `extension/dist` after changes).

## Run Backend
1. `cd backend`
2. `cp .env.example .env`
3. Edit `.env` with your PayPal Sandbox credentials (PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET)
4. `npm install`
5. `npm run dev` (starts on http://localhost:8787)
6. Test: `curl http://localhost:8787/api/ping` → `{ "ok": true }`

## Connect Extension to Backend
In `extension/src/background/index.ts`, set `BACKEND_BASE = "http://localhost:8787";` (rebuild with `npm run build:ext`).

## Testing Flow
1. Load extension, open Options page (right-click icon → Options).
2. Add patterns (e.g., `*://*.youtube.com/*`), enable current slot in schedule grid.
3. Open YouTube → redirects to blocked page.
4. In Popup: Start Pomodoro Focus → blocks all patterns.
5. On blocked page: Click "Unlock 45m" → opens PayPal → approve in Sandbox → after success, site unlocks for 45min.
6. Unlock expires → re-blocks.

Notes:
- Uses `chrome.storage.sync` for patterns/schedule, `local` for Pomodoro/clientId.
- Backend stores entitlements in `devdb.json`.
- No Tailwind; pure CSS with custom utilities.