# CUC Connect

Online reporting and management system for Kenya's Court Users' Committees (CUCs), built for the NCAJ.

**Stack:** Cloudflare Workers + Hono + D1 (database) + R2 (file uploads, added later) + Cron Triggers (scheduled reminders). Server-rendered and low-bandwidth by design.

## What this build covers
- Email + password sign-in with server-side sessions
- Three admin levels: National (NCAJ), County, Station - each query is scoped to the user's level
- CUC registry: list and register committees, with the 47 counties pre-loaded
- Dashboard shell with live counts

## Roadmap (next commits)
- Uniform minutes template (fill online, or download, complete offline and upload)
- Training-partner accountability register with auto-reminders (R2 + Cron)
- Twice-yearly, department-specific needs assessment
- Analytics dashboard: capability heat-map, flagged patterns, reporting status

All analytics are plain database queries - no AI model is required to run the system.

## Deploy

1. Install dependencies:
   ```
   npm install
   ```
2. Create the D1 database and paste its id into `wrangler.toml` (`database_id = "..."`):
   ```
   npx wrangler d1 create cuc-connect
   ```
3. Apply migrations (creates the tables and seeds the 47 counties):
   ```
   npx wrangler d1 migrations apply cuc-connect --remote
   ```
4. Deploy:
   ```
   npx wrangler deploy
   ```
5. Open the Worker URL and go to **/setup** to create the first National administrator.

## Local development
```
npx wrangler d1 migrations apply cuc-connect --local
npx wrangler dev
```

## Project layout
```
migrations/        D1 schema + county seed
src/
  index.ts         Worker entry: middleware, routes, scheduled() handler
  types.ts         Env + shared types
  auth.ts          password hashing, sessions
  layout.ts        shared HTML layout + styles
  routes/
    auth.ts        setup / login / logout
    dashboard.ts   dashboard
    cucs.ts        CUC registry
```
