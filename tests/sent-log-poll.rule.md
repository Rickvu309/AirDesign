# A test waits for a queue to drain, never for its fetch to start

`tests/sent-log-poll.test.ts` fails when a test file runs `expect.poll` or `vi.waitFor` on a `sent`, `requests`, `fetched`, `fetches` or `posted` log. `answeringServer` in `packages/live/src/testing/answering-server.ts` is the one way to wait: `await server.drained(() => queue())` polls the queue to empty and returns what was sent, then the test asserts that list exactly.
