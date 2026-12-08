import type { Fixture } from "../../../../testing/fixture.js"
import { ciCdPoster } from "../../../../testing/ci-cd-poster-sample.js"

export const ciCdPipeline = {
  fixtureVariants: { poster: ciCdPoster },
  handEdit: {
    links: [
      { from: "cart", to: "Image build", says: "Runs on merge", over: "hook" },
      { from: "Image build", to: "Unit tests", says: "Checks cart:2.4", over: "job" },
      { from: "Image build", to: "Image scan", says: "Audits cart:2.4", over: "scan" },
      { from: "Unit tests", to: "Staging", says: "Ships cart:2.4", over: "Helm" },
      { from: "Image scan", to: "Staging", says: "Passes cart:2.4", over: "gate" },
      { from: "Staging", to: "Production", says: "Moves cart:2.4", over: "Git" },
    ],
  },
} satisfies Fixture
