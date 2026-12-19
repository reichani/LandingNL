// D1 access only. All operations scope records to the verified owner.
export async function listWorkRecords(env, userId, month) {
  const { results: applications } = await env.DB.prepare(
    `SELECT id, employer, role, status, created_at, updated_at FROM work_applications
      WHERE user_id = ?1 ORDER BY updated_at DESC, id LIMIT 100`,
  ).bind(userId).all();
  const { results: days } = await env.DB.prepare(
    `SELECT work_date, minutes FROM work_daily_hours
      WHERE user_id = ?1 AND work_date >= ?2 AND work_date <= ?3 ORDER BY work_date DESC`,
  ).bind(userId, month + '-01', month + '-31').all();
  return { applications, days, month, totalMinutes: days.reduce((total, day) => total + day.minutes, 0) };
}

export async function createApplication(env, userId, { employer, role, status, now }) {
  return env.DB.prepare(
    `INSERT INTO work_applications (id, user_id, employer, role, status, created_at, updated_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?6
     WHERE (SELECT COUNT(*) FROM work_applications WHERE user_id = ?2) < 100
     RETURNING id`,
  ).bind(crypto.randomUUID(), userId, employer, role, status, now).first();
}

export async function updateApplicationStatus(env, userId, id, status, now) {
  return env.DB.prepare(
    'UPDATE work_applications SET status = ?1, updated_at = ?2 WHERE id = ?3 AND user_id = ?4 RETURNING id',
  ).bind(status, now, id, userId).first();
}

export async function deleteApplication(env, userId, id) {
  return env.DB.prepare('DELETE FROM work_applications WHERE id = ?1 AND user_id = ?2 RETURNING id')
    .bind(id, userId).first();
}

export async function saveDailyHours(env, userId, date, minutes, now) {
  return env.DB.prepare(`INSERT INTO work_daily_hours (user_id, work_date, minutes, updated_at)
    VALUES (?1, ?2, ?3, ?4) ON CONFLICT(user_id, work_date) DO UPDATE
    SET minutes = excluded.minutes, updated_at = excluded.updated_at`)
    .bind(userId, date, minutes, now).run();
}

export async function deleteDailyHours(env, userId, date) {
  return env.DB.prepare('DELETE FROM work_daily_hours WHERE user_id = ?1 AND work_date = ?2 RETURNING work_date')
    .bind(userId, date).first();
}
