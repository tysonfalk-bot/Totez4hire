# Totes4Hire (beta)

Totes4Hire is a rural delivery marketplace. People post things they need picked up and delivered ("totes"), and drivers who are already traveling that route accept them.

This repository is the beta version, moved off Replit so it runs on any Node host. It is set up to deploy on [Railway](https://railway.com).

## What works in the beta

- Email and password accounts (sign up, log in, log out)
- Posting a delivery request, with or without an account (guests can sign up later with the same email to claim their requests)
- Item photo uploads
- Map of open requests and live drivers, plus a list view for keyboard and screen-reader users
- Driver sign-up with vehicles, regular routes, and payment handles
- Driver dashboard: nearby pickups along your route, accept, mark picked up, verify delivery with a photo, delivery history
- "My Totes" page for requesters: status, message your driver, confirm delivery, cancel, report a problem
- Messaging between requester and driver on each tote
- Disputes and grievances, reviewed in the admin dashboard
- Admin dashboard (`/admin/b3x`): all totes, scheduled deliveries, disputes, beta feedback, and a "Load demo data" button
- A Feedback button on every page that sends beta feedback to the admin dashboard

Payments are not processed in the beta. Drivers list Venmo, Zelle, or Cash App handles and people settle up directly.

## Tech

React 18, TypeScript, Vite, Tailwind, shadcn/ui, TanStack Query, Leaflet (OpenStreetMap tiles), Express, WebSockets, PostgreSQL with Drizzle ORM.

## Run it locally

You need Node 20 or newer and PostgreSQL.

```bash
cp .env.example .env        # then edit the values
npm install
npm run dev                 # http://localhost:5000
```

Database tables are created automatically on startup from the files in `migrations/`.

To load sample Nevada drivers and requests, sign in to the admin dashboard and press **Load demo data** (or `POST /api/dev/seed-nevada` while running in development).

## Environment variables

| Name | Required | What it is |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string. Railway fills this in when you add a Postgres database and reference it. |
| `SESSION_SECRET` | yes | A long random string used to sign login cookies. |
| `ADMIN_USERNAME` | yes | Username for the admin dashboard at `/admin/b3x/login`. |
| `ADMIN_PASSWORD` | yes | Password for the admin dashboard. Use a strong one. |
| `UPLOAD_DIR` | recommended | Where photos are saved. On Railway, attach a volume at `/data` and set this to `/data/uploads`, or photos are lost on each deploy. |
| `MAPBOX_ACCESS_TOKEN` | optional | Road-following routes from Mapbox. Without it the app uses the free public OSRM router. |
| `OSRM_URL` | optional | Your own OSRM server instead of the public demo one. |
| `DATABASE_SSL` | optional | Set to `true` if your database requires SSL and the URL does not say `sslmode=require`. |

## Deploy on Railway

1. In Railway, create a new project and choose **Deploy from GitHub repo**, then pick this repository.
2. In the same project, click **+ Create** and add **Database → PostgreSQL**.
3. Open the web service, go to **Variables**, and add:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (Railway offers this as a reference)
   - `SESSION_SECRET` = any long random text
   - `ADMIN_USERNAME` and `ADMIN_PASSWORD`
   - `UPLOAD_DIR` = `/data/uploads`
4. Right-click the web service, choose **Attach volume**, and mount it at `/data`.
5. Under **Settings → Networking**, click **Generate Domain** to get a public link.

Railway builds with `npm run build` and starts with `npm start` (see `railway.json`). The health check is `/healthz`.

## Useful scripts

- `npm run dev` starts the dev server with hot reload
- `npm run build` builds the client and server into `dist/`
- `npm start` runs the production build
- `npm run check` type-checks everything
- `npm run db:generate` creates a new migration after you change `shared/schema.ts`

## Beta testing

See [BETA_TESTING.md](BETA_TESTING.md) for a short script testers can follow.
