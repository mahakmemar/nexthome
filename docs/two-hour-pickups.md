# Two-hour pickup windows and Admin tables

All shared posting, batch, guest welcome, edit and relist time pickers generate two-hour windows, with hourly start choices from07:00 to21:00. Thirty choices across fourteen dates are still supported. Generated seed/maintenance offers use two hours too. Stored one-hour offers and confirmed bookings keep their original duration; parsing and validation remain compatible with those existing records. No existing seller's offered availability or agreed pickup time is extended silently.

The stored end hour controls expiry, booking phase, on-the-way eligibility, rating and automatic no-show release. Two-hour slots do not expire or release after their first hour. Midnight rollover is supported; reminders/grace periods retain their existing settings.

Every Admin table is inside a native details disclosure. Users, ads, guest links, pickup journeys and Analytics breakdowns start closed and can be expanded independently with an arrow, mouse or keyboard. The Analytics daily-data table retains its existing collapsed disclosure. Filtering, pagination, copying guest links and removing ads remain inside their existing sections.
