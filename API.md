# CareFlow API guide

The development base URL is `http://127.0.0.1:4000`. Use JSON bodies, `Content-Type: application/json` and `Authorization: Bearer <session>` for protected routes. All routes below use the `/api` prefix except `GET /health`, which pings MongoDB and returns `{"ok":true}`. No cookies are required.

Successful writes return the affected record or an acknowledgement. List endpoints return `{items,total}` with `?page=1&limit=20` and a maximum limit of 100. The directory returns all active demo entries. Errors use `{error}`. Common codes are 400 invalid input, 401 invalid session, 403 forbidden, 404 missing record, 409 conflict, 429 throttled and 500 unexpected failure.

## Public and account endpoints

| Method and path | Input and result |
| --- | --- |
| GET /directory | Active hospitals, configurations with populated service, server time and today in IST |
| GET /slots?config=ID&day=YYYY-MM-DD | Time, remaining places and status per scheduled slot |
| POST /register | name, email and password of at least 10 characters and up to 72 bytes. Returns user and token |
| POST /login | Email and password. Returns user and token |
| GET /me | Current profile and role |
| PATCH /me | name |
| POST /logout | Revokes the user's sessions |

## Patient

| Method and path | Input and result |
| --- | --- |
| POST /appointments | Request example below. Returns committed appointment |
| GET /appointments?view=upcoming | Also accepts past. Omit view to include all |
| GET /appointments/:id | Appointment plus queue status, people ahead, last update and change eligibility |
| POST /appointments/:id/reschedule | Same body as creation with a fresh request key |
| POST /appointments/:id/cancel | Empty object |
| GET /notifications | Patient's paginated events |
| POST /notifications/read | Marks own notices read |

Use a configuration ID returned by the directory and a time returned by slots. Generate `Idempotency-Key` with `crypto.randomUUID()` once per action. Send the same key and body if the network fails. Different inputs with a previously used key return 409. Example request shape with illustrative values only.

```json
{"config":"0123456789abcdef01234567","day":"2026-12-22","time":"09:00"}
```

## Staff and admin

All following paths start with `/api/manage`. Staff are restricted to assigned hospitals. Admins can manage all.

| Method and path | Input or result |
| --- | --- |
| GET /directory | Accessible hospitals, active and inactive configurations, category list and today |
| GET /queue?config=ID&day=YYYY-MM-DD | Paginated appointments with patient names, daily hospital counts and pause state |
| POST /queue/:action | config and day. Add appointment ID as appointment for check-in, complete or no-show. Other actions are pause, resume and next |
| GET /schedule/:config/:day | Date override with weekly fallback. Use * for the weekly schedule |
| PUT /schedule/:config/:day | times and closed arrays of HH:mm strings, capacity from 1 to 100, weekdays numbered Sunday 0 through Saturday 6 |

Admin only under the same prefix.

| Method and path | Input or result |
| --- | --- |
| GET /reports | User and active hospital counts plus all appointment counts by status |
| GET /users or /events | Paginated user records without hashes or audit events with actor |
| PATCH /users/:id | role of patient or staff, active boolean and hospitals ID array. Admin accounts are protected |
| POST /hospitals | name, locality and unique immutable uppercase alphanumeric code, length 3–12 |
| PATCH /hospitals/:id | active boolean |
| POST /services | name of a non-emergency category |
| POST /configs | hospital and service IDs, department string or empty string and minutes from 1 to 240 |
| PATCH /configs/:id | active boolean and minutes |
| POST /seed | Restores missing demo entries while preserving edited schedules and bookings |

## Realtime

Connect using `io(apiOrigin,{auth:{token}})`. The server derives the room from the authenticated user. Clients cannot pick a room. On `refresh` or reconnect, request the current appointment again. Staff mutations emit after commit. Scheduled polling covers missed events.
