# The unit test shards run on GitHub's Arm machines, and every other job on x64

`tooling/ci/ci-parts.test.mjs` holds the choice. The browser and design jobs stay on x64, because `nav-pill.spec.ts` reads text positions that differ on Arm. `tooling/ci/postgres.sh` names PostgreSQL's files for both.
