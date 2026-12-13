const BASE = process.env.API_URL || 'http://localhost:4000/api';
const PASS = 'ChangeMe@123';
const results = [];

async function req(method, path, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

function pass(msg) { results.push(`PASS ${msg}`); console.log(`PASS ${msg}`); }
function fail(msg) { results.push(`FAIL ${msg}`); console.log(`FAIL ${msg}`); }
function warn(msg) { results.push(`WARN ${msg}`); console.log(`WARN ${msg}`); }

async function login(email) {
  const r = await req('POST', '/auth/login', { body: { email, password: PASS } });
  if (!r.ok || !r.data?.accessToken) throw new Error(`login failed for ${email}: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

async function main() {
  // Admin
  const admin = await login('abraham@restorch.com');
  pass(`admin login (${admin.user.fullName} / ${admin.user.role})`);
  const aTok = admin.accessToken;

  const emps = await req('GET', '/employees', { token: aTok });
  emps.ok ? pass(`admin employees (${emps.data?.length ?? 0})`) : fail(`admin employees ${emps.status}`);

  const projs = await req('GET', '/projects', { token: aTok });
  if (!projs.ok || !projs.data?.length) {
    fail(`admin projects ${projs.status}`);
    throw new Error('no projects');
  }
  pass(`admin projects (${projs.data.length})`);
  const projectId = projs.data[0].id;

  const tech = await login('minilik@restorch.com');
  pass(`tech login (${tech.user.role})`);
  const tTok = tech.accessToken;
  const techId = tech.user.id || tech.user.sub;

  const created = await req('POST', '/tasks', {
    token: aTok,
    body: {
      projectId,
      title: `[smoke] Admin assigned ${Date.now()}`,
      priority: 'HIGH',
      status: 'NOT_STARTED',
      assigneeId: techId,
    },
  });
  created.ok ? pass(`admin create+assign task`) : fail(`admin create task ${created.status} ${JSON.stringify(created.data)}`);
  const taskId = created.data?.id;

  const cols = await req('GET', '/tasks/board-columns', { token: aTok });
  cols.ok && cols.data?.length >= 5 ? pass(`board columns (${cols.data.length})`) : fail(`board columns ${cols.status}`);

  const settings = await req('GET', '/settings', { token: aTok });
  settings.ok ? pass('admin settings') : fail(`admin settings ${settings.status}`);

  const kpisDef = await req('GET', `/kpis/definitions?projectId=${projectId}`, { token: aTok });
  kpisDef.ok ? pass(`admin KPI definitions (${kpisDef.data?.length ?? 0})`) : fail(`admin KPI definitions ${kpisDef.status}`);

  const kpiPerf = await req('GET', `/kpis/performance?projectId=${projectId}`, { token: aTok });
  kpiPerf.ok ? pass('admin KPI performance') : fail(`admin KPI performance ${kpiPerf.status}`);

  // Tech tasks
  const myTasks = await req('GET', '/tasks?mine=true', { token: tTok });
  myTasks.ok ? pass(`tech my tasks (${myTasks.data?.length ?? 0})`) : fail(`tech my tasks ${myTasks.status}`);

  const status = await req('GET', '/attendance/status', { token: tTok });
  status.ok ? pass(`tech attendance status (clockedIn=${!!status.data?.clockedIn})`) : fail(`tech attendance ${status.status}`);

  let cin = await req('POST', '/attendance/clock-in', { token: tTok, body: {} });
  if (cin.ok || cin.status === 409 || (cin.status === 400 && /already|clocked/i.test(JSON.stringify(cin.data)))) {
    pass(`tech clock-in (${cin.status})`);
  } else {
    fail(`tech clock-in ${cin.status} ${JSON.stringify(cin.data)}`);
  }

  if (taskId) {
    const move = await req('PATCH', `/tasks/${taskId}`, { token: tTok, body: { status: 'IN_PROGRESS' } });
    move.ok ? pass('tech move task → IN_PROGRESS') : fail(`tech move ${move.status} ${JSON.stringify(move.data)}`);
  }

  const own = await req('POST', '/tasks', {
    token: tTok,
    body: { projectId, title: `[smoke] Tech self ${Date.now()}`, status: 'NOT_STARTED', assigneeId: techId },
  });
  own.ok ? pass('tech create own task') : fail(`tech create ${own.status} ${JSON.stringify(own.data)}`);

  const techKpis = await req('GET', `/kpis/my?projectId=${projectId}`, { token: tTok });
  techKpis.ok ? pass(`tech my KPIs`) : fail(`tech my KPIs ${techKpis.status} ${JSON.stringify(techKpis.data)}`);

  // Social media manager
  const sm = await login('arsema@restorch.com');
  pass(`social login (${sm.user.role})`);
  const sTok = sm.accessToken;

  const smTasks = await req('GET', '/tasks?mine=true', { token: sTok });
  smTasks.ok ? pass(`social my tasks (${smTasks.data?.length ?? 0})`) : fail(`social tasks ${smTasks.status}`);

  const smEmps = await req('GET', '/employees', { token: sTok });
  if (smEmps.status === 403) pass('social employees blocked (403)');
  else if (smEmps.ok) warn('social employees allowed');
  else fail(`social employees ${smEmps.status}`);

  const smCols = await req('POST', '/tasks/board-columns', { token: sTok, body: { name: 'ShouldFail' } });
  smCols.status === 403 ? pass('social cannot manage board columns') : warn(`social board columns ${smCols.status}`);

  // Marketing
  const mkt = await login('danay@restorch.com');
  pass(`marketing login (${mkt.user.role})`);
  const mktTasks = await req('GET', '/tasks', { token: mkt.accessToken });
  mktTasks.ok ? pass(`marketing tasks (${mktTasks.data?.length ?? 0})`) : fail(`marketing tasks ${mktTasks.status}`);

  // Super admin
  const sa = await login('bereket@restorch.com');
  pass(`super-admin login (${sa.user.role})`);
  const dash = await req('GET', '/dashboard/overview', { token: sa.accessToken });
  dash.ok ? pass('super-admin dashboard') : fail(`dashboard ${dash.status}`);

  const pAdmin = await req('GET', '/permissions/me', { token: aTok });
  pAdmin.ok ? pass(`admin permissions (${Array.isArray(pAdmin.data) ? pAdmin.data.length : Object.keys(pAdmin.data || {}).length})`) : fail(`admin perms ${pAdmin.status}`);

  const pSm = await req('GET', '/permissions/me', { token: sTok });
  pSm.ok ? pass(`social permissions`) : fail(`social perms ${pSm.status}`);

  // Strategy role
  const strat = await login('natnael@restorch.com');
  pass(`strategy login (${strat.user.role})`);
  const stratTasks = await req('GET', '/tasks?mine=true', { token: strat.accessToken });
  stratTasks.ok ? pass(`strategy my tasks (${stratTasks.data?.length ?? 0})`) : fail(`strategy tasks ${stratTasks.status}`);

  const fails = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n==== ${results.length} checks, ${fails} failures ====`);
  process.exit(fails ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
