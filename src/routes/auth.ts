import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { html } from 'hono/html';
import type { Env, Variables } from '../types';
import { hashPassword, verifyPassword, createSession, destroySession, countUsers } from '../auth';
import { layout } from '../layout';

const r = new Hono<{ Bindings: Env; Variables: Variables }>();

const COOKIE = 'cuc_session';
const COOKIE_OPTS = { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAge: 60 * 60 * 24 * 30 } as const;

r.get('/setup', async (c) => {
  if ((await countUsers(c.env)) > 0) return c.redirect('/login');
  return c.html(
    layout({ title: 'Set up', user: null }, html`<div class="authbox">
      <h1>Create the first administrator</h1>
      <p class="sub">This is the National (NCAJ) account. County and station users are added afterwards.</p>
      <form method="post" action="/setup">
        <label>Full name<input name="name" required /></label>
        <label>Email<input type="email" name="email" required /></label>
        <label>Password<input type="password" name="password" minlength="8" required /></label>
        <button class="btn" type="submit">Create account</button>
      </form>
    </div>`),
  );
});

r.post('/setup', async (c) => {
  if ((await countUsers(c.env)) > 0) return c.redirect('/login');
  const body = await c.req.parseBody();
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!name || !email || password.length < 8) return c.redirect('/setup');
  const { salt, hash } = await hashPassword(password);
  const res = await c.env.DB.prepare(
    'INSERT INTO users (email, name, password_hash, password_salt, role) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(email, name, hash, salt, 'national')
    .run();
  const token = await createSession(c.env, res.meta.last_row_id as number);
  setCookie(c, COOKIE, token, COOKIE_OPTS);
  return c.redirect('/');
});

r.get('/login', async (c) => {
  if ((await countUsers(c.env)) === 0) return c.redirect('/setup');
  if (c.get('user')) return c.redirect('/');
  const showError = c.req.query('error') === '1';
  return c.html(
    layout({ title: 'Sign in', user: null }, html`<div class="authbox">
      <h1>CUC Connect</h1>
      <p class="sub">Sign in to continue.</p>
      ${showError ? html`<div class="err">Incorrect email or password.</div>` : ''}
      <form method="post" action="/login">
        <label>Email<input type="email" name="email" required /></label>
        <label>Password<input type="password" name="password" required /></label>
        <button class="btn" type="submit">Sign in</button>
      </form>
    </div>`),
  );
});

r.post('/login', async (c) => {
  const body = await c.req.parseBody();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email = ? AND active = 1')
    .bind(email)
    .first<{ id: number; password_salt: string; password_hash: string }>();
  if (!user || !(await verifyPassword(password, user.password_salt, user.password_hash))) {
    return c.redirect('/login?error=1');
  }
  const token = await createSession(c.env, user.id);
  setCookie(c, COOKIE, token, COOKIE_OPTS);
  return c.redirect('/');
});

r.get('/logout', async (c) => {
  await destroySession(c.env, getCookie(c, COOKIE));
  deleteCookie(c, COOKIE, { path: '/' });
  return c.redirect('/login');
});

export default r;
