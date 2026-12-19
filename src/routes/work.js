import { HttpError, assertSameOrigin, readJson } from '../security.js';
import { listWorkRecords, createApplication, updateApplicationStatus, deleteApplication,
  saveDailyHours, deleteDailyHours } from '../repositories/work.js';

const STATUSES = new Set(['planned', 'applied', 'interview', 'offer', 'closed']);
export const workTrackerEnabled = env => env.WORK_TRACKER_ENABLED === 'true';
const today = () => new Date().toISOString().slice(0, 10);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
function dateValue(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) throw new HttpError(400, 'Valid date required');
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value || value > today()) {
    throw new HttpError(400, 'Enter a real date no later than today.');
  }
  return value;
}
function monthValue(value) {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value > today().slice(0, 7)) {
    throw new HttpError(400, 'Valid month required');
  }
  return value;
}
function textValue(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new HttpError(400, 'Use 1–120 characters for employer and role.');
  }
  return value.trim();
}
function statusValue(value) {
  if (!STATUSES.has(value)) throw new HttpError(400, 'Unknown application status');
  return value;
}
function idValue(value) {
  if (typeof value !== 'string' || !/^[a-f0-9-]{36}$/.test(value)) throw new HttpError(400, 'Invalid application identifier');
  return value;
}
const response = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// The authenticated session is the only source of ownership. No user IDs, pay,
// payslips, contracts, official identifiers or document contents are accepted.
export async function workApi(request, env, session) {
  if (!workTrackerEnabled(env)) throw new HttpError(404, 'Not found');
  if (!session.onboardingCompletedAt) throw new HttpError(403, 'Complete onboarding first');
  const userId = session.userId;
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === '/api/work' && request.method === 'GET') {
    const month = monthValue(url.searchParams.get('month') ?? today().slice(0, 7));
    return response(await listWorkRecords(env, userId, month));
  }
  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) throw new HttpError(404, 'Not found');
  assertSameOrigin(request);
  const body = await readJson(request, 4096);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Object required');
  const now = new Date().toISOString();
  if (path === '/api/work/applications' && request.method === 'POST') {
    const row = await createApplication(env, userId, {
      employer: textValue(body.employer), role: textValue(body.role), status: statusValue(body.status), now,
    });
    if (!row) throw new HttpError(409, 'Application limit reached. Delete an old entry first.');
    return response({ id: row.id }, 201);
  }
  if (path === '/api/work/applications' && request.method === 'PATCH') {
    const row = await updateApplicationStatus(env, userId, idValue(body.id), statusValue(body.status), now);
    if (!row) throw new HttpError(404, 'Application not found');
    return response({ ok: true });
  }
  if (path === '/api/work/applications' && request.method === 'DELETE') {
    const row = await deleteApplication(env, userId, idValue(body.id));
    if (!row) throw new HttpError(404, 'Application not found');
    return response({ ok: true });
  }
  if (path === '/api/work/hours' && request.method === 'PUT') {
    const date = dateValue(body.date);
    if (!Number.isInteger(body.minutes) || body.minutes < 1 || body.minutes > 1440) {
      throw new HttpError(400, 'Enter 1–1440 minutes for the day.');
    }
    await saveDailyHours(env, userId, date, body.minutes, now);
    return response({ ok: true });
  }
  if (path === '/api/work/hours' && request.method === 'DELETE') {
    const row = await deleteDailyHours(env, userId, dateValue(body.date));
    if (!row) throw new HttpError(404, 'Entry not found');
    return response({ ok: true });
  }
  throw new HttpError(404, 'Not found');
}
