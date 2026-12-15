import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Env, Variables } from './types';
import { getUserFromToken } from './auth';
import authRoutes from './routes/auth';
import dashboardRoutes from './routes/dashboard';
import cucRoutes from './routes/cucs';
import reportRoutes from './routes/reports';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Load the current user (if any) onto the context for every request.
app.use('*', async (c, next) => {
  const user = await getUserFromToken(c.env, getCookie(c, 'cuc_session'));
  c.set('user', user);
  await next();
});

app.route('/cucs', cucRoutes);
app.route('/reports', reportRoutes);
app.route('/', authRoutes);
app.route('/', dashboardRoutes);

app.notFound((c) => c.text('Not found', 404));

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return app.fetch(request, env, ctx);
  },

  // Scheduled jobs (Cron Triggers). Implemented alongside their modules:
  //   - trainer-evidence reminder sweep
  //   - twice-yearly needs-assessment launch
  async scheduled(_event: ScheduledController, _env: Env, _ctx: ExecutionContext): Promise<void> {
    // no-op for now
  },
};
