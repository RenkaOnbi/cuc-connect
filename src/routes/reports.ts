import { Hono } from 'hono';
import { html } from 'hono/html';
import type { Env, User, Variables } from '../types';
import { layout } from '../layout';
import REPORT_TEMPLATE_DOCX from '../report-template.docx';

const r = new Hono<{ Bindings: Env; Variables: Variables }>();

r.use('*', async (c, next) => {
  if (!c.get('user')) return c.redirect('/login');
  await next();
});

function newRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = crypto.getRandomValues(new Uint8Array(6));
  let s = '';
  for (const b of a) s += chars[b % chars.length];
  return 'CUC-' + s;
}

function periodOptions(): string[] {
  const y = new Date().getUTCFullYear();
  const out: string[] = [];
  for (const yr of [y, y - 1]) for (const q of [4, 3, 2, 1]) out.push(`Q${q} ${yr}`);
  return out;
}

interface ReportListRow {
  id: number;
  period: string;
  meeting_date: string | null;
  reference: string;
  status: string;
  created_at: string;
  cuc: string;
  county: string;
}

// ---- List ----
r.get('/', async (c) => {
  const user = c.get('user')!;
  let scope = '';
  const binds: (string | number)[] = [];
  if (user.role === 'county' && user.county_id) {
    scope = 'WHERE cu.county_id = ?';
    binds.push(user.county_id);
  } else if (user.role === 'station' && user.cuc_id) {
    scope = 'WHERE rp.cuc_id = ?';
    binds.push(user.cuc_id);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT rp.id, rp.period, rp.meeting_date, rp.reference, rp.status, rp.created_at, cu.name AS cuc, co.name AS county
     FROM reports rp JOIN cucs cu ON cu.id = rp.cuc_id JOIN counties co ON co.id = cu.county_id
     ${scope} ORDER BY rp.created_at DESC`,
  )
    .bind(...binds)
    .all<ReportListRow>();

  const rows = results.map(
    (x) => html`<tr>
      <td><a href="/reports/${x.id}">${x.cuc}</a></td>
      <td>${x.county}</td>
      <td>${x.period}</td>
      <td>${x.meeting_date ?? ''}</td>
      <td>${x.reference}</td>
      <td><span class="pill ${x.status === 'acknowledged' ? 'p-ok' : 'p-na'}">${x.status}</span></td>
    </tr>`,
  );

  return c.html(
    layout({ title: 'Minutes & Reports', user, active: 'reports' }, html`<header class="top">
        <h1>Minutes &amp; Reports</h1>
        <a class="btn" href="/reports/new">+ Submit report</a>
      </header>
      <div class="wrap">
        <p class="lead">Quarterly reports and minutes submitted by CUCs. Each submission gets a reference and an automatic acknowledgement.</p>
        <div class="card"><table>
          <thead><tr><th>CUC</th><th>County</th><th>Period</th><th>Meeting</th><th>Reference</th><th>Status</th></tr></thead>
          <tbody>${rows.length ? rows : html`<tr><td colspan="6" class="sub">No reports yet. Use "Submit report" to add one.</td></tr>`}</tbody>
        </table></div>
      </div>`),
  );
});

// ---- Submission form ----
r.get('/new', async (c) => {
  const user = c.get('user')!;
  const periods = periodOptions();

  let cucField;
  if (user.role === 'station') {
    const cuc = user.cuc_id
      ? await c.env.DB.prepare('SELECT name FROM cucs WHERE id = ?').bind(user.cuc_id).first<{ name: string }>()
      : null;
    if (!cuc) {
      return c.html(
        layout({ title: 'Submit report', user, active: 'reports' }, html`<header class="top"><h1>Submit a report</h1></header>
          <div class="wrap"><div class="err">Your account isn't linked to a CUC yet. Ask the National administrator to link it.</div></div>`),
      );
    }
    cucField = html`<label>CUC<input value="${cuc.name}" readonly /></label>`;
  } else {
    let q = 'SELECT name FROM cucs';
    const binds: (string | number)[] = [];
    if (user.role === 'county' && user.county_id) {
      q += ' WHERE county_id = ?';
      binds.push(user.county_id);
    }
    q += ' ORDER BY name';
    const { results } = await c.env.DB.prepare(q).bind(...binds).all<{ name: string }>();
    const opts = results.map((x) => html`<option value="${x.name}"></option>`);
    cucField = html`<label>CUC<input name="cuc" list="cuclist" required placeholder="Start typing the CUC..." autocomplete="off" /><datalist id="cuclist">${opts}</datalist></label>`;
  }

  const err = c.req.query('error');
  return c.html(
    layout({ title: 'Submit report', user, active: 'reports' }, html`<header class="top"><h1>Submit a report / minutes</h1></header>
      <div class="wrap">
        <div class="card" style="max-width:720px"><div style="padding:12px">
          <h3 style="margin:0 0 4px;font-size:14.5px">Draft offline (optional)</h3>
          <p class="sub" style="margin:0 0 10px">Use the template to draft your minutes in Word, then copy the text into the box below. There is no file to upload - just paste.</p>
          <a class="btn" href="/reports/template.docx" style="background:#eef4f2;color:#0f5c4c">⬇ Download minutes template (.docx)</a>
        </div></div>
        <div class="card" style="max-width:720px">
          ${err ? html`<div class="err" style="margin:12px 12px 0">Please fill the CUC, period and the report text.</div>` : ''}
          <form method="post" action="/reports">
            ${cucField}
            <div class="row">
              <label>Reporting period<select name="period">${periods.map((p) => html`<option>${p}</option>`)}</select></label>
              <label>Date of meeting<input type="date" name="meeting_date" /></label>
            </div>
            <div class="row">
              <label>Members present<input type="number" name="members_present" min="0" /></label>
              <label>Quorum met<select name="quorum"><option>Yes</option><option>No</option></select></label>
            </div>
            <label>Report / minutes (paste here)<textarea name="body" rows="12" required placeholder="Paste the full minutes or report text here. No formatting rules."></textarea></label>
            <label>Matters to escalate to NCAJ (optional)<textarea name="escalations" rows="4" placeholder="Anything the committee needs NCAJ to act on."></textarea></label>
            <button class="btn" type="submit">Submit report</button>
          </form>
        </div>
      </div>`),
  );
});

// ---- Download template ----
r.get('/template.docx', (c) => {
  return new Response(REPORT_TEMPLATE_DOCX, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': 'attachment; filename="cuc-minutes-template.docx"',
    },
  });
});

// ---- Create ----
r.post('/', async (c) => {
  const user = c.get('user')!;
  const b = await c.req.parseBody();
  const period = String(b.period || '').trim();
  const body = String(b.body || '').trim();
  const escalations = String(b.escalations || '').trim() || null;
  const meetingDate = String(b.meeting_date || '').trim() || null;
  const membersPresent = b.members_present ? parseInt(String(b.members_present), 10) : null;
  const quorum = String(b.quorum || '') === 'Yes' ? 1 : 0;

  let cucId: number | null = null;
  if (user.role === 'station') {
    cucId = user.cuc_id;
  } else {
    const cucName = String(b.cuc || '').trim();
    let q = 'SELECT id FROM cucs WHERE name = ? COLLATE NOCASE';
    const binds: (string | number)[] = [cucName];
    if (user.role === 'county' && user.county_id) {
      q += ' AND county_id = ?';
      binds.push(user.county_id);
    }
    const row = await c.env.DB.prepare(q).bind(...binds).first<{ id: number }>();
    cucId = row?.id ?? null;
  }
  if (!cucId || !period || !body) return c.redirect('/reports/new?error=1');

  let reference = newRef();
  for (let i = 0; i < 3; i++) {
    const exists = await c.env.DB.prepare('SELECT 1 FROM reports WHERE reference = ?').bind(reference).first();
    if (!exists) break;
    reference = newRef();
  }

  await c.env.DB.prepare(
    `INSERT INTO reports (cuc_id, period, meeting_date, members_present, quorum, body, escalations, reference, submitted_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(cucId, period, meetingDate, membersPresent, quorum, body, escalations, reference, user.id)
    .run();

  return c.html(
    layout({ title: 'Report received', user, active: 'reports' }, html`<header class="top"><h1>Report received</h1></header>
      <div class="wrap">
        <div class="ok">Your report has been received. Reference <b>${reference}</b>.</div>
        <p class="lead">The NCAJ Secretariat can see it now and will respond through the system.</p>
        <a class="btn" href="/reports">Back to reports</a>
      </div>`),
  );
});

// ---- View one ----
r.get('/:id', async (c) => {
  const user = c.get('user')!;
  const id = parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) return c.redirect('/reports');

  const row = await c.env.DB.prepare(
    `SELECT rp.*, cu.name AS cuc, cu.county_id, co.name AS county
     FROM reports rp JOIN cucs cu ON cu.id = rp.cuc_id JOIN counties co ON co.id = cu.county_id
     WHERE rp.id = ?`,
  )
    .bind(id)
    .first<Record<string, unknown>>();

  if (!row) return c.redirect('/reports');
  // Scope: station -> own CUC only; county -> own county only.
  if (user.role === 'station' && row.cuc_id !== user.cuc_id) return c.redirect('/reports');
  if (user.role === 'county' && row.county_id !== user.county_id) return c.redirect('/reports');

  return c.html(
    layout({ title: 'Report', user, active: 'reports' }, html`<header class="top"><h1>${String(row.cuc)}</h1><span class="role">${String(row.reference)}</span></header>
      <div class="wrap">
        <p class="lead">${String(row.county)} · ${String(row.period)}${row.meeting_date ? html` · met ${String(row.meeting_date)}` : ''} · ${row.quorum ? 'quorum met' : 'no quorum'}${row.members_present != null ? html` · ${String(row.members_present)} present` : ''}</p>
        <div class="card"><div style="padding:14px">
          <div style="white-space:pre-wrap;font-size:13.5px">${String(row.body)}</div>
        </div></div>
        ${row.escalations
          ? html`<div class="card"><div style="padding:14px"><b style="font-size:13px">Matters to escalate to NCAJ</b><div style="white-space:pre-wrap;font-size:13.5px;margin-top:6px">${String(row.escalations)}</div></div></div>`
          : ''}
        <p style="margin-top:14px"><a href="/reports">Back to reports</a></p>
      </div>`),
  );
});

export default r;
