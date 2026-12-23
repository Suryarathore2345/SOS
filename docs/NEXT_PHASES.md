# SOS — Next phases and setup guide

Status: **Phases 1–5 complete** (local-only app: data lives in this device's browser storage).
Remaining: **Phase 6** backend, **Phase 7** offline sync, **Phase 8** hardening and deploy, **Phase 9** full testing.

---

## 0. Decisions already made (do not re-ask)

| Topic | Decision |
|---|---|
| Money model | One pool held by the organizer. The organizer only collects. Organizer's own share of every expense is covered by the organizer, never from friends' advances. A friend who pays from their pocket is owed back by the pool. No "paid from" toggle. |
| Settlement | Hub-and-spoke through the organizer: "Pay you now" list and "You pay back" list. Pool balance can go negative ("you advanced ₹X"). |
| Stack | React 19, TypeScript, Vite, Tailwind v4, Recharts, Dexie (IndexedDB), Supabase, PWA, GitHub Pages |
| Auth | Google sign-in + email 6-digit code. Stay signed in for now. |
| Hosting | Supabase **Free** tier, public GitHub repo named **SOS** |
| Language | English only (v1) |
| Currency/time | INR default, Asia/Kolkata, amounts stored as integer paise |
| Assumed defaults (confirm or change) | Only the organizer records money received/payouts and manages members, categories, trip settings. Members add their own expenses and edit only their own. Invite-only joining by link/QR. Cloud version starts fresh (local test data is not migrated). |

---

## 1. One-time setup checklist (do these before Phase 6 code is used)

Replace `<username>` with your GitHub username.

### 1.1 Reset the database password (do this first)
The password was pasted into a chat. Supabase dashboard → Project Settings → Database → **Reset database password**. Keep the new one only in a password manager.

### 1.2 GitHub repo
1. https://github.com/new → name `SOS`, **Public**, no README.
2. In the unzipped project folder:
```bash
git init
git add .
git commit -m "SOS phases 1-5"
git branch -M main
git remote add origin https://github.com/<username>/SOS.git
git push -u origin main
```
3. Repo → Settings → Pages → Source: **GitHub Actions**. Live URL: `https://<username>.github.io/SOS/`

### 1.3 Supabase project (already created)
- Project URL: `https://prlokzfukrnmpjfchdzl.supabase.co`
- Use only the **publishable (anon)** key in the frontend. Never use the `service_role` / secret key or the database password in the app or in chat.
- Authentication → URL Configuration:
  - Site URL: `https://<username>.github.io/SOS/`
  - Redirect URLs: `https://<username>.github.io/SOS/**` and `http://localhost:5173/SOS/**`
- Authentication → Emails (templates): in both **Confirm signup** and **Magic Link** use subject `Your SOS sign-in code` and body:
```html
<h2>Your SOS sign-in code</h2>
<p>Enter this code in the app: <b>{{ .Token }}</b></p>
<p>If you didn't ask for this, ignore this email.</p>
```

### 1.4 Google sign-in
1. https://console.cloud.google.com/ → new project `SOS` → search **Google Auth Platform** (direct: https://console.cloud.google.com/auth/overview).
2. Get started → app name `SOS`, support email, audience **External**.
3. Audience → **Publish app** (In production). Only basic scopes are used, so no Google review is needed.
4. Clients → Create client → **Web application**:
   - Authorized JavaScript origins: `https://<username>.github.io` and `http://localhost:5173` (origins only, no path)
   - Authorized redirect URI: `https://prlokzfukrnmpjfchdzl.supabase.co/auth/v1/callback`
5. Copy Client ID and secret → Supabase → Authentication → Providers → **Google** → enable and paste → Save. The secret goes only there.

### 1.5 Environment values
Local file `.env.local` in the project root (never commit it):
```
VITE_SUPABASE_URL=https://prlokzfukrnmpjfchdzl.supabase.co
VITE_SUPABASE_ANON_KEY=<your sb_publishable_... key>
```
GitHub repo → Settings → Secrets and variables → Actions → **Variables** → add the same two names.

### 1.6 Supabase CLI (for applying database files)
```bash
supabase login
cd SOS
supabase init            # once; creates the supabase/ folder
supabase link --project-ref prlokzfukrnmpjfchdzl   # asks for the DB password; type it only in your terminal
supabase db push         # applies files in supabase/migrations
```

---

## 2. Phase 6 — Supabase backend, sign-in, invites, roles

**Database (snake_case, `is_` booleans):** `profiles`, `trips`, `trip_members` (user_id nullable so an organizer can add a friend before they sign in), `categories`, `expenses`, `expense_payers`, `expense_splits`, `contributions`, `payouts`, `audit_logs`, `invites` (hashed token, role, expiry, max uses, revoked flag).

**Security rules:**
- Row-level security on every table. Users read only trips they belong to.
- **No direct writes to financial tables.** All writes go through atomic `security definer` functions with `set search_path = ''`.
- Roles: organizer, member, read-only. Organizer: members, categories, trip settings, money received, payouts, close trip. Member: add own expenses, edit own. Read-only: view.
- Receipts: private storage bucket, access limited to trip members.

**Functions (RPC):** `create_trip`, `add_member`, `create_invite`, `redeem_invite`, `revoke_member`, `add_expense`, `update_expense` (takes `expected_version`), `delete_expense`, `add_contribution`, `add_payout` (+ update/delete), `close_trip`, `reopen_trip`.
- Every write takes a client-generated `client_op_id`; repeating it returns the original result (no duplicates).
- The server recomputes split shares in SQL (same rule as `src/lib/splits.ts`: integer maths, largest remainder, ties by ascending id) and rejects mismatches.
- Triggers write `audit_logs`. Views compute member balances and pool balance in SQL (same rules as `src/lib/ledger.ts`).

**Frontend:** `@supabase/supabase-js` client (PKCE flow), sign-in screen (Google + email code), sign-in gate, persistent session, invite page `/#/join/<token>`, QR code for invites, a repository layer that replaces direct Dexie writes, role-aware UI (hide organizer-only buttons).

**Done when:** two accounts can join one trip by invite, a member cannot call organizer-only functions (checked with SQL tests), and balances from SQL equal the app's local calculation on the same data.

---

## 3. Phase 7 — Offline sync

- Reads: Dexie cache of the selected trip. Writes: **outbox** queue in IndexedDB, each item with `client_op_id`, retried in order.
- Sync triggers: app start, returning online, tab focus, manual "Sync now".
- Conflicts: edits carry `expected_version`; a mismatch shows a conflict screen, never a silent overwrite.
- Realtime: Supabase Realtime on a few tables to refresh other phones.
- Status chip: Offline / Syncing / Up to date / N changes waiting / Needs attention.
- If access is revoked (401/403), wipe the local cache of that trip.
- Receipt photos queue as blobs and upload after the expense syncs.
- Ask the browser for persistent storage (`navigator.storage.persist()`); iPhone users must install to the home screen.

**Done when:** airplane-mode entry of expenses on two phones, then reconnecting, produces identical balances with no duplicates.

---

## 4. Phase 8 — Hardening and deploy

- GitHub Action: ping a tiny RPC every 2–3 days (reduces Supabase free-tier pausing; does not guarantee it).
- GitHub Action: weekly `pg_dump` backup (DB URL as a repo **secret**, never in the frontend). Free tier has no automatic backups.
- Restore path for the JSON backup export.
- Error boundary, friendly offline/error messages, README for friends ("how to install SOS").
- Rate limits and input length checks in functions. Review RLS once more.

---

## 5. Phase 9 — Full testing (everything is tested at the end)

**Accounting matrix:** equal/exact/percentage/weighted splits, rounding (₹100 ÷ 3), custom participants, friend pays personally, organizer pays, pool negative, refunds, payouts, edit, delete (journal reversal), archived members, closed trip, two trips isolated. Pool balance must always equal the sum of member balances.

**Security:** SQL tests (pgTAP) for RLS and role limits; try each organizer-only function as a member, a read-only user and a stranger.

**Offline:** Playwright with phone emulation (Pixel 7, iPhone) for add-expense flow; network off → add → network on; duplicate-send test; conflict test.

**Real-device checklist (your phones, before Auli):**
1. Install on Android (Chrome → Install app) and iPhone (Safari → Add to Home Screen).
2. Open once online; sign in; join via invite link/QR.
3. Airplane mode: add an expense and money received; confirm it shows as waiting.
4. Reconnect: confirm it syncs and both phones show the same pool balance.
5. Settle screen: totals match; export PDF/CSV and share to WhatsApp.
6. Dark mode and bright-sunlight readability; one-handed use; keyboard does not hide Save.

**Pre-trip routine:** open the app 1–2 days before departure (wakes a paused free project), let everyone sync at home on Wi-Fi, take a JSON backup.

---

## 6. Known limits

- Today's data lives only on the device; clearing browser data deletes it (until Phase 6/7).
- Roles are not enforced yet; anyone using the phone can edit (until Phase 6).
- PDF shows "Rs" because the built-in PDF font has no ₹ sign.
- Settlement is hub-and-spoke through the organizer (at most one payment per friend).
- iPhone may clear data for sites not installed to the home screen.
- Free-tier Supabase can pause after a week of inactivity and has no automatic backups.

---

## 7. Commands cheat sheet

```bash
npm install        # first time
npm run dev        # http://localhost:5173/SOS/
npm test           # unit and property tests
npm run typecheck
npm run build
```
