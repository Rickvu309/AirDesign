# Browser shards split spec files by their recorded seconds, and each file runs in exactly one shard

`tests/browser/spec-seconds.json` holds each spec's seconds. `scripts/spec-seconds.test.mjs`, `scripts/browser-timings.test.mjs` and `scripts/ci-parts.test.mjs` hold the split.
