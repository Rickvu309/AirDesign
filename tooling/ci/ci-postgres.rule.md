# A ci job that runs the database tests, or the PDF check gets PostgreSQL from the one action before it runs them

`tooling/ci/ci-postgres.test.mjs` fails a check, PDF or journeys job, or a source job that runs mutation, that has no `./.github/actions/postgres` step first
