import type { Fixture } from "../../../../testing/fixture.js"

export const maturityAssessment = {
  parts: ["row", "label", "track", "point", "legend"],
  deviations: {
    legend: "The marks say Current and Target, and the columns name the levels.",
    track: "Named columns show discrete levels. A continuous rail would imply values between them.",
  },
} satisfies Fixture
