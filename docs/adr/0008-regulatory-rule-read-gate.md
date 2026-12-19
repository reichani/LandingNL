# ADR 0008: Validate regulatory evidence at the Worker read boundary

- Status: proposed
- Date: 2026-12-19
- Scope: J3 first slice; superseded PR #1 carried a versioned rule registry.

The current Worker and `regulatory_rules` D1 table remain canonical. The read
API returns only published, locale-matching, in-window versions that have a
positive version number, parseable non-null payload, valid dates and a HTTPS
source URL. Missing or future review dates, malformed date values, invalid
sources and invalid payloads suppress that rule. An invalid highest active
version is not replaced by an older active version. Other valid rules remain
available. The existing optional end date is retained; a review interval and
publication policy require separate approval. HTTPS syntax is not verification
of the authority or the content. The human publisher must independently verify
the authority, date and decision scope. No historical legal numbers are copied,
no rule rows are seeded, no migration is required, and no eligibility decision
is made by this API. Empty results mean the app has no verified rule to use.

Local tests execute the current migration in SQLite with synthetic data. A D1
staging smoke test is still required before deployment; rollback is the
previous read implementation. No changes to authentication or public pages.
