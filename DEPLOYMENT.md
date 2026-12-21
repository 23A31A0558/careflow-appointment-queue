# Deployment and redeployment

These are deployment instructions. A passing local check does not establish that a hosted environment is live. Use only simulated data, personal noncommercial use and explicitly free resources. Stop at any prompt that would create a paid resource or authorize charges. Confirm free usage remains before builds. Do not accept trial upgrades.

## Provider checks on 21 December 2026

| Service | Suitable use and constraint | Provider reference |
| --- | --- | --- |
| Vercel Hobby | Free for personal noncommercial use. Includes 100 GB of fast data transfer per month. Hosts the React output with an SPA fallback. | [Plan](https://vercel.com/docs/plans/hobby) and [Vite](https://vercel.com/docs/frameworks/frontend/vite) |
| Render Free web service | $0 instance with 512 MB RAM. 750 free instance hours per workspace per month. Supports inbound WebSockets. After 15 minutes without incoming traffic it can spin down, and waking can take about a minute. Other quotas include builds and bandwidth. | [Free limits](https://render.com/docs/free), [pricing](https://render.com/pricing) and [WebSockets](https://render.com/docs/websocket) |
| MongoDB Atlas Free | M0 with 512 MB including indexes, approximately 100 operations per second and shared capacity. Choose a region close to the backend. | [Pricing](https://www.mongodb.com/pricing) and [limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) |

Avoid attaching payment methods or enabling overages for this demo. The frontend can display a reconnecting message during cold starts. Polling and live connections consume quota. Verify provider limits again at deployment.

## 1. Private source

Use the repository name `careflow-appointment-queue` and description “Academic MERN hospital booking and live queue demo for Kakinada”. Keep it private. Before pushing, confirm the staged list contains no .env files, secrets, sample accounts, data directories, build artifacts or credentials. Only .env.example templates belong in Git. Do not add the delivery ZIP.

If working from the extracted ZIP, initialize a new Git repository in the extracted folder and commit the source. Once authenticated with GitHub CLI, and only when the intended repository does not already exist, the following creates and pushes a private repository.

```sh
git init -b main
git add .
git diff --cached --check
git commit -m "Implement CareFlow appointments and live queues"
gh repo create careflow-appointment-queue --private --source=. --remote=origin --push --description "Academic MERN hospital booking and live queue demo for Kakinada"
```

For an existing private repository, inspect its remote and history before integrating. Never force-push. GitHub Actions runs lint, integration tests, build and a Chromium smoke test on pushes and pull requests. Check the account's included Actions minutes and spending cap.

## 2. Production database and backend

1. In Atlas, select a dedicated project and a **Free** cluster. Create a database user with readWrite only on the careflow database and a long unique password. Store the generated driver URI with `/careflow` before its query string. Percent-encode special characters in the password. Keep TLS and the replica set defaults.
2. In Render, connect the private repository as a Blueprint using `render.yaml`, or use a Node web service with the settings below. Review that the plan says Free. Use a new random JWT_SECRET of at least 40 characters from a password manager. The exact frontend origin can initially be an inert HTTPS origin such as `https://careflow.invalid` until the Vercel domain is assigned. Keep real secrets only in provider secret fields.
3. Open the Render service's **Connect → Outbound** information and add only its published outbound IPs or CIDRs to the Atlas project's IP access list. Do not open access to the entire internet. If the first startup happened before networking was allowed, redeploy once Atlas applies the list. Follow [Render's Atlas guide](https://render.com/docs/connect-to-mongodb-atlas).
4. Check the service's assigned HTTPS origin plus `/health`. Expect HTTP 200 with an ok value of true. Inspect `/api/directory` for three hospitals on the first seed. Set SEED_DEMO to false after seeding to avoid repeated startup work.
5. Bootstrap the administrator from a trusted machine. Temporarily allow only that machine's public IP, put the same database URI and valid server configuration in the private server environment, set a unique unused ADMIN_EMAIL and ADMIN_PASSWORD and run `npm run seed`. Remove the bootstrap credentials, remove the temporary IP entry and remove the production database URI from local development. Admin creation runs only in the seed CLI. Register a separate staff account and assign it through the admin dashboard.

| Backend setting | Value |
| --- | --- |
| Root and runtime | Repository root, Node 24 |
| Build | `npm ci --omit=dev --workspace=server` |
| Start | `npm start` |
| Health check | `/health` |
| PORT | Provider assigned |
| NODE_ENV | production |
| PROXY_HOPS | 1 for a single trusted proxy. Verify against the deployed network |
| MONGODB_URI, JWT_SECRET | Private server values only |
| FRONTEND_ORIGIN | Exact comma-separated trusted frontend origins with scheme and no paths or trailing slashes |
| SEED_DEMO | true for directory initialization, then false |

## 3. Frontend

Import the private repository into Vercel using the personal Hobby plan. Use **Other** as framework and the repository root as project root. `vercel.json` sets `npm ci --include=dev`, `npm run build`, output `client/dist`, route rewrites and security headers. Set only VITE_API_URL to the exact Render HTTPS origin without a trailing slash or /api. All VITE values are public. Set FRONTEND_ORIGIN on Render to the assigned production Vercel origin. Do not use wildcard preview domains. Redeploy Render and verify that requests from the frontend origin work.

Socket.IO uses that same API origin and the default /socket.io path. Use HTTPS and secure WebSockets. The included content security policy allows connections to Render subdomains. Narrow connect-src to the actual HTTPS and WSS host when assigned. Update it if using a custom domain.

## 4. Production acceptance checks

- Check /health, a direct /hospitals visit and a refresh on a protected route. Confirm a signed-out visitor is redirected to sign-in.
- Register two fictional accounts. Give only one account staff rights at one hospital. Verify forbidden admin and unrelated hospital requests return 403.
- Book a future same-day demo visit, verify its token survives refresh, check in from the staff profile and watch the patient's browser update. Confirm the socket upgrades and the events appear before the polling interval. Pause, resume, call next and complete.
- Book another visit, reschedule and cancel. Verify retired tokens remain in history and the newly released place is available. Confirm the report and events reflect the changes.
- Test another origin and confirm it is refused. Confirm the private repository and provider logs contain no secrets. Record actual public URLs and the verification time only after success.

## Maintenance

Push reviewed changes to main and inspect the checks before deploying the same commit on both providers. Rebuild the frontend after changing VITE_API_URL. Restart the backend after updating secrets and allowlists. For a failed release, redeploy the previous working commit and check database compatibility before reverting any data.

| Symptom | Check |
| --- | --- |
| First load is slow | Check Render health after wake-up and retry. Avoid artificial keep-alive traffic. |
| Mongo connection fails | Confirm Atlas IP entries, encoded credentials, database role, DNS and replica set support. |
| 403 in a browser | Match protocol and exact domain in FRONTEND_ORIGIN. Check user role and assigned hospitals. |
| Queue stays disconnected | Check WSS, content security policy, Render logs, session expiry and API URL. Sign in again if expired. |
| Direct page returns 404 | Check the Vercel root and SPA rewrite. |
| No times today | Check current IST, selected service, override, weekday, closures and capacity. Try tomorrow. |
| Local native download fails | Install a compatible MongoDB binary and set MONGOMS_SYSTEM_BINARY to its absolute path. For browser tests set CHROMIUM_PATH to an installed Chromium executable. |
