# CareFlow handover · 21 December 2026

## Local verification

The source package includes the client, API, models, migrations via index initialization, seed, admin bootstrap, local role helper, tests, provider configurations and CI workflow. All checks below were performed locally with Node 24.24, npm 11, MongoDB 7.0.24 in replica-set mode and Chromium 158. The environment used explicit MONGOMS_SYSTEM_BINARY and CHROMIUM_PATH overrides for native executables.

| Check | Observed result |
| --- | --- |
| Clean npm ci and restart | Passed. The directory retained all three IDs after restarting the local database. |
| npm run lint | Passed |
| npm test | 16 passed, 0 failed. Includes Indian midnight, expiry rollback, competing requests, retries, role revocation, staff isolation, queue status, no-show, capacity, cancellation and rescheduling. |
| npm run build | Passed |
| npm run smoke | Passed against the built bundle and a temporary database using a controlled IST clock. Includes registration after hospital selection, live updates, staff completion, rescheduling, cancellation, history, notifications, schedule saving, admin pages and direct-route reloads. |
| Responsive and keyboard checks | Checked 390, 768 and 1440 pixel layouts, focus by Tab, keyboard service selection, saved dark theme, light and system preference switching. This is a targeted check, not a full accessibility audit. |
| Local role setup | Staff and admin promotions followed by sign-in passed |
| Production-only API install and startup | Health 200, directory 200 with three hospitals, disallowed browser origin 403 |
| npm audit | Zero reported vulnerabilities at check time |
| Staged files | Checked for credentials, common secret patterns, private keys, accidental local database files and whitespace errors. No matches found. |

## External steps pending at packaging

1. Create or authorize a private repository under 23A31A0558 named careflow-appointment-queue. Push the reviewed source and verify the workflow, branch and visibility.
2. Connect the intended hosting accounts. Check free quotas and avoid all paid plans. Follow DEPLOYMENT.md to configure a restricted Atlas user, Render outbound network rules and environment secrets.
3. Deploy the API and Vercel site, update the exact CORS origin, and verify the production database, direct routes, WebSocket refresh and complete booking flow.
4. Record the assigned GitHub, frontend and health URLs only after checking them. No public service or hosted verification is represented by these local results.

For setup use README.md. For the two-minute demonstration, architecture explanation, project abstract and viva use PRESENTATION.md.
