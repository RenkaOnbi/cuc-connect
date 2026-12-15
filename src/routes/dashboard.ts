import { Hono } from 'hono';
import { html } from 'hono/html';
import type { Env, Variables } from '../types';
import { layout } from '../layout';

const r = new Hono<{ Bindings: Env; Variables: Variables }>();

r.get('/', async (c) => {
  const user = c.get('user');
  if (!user) return c.redirect('/login');

  let scope = '';
  const binds: (string | number)[] = [];
  if (user.role === 'county' && user.county_id) {
    scope = 'WHERE county_id = ?';
    binds.push(user.county_id);
  } else if (user.role === 'station' && user.cuc_id) {
    scope = 'WHERE id = ?';
    binds.push(user.cuc_id);
  }

  const total = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM cucs ${scope}`)
    .bind(...binds)
    .first<{ n: number }>();
  const active = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM cucs ${scope ? scope + ' AND' : 'WHERE'} status = 'active'`,
  )
    .bind(...binds)
    .first<{ n: number }>();
  const counties = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM counties').first<{ n: number }>();

  return c.html(
    layout({ title: 'Dashboard', user, active: 'dash' }, html`<header class="top"><h1>Dashboard</h1><span class="role">${user.name}</span></header>
      <div class="wrap">
        <p class="lead">Overview of registered Court Users' Committees.</p>
        <div class="tiles">
          <div class="tile"><div class="n">${total?.n ?? 0}</div><div class="l">CUCs registered</div></div>
          <div class="tile"><div class="n">${active?.n ?? 0}</div><div class="l">Active</div></div>
          <div class="tile"><div class="n">${counties?.n ?? 0}</div><div class="l">Counties loaded</div></div>
        </div>
        <div class="note">Reporting, training and needs-assessment modules come next. This build covers sign-in and the CUC registry.</div>
      </div>`),
  );
});

export default r;
