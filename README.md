# SAFARI TANZANIA — Tourism Booking Platform

PHP 8 + MySQL/MariaDB accommodation marketplace and booking system.

## Current implementation

- Public homepage, accommodation search/listing, details and room selection.
- Traveler registration, login, dashboard, booking history, cancellation and receipts.
- Owner portal for property, rooms, bookings, services, images and verification.
- Hotel tenant accounts with combined PMS + marketplace access and a 15-day owner trial.
- Hotel front desk workflows for verified-payment check-in, check-out and no-show tracking.
- Housekeeping task board for owners and assigned staff.
- Chief Admin hotel account and trial monitoring page.
- Admin portal for users, properties, approvals, bookings, reports, settings and logs.
- Worker portal for assigned operational tasks.
- Date-based room inventory and room-rate calendar.
- Booking requests re-check inventory inside a database transaction.
- Payment UI is **not a live payment gateway**. Do not treat a demo payment as money received.

## Local setup (XAMPP)

1. Copy the project into `xampp/htdocs/`.
2. Start Apache and MySQL/MariaDB.
3. Create an empty database named `safari_tanzania`.
4. Import `database/schema.sql` using phpMyAdmin.
5. Configure database credentials in environment variables or `config/db.php`.
6. Open `http://localhost/SAFARI_TANZANIA/public/index.php` (adjust the folder name if needed).

## Staging with Docker

See [staging/README.md](staging/README.md). Staging uses a separate database, binds the web service to localhost, and disables demo payments. Never import real guest or payment data into a public preview.

## Important deployment notes

- Use HTTPS and production secrets from environment variables.
- Keep `.env`, database exports, uploaded identity documents and payment credentials out of Git.
- Back up the database and uploaded media before any migration.
- A successful booking is not a successful payment. Live payments require a provider integration and verified server-to-server payment callbacks.
- Do not point production traffic at the rebuild branch until the full staging checklist passes.

SAFARI TANZANIA Software Requirements Specification (SRS).
1. Introduction 
1.1 Purpose of the Document This Software Requirements Specification (SRS) describes the complete structure, functional requirements, and non-functional requirements of the SAFARI TANZANIA system. The purpose of this document is to provide a clear and detailed explanation of how the system should operate before the actual development begins. It acts as a formal agreement between stakeholders, developers, designers, testers, and supervisors. This document explains what the system will do, how users will interact with it, what technologies will be used, and what limitations must be considered. It translates the project idea and research findings into technical system requirements that can guide system design and coding. The SRS ensures that misunderstandings are avoided during development. It also helps in testing and validation because every implemented feature must match what is written in this document. Once approved, this document becomes the main reference for system development, implementation, and evaluation. 
1.2 Purpose of the System SAFARI TANZANIA is a web-based accommodation booking and location system designed to improve how travelers search, locate, and reserve hotels, lodges, and guest houses across Tanzania. Many small and medium accommodation providers do not have proper online visibility, making it difficult for travelers to find reliable information. The purpose of the system is to provide one centralized platform where users can search accommodations, compare prices, check availability, view room types, and see the exact location on a map. The system will reduce dependency on phone calls and physical visits. The platform also aims to support small accommodation businesses by giving them online exposure. By digitizing booking and location services, the system improves convenience, saves time, increases transparency, and enhances the overall tourism experience in Tanzania. 
1.3 Scope The SAFARI TANZANIA system will focus on accommodation booking and location services within Tanzania. The system will allow travelers to search accommodations by region, price range, or room type. Users will be able to view detailed accommodation profiles including images, services offered, contact details, and map location. The system will allow users to: Create and manage accounts Search and filter accommodations View room details and availability Make reservations View booking history Cancel bookings (if allowed) Accommodation owners will be able to: Register their property Add room types and prices Update availability Manage bookings The first version will be a web-based system developed using PHP, HTML, CSS, JavaScript, MySQL, and Google Maps API.
 2. Overall Description 
2.1 Product Perspective SAFARI TANZANIA is a standalone web-based system that integrates accommodation booking with real-time location guidance. Unlike traditional systems that only focus on reservations, this platform combines booking functionality with mapping services. The system will function as a centralized tourism support tool. It will connect three main stakeholders: travelers, accommodation owners, and system administrators. The product will run through a web browser and will not require installation. It will have a user friendly interface that works on both desktop and mobile browsers. The system architecture will include a frontend (user interface), backend (server-side logic), and a database (data storage). The goal is to create a structured and reliable digital system rather than just a simple listing website.
 2.2 Product Goals The main goals of SAFARI TANZANIA are: To simplify the accommodation booking process To increase visibility for small and local accommodations To improve tourism digital services in Tanzania To provide accurate location guidance using maps To reduce booking confusion and misinformation To create a reliable and secure reservation system The system aims to reduce the inconvenience of switching between different platforms for booking and location searching. It also seeks to improve trust between travelers and accommodation providers by providing verified and structured information. 
3. Functional Requirements 
3.1 User Registration and Authentication The system shall allow users to register and log in securely. Travelers and accommodation owners must create accounts before accessing certain services. Users shall: Register using name, email, phone number, and password Log in using valid credentials Log out securely Reset password if forgotten Authentication ensures privacy, security, and personalized booking history. User sessions must be managed securely to prevent unauthorized access. 
3.2 Accommodation Management The system shall allow accommodation owners to manage their property listings. Owners shall: Add accommodation details (name, location, description) Upload images Add room types and prices Update room availability Edit or delete listings This module ensures accommodation information is always up to date and accurate for travelers. 
3.3 Booking Management The system shall allow users to make reservations. Users shall: Select accommodation and room Choose booking dates Confirm booking View booking history Cancel booking if policy allows The system shall automatically reduce availability after successful booking to prevent double booking. 
3.4 Location and Map Integration The system shall integrate Google Maps API. Users shall: View exact accommodation location See directions View map markers Access navigation support This feature improves travel convenience and reduces confusion in unfamiliar areas.
 4. Non-Functional Requirements 
4.1 Usability The system shall have a clean and simple interface. Navigation must be clear and consistent. Text should be readable with proper contrast. The design should work well on different screen sizes. 
4.2 Performance The system shall load pages quickly. Search results should display without noticeable delay. Booking confirmation must be processed efficiently.
 4.3 Security Passwords must be encrypted in the database. The system must use HTTPS in production. Input validation must prevent SQL injection and other attacks. 
4.4 Reliability The system must store booking data accurately. It must prevent duplicate bookings. Database backups should be maintained regularly. 
5. System Architecture Requirements 
5.1 Frontend HTML CSS JavaScript 
5.2 Backend PHP REST-like API structure 
5.3 Database MySQL Structured relational tables 
5.4 External Services Google Maps API
 6. Data Requirements Main entities include: Users Accommodations Rooms Bookings Payments Admin Relationships: One user can have many bookings One accommodation can have many rooms One room can have many bookings 
7. Conclusion This SRS defines the full structural and functional requirements of SAFARI TANZANIA. The system is designed to improve accommodation booking efficiency, increase digital visibility for small hospitality businesses, and simplify travel planning. Once approved, this document will guide database design, system development, testing, and deployment
## Hotel PMS migrations

For an existing database, back it up and apply migrations in order:

1. `sql/migrations/20261211_hotel_pms_trial_and_accounts.sql`
2. `sql/migrations/20261211_hotel_frontdesk_housekeeping.sql`

Fresh installations can import `database/schema.sql`, which includes these tables and fields. Do not apply the ALTER migrations again after importing the complete fresh-install schema. The trial is 15 days; subscription prices and automatic expiry enforcement are not enabled yet.

## Hotel PMS operations expansion

After the 20261211 tenant/trial and front-desk migrations, apply:
3. `sql/migrations/20261212_hotel_pms_full_operations.sql`
4. `sql/migrations/20261212_add_cash_payment_method.sql`

This migration adds:
- Individual physical room numbers and operational room status.
- Hotel guest profiles and guest-linked reservations.
- Walk-in booking channel and assigned physical room fields.
- Restaurant / bar / room-service POS products, orders and line items.
- Property expense ledger.
- Property-specific staff roles, permission JSON and staff-role assignments.

Owner portal pages added:
- `owner/room_units.php` — generate room numbers and update room status.
- `owner/room_allocation.php` — allocate physical rooms to confirmed reservations with date-overlap checks.
- `owner/guests.php` — register guest profiles, create walk-in reservations and record reception payments.
- `owner/pos.php` — menu items, restaurant sales, room service and room-charge settlement.
- `owner/expenses.php` — operational expense ledger.
- `owner/financial_reports.php` — daily, weekly and monthly paid-revenue / expense summaries.
- `owner/staff_roles.php` — create roles and assign module permissions to property staff.

Worker permissions are property-scoped. Staff need a role assignment granting the relevant permission to use worker bookings, payments/reports or housekeeping tasks.

Important accounting boundary: the current finance report is a management cash/paid-revenue summary. It is not statutory accounting and does not yet include payroll, tax, depreciation, supplier payables, commission settlement, refunds or accrual accounting. Room-charge POS orders remain open until explicitly settled at reception. Do not treat them as paid revenue before settlement.

Before production, run all SQL migrations against a staging copy, PHP lint on all changed PHP files, and end-to-end tests for overlapping reservations, guest check-in/out, room status, stock decrement, room-charge settlement and staff permission boundaries.
