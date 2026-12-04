# A ci job that replays the TLA+ specs gets the TLA+ tools from the one action before it runs them

`scripts/ci-tla.test.mjs` fails a job with no `./.github/actions/tla` step first, a workflow that downloads the jar itself, or a cache key that differs from the jar `scripts/check-specs.mjs` accepts.
