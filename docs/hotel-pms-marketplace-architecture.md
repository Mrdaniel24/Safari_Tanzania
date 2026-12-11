# Safari Tanzania combined Hotel PMS + Marketplace

## Approved product decision

Every registered hotel owner receives both:
1. A hotel management workspace (PMS).
2. A property listing and booking channel on the Safari Tanzania marketplace, subject to property verification and approval.

New owner accounts receive a 15-calendar-day PMS trial beginning at successful owner registration. The trial is per hotel-owner account, not per property. A hotel account can manage multiple properties. Existing owners imported by the migration receive a 15-day trial beginning when the migration is first applied; this is an operational migration default and should be reviewed before production.

## User surfaces

- Public traveler marketplace: search, property detail, availability, room selection, checkout, booking history and reviews.
- Hotel owner portal: properties, rooms, rates, inventory, reservations, staff and reports. The new Subscription & Access page shows the hotel account, trial dates and combined access.
- Chief Admin: hotel verification, owners, marketplace status, trial monitoring and future billing operations.
- External hotel PMS: connect through a documented API/webhook adapter. Do not promise live two-way synchronization until the hotel's PMS has a tested connector.

## Tenant model

`hotel_accounts` is the commercial tenant account, uniquely tied to the registering owner user. `accommodations.owner_id` remains the current property ownership link. One tenant can own several accommodations. All owner-facing queries must scope properties through the authenticated owner or a verified tenant membership; never accept an arbitrary tenant ID from the browser as authorization.

Staff membership and per-property roles are a next implementation step. Until that exists, do not expose owner credentials to hotel employees; owner account is the only supported PMS login.

## Trial and commercial policy

- Marketplace listing and PMS access are both enabled as the selected product model.
- The trial lasts 15 days.
- Subscription amount is deliberately zero/unconfigured until management approves a price list.
- The migration creates account, subscription and audit-event records for existing owners. New owner registration creates these records in the same transaction as the user account.
- This release does not automatically suspend PMS functions after trial expiry, collect subscription fees, or calculate tax. Admin page is monitoring-only. Implement expiry enforcement only after pricing, grace period, active booking continuity and payment/refund rules are approved.
- Marketplace commission is separate from the PMS subscription. Do not charge commission on direct hotel website bookings. Only verified paid marketplace-attributed bookings are eligible under the separately approved commission schedule.

## Database changes

Migration: `sql/migrations/20261211_hotel_pms_trial_and_accounts.sql`

Fresh-install schema includes the same tables in `database/schema.sql`:
- `hotel_accounts`: tenant identity, account code, product access and account status.
- `hotel_subscriptions`: plan placeholder, 15-day trial dates and subscription lifecycle.
- `hotel_subscription_events`: append-only trial and lifecycle audit history.

## Acceptance checks before production

1. New owner signup atomically creates a user, one hotel account, one 15-day trial and one audit event.
2. Failed creation rolls back all four records.
3. Existing owner migration is idempotent and does not reset a previously created trial.
4. An owner can only see their own account and properties.
5. Chief Admin can see all hotel accounts and trial end dates.
6. Property approval is still required before a hotel becomes publicly bookable.
7. Trial expiry is visible and reported but no account is silently suspended in this release.
8. Run PHP lint, import the schema on a clean MySQL/MariaDB database, run migration against a copy of existing data, and test owner/admin flows before deploying.

## Not yet implemented

- Hotel staff invitations and role-based per-property permissions.
- Subscription price catalogue, invoices, payment collection and renewal automation.
- Trial expiry enforcement and grace-period rules.
- Marketplace commission posting and split settlement.
- External PMS API connectors and two-way inventory sync.
- Full PMS operational modules (front desk, housekeeping, restaurant/POS, expenses and accounting).


## Front desk and housekeeping slice added

- `bookings.stay_status`: records `not_arrived`, `checked_in`, `checked_out` or `no_show` independently from the reservation and payment statuses.
- Actual check-in/out timestamps and actor IDs are stored for audit.
- `housekeeping_tasks` stores property, optional room/booking, assigned worker, task type, priority, due date and status.
- Hotel owner page `owner/operations.php` shows arrivals, in-house guests, departures, creates housekeeping tasks and manages task status.
- Worker page `worker/tasks.php` shows only tasks assigned to the logged-in worker and lets them update progress.
- The owner task form validates that selected rooms and workers belong to the selected property. Worker task updates require both the assigned worker ID and a valid property assignment.
- Check-in is blocked unless the booking payment status is `paid`. Check-out is only allowed after check-in.

Migration: `sql/migrations/20261211_hotel_frontdesk_housekeeping.sql`.

This is an initial operational slice, not a full front-office suite. Walk-in bookings, room allocation to individual physical room numbers, guest folios, deposits, night audit, maintenance inventory, restaurant POS and accounting remain future work.
