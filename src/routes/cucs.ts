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
import TEMPLATE_XLSX from '../template.xlsx';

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
        ${add ? html`<a class="btn" href="/cucs/new">+ Add / import CUCs</a>` : ''}
      </header>
      <div class="wrap">
        <p class="lead">Every Court Users' Committee profiled - county, station, level, institutions represented and membership.</p>
        <div class="card"><table>
          <thead><tr><th>CUC</th><th>County</th><th>Level</th><th>Station</th><th>Institutions</th><th>Members</th><th>Status</th></tr></thead>
          <tbody>${rows.length ? rows : html`<tr><td colspan="7" class="sub">No CUCs yet.${add ? ' Add one below, or import a filled template.' : ''}</td></tr>`}</tbody>
        </table></div>
      </div>`),
  );
});

// ---- Combined add / import page ----
r.get('/new', async (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');
  const { results: counties } = await c.env.DB.prepare('SELECT name FROM counties ORDER BY name').all<{ name: string }>();
  const countyOptions = counties.map((co) => html`<option value="${co.name}"></option>`);
  const err = c.req.query('error');

  return c.html(
    layout({ title: 'Add / import CUCs', user, active: 'cucs' }, html`<header class="top"><h1>Add / import CUCs</h1></header>
      <div class="wrap">

        <!-- Bulk import -->
        <div class="card" style="max-width:620px"><div style="padding:12px">
          <h3 style="margin:0 0 4px;font-size:14.5px">Import many CUCs</h3>
          <p class="sub" style="margin:0 0 10px">Download the template, fill it (county, level, status and each institution are drop-downs), then upload it. Clean rows are added automatically and anything messy is reported back.</p>
          <a class="btn" href="/cucs/template.xlsx" style="background:#eef4f2;color:#0f5c4c">⬇ Download template (.xlsx)</a>
          <form method="post" action="/cucs/import" enctype="multipart/form-data" style="margin-top:12px">
            <div class="filebox"><input type="file" name="file" accept=".xlsx,.xls,.csv" required /></div>
            <button class="btn" type="submit">Upload filled template</button>
          </form>
        </div></div>

        <!-- Single CUC -->
        <div class="card" style="max-width:620px">
          ${err === 'county' ? html`<div class="err" style="margin:12px 12px 0">Pick a county from the list.</div>` : ''}
          <div style="padding:12px 12px 0"><h3 style="margin:0 0 2px;font-size:14.5px">Or add one CUC</h3></div>
          <form method="post" action="/cucs">
            <label>CUC name<input name="name" required placeholder="e.g. Garissa Magistrate CUC" /></label>
            <label>County<input name="county" list="counties" required placeholder="Start typing a county..." autocomplete="off" />
              <datalist id="counties">${countyOptions}</datalist>
            </label>
            <label>Level<select name="level">${LEVELS.map((l) => html`<option>${l}</option>`)}</select></label>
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
        </div>
      </div>`),
  );
});

// ---- Download the template ----
r.get('/template.xlsx', (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');
  return new Response(TEMPLATE_XLSX, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="cuc-registry-template.xlsx"',
    },
  });
});

// ---- Create one CUC ----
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

// ---- Import a filled template (validate -> import clean rows -> report) ----
const TRUTHY = new Set(['yes', 'y', 'true', '1', 'x', '✓', 'present']);

function reportPage(user: User, imported: number, skipped: { row: number; reason: string }[], note?: unknown) {
  const list = skipped.slice(0, 50).map((e) => html`<li>Row ${e.row}: ${e.reason}</li>`);
  return layout(
    { title: 'Import report', user, active: 'cucs' },
    html`<header class="top"><h1>Import report</h1></header>
      <div class="wrap">
        ${note ?? ''}
        ${imported > 0 ? html`<div class="ok">Added ${imported} CUC(s) to the registry.</div>` : ''}
        ${skipped.length
          ? html`<div class="card" style="padding:12px"><b style="font-size:13px">${skipped.length} row(s) skipped</b>
              <ul class="sub">${list}</ul>${skipped.length > 50 ? html`<p class="sub">...and ${skipped.length - 50} more.</p>` : ''}</div>`
          : html`<p class="sub">No problem rows.</p>`}
        <p style="margin-top:14px"><a class="btn" href="/cucs">View the registry</a> <a href="/cucs/new" style="margin-left:10px">Import another</a></p>
      </div>`,
  );
}

r.post('/import', async (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');

  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    return c.html(reportPage(user, 0, [], html`<div class="err">No file received. <a href="/cucs/new">Try again</a>.</div>`));
  }

  let records: Record<string, unknown>[];
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const wb = XLSX.read(data, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: false });
  } catch {
    return c.html(reportPage(user, 0, [], html`<div class="err">Could not read that file. Make sure it is the .xlsx template. <a href="/cucs/new">Back</a>.</div>`));
  }

  // Check it is the correct template: the header row must carry name, county and level.
  const headerKeys = new Set(records.length ? Object.keys(records[0]).map((k) => k.trim().toLowerCase()) : []);
  const hasHeaders = ['name', 'county', 'level'].every((h) => headerKeys.has(h));
  if (!records.length || !hasHeaders) {
    return c.html(
      reportPage(user, 0, [], html`<div class="err">This doesn't look like the CUC template (missing the name / county / level columns). Download the template and fill that. <a href="/cucs/new">Back</a>.</div>`),
    );
  }

  const { results: counties } = await c.env.DB.prepare('SELECT id, name FROM counties').all<{ id: number; name: string }>();
  const countyByName = new Map(counties.map((co) => [co.name.toLowerCase(), co.id]));
  const baseKeys = new Set(['name', 'cuc', 'cuc name', 'county', 'level', 'station', 'court', 'chair', 'members', 'status', 'institutions']);

  const valid: {
    name: string;
    county_id: number;
    level: string;
    station: string | null;
    chair: string | null;
    members: number | null;
    institutions: string;
    status: string;
  }[] = [];
  const skipped: { row: number; reason: string }[] = [];

  records.forEach((raw, idx) => {
    const rowNo = idx + 2;
    const row: Record<string, string> = {};
    for (const k of Object.keys(raw)) row[k.trim().toLowerCase()] = String(raw[k] ?? '').trim();
    const get = (...keys: string[]) => {
      for (const k of keys) if (row[k]) return row[k];
      return '';
    };

    const name = get('name', 'cuc', 'cuc name');
    if (!name) return; // silently skip fully blank rows
    const countyName = get('county');
    const countyId = countyByName.get(countyName.toLowerCase());
    if (!countyId) {
      skipped.push({ row: rowNo, reason: `unknown county "${countyName || '(blank)'}"` });
      return;
    }
    const level = normalizeLevel(get('level'));
    if (!level) {
      skipped.push({ row: rowNo, reason: `unrecognised level "${get('level') || '(blank)'}"` });
      return;
    }

    // Institutions: a single list cell and/or per-institution Yes/No columns.
    const codes: string[] = [];
    const single = get('institutions');
    if (single) single.split(/[;,]/).forEach((t) => { const code = resolveInstitution(t); if (code) codes.push(code); });
    for (const key of Object.keys(row)) {
      if (baseKeys.has(key)) continue;
      const code = resolveInstitution(key);
      if (code && TRUTHY.has(row[key].toLowerCase())) codes.push(code);
    }

    const membersRaw = get('members');
    const members = membersRaw ? parseInt(membersRaw, 10) : null;
    valid.push({
      name,
      county_id: countyId,
      level,
      station: get('station', 'court') || null,
      chair: get('chair') || null,
      members: members !== null && !Number.isNaN(members) ? members : null,
      institutions: encodeInstitutions(codes),
      status: get('status').toLowerCase() === 'inactive' ? 'inactive' : 'active',
    });
  });

  if (valid.length) {
    const stmts = valid.map((v) =>
      c.env.DB.prepare(
        'INSERT INTO cucs (name, county_id, level, station, chair, members, institutions, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(v.name, v.county_id, v.level, v.station, v.chair, v.members, v.institutions, v.status),
    );
    await c.env.DB.batch(stmts);
  }

  return c.html(reportPage(user, valid.length, skipped));
});

export default r;
