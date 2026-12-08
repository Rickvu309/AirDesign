# Browser shards split spec files by their recorded seconds, and each file runs in exactly one shard

`tests/browser/spec-seconds.json` holds each spec's seconds. `tooling/timings/spec-seconds.test.mjs`, `tooling/timings/browser-timings.test.mjs` and `tooling/ci/ci-parts.test.mjs` hold the split.
