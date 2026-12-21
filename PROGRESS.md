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

## GitHub and hosting

- Private GitHub repository created at [23A31A0558/careflow-appointment-queue](https://github.com/23A31A0558/careflow-appointment-queue). All 43 files were uploaded in commit c7a755b. The source tree matched the local version. [GitHub Actions run 1](https://github.com/23A31A0558/careflow-appointment-queue/actions/runs/50836198562) passed, including Chromium.
- Vercel project careflow-appointment-queue created on the personal Hobby account with Node 24, npm ci --include=dev, npm run build and client/dist. Automatic GitHub linking requires the account's GitHub login connection. A direct deployment is also possible.
- The Atlas connection is installed. Organization policy currently disables AI clients. An organization owner can review Organization Settings → App Connections. Use a dedicated demo organization if enabling read and write access.
- Render account connection and the production database are pending. No published site, API or hosted booking verification is claimed.

## Next steps

1. After access is available, create a free Atlas cluster in a dedicated project. Provision the careflow-only database user and allow only the new Render service's outbound IPs.
2. Deploy the Node API on Render Free, configure the authentication secret and exact CORS origin, then set VITE_API_URL and publish the Vercel frontend. Verify /health, direct route refresh, a demo booking and live queue updates according to DEPLOYMENT.md.
3. Record the verified URLs and release revision here.

For setup use README.md. For the two-minute demonstration, architecture explanation, project abstract and viva use PRESENTATION.md.
