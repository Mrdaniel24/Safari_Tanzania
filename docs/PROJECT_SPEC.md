# Safari Tanzania — business and product specification

Owned project: Safari Tanzania / FocusTech. Business model: hybrid, recurring PMS subscriptions and a configurable fixed commission rate on marketplace payments. Commission rate is not yet finalized.

## Connected architecture

Public booking website ↔ shared backend API ↔ relational database ↔ hotel dashboard / platform administrator. Every property-specific record is scoped to a property, with user membership and role authorization. External hotel systems are intended to connect through secure APIs and webhooks.

### Public website

- Search by hotel, region, budget and nearby GPS with permission; distance sorting, map, amenities, room categories.
- Distinguish sample/editorial listings from actual bookable inventory.
- Select arrival, departure, guests and physical room; immediately show date-specific availability.
- Booking only: pending hold (default 120 minutes, configurable), hotel confirmation, expiry and release.
- Booking plus payment: training only in this release; real payments require provider verification.
- Customer record and booking references.
- Keep established homepage design and useful visual content; do not replace the website with an admin dashboard.

### Hotel PMS

- Owner, manager, receptionist, housekeeping, cashier roles.
- Room numbers, classes, rates, capacity, operational statuses, calendar.
- Guest profiles, walk-in reservations, web reservations, check-in/check-out, early departure, cancellation and balance.
- Housekeeping and maintenance room status, tasks.
- Restaurant POS, menu, in-room charges, payments.
- Expenses, cash reconciliation, daily/week/month reports.
- Suppliers, inventory, movements, purchase orders and receiving.
- Profile/location, listing publish status, 15-day trial and subscription access period.
- Separate property data; a customer's booking is visible only to the proper hotel and customer.

### Super Admin

- Platform dashboard across properties, aggregate live/recorded and simulated revenues clearly separated.
- Review applications, approve and suspend real properties.
- Subscription receipt and expiry recording (manual external verification).
- Fixed commission setting, trial-only allocation ledger, audit trail.
- Accounts and manually verified email ownership.
- No private guest contact details in administrative reservation overview.

## Acceptance criteria

1. A room reserved 19–20 may be reserved again 20–21 if timestamps do not overlap.
2. Overlapping active bookings rejected even with simultaneous requests.
3. Unpaid holds expire and release space; payments are never fabricated.
4. Early departure closes actual stay, releases reserved future time, and leaves room Dirty until housekeeping marks Available.
5. Public inventory comes from PMS physical rooms; sample directory entries are never silently turned into bookable rooms.
6. Website reservation appears in exact hotel's PMS; customer sees the same reference and status.
7. Unapproved/suspended/expired real properties cannot receive web reservations.
8. Training funds do not count as actual financial settlements.
9. Accounts cannot read other hotels unless explicitly assigned.
10. Backend must not accept a client-asserted identity or payment result.

## Implemented and tested

Shared database schema and API; public booking and both checkout choices; guest registration, physical room inventory, holds, lifecycle, early checkout and housekeeping; hotel PMS operations; property isolation; standalone password authentication; customer/owner login; hotel onboarding and platform approval; subscription tracking and manual renewal; platform commission configuration, demo allocation ledger and admin audit log.

## Still required before commercial deployment

- Confirm business commission rate, subscription packages and provider fees.
- Connect licensed payment provider (sandbox then production); server-verified signed notifications, idempotent provider transaction ledger, refunds, reconciliation, provider-supported split payments or settlements.
- Actual automated subscription billing; a commercial provider's verified payment callback.
- Secure email confirmation, reset and recovery, appropriate password/2FA policies, production rate-limiting and monitoring.
- Actual external PMS API and webhook integration, authentication, conflict resolution, synchronization and reconciliation.
- Verified hotel/business consent, images with appropriate rights, verified GPS and current inventory/prices. Independent testing of local browser and mobile layout.
- Review accounting reports, tax and legal compliance, privacy, data backups and recovery. Render receipts/invoices and financial exports as needed.
- Administrator and hotel staff training, accessibility, performance and load/concurrency tests for production traffic.
- Transfer from current preview data to a production database only with authorization and a documented migration/backup plan.

No simulated provider result is considered a real financial transaction. Provider integrations must be implemented only with official documentation and test credentials; do not commit secrets.
