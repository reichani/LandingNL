# ADR 0009: Private work tracker in the existing Worker

- Status: proposed; implementation behind an off-by-default feature flag.
- Date: 2026-12-19
- Provenance: superseded PR #1 work applications and paid-hours tracker; J4.

Keep Cloudflare Worker + D1 as the sole runtime. The optional `/work` page is
linked from the existing work/insurance card only when `WORK_TRACKER_ENABLED`
is exactly `true`; core journey and default page hashes are unchanged. Both
page access and API operations require a valid session and completed onboarding.
The bounded application list can be created, stage-updated and deleted. Daily
paid time is a self-reported integer number of minutes, one replaceable record
per student/date; monthly totals are descriptive only. No legal threshold,
eligibility assessment, pay details, document content, payroll access, identity
number or public sharing. Owner ID always comes from the verified session.

Migration 0004 adds two owner-scoped tables, indexes, constraints and cascading
foreign keys. It does not modify existing tables or data. All operations are
parameterized and mutable routes require same-origin requests. Stage with
isolated D1 and synthetic users: run migration locally and in staging, test
two-user access, date/status validation, persistence/delete/cascade, mobile
keyboard and narrow widths. Node SQLite tests cover local schema/API behavior,
but are not staged Cloudflare, device or OAuth evidence.

Before enabling for real students: review retention/deletion and update the
published privacy notice to cover private work notes, verify the migration on
staging, conduct two-user staging and device acceptance, and obtain explicit
release approval. Do not enable by default. Rollback is flag off (records are
retained), or prior Worker version; destructive table deletion is a separate
reviewed migration. Do not restore Supabase or any old source values.
