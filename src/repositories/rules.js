// A published rule must still have valid evidence metadata. No legal values are
// embedded here; publication and source verification remain human decisions.
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validSource(value) {
  if (typeof value !== 'string' || !value.startsWith('https://')) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

export async function getPublishedRules(env, today = new Date().toISOString().slice(0, 10)) {
  const { results } = await env.DB.prepare(
    `SELECT rule_key, version, value_json, source_url, valid_from, valid_until, last_reviewed
       FROM regulatory_rules
      WHERE published = 1 AND locale = ?1 AND valid_from <= ?2
        AND (valid_until IS NULL OR valid_until >= ?2)
      ORDER BY rule_key, version DESC`,
  ).bind('tr-NL', today).all();
  const rules = Object.create(null);
  const seen = new Set();
  for (const row of results) {
    const key = row.rule_key;
    if (typeof key !== 'string' || !/^[a-z][a-z0-9._-]{0,127}$/.test(key)
        || ['constructor', 'prototype'].includes(key) || seen.has(key)) continue;
    // An invalid highest active version must not resurrect an older version.
    seen.add(key);
    if (!Number.isSafeInteger(row.version) || row.version < 1 || !validSource(row.source_url)
        || !validDate(row.valid_from) || row.valid_from > today
        || !validDate(row.last_reviewed) || row.last_reviewed > today
        || (row.valid_until !== null && (!validDate(row.valid_until)
          || row.valid_until < today || row.valid_until < row.valid_from))) continue;
    let value;
    try { value = JSON.parse(row.value_json); } catch { continue; }
    if (typeof row.value_json !== 'string' || value === null) continue;
    const { value_json, ...metadata } = row;
    rules[key] = { ...metadata, value };
  }
  return rules;
}
