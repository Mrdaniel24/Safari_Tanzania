# Safari Tanzania
Hotel marketplace + Property Management System (PMS) + Super Admin.

Standalone development release based on the connected Safari Tanzania website and Hotel PMS. The public storefront retains its original layout. This branch is a separate implementation; it is **not** a migration of the existing private repository's develop branch.

## Run locally (Windows, macOS or Linux)

Requires Node.js 22.13+ (Node 24 recommended). No third-party npm dependencies or external database are needed.

1. Clone this branch and open the repository root.
2. Run `npm test` to check the booking and platform workflows.
3. Create a private platform administrator. Provide your own unique password (at least 12 characters) through the environment; never commit it.

PowerShell:
```powershell
$env:SAFARI_ADMIN_PASSWORD = Read-Host "Choose Super Admin password" -MaskInput
npm run admin -- your-admin@example.com
Remove-Item Env:SAFARI_ADMIN_PASSWORD
npm start
```

Bash:
```bash
read -rs -p "Choose Super Admin password: " SAFARI_ADMIN_PASSWORD; echo
export SAFARI_ADMIN_PASSWORD
npm run admin -- your-admin@example.com
unset SAFARI_ADMIN_PASSWORD
npm start
```

4. Open http://127.0.0.1:3000

| Page | Local URL |
|---|---|
| Public booking website | http://127.0.0.1:3000/ |
| Sign in or create an account | http://127.0.0.1:3000/login.html |
| Hotel PMS | http://127.0.0.1:3000/workspace.html |
| Super Admin | http://127.0.0.1:3000/platform.html |
| Hotel onboarding | http://127.0.0.1:3000/partners.html |
| Customer bookings | http://127.0.0.1:3000/my-bookings.html |
| Training portfolio | http://127.0.0.1:3000/trial.html |

**Data:** `data/safari.sqlite` is created and migrated automatically. It stays on the local computer. It is ignored by Git, along with WAL files, environment files and deployment configuration. This release intentionally does not contain any production guest, payment or account database.

## Try the full booking flow

1. Create an owner account in the login screen and open Hotel PMS.
2. Create a training hotel. The system creates five separately numbered rooms in the database.
3. Open the public website, select suitable stay dates, and use the bookable inventory filter (`/?bookable=1#malazi`). Select the training hotel and a physical room.
4. Choose **Booking tu (bila kulipa)** or **Booking na malipo (demo)**.
5. Unpaid reservations hold the room for a configurable interval (default 120 minutes). A training payment confirms the booking and creates a labelled trial payment record.
6. Open the PMS and confirm a pending reservation; check in the guest, check out early, then mark the dirty room clean/Available. The public website uses the same database.
7. Sign in with the administrator account to approve/suspend real hotel listings, manually record verified offline subscription receipts, set the fixed commission rate, and review platform and trial records.

For a real hotel onboarding application: register an account, submit the hotel form, add rooms and listing details in PMS, then obtain Super Admin approval. The trial period is 15 days. An expired/suspended property is excluded from public inventory; existing guest service remains available. Training properties do not represent real supply, funds or partnerships.

Commission rate starts **unconfigured**. Set it only after business approval. A rate of 2% is an illustrative scenario, not a default contract. Simulated online payments generate an allocation only when the rate is configured. No automatic money transfer takes place.

## Architecture

- `dist/`: responsive website, checkout, Hotel PMS, training and Super Admin interfaces.
- `worker/api.mjs`: shared booking, room, hotel, platform and staff API; prepared SQL queries and scoped access.
- `server/`: Node HTTP adapter, SQLite migrations, password hashing, hashed cookie sessions, trusted identity injection, static hosting.
- `drizzle/`: ordered SQL migrations, constraints, overlap triggers and ledger tables.
- `tests/`: automated lifecycle, marketplace, frontend and end-to-end HTTP tests.
- `scripts/create-admin.mjs`: privileged account bootstrap.
- `docs/PROJECT_SPEC.md`: implementation status and production roadmap.

The local server maps verified session identity to the internal API contract. Incoming client-supplied identity headers are stripped. The legacy hosted worker is retained for reference, not exposed as a standalone external API; its hosting adapter needs a trusted identity provider and a separately configured deployment manifest.

## Security and production limits

This is a **connected development release**, not a production-approved launch. The server binds to loopback by default. Do not expose it to the public internet until TLS, reverse proxy, rate limiting, account recovery, verified email ownership, logging, monitoring, backup and deployment security reviews are complete. Invitations are not granted to unverified local emails. Admin can manually verify email ownership only after independent confirmation.

Online payments are **trial-only**; live hotel bookings can be reserved without advance payment. No licensed payment provider credentials, webhook integration, actual split payout, refunds or real settlement automation are included. Do not introduce a frontend-controlled payment-success flag. No payment PIN, OTP or card details are collected.

The hotel directory contains sample/editorial listings and illustrative photography; only approved published PMS inventory can accept reservations. Verify hotel identity, GPS, permission to use photos, pricing and actual partnerships before launch.

No live preview database or secret has been exported. The local database starts empty; use the training workflow for test records. The source branch and the existing ChatGPT Sites preview are separate deployments.

## Test

```bash
npm test
```

Six test suites cover database-backed PMS and public booking, tenant isolation, date overlap, hold expiry, check-in/out and cleaning, idempotency, trial payment ledger, standalone HTTP authentication, forged identity rejection, same-origin requests, platform approval, subscriptions and commission allocation, and persistence across database reopen.

## Link to existing preview

The earlier ChatGPT Sites preview is separately hosted; this repository is the portable version and does not deploy changes to that preview automatically.
