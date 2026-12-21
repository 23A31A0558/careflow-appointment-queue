# CareFlow

**Smart Hospital Appointment & Queue Management System · Kakinada, Andhra Pradesh**

A MERN academic demonstration for booking a visit, receiving a unique token and following a live service queue. Real directory entries identify locations only. All services, departments, capacities, schedules and appointments are simulated. No hospital receives a booking. Use fictional patient details. This project is unsuitable for emergency use or real patient care.

[Presentation and viva](PRESENTATION.md) · [REST and Socket.IO reference](API.md) · [Deployment guide](DEPLOYMENT.md) · [Validation and handover](PROGRESS.md)

## Problem and solution

A patient may know the booking number without knowing when to arrive or how many people are waiting. A receptionist also needs a reliable way to avoid allocating the same last seat twice. CareFlow separates a durable reservation ID from the changing order of checked-in patients. A transaction protects each booking, and staff actions update waiting patients without sharing other patients' names.

## Run on your laptop

Use Node.js 24 LTS, npm, a modern browser and an internet connection for the first install. Open a terminal inside the extracted project folder containing this README. No Atlas account, system MongoDB installation or environment file is required for the built-in demo.

```sh
npm ci
npm run dev
```

1. Wait for [the frontend](http://127.0.0.1:5173) and check [API health](http://127.0.0.1:4000/health). The first start downloads a real MongoDB 7.0.24 server through mongodb-memory-server-core. WiredTiger stores records under the ignored `.local/data` folder. A one-member replica set on loopback port 27417 supports transactions.
2. Use **Get started** to register a sample patient. Create two more accounts using `staff@example.test` and `admin@example.test` with passwords you choose. Sign out between registrations or use separate browser profiles. There is no shared password.
3. Leave the server running. Open a second terminal in the same folder and run these local-only commands.

```sh
npm run demo:role -- staff staff@example.test
npm run demo:role -- admin admin@example.test
```

4. Sign in again. The staff account starts with Apollo Hospitals. The admin can assign other hospitals under **Users & staff**. This helper only connects to the built-in loopback database. Never expose it or the development server to the internet.
5. Use separate browser profiles for a patient and staff. Book a future time today. If today's hours have passed, use **Schedules → Specific date** to add a later time in IST, and save. If the day is ending, book tomorrow and demonstrate check-in on that date. The automated browser test uses a controlled server clock to make a complete demo possible at any hour.
6. Stop with Ctrl+C. Restart from the same folder to retain records. The development signing secret rotates at startup, so sign in again. Keep ports 27417, 4000 and 5173 free.

## Roles and booking flow

| Role | Pages and actions |
| --- | --- |
| Visitor | Landing page, hospital search, filters, source links, login and registration |
| Patient | Overview, purpose and department selection, dates, review, confirmation, tracking, cancellation, rescheduling, past visits, notifications and profile |
| Staff | Assigned hospitals only, daily totals, list, check-in, pause, resume, call and start, completion, no-show, schedules and capacities |
| Admin | Reports and charts, hospitals, service categories, department assignments, user activation, staff permissions, schedules, queues, audit trail and missing demo data restoration |

**Select hospital → purpose → date and time → review → confirm → save token → track.** Registration always creates a patient. Hospital codes cannot be edited. The client stores a theme preference and a per-tab session token. MongoDB is the authority for all visits and capacity.

## How it works

- React, Vite, React Router, Tailwind CSS, Framer Motion, Lucide and Recharts render the interface. The API client calls Express over HTTP and connects Socket.IO to the same Node server.
- Express uses Zod input schemas, bcryptjs password hashes, six-hour signed bearer tokens, per-request account checks, role and ownership checks, a CORS allowlist, Helmet and an authentication rate limit. A changed role or logout revokes prior sessions by incrementing a version. No ambient authentication cookie is used. A script injection could read session storage, so keep the frontend locked down and avoid untrusted scripts.
- Mongoose defines User, Hospital, Service, HospitalService, Schedule, Slot, Appointment, TokenCounter, QueueSession, Notification and AuditEvent. A configuration identifies one hospital, service and optional department. Server startup initializes indexes. The server rejects standalone MongoDB deployments.
- Schedule edits and bookings update the same configuration to prevent stale concurrent writes. Booking also updates the hospital to guard against concurrent deactivation. The extra serialization is a throughput tradeoff suitable for a small demo.

### Slot rules

Hospital time is Asia/Kolkata. A start instant is stored as a UTC BSON Date. The separate IST day string scopes counters and queues. Dates through 60 days ahead are accepted. A date override replaces that service's weekly pattern. A start at or before the server clock is expired. A closed time or weekday is unavailable. Remaining seats are the schedule capacity minus reservations. The page polls every 15 seconds and the transaction rechecks the clock just before returning. At 10:15 IST, 09:00 and 10:00 today have passed. Both are available tomorrow if open and below capacity.

Closing a slot or disabling a service stops new reservations while preserving existing ones. A capacity reduction below existing usage is rejected. Staff can still handle previously booked visits.

### Tokens and retries

A booking transaction checks eligibility, reserves one unit, increments a counter scoped to hospital and IST day, creates the appointment and saves notification and audit records. The complete token has a unique index. The counter's hospital and day pair and the patient's idempotency key pair also have unique indexes. For example, `CFK01-20261222-0001` uses a minimum of four sequence digits. The API accepts the same UUID for retries of one request and rejects its reuse for another request. Never infer position from the number.

Only confirmed visits more than 30 minutes away can be changed. Cancellation releases capacity once. Rescheduling creates a new reservation and token, cancels the old one with a reason and links both within the same transaction. Failed changes roll back. Counters never decrement.

### Queue policy

One daily session exists per configuration and IST day. Check-in opens on the visit day. Early check-in is allowed. Calling the next patient also starts consultation. An existing consultation must finish before another starts. Waiting patients are ordered by scheduled start, then check-in time, then record ID. The active consultation counts as one person ahead. A pause blocks new calls. Staff may mark a confirmed or waiting visit as a no-show from its scheduled start. Completed, cancelled and no-show visits do not count.

The estimate multiplies people ahead by the configured average minutes. Delays can change it. The estimate is hidden before check-in and during pauses. Authenticated Socket.IO connections join only their own user room. A refresh signal has no patient data. The page fetches its own details, reconnects on network loss and also polls every 15 seconds. The staff list polls every seven seconds.

## Folder guide

| Path | Responsibility |
| --- | --- |
| `client/src/main.jsx` and `common.jsx` | Routing, directory, login, layout, reusable UI, request state and themes |
| `client/src/Patient.jsx` | Wizard, queue tracker, history and notifications |
| `client/src/Manage.jsx` and `Chart.jsx` | Staff and admin pages |
| `server/app.js` and `admin.js` | HTTP, auth, realtime and management APIs |
| `server/booking.js` and `time.js` | Transaction, queue and clock logic |
| `server/models.js` and `seed.js` | Collections, indexes, sample directory and schedules |
| `server/dev.js` and `index.js` | Local and hosted entry points |
| `server/test.js` and `smoke.js` | Database integration tests and production browser journey |
| `.github/workflows/check.yml` | Automated checks on pushes and pull requests |

## Use a separate MongoDB instance

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`. Only do this for custom configuration. Supply a replica set URI with a database name and a random secret of at least 40 characters. Set the exact frontend origin and API base URL without trailing slashes. The example points to a local rs0 replica set. If starting your own local instance, create an empty data directory and run the following in separate terminals with MongoDB and mongosh installed.

```sh
mongod --dbpath ./data --replSet rs0 --bind_ip 127.0.0.1
mongosh --eval "rs.initiate()"
```

Wait for a primary. Use `npm run seed` to add missing records. To bootstrap one privileged account, temporarily set ADMIN_EMAIL to an unused address and ADMIN_PASSWORD to a unique passphrase of 14–72 bytes with at least 14 characters in the private server environment. Remove both after seeding. The seed command never overwrites an existing account. Run `npm run dev` with MONGODB_URI set to launch both parts, or run `npm start` and `npm run dev -w client -- --host 127.0.0.1` separately. Always use `npm start` for a hosted backend.

## Verification

```sh
npm run lint
npm test
npm run build
npx playwright install chromium --only-shell
npm run smoke
npm audit
```

Stop the dev server before the browser run. Tests use isolated temporary replica sets. The smoke test starts the production bundle on 4173 and a test API on 4000. Build it with the default local API URL. A compatible installed browser can be selected with CHROMIUM_PATH. An existing compatible mongod can be selected with MONGOMS_SYSTEM_BINARY. Use a standard Node 24 environment and ensure that native downloads are allowed.

## Directory provenance

Checked on 21 December 2026. Only names and location information come from the linked sources. The app's hospital codes, choices, example department labels, hours and visit times are invented for the academic simulation. They imply no affiliation, medical specialty, fee, provider or live availability.

| Listing | Locality in Kakinada | Source |
| --- | --- | --- |
| Apollo Hospitals | Suryaraopeta Main Road | [Apollo Hospitals](https://www.apollohospitals.com/hospitals/apollo-hospitals-kakinada) |
| Medicover Hospitals | ADB Road, near Achampet Junction | [Medicover Hospitals](https://www.medicoverhospitals.in/hospitals/andhra-pradesh/kakinada/) |
| Government General Hospital | Raja Ram Mohan Roy Road | [Kakinada district directory](https://kakinada.ap.gov.in/directory/) |

## Limitations and future work

Academic demonstration only. No clinical details, verified hospital access, real bookings, payments, SMS, email verification or password recovery are provided. Each service has a single consultation channel per day. Long-running workspaces need retention rules and backup arrangements. Scaling beyond one API instance requires shared Socket.IO state and a shared rate-limit store. Before any real rollout, obtain hospital authorization, review privacy and security, implement recovery and stronger identity controls, and test load, observability, data retention and disaster recovery.
