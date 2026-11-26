# CafeFlow — setup guide (free stack)

Everything here runs on free plans: **Supabase Free** (database, login, realtime, file storage, edge functions) + **Cloudflare Pages Free** (website hosting, commercial use allowed). Razorpay only charges its normal fee when a cafe pays you.

Time needed: about 30–40 minutes the first time.

---

## 1. Run it on your laptop (5 min)

You need **Node.js 20+** and **VS Code**.

```bash
cd cafeflow
npm install
copy .env.example .env      # Mac/Linux: cp .env.example .env
```

Fill `.env` (step 2 gives you these values), then:

```bash
npm run dev                 # opens http://localhost:5173
npm run test:db             # 61 database tests, no Postgres install needed
```

---

## 2. Supabase (database + login) — 10 min

1. Go to <https://supabase.com> → **New project** (region: **Mumbai / ap-south-1**). Save the database password somewhere safe — never put it in the code or chat.
2. **SQL Editor → New query** → paste the whole file `supabase/RUN-IN-SUPABASE.sql` → **Run**. It is safe to run again after updates.
3. **Project Settings → API** → copy into `.env`:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = `anon` / publishable key (safe for the browser)
   - ⚠️ Never put the `service_role` key in `.env` or the frontend.
4. **Authentication → URL Configuration**
   - Site URL: your live URL (e.g. `https://cafeflow.pages.dev`), for now `http://localhost:5173`
   - Redirect URLs: add both of the above with `/**` at the end.
5. **Authentication → Providers → Email**
   - For the demo, turn **Confirm email OFF** (Supabase's built-in email only sends a few mails per hour).
   - For real customers, turn it ON and add a free SMTP under **Authentication → SMTP** (Brevo free: 300 mails/day, or Resend free: 3,000/month).
6. **Database → Replication / Realtime**: the SQL already adds `orders` and `order_items`. Check they are listed under the `supabase_realtime` publication.
7. **Daily expiry job (optional but recommended):** Database → Extensions → enable **pg_cron**, then run in SQL Editor:
   ```sql
   select cron.schedule('cafeflow-expire', '30 0 * * *', 'select public.expire_overdue()');
   ```
   (Expiry also runs every time the company admin opens the Overview page.)

### Make yourself company admin
Sign up once in the app with your email, then run:
```sql
insert into public.platform_admins (user_id, name)
select id, 'CafeFlow Admin' from auth.users where email = 'YOUR-EMAIL@example.com';
```
Reload the app → **Company admin** appears in the sidebar (or open `/admin`).

---

## 3. Razorpay subscriptions with auto-debit — 15 min

Cafes pay you monthly/yearly by **UPI Autopay or card mandate**; renewals are debited automatically.

1. Razorpay Dashboard → **Subscriptions** (enable it if asked; use **Test mode** first).
2. **Subscriptions → Plans → Create plan** — create 6 plans:

   | Plan | Period | Interval | Amount |
   |---|---|---|---|
   | CafeFlow Gold Monthly | monthly | 1 | ₹499 |
   | CafeFlow Gold Yearly | yearly | 1 | ₹4,990 |
   | CafeFlow Premium Monthly | monthly | 1 | ₹999 |
   | CafeFlow Premium Yearly | yearly | 1 | ₹9,990 |
   | CafeFlow Diamond Monthly | monthly | 1 | ₹1,999 |
   | CafeFlow Diamond Yearly | yearly | 1 | ₹19,990 |

   (Add 18% GST to the amount if your company charges GST on the subscription.)
3. Copy each `plan_xxxxx` id → in the app open **/admin → Plans & pricing** → paste into each plan → **Save**.
4. **Account & Settings → API keys**: generate keys. Keep the **Key Secret** private.
5. Deploy the 3 edge functions (from the `cafeflow` folder, one time `npx supabase login` first):
   ```bash
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase secrets set RAZORPAY_KEY_ID=rzp_test_xxx RAZORPAY_KEY_SECRET=xxxx RAZORPAY_WEBHOOK_SECRET=make-a-long-random-text
   npx supabase functions deploy subscribe
   npx supabase functions deploy razorpay-webhook --no-verify-jwt
   npx supabase functions deploy daily-expire
   ```
   (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to functions automatically.)
6. Razorpay → **Settings → Webhooks → Add new webhook**
   - URL: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-webhook`
   - Secret: the same `RAZORPAY_WEBHOOK_SECRET`
   - Events: `subscription.authenticated, subscription.activated, subscription.charged, subscription.pending, subscription.halted, subscription.cancelled, subscription.completed, subscription.paused, subscription.resumed, payment.failed`
7. Test: log in as a cafe owner → **Subscription** → Subscribe → pay with a Razorpay test card / UPI `success@razorpay`. Within a few seconds the plan shows **Active**.
8. Going live: switch Razorpay to **Live mode**, create the same 6 plans in live mode, update plan ids in /admin, set the live keys with `supabase secrets set`, and add the live webhook. Your website domain must be registered/approved in Razorpay.

**What happens on failures:** a failed renewal marks the cafe **Past due** with a grace period (default 5 days, change in /admin → Settings). After grace, billing and QR orders pause until they pay. Data is never deleted.

---

## 4. Put it online — Cloudflare Pages (free) — 5 min

Option A (easiest, Git): push the folder to a private GitHub repo → Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**
- Build command: `npm run build`
- Output folder: `dist`
- Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `NODE_VERSION=20`

Option B (no Git): `npm run build` then
```bash
npx wrangler pages deploy dist --project-name cafeflow
```

The file `public/_redirects` already makes page refreshes work. Then add your custom domain in Pages → Custom domains, and update the Supabase Site URL (step 2.4).

---

## 5. Demo for HR (10 min)

1. Open the site → **Start free trial** → sign up as the cafe owner → fill **Set up your cafe** (keep "starter menu" ON, turn GST ON with a sample GSTIN like `27ABCDE1234F1Z5` to show tax invoices).
2. **Tables & QR** → open a table's QR on your phone (or copy link) → order as a customer.
3. On the laptop: **Live orders** rings → **Accept** → open **Kitchen** → Preparing → Ready → Served.
4. On the phone: order page updates live → **Ask for bill**.
5. Laptop: **Live orders → Tables & billing → Make bill** → take **Cash / UPI** → **Print bill** (58/80 mm or A4, UPI QR printed on the bill).
6. Phone: bill appears with **UPI pay** button and QR, or **Cash at counter**.
7. Show **POS** (counter billing), **Reports** (GST summary), **Staff** (invite a kitchen user), **Subscription**, and **/admin** (company panel).

Demo accounts: create them live during the demo (owner = your email; kitchen staff = second email using an invite code). No passwords are stored in this project.

---

## Free-tier limits to know

| Thing | Free limit | What it means |
|---|---|---|
| Supabase database | 500 MB | ≈ 1–2 lakh bills. Upgrade to Pro ($25/mo) when you have many paying cafes. |
| Supabase pause | Paused after 7 days with **no** activity | Never happens while cafes use it daily. |
| Supabase backups | None on free | Download a backup weekly (Database → Backups on Pro, or `pg_dump`). |
| Realtime | 200 live connections | Fine for ~50–80 busy cafes. Pages also poll every 20 s as a backup. |
| Edge functions | 500k calls / month | Only used for subscription payments — plenty. |
| Auth emails | Few per hour (built-in) | Add free SMTP for real customers. |
| Cloudflare Pages | Unlimited bandwidth, 500 builds/month | Fine. |

## Security notes
- All prices, GST, invoice numbers and plan limits are calculated **inside the database** — changing the browser cannot change a bill or unlock a plan.
- Each cafe's data is isolated with Row Level Security (tested).
- Customers order without login using a **secret per-table QR**; staff must **Accept** each QR order, and orders are rate-limited. If a QR leaks, press **New QR** on that table.
- Payment webhooks are verified with Razorpay's HMAC signature and are idempotent.
- Keep `service_role` key, DB password, Razorpay secret and webhook secret out of code, chat and screenshots.
