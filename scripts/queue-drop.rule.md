# A dropped queue entry is seen

The `queue-drop` job in `ci-failure-report.yml` comments on the dropped PR and queues nothing; `pnpm land --watch` requeues only as a fresh run (`queue-drop.test.mjs`, `queue-free.test.mjs`).
