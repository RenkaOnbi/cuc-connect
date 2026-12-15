import { Hono } from 'hono';
import { html } from 'hono/html';
import * as XLSX from 'xlsx';
import type { Env, User, Variables } from '../types';
import { layout } from '../layout';
import {
  LEVELS,
  INSTITUTIONS,
  normalizeLevel,
  resolveInstitution,
  encodeInstitutions,
  decodeInstitutions,
  institutionLabel,
} from '../constants';

const r = new Hono<{ Bindings: Env; Variables: Variables }>();

// All registry routes require a signed-in user.
r.use('*', async (c, next) => {
  if (!c.get('user')) return c.redirect('/login');
  await next();
});

const canManage = (u: User) => u.role === 'national' || u.role === 'county';

interface CucRow {
  id: number;
  name: string;
  level: string;
  station: string | null;
  status: string;
  chair: string | null;
  members: number | null;
  institutions: string | null;
  county: string;
}

function asStrings(v: unknown): string[] {
  const arr = Array.isArray(v) ? v : v == null ? [] : [v];
  return arr.filter((x): x is string => typeof x === 'string');
}

function institutionPills(stored: string | null) {
  const codes = decodeInstitutions(stored);
  if (!codes.length) return html`<span class="sub">-</span>`;
  return html`<span class="tags">${codes.map((c) => html`<span class="tag">${institutionLabel(c)}</span>`)}</span>`;
}

// ---- Registry list ----
r.get('/', async (c) => {
  const user = c.get('user')!;
  let scope = '';
  const binds: (string | number)[] = [];
  if (user.role === 'county' && user.county_id) {
    scope = 'WHERE c.county_id = ?';
    binds.push(user.county_id);
  } else if (user.role === 'station' && user.cuc_id) {
    scope = 'WHERE c.id = ?';
    binds.push(user.cuc_id);
  }

  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.name, c.level, c.station, c.status, c.chair, c.members, c.institutions, co.name AS county
     FROM cucs c JOIN counties co ON co.id = c.county_id
     ${scope} ORDER BY co.name, c.name`,
  )
    .bind(...binds)
    .all<CucRow>();

  const add = canManage(user);
  const rows = results.map(
    (x) => html`<tr>
      <td>${x.name}</td>
      <td>${x.county}</td>
      <td>${x.level}</td>
      <td>${x.station ?? ''}</td>
      <td>${institutionPills(x.institutions)}</td>
      <td>${x.members ?? ''}</td>
      <td><span class="pill ${x.status === 'active' ? 'p-ok' : 'p-na'}">${x.status}</span></td>
    </tr>`,
  );

  return c.html(
    layout({ title: 'CUC Registry', user, active: 'cucs' }, html`<header class="top">
        <h1>CUC Registry</h1>
        ${add
          ? html`<a class="btn" style="background:#eef4f2;color:#0f5c4c;margin-right:8px" href="/cucs/import">Import from XLS</a><a class="btn" href="/cucs/new">+ Register CUC</a>`
          : ''}
      </header>
      <div class="wrap">
        <p class="lead">Every Court Users' Committee profiled - county, station, level, institutions represented and membership.</p>
        <div class="card"><table>
          <thead><tr><th>CUC</th><th>County</th><th>Level</th><th>Station</th><th>Institutions</th><th>Members</th><th>Status</th></tr></thead>
          <tbody>${rows.length ? rows : html`<tr><td colspan="7" class="sub">No CUCs yet.${add ? ' Register one, or import a list from XLS.' : ''}</td></tr>`}</tbody>
        </table></div>
      </div>`),
  );
});

// ---- Register one CUC ----
r.get('/new', async (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');
  const { results: counties } = await c.env.DB.prepare('SELECT name FROM counties ORDER BY name').all<{ name: string }>();
  const countyOptions = counties.map((co) => html`<option value="${co.name}"></option>`);
  const err = c.req.query('error');

  return c.html(
    layout({ title: 'Register CUC', user, active: 'cucs' }, html`<header class="top"><h1>Register a CUC</h1></header>
      <div class="wrap"><div class="card" style="max-width:560px">
        ${err === 'county' ? html`<div class="err" style="margin:12px 12px 0">Pick a county from the list.</div>` : ''}
        <form method="post" action="/cucs">
          <label>CUC name<input name="name" required placeholder="e.g. Garissa Magistrate CUC" /></label>
          <label>County<input name="county" list="counties" required placeholder="Start typing a county..." autocomplete="off" />
            <datalist id="counties">${countyOptions}</datalist>
          </label>
          <label>Level<select name="level">
            ${LEVELS.map((l) => html`<option>${l}</option>`)}
          </select></label>
          <label>Station / court<input name="station" placeholder="e.g. Garissa Law Courts" /></label>
          <label style="margin-bottom:6px">Institutions represented</label>
          <div class="checks">
            ${INSTITUTIONS.map(
              (i) => html`<label class="chk"><input type="checkbox" name="institutions" value="${i.code}" /> ${i.label}</label>`,
            )}
          </div>
          <div class="row">
            <label>Chair<input name="chair" /></label>
            <label>Members<input type="number" name="members" min="0" /></label>
          </div>
          <button class="btn" type="submit">Save CUC</button>
        </form>
      </div></div>`),
  );
});

r.post('/', async (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');
  const b = await c.req.parseBody({ all: true });

  const name = String(b.name || '').trim();
  const countyName = String(b.county || '').trim();
  const level = normalizeLevel(String(b.level || '')) || LEVELS[1];
  const station = String(b.station || '').trim() || null;
  const chair = String(b.chair || '').trim() || null;
  const members = b.members ? parseInt(String(b.members), 10) : null;
  const institutions = encodeInstitutions(
    asStrings(b.institutions).map((code) => resolveInstitution(code) || '').filter(Boolean),
  );

  // Resolve county by name. County coordinators are pinned to their own county.
  let countyId: number | null = null;
  if (user.role === 'county' && user.county_id) {
    countyId = user.county_id;
  } else {
    const row = await c.env.DB.prepare('SELECT id FROM counties WHERE name = ? COLLATE NOCASE')
      .bind(countyName)
      .first<{ id: number }>();
    countyId = row?.id ?? null;
  }
  if (!name) return c.redirect('/cucs/new');
  if (!countyId) return c.redirect('/cucs/new?error=county');

  await c.env.DB.prepare(
    'INSERT INTO cucs (name, county_id, level, station, chair, members, institutions) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(name, countyId, level, station, chair, members, institutions)
    .run();
  return c.redirect('/cucs');
});

// ---- Bulk import from XLS / Kobo export ----
interface ParsedCuc {
  name: string;
  county: string;
  county_id: number;
  level: string;
  station: string | null;
  chair: string | null;
  members: number | null;
  institutions: string;
  status: string;
}

function importForm(user: User, message?: unknown) {
  return layout(
    { title: 'Import CUCs', user, active: 'cucs' },
    html`<header class="top"><h1>Import CUCs from XLS</h1></header>
      <div class="wrap"><div class="card" style="max-width:640px"><div style="padding:12px">
        ${message ?? ''}
        <p class="sub">Upload the exported Kobo / Excel file. One row per CUC. Expected columns (header names, any order):</p>
        <div class="cols">name · county · level · station · chair · members · institutions · status</div>
        <p class="sub"><b>institutions</b>: separate several with a comma or semicolon (e.g. "Judiciary; ODPP; NPS"). <b>level</b>: one of ${LEVELS.join(', ')}. <b>county</b>: any of the 47 counties.</p>
        <form method="post" action="/cucs/import" enctype="multipart/form-data">
          <div class="filebox"><input type="file" name="file" accept=".xlsx,.xls,.csv" required /></div>
          <button class="btn" type="submit">Upload &amp; preview</button>
        </form>
      </div></div></div>`,
  );
}

r.get('/import', (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');
  return c.html(importForm(user));
});

r.post('/import', async (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');

  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) return c.html(importForm(user, html`<div class="err">No file received. Choose a file and try again.</div>`));

  let records: Record<string, unknown>[];
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const wb = XLSX.read(data, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: false });
  } catch {
    return c.html(importForm(user, html`<div class="err">Could not read that file. Make sure it is a valid .xlsx, .xls or .csv.</div>`));
  }

  // County lookup
  const { results: counties } = await c.env.DB.prepare('SELECT id, name FROM counties').all<{ id: number; name: string }>();
  const countyByName = new Map(counties.map((co) => [co.name.toLowerCase(), co.id]));

  const valid: ParsedCuc[] = [];
  const errors: { row: number; reason: string }[] = [];

  records.forEach((raw, idx) => {
    const rowNo = idx + 2; // +1 header, +1 for 1-based
    const row: Record<string, string> = {};
    for (const k of Object.keys(raw)) row[k.trim().toLowerCase()] = String(raw[k] ?? '').trim();
    const get = (...keys: string[]) => {
      for (const k of keys) if (row[k]) return row[k];
      return '';
    };

    const name = get('name', 'cuc', 'cuc name');
    const countyName = get('county');
    const levelRaw = get('level');
    if (!name) {
      errors.push({ row: rowNo, reason: 'missing CUC name' });
      return;
    }
    const countyId = countyByName.get(countyName.toLowerCase());
    if (!countyId) {
      errors.push({ row: rowNo, reason: `unknown county "${countyName || '(blank)'}"` });
      return;
    }
    const level = normalizeLevel(levelRaw);
    if (!level) {
      errors.push({ row: rowNo, reason: `unrecognised level "${levelRaw || '(blank)'}"` });
      return;
    }
    const instTokens = get('institutions').split(/[;,]/).map((s) => s.trim()).filter(Boolean);
    const institutions = encodeInstitutions(instTokens.map((t) => resolveInstitution(t) || '').filter(Boolean));
    const membersRaw = get('members');
    const members = membersRaw ? parseInt(membersRaw, 10) : null;
    const status = get('status').toLowerCase() === 'inactive' ? 'inactive' : 'active';

    valid.push({
      name,
      county: countyName,
      county_id: countyId,
      level,
      station: get('station', 'court') || null,
      chair: get('chair') || null,
      members: members !== null && !Number.isNaN(members) ? members : null,
      institutions,
      status,
    });
  });

  const sample = valid.slice(0, 8).map(
    (v) => html`<tr><td>${v.name}</td><td>${v.county}</td><td>${v.level}</td><td>${v.station ?? ''}</td></tr>`,
  );
  const errList = errors.slice(0, 20).map((e) => html`<li>Row ${e.row}: ${e.reason}</li>`);

  return c.html(
    layout({ title: 'Import preview', user, active: 'cucs' }, html`<header class="top"><h1>Import preview</h1></header>
      <div class="wrap">
        <p class="lead"><b>${valid.length}</b> CUCs ready to import${errors.length ? html` · <span style="color:#a6382a">${errors.length} row(s) with problems (skipped)</span>` : ''}.</p>
        ${errors.length
          ? html`<div class="card" style="padding:12px"><b style="font-size:13px">Rows that will be skipped</b><ul class="sub">${errList}</ul>${errors.length > 20 ? html`<p class="sub">...and ${errors.length - 20} more.</p>` : ''}</div>`
          : ''}
        ${valid.length
          ? html`<div class="card"><table>
              <thead><tr><th>CUC</th><th>County</th><th>Level</th><th>Station</th></tr></thead>
              <tbody>${sample}</tbody>
            </table></div>
            ${valid.length > 8 ? html`<p class="sub">Showing the first 8 of ${valid.length}.</p>` : ''}
            <form method="post" action="/cucs/import/confirm" style="margin-top:14px">
              <input type="hidden" name="payload" value="${JSON.stringify(valid)}" />
              <button class="btn" type="submit">Import ${valid.length} CUCs</button>
              <a href="/cucs/import" style="margin-left:10px">Cancel</a>
            </form>`
          : html`<div class="err">Nothing to import. Fix the file and upload again. <a href="/cucs/import">Back</a></div>`}
      </div>`),
  );
});

r.post('/import/confirm', async (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');
  const b = await c.req.parseBody();

  let rows: ParsedCuc[];
  try {
    rows = JSON.parse(String(b.payload || '[]')) as ParsedCuc[];
  } catch {
    return c.redirect('/cucs/import');
  }
  const clean = rows.filter((r2) => r2 && r2.name && r2.county_id);
  if (clean.length) {
    const stmts = clean.map((r2) =>
      c.env.DB.prepare(
        'INSERT INTO cucs (name, county_id, level, station, chair, members, institutions, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(r2.name, r2.county_id, r2.level, r2.station, r2.chair, r2.members, r2.institutions, r2.status),
    );
    await c.env.DB.batch(stmts);
  }

  return c.html(
    layout({ title: 'Imported', user, active: 'cucs' }, html`<header class="top"><h1>Import complete</h1></header>
      <div class="wrap">
        <div class="ok">Imported ${clean.length} CUC(s).</div>
        <a class="btn" href="/cucs">View the registry</a>
      </div>`),
  );
});

export default r;
