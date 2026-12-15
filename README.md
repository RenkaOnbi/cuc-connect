# CUC Connect

Online reporting and management system for Kenya's Court Users' Committees (CUCs), built for the NCAJ.

**Stack:** Cloudflare Workers + Hono + D1 (database) + R2 (file uploads, added later) + Cron Triggers (scheduled reminders). Server-rendered and low-bandwidth by design.

## What this build covers
- Email + password sign-in with server-side sessions
- Three admin levels: National (NCAJ), County, Station - each query is scoped to the user's level
- CUC registry aligned to the needs-assessment attributes:
  - searchable county field (type-ahead over the 47 counties)
  - levels spelled out (High Court station, Magistrate station, Specialised court, County CUC)
  - institutions-represented multi-select (Judiciary, ODPP, NPS, KPS, PACS, DCS, AG/DOJ, LSK, CSO, Community, Other)
- Bulk import on the same page as the single-CUC form: download a template, fill it, upload it;
  clean rows are added in the background and messy rows are reported back
- Minutes & Reports: submit a quarterly report as free text (no wording rules); a downloadable
  Word template to draft offline, then paste the text in (no file upload back); each submission
  gets a reference and an instant acknowledgement; reports are listed and viewable, scoped by role
- Dashboard shell with live counts

### The import template
`/cucs/template.xlsx` is a ready-made Excel template (bundled with the Worker). It has drop-downs for
county (47), level (4), status, and a Yes/No column for each institution, so field staff pick from lists
rather than typing free text.

Columns: `name · county · level · station · chair · members · status` followed by one column per
institution (Judiciary, ODPP, Police (NPS), Prisons (KPS), Probation (PACS), Children services (DCS),
Office of the AG / DOJ, Law Society / Bar, Civil society, Community / special-interest rep, Other).

On upload the system first checks it is the right template (name / county / level columns present),
then imports every clean row and lists any skipped rows (unknown county or unrecognised level).
A single free-text `institutions` column (comma/semicolon separated) is also accepted, for Kobo exports
that use that shape.

To regenerate the template: `python3 scripts/gen_template.py` (requires `openpyxl`).

## Roadmap (next commits)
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
