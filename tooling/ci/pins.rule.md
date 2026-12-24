# Every version CI, production and self-host take is exact: actions by commit, images by digest, cache keys by machine, Node and pnpm by release

The `hosting-files` step of `pnpm check` and of the cheap part of `pnpm gate` runs `tooling/ci/pins.mjs` beside the hosting files rule. It refuses, each with the pinned form to write:

- a `uses:` of an action outside the repository that is not a 40-character commit;
- a `FROM` in any Dockerfile, an `image:` in `compose.yaml` for a service it does not build, or an `image:` or `container:` in a workflow, without `@sha256:` and the index digest (the digest of every architecture at once);
- an `actions/cache` `key:` or any line of its `restore-keys:` that does not name `runner.os` and `runner.arch`: the Postgres cache held an amd64 build under a key an arm runner would restore, and before PR 3185 the Playwright key did the same;
- a `node-version:` in a workflow in place of `node-version-file: .node-version`;
- a `packageManager` that is not an exact pnpm release, or a `pnpm@` in `self-host.Dockerfile` apart from it;
- a `server=` line in `tooling/ci/postgres.sh` for another PostgreSQL release than the `postgres:` image in `compose.yaml`, so CI and the self-host image test one database: before, the install took the newest `postgresql-18` the archive listed whenever its cache was empty, and CI ran 18.7 while `compose.yaml` pinned 18.6;
- an `upgrade_from=` in `tests/self-host/walk.sh` that is not an older PostgreSQL of the same major by digest, so the walk carries a deck across each move of the pin.

The pnpm store cache of `actions/setup-node` already keys on the system, architecture and lockfile hash. `.node-version`, `engines.node` and the Node image are held together by `tooling/gate/node-version.rule.md`. A new digest comes from `docker buildx imagetools inspect <image:tag>`, or from the registry's `docker-content-digest` header for the index. `tooling/ci/pins.test.mjs` plants each kind.

`tooling/ci/postgres.sh` names each package by file and SHA256 and falls back to `apt-archive.postgresql.org`, which keeps every build after the live archive drops it, so a cold cache installs the same release next year. Production runs the hosting platform's own PostgreSQL, whose release the repository does not name. `pnpm release` compares every pin here with upstream before it cuts a version (`tooling/release/runtime-pins.rule.md`).
