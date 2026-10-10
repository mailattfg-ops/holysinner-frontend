# Holysinner ERP — client demo

Front-end-only retail ERP demo for a clothing & footwear shop (Kochi, India). No backend or auth: all data is seeded
(6 months of history) and saved in the browser (localStorage). **Settings → Reset demo data** restores the seed.

```
npm install
npm run dev      # http://localhost:5173
npm run check    # GST / discount / profit-split math checks
npm run build    # static build in dist/ (deploys to Vercel as-is; vercel.json handles SPA routes)
```

Demo tips: switch users from the avatar menu (Owner, Manager, Cashiers, Purchase, Investors) to show per-user module
access. POS → "Simulate scan" demos barcode billing without a scanner.

Phase 2 (not in demo): real Shopify Admin API sync, WhatsApp Business API, direct ESC/POS printing (WebUSB),
secure login, backend database.
