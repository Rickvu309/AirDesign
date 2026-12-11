# `pnpm where errors --since <commit>` says what a merge changed in production, reading only, and prints no person's data and no part of its token

Run it after `pnpm land` prints merged and production serves the commit, for a change a person sees or the API answers. Land prints the command with its commit after a merge when the three variables are set. Nothing runs it on a schedule or in CI.

The range comes from git, since releases are named `airdesign@<version>+<commit>` and commit names have no order: every commit on `origin/main` that contains `<commit>`. A commit not on main is refused. The served line reads the platform's deployment records and each app's `/version`; when no app contains the commit yet it says production does not serve it and reads nothing from Sentry.

It reads Sentry with a token from `AIRDESIGN_SENTRY_TOKEN` (scopes `event:read` and `project:read` only) and the slugs in `AIRDESIGN_SENTRY_ORG` and `AIRDESIGN_SENTRY_PROJECT`, never from a file or an argument, only from `https://sentry.io/api/0`, never following a redirect, and it takes the token out of the environment its `git` and `gh` children get. It prints new groups by their first release, older groups that regressed or escalate in those releases, and the HogQL for `thread_held` by commit, since PostHog is read through its connector.

Anyone holding the public DSN can send Sentry any text, so it prints no text an error carries: a group is its error type (an identifier, else "an error without a type"), counts, the time in ICT, a release named exactly `airdesign@<version>+<commit>` (any other release is not counted) and the newest in-app frame that names one file tracked in this repository, as that path and line. Exit 0 means nothing new and every app serves the commit; 1 lists what is new or worse; 2 means it could not tell (not served yet, an app unread, a read failed or was cut at the page limit, a commit older than the 90-day search).

`tooling/where/errors.test.mjs` replays recorded Sentry answers for each of these, with hostile titles, types, frames and release names.
