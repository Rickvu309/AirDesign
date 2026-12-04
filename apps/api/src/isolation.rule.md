# A test file sees only the rows it wrote

`apps/api/src/testing/harness.ts` gives each `apps/api` test file its own database. `apps/api/src/isolation.test.ts` fails when it sees another file's rows.
