import { Hono } from 'hono';
import { html } from 'hono/html';
import type { Env, User, Variables } from '../types';
import { layout } from '../layout';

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
  county: string;
}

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
    `SELECT c.id, c.name, c.level, c.station, c.status, c.chair, c.members, co.name AS county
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
      <td>${x.members ?? ''}</td>
      <td>${x.chair ?? ''}</td>
      <td><span class="pill ${x.status === 'active' ? 'p-ok' : 'p-na'}">${x.status}</span></td>
    </tr>`,
  );

  return c.html(
    layout({ title: 'CUC Registry', user, active: 'cucs' }, html`<header class="top">
        <h1>CUC Registry</h1>
        ${add ? html`<a class="btn" href="/cucs/new">+ Register CUC</a>` : ''}
      </header>
      <div class="wrap">
        <p class="lead">Every Court Users' Committee profiled - county, station, level and membership.</p>
        <div class="card"><table>
          <thead><tr><th>CUC</th><th>County</th><th>Level</th><th>Station</th><th>Members</th><th>Chair</th><th>Status</th></tr></thead>
          <tbody>${rows.length ? rows : html`<tr><td colspan="7" class="sub">No CUCs yet.${add ? ' Use "Register CUC" to add the first one.' : ''}</td></tr>`}</tbody>
        </table></div>
      </div>`),
  );
});

r.get('/new', async (c) => {
  const user = c.get('user')!;
  if (!canManage(user)) return c.redirect('/cucs');
  const { results: counties } = await c.env.DB.prepare('SELECT id, name FROM counties ORDER BY name').all<{
    id: number;
    name: string;
  }>();
  const options = counties.map((co) => html`<option value="${co.id}">${co.name}</option>`);

  return c.html(
    layout({ title: 'Register CUC', user, active: 'cucs' }, html`<header class="top"><h1>Register a CUC</h1></header>
      <div class="wrap"><div class="card" style="max-width:560px">
        <form method="post" action="/cucs">
          <label>CUC name<input name="name" required placeholder="e.g. Garissa Magistrate CUC" /></label>
          <label>County<select name="county_id" required>${options}</select></label>
          <label>Level<select name="level">
            <option>High Court</option><option>Magistrate</option><option>Specialised</option><option>County</option>
          </select></label>
          <label>Station<input name="station" placeholder="e.g. Garissa Law Courts" /></label>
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
  const b = await c.req.parseBody();
  const name = String(b.name || '').trim();
  let countyId = parseInt(String(b.county_id || '0'), 10);
  // County coordinators can only register within their own county.
  if (user.role === 'county' && user.county_id) countyId = user.county_id;
  const level = String(b.level || 'Magistrate');
  const station = String(b.station || '').trim() || null;
  const chair = String(b.chair || '').trim() || null;
  const members = b.members ? parseInt(String(b.members), 10) : null;
  if (!name || !countyId) return c.redirect('/cucs/new');

  await c.env.DB.prepare(
    'INSERT INTO cucs (name, county_id, level, station, chair, members) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(name, countyId, level, station, chair, members)
    .run();
  return c.redirect('/cucs');
});

export default r;
