import type { Fixture } from "../../../../testing/fixture.js"
import { orgChartComparisonSample } from "../comparison-sample.js"

export const orgChart = {
  variantSamples: {
    comparison: orgChartComparisonSample,
  },
  parts: ["node", "branch", "avatar"],
  deviations: {
    avatar: "The role and person are named in the reporting boxes, and vacancies are labelled.",
  },
} satisfies Fixture
