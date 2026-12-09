# Safari Tanzania rebuild

## Data recovered from GitHub

The repository contains two SQL snapshots. The snapshot at `sql/safari_tanzania (3).sql` contains more booking records than `database/safari_tanzania.sql`. Confirm the current source of truth with a server export before migrating. Import each snapshot into a separate database if comparing them, since they share record IDs.

| Records | Larger snapshot | Other snapshot |
| --- | ---: | ---: |
| Accounts | 12 | 12 |
| Accommodations | 7 | 7 |
| Rooms | 13 | 13 |
| Bookings | 11 | 8 |
| Booking items | 11 | 8 |
| Payments | 8 | 6 |
| Accommodation image references | 10 | 10 |
| Room image references | 8 | 8 |
| Service image references | 3 | 3 |

The snapshots also include amenities, services, staff assignments, verification records, inventory and logs. The repository contains branding assets. Obtain the actual uploaded files from the original server and reconcile them with database paths before migrating.

## Start the rebuild

1. Create a new, empty MySQL or MariaDB database and import `database/schema.sql`. This schema includes all 20 tables, indexes and foreign keys.
2. Bring up the public homepage, accommodation search and property details in a staging environment with invented demo records.
3. Verify room availability, booking totals and concurrent reservations, then connect the traveler, owner, worker and admin dashboards.
4. Obtain a fresh database export and uploaded files through a private channel. Rehearse migration into a separate database and compare record counts, booking totals, payment totals and media paths before switching over.

Use the clean schema and invented data on any public preview. Keep account data, password hashes, owner documents and payment references out of the preview.
