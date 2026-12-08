# A test that reaches `dumpSpec` runs it in a hook or test with its own timeout sized for TLC

The `spec-timeouts` step fails a test or hook that reaches `dumpSpec`, directly or through helpers, without a timeout above Vitest's default. `tooling/specs/spec-timeouts.test.mjs` holds this.
