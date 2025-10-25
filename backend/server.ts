import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import fetch from 'node-fetch'; // Pastikan: npm i --save-dev @types/node-fetch

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8787;
const PAYPAL_BASE = process.env.PAYPAL_ENV === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
const CLIENT_ID = process.env.PAYPAL_CLIENT_ID!;
const CLIENT_SECRET = process.env.PAYPAL_CLIENT_SECRET!;
const PUBLIC_BASE = process.env.PUBLIC_BASE_URL!;
const UNLOCK_PRICES = JSON.parse(process.env.UNLOCK_PRICE!);
const DB_PATH = path.join(__dirname, 'devdb.json');

app.use(cors({ origin: process.env.CORS_ORIGIN }));
app.use(express.json());

interface Unlock {
  clientId: string;
  pattern: string;
  expiresAt: number;
}

interface DB {
  unlocks: Unlock[];
  subs: Record<string, { status: string }>;
}

let db: DB = { unlocks: [], subs: {} };

const loadDB = (): DB => JSON.parse(readFileSync(DB_PATH, 'utf8') || '{"unlocks":[],"subs":{}}');
const saveDB = (data: DB) => {
  db = data;
  writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
};

loadDB();

// Helper: Get PayPal access token
async function getAccessToken(): Promise<string> {
  const res = await fetch(`${PAYPAL_BASE}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const { access_token } = await res.json();
  return access_token;
}

// POST /api/unlock/request
app.post('/api/unlock/request', async (req, res) => {
  const { clientId, pattern, minutes } = req.body;
  const price = UNLOCK_PRICES[minutes.toString()];
  if (!price) return res.status(400).json({ error: 'Invalid minutes' });

  const token = await getAccessToken();
  const customId = JSON.stringify({ clientId, pattern, minutes });

  const orderRes = await fetch(`${PAYPAL_BASE}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'PayPal-Request-Id': Date.now().toString(),
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{
        amount: { currency_code: 'USD', value: price.toFixed(2) },
        custom_id: customId,
      }],
      application_context: {
        return_url: `${PUBLIC_BASE}/success`,
        cancel_url: `${PUBLIC_BASE}/cancel`,
      },
    }),
  });

  const order = await orderRes.json();
  if (orderRes.status !== 201) return res.status(500).json({ error: order });

  const checkoutUrl = order.links.find((l: any) => l.rel === 'approve').href;
  res.json({ checkoutUrl, orderId: order.id });
});

// GET /success?token=<ORDER_ID>
app.get('/success', async (req, res) => {
  // Fix: Cast req.query.token ke string untuk TS safety
  const { token: orderId } = req.query as { token: string };
  if (!orderId) return res.status(400).send('Missing order ID');

  const token = await getAccessToken();
  const captureRes = await fetch(`${PAYPAL_BASE}/v2/checkout/orders/${orderId}/capture`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  const capture = await captureRes.json();
  if (captureRes.status !== 201) return res.status(500).send('Capture failed');

  // Extract from custom_id
  const customUnit = capture.purchase_units[0];
  const customData = JSON.parse(customUnit.custom_id);
  const { clientId, pattern, minutes } = customData;
  const expiresAt = Date.now() + minutes * 60 * 1000;

  // Grant unlock
  const data = loadDB();
  const existing = data.unlocks.find(u => u.clientId === clientId && u.pattern === pattern);
  if (!existing || existing.expiresAt < expiresAt) {
    if (existing) existing.expiresAt = expiresAt;
    else data.unlocks.push({ clientId, pattern, expiresAt });
    saveDB(data);
  }

  res.send(`
    <html><body style="text-align:center;padding:2rem;">
      <h1>Payment Success!</h1>
      <p>Site unlocked for ${minutes} minutes.</p>
      <script>window.close();</script>
    </body></html>
  `);
});

// GET /api/entitlements?clientId=...
app.get('/api/entitlements', (req, res) => {
  // Fix: Cast req.query.clientId ke string untuk TS safety
  const clientId = (req.query as { clientId: string }).clientId;
  if (!clientId) return res.status(400).json({ error: 'Missing clientId' });

  const data = loadDB();
  const unlocks = data.unlocks.filter(u => u.clientId === clientId);
  const sub = data.subs[clientId] || { status: 'none' };

  res.json({ unlocks, subscription: sub });
});

// GET /api/ping
app.get('/api/ping', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));