import type { Fixture } from "../../../../testing/fixture.js"

export const queueWorkers = {
  handEdit: {
    links: [
      { from: "invoice-jobs", to: "Worker 1", says: "First invoice job", over: "SQS" },
      { from: "invoice-jobs", to: "Worker 2", says: "Next invoice job", over: "HTTPS" },
      { from: "Workers", to: "invoice-jobs", says: "Unfinished job visible after 45 s", over: "SQS" },
      { from: "Workers", to: "invoice-dead-letter", says: "Failed on 3rd receive", over: "API" },
    ],
  },
} satisfies Fixture
