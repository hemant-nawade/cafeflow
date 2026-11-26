# CafeFlow ☕

Multi-cafe SaaS for Indian cafes: **QR table ordering → kitchen display → GST / non-GST billing → thermal bill print with UPI QR**, plus owner reports, staff roles, inventory, customer data, and a company super-admin with Razorpay auto-debit subscriptions (Gold ₹499 · Premium ₹999 · Diamond ₹1,999).

**Stack:** React 19 + TypeScript + Vite + Tailwind · Supabase (Postgres, Auth, RLS, Realtime, Storage, Edge Functions) · Razorpay Subscriptions · Cloudflare Pages. All on free tiers.

👉 **Setup & deployment: [docs/SETUP.md](docs/SETUP.md)**

```bash
npm install
cp .env.example .env        # add Supabase URL + anon key
npm run dev                 # http://localhost:5173
npm run test:db             # 61 database tests (PGlite, no install)
npm run build               # production build in dist/
```

## Who sees what

| Area | Route | Roles |
|---|---|---|
| Landing + pricing | `/` | public |
| Customer QR menu / order tracking + pay | `/t/:token`, `/o/:tracking` | anyone with the table QR (no login) |
| Dashboard | `/app` | owner, manager, cashier |
| Live orders + table billing | `/app/orders` | owner, manager, cashier, waiter |
| Kitchen display (full screen, sound, KOT) | `/app/kitchen` | everyone |
| Counter POS | `/app/pos` | owner, manager, cashier |
| Bills (reprint, split pay, refund, CSV) | `/app/bills` | owner, manager, cashier |
| Menu (sizes, add-ons, photos, sold-out, stock) | `/app/menu` | owner, manager (kitchen: sold-out only) |
| Tables & QR, Reports, Expenses, Staff, Settings, Subscription, Support | `/app/...` | owner, manager |
| Company admin (cafes, MRR, plans, tickets, audit) | `/admin` | platform admins |

## How ordering works (no SMS cost)
Each table has a secret QR token. The customer scans, enters name + mobile, and orders. The order arrives as **New** and staff must **Accept** it, so nobody can order from outside the cafe. Rate limits stop spam. The customer pays at the end — **cash at the counter or UPI** (exact-amount UPI QR on the phone and on the printed bill); staff records the payment.

## Billing rules (in `supabase/03_logic.sql`)
- GST regular → **Tax invoice** (CGST + SGST, or IGST for inter-state B2B), SAC 996331, prices inclusive or exclusive.
- GST composition → **Bill of supply** (no tax). Not registered → **Receipt**.
- Invoice numbers per cafe per financial year: `PREFIX/26-27/00001`, never repeat.
- Discount spread across lines, round-off to the rupee, amount in words, seller details snapshotted on each bill.

## Project layout
```
supabase/RUN-IN-SUPABASE.sql   ← paste this in Supabase SQL editor (= 01..04 combined)
supabase/01_tables.sql         tables + seed plans
supabase/02_security.sql       role helpers, plan limits, RLS policies
supabase/03_logic.sql          all business logic (RPC functions)
supabase/04_storage.sql        photo buckets, kitchen edit guard
supabase/functions/            subscribe, razorpay-webhook, daily-expire (Deno)
src/pages/owner|customer|admin UI screens
src/lib/print.ts               58/80 mm/A4 bill, KOT and table-QR printing
tests/db.test.mjs              database tests
```
