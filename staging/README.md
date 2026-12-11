# Safari Tanzania staging

This environment starts the PHP web application and a private MariaDB database
with the clean schema. The web app binds to localhost, and demonstration
payments are disabled.

1. Set `SAFARI_DB_PASSWORD` to a random password in your shell or local `.env`.
2. Run `docker compose up --build -d` from the repository root.
3. Open `http://localhost:8080/public/index.php`.
4. Run the shared database booking check:

   ```sh
   docker compose exec -e SAFARI_STAGING_TEST=1 web php scripts/check_staging_booking.php
   ```

The check uses two independent PHP processes for the final room, verifies the
owner's reservation and the database price, then cancels and rebooks the room.
It creates and removes uniquely named test records.

## Hotel pilot

Create owner and traveler accounts from the registration page. Use an
authorized staging administrator to approve the hotel after the owner has
entered its rooms, images, and contact details. Use separate browser sessions
for the owner and traveler.

- Search using region, dates and number of guests. Confirm the price and
  reservation, and check that the owner can see it.
- Cancel from My Bookings. Confirm that the same room can be booked again.
- Register a service such as a safari excursion. Submit an inquiry as the
  traveler and open Experience inquiries on the owner's Services page.

## Direct hotel website link

Set `SAFARI_PUBLIC_ORIGIN` to the public origin of the PHP installation for a
shareable link. In the owner portal, open Properties and copy the link shown
for an approved accommodation. Put that link behind the hotel's Book Now
button. The guest chooses a room and dates, signs in if required, and reaches
the same reservation and inventory flow as a marketplace guest. The owner
Bookings table labels bookings started via the hotel link.

Check the last room using two sessions, one starting from that link and the
other from the public marketplace. The CLI staging check exercises the same
two origins in separate processes and checks the recorded label. This direct
link does not sync inventory from another PMS.

The existing Chrome demo is separate static hosting. A PHP-capable host and a
database are required to publish this staging app beyond localhost.
Use an isolated database for the pilot and obtain authorization before using
real hotel or guest data.

Real payment processing requires a provider account and validated payment
notifications. The staging app reserves rooms without charging the traveler.
