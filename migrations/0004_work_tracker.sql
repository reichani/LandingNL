CREATE TABLE IF NOT EXISTS work_applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  employer TEXT NOT NULL CHECK (length(employer) BETWEEN 1 AND 120),
  role TEXT NOT NULL CHECK (length(role) BETWEEN 1 AND 120),
  status TEXT NOT NULL CHECK (status IN ('planned','applied','interview','offer','closed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_work_applications_owner ON work_applications(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS work_daily_hours (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  minutes INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 1440),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, work_date)
);
