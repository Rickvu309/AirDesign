# Every version CI, production and self-host take is exact: actions by commit, images by digest, cache keys by machine, Node and pnpm by release

The `hosting-files` step of `pnpm check` and of the cheap part of `pnpm gate` runs `tooling/ci/pins.mjs` beside the hosting files rule. It refuses, each with the pinned form to write:

- a `uses:` of an action outside the repository that is not a 40-character commit;
- a `FROM` in any Dockerfile, an `image:` in `compose.yaml` for a service it does not build, or an `image:` or `container:` in a workflow, without `@sha256:` and the index digest (the digest of every architecture at once);
- an `actions/cache` `key:` or `restore-keys:` that does not name `runner.os` and `runner.arch`: the Postgres cache held an amd64 build under a key an arm runner would restore, and before PR 3185 the Playwright key did the same;
- a `node-version:` in a workflow in place of `node-version-file: .node-version`;
- a `packageManager` that is not an exact pnpm release, or a `pnpm@` in `self-host.Dockerfile` apart from it.

The pnpm store cache of `actions/setup-node` already keys on the system, architecture and lockfile hash. `.node-version`, `engines.node` and the Node image are held together by `tooling/gate/node-version.rule.md`. A new digest comes from `docker buildx imagetools inspect <image:tag>`, or from the registry's `docker-content-digest` header for the index. `tooling/ci/pins.test.mjs` plants each kind.

Not exact yet: CI's PostgreSQL. `tooling/ci/postgres.sh` installs the newest `postgresql-18` the archive lists whenever its cache is empty, so CI ran 18.7 on 2026-12-10 while `compose.yaml` pins 18.6, and production runs the hosting platform's own PostgreSQL, whose release the repository does not name.
