# ADR 0010: Keep one LandingNL runtime and reconcile the legacy scope

- Status: accepted architecture decision (owner, 2026-12-19); individual feature changes require their own acceptance.
- Source: [PR #1](https://github.com/reichani/LandingNL/pull/1), [PR #3](https://github.com/reichani/LandingNL/pull/3), ADR 0007, and the reviewed Worker main baseline `34967aec6624c340cbe72b4c281613876ffeadcf`.

## Decision

The current Cloudflare Worker + D1 repository and deployment flow are the sole
source of truth. The superseded Next/OpenNext + Supabase and Pages/Vite + D1
integration proposals are closed without merge; their original branches and
commits remain historical evidence. They are not release candidates. Keep
`/`, `/login`, `/onboarding`, `/dashboard`, server-side identities, opaque
revocable sessions, existing D1 migrations and the approved journey hierarchy.
Do not overwrite the live runtime, resurrect alternative schemas, or import
dated legal or eligibility values from the old branches. Avoid turning the
core first-90-days journey into a general student administration portal.

## Reconciliation register

| Legacy capability | Current disposition and next evidence |
|---|---|
| Public welcome, verified-sign-in code, protected routes, onboarding/resume, user-owned state and logout | Retained in the Worker baseline; actual external OAuth, cross-device persistence, and device/staging acceptance remain release checks. |
| One dominant next action and dependency-ordered settling steps | Retained; current dashboard and regression tests already cover focus and progress. The old secondary weekly checks and arrival-date/budget context remain a J2 proposal; do not infer missing dates/costs or add competing primary actions. |
| Housing readiness and money planning | Current journey/guidance exists; detailed rent/budget persistence and contextual document-readiness are not automatically recovered. Review the first-90-days need and J2/J4 data minimization before separate changes. |
| Versioned, source-linked regulatory rules | Existing D1 registry; [#10](https://github.com/reichani/LandingNL/pull/10) adds the read gate. Independent source review, date-valid publication criteria, and J3/J4 rule/UI integration remain; no old amounts imported. |
| Two-user isolation acceptance | [#11](https://github.com/reichani/LandingNL/pull/11) tests real Worker/session SQL with two synthetic SQLite users. Cloudflare D1 staging and real sign-in verification still required. |
| Applications and paid-hours tracking | [#12](https://github.com/reichani/LandingNL/pull/12) adds a gated private page/API, additive D1 migration and local SQL tests. Feature remains off until staging, device, privacy and release acceptance. |
| CV, contract, employer pack and monthly evidence checklist | Deferred to independently approved J4 work. No document vault, payroll links, invented experience, or automatic DUO application. A self-reported hours log is not employment or benefit proof. |
| Study progress / BSA and institutional guidance | J5, programme-specific authoritative evidence required; no universal BSA claims. |
| One optional trusted supporter | Separate feature-flagged read-only grant with revocation and negative isolation tests; no shared login, parent console or document access. Not activated. |
| Community / exchanges | J6, separate from core focus; scope, ownership, encoding, safety, moderation and reporting gates must pass. Existing unfinished board remains disabled; no public launch. |
| Analytics/privacy/account controls | No revival of old analytics tables by default. Maintain privacy notice, consent, retention and deletion decisions; implement separately when accepted. |
| Release identity, CI and deployment | Existing Worker version metadata, Node tests, Wrangler dry-run, staging/production pipelines, and Kefil reporting preserved. No new Pages deployment target. |

## Acceptance and sequencing

Each feature PR carries its own rollback boundary and actual tests. The local
three-way integration of #10, #11 and #12 on the recorded main baseline merged
without conflicts and had 64 passing tests, no failures and one pre-existing
skipped community test. Each individual PR's GitHub CI also passed the npm
tests and Wrangler dry-run. This is code-level evidence only. Re-run checks on
the exact current head after merges. Main merges trigger production; keep all
release and staging gates. No automatic merging, staging activation, secret
changes, external data transfer or production feature enablement by this ADR.
