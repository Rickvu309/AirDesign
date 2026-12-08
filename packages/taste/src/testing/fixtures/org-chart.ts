import type { Fixture } from "../fixture.js"
import { orgChartComparisonSample } from "../../org-chart-comparison-sample.js"

export const orgChart = {
  variantSamples: {
    comparison: orgChartComparisonSample,
  },
  parts: ["node", "branch", "avatar"],
  deviations: {
    avatar: "The role and person are named in the reporting boxes, and vacancies are labelled.",
  },
} satisfies Fixture
