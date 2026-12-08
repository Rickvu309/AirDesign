import type { Fixture } from "../../../../testing/fixture.js"
import { ragPipelinePoster } from "./poster-sample.js"

export const ragPipeline = {
  fixtureVariants: { poster: ragPipelinePoster },
  handEdit: {
    links: [
      { from: "Policies", to: "Indexing job", says: "New files", over: "S3" },
      { from: "Indexing job", to: "Policy index", says: "Chunk vectors", over: "Aurora" },
      { from: "Chat app", to: "Query service", says: "Staff query", over: "HTTPS" },
      { from: "Query service", to: "Policy index", says: "Question vector", over: "Aurora" },
      { from: "Query service", to: "Answer model", says: "Prompt chunks", over: "Claude" },
      { from: "Answer model", to: "Chat app", says: "Sourced answer", over: "HTTPS" },
    ],
  },
} satisfies Fixture
