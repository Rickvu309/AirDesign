import type { Fixture } from "../../../../testing/fixture.js"
import { observabilityPoster } from "../../../../testing/observability-poster-sample.js"

export const observabilityPipeline = {
  fixtureVariants: { poster: observabilityPoster },
  handEdit: {
    links: [
      { from: "Web pods", to: "Log agent", says: "Raw logs", over: "TCP" },
      { from: "Checkout", to: "Scraper", says: "Request counts", over: "HTTP" },
      { from: "Payments", to: "Trace agent", says: "All spans", over: "gRPC" },
      { from: "Log agent", to: "CloudWatch", says: "Log lines", over: "API" },
      { from: "Scraper", to: "Prometheus", says: "Samples out", over: "HTTP" },
      { from: "Trace agent", to: "X-Ray", says: "Kept traces", over: "API" },
      { from: "Prometheus", to: "Slow checkout", says: "Slow share", over: "query" },
      { from: "X-Ray", to: "Trace view", says: "Long spans", over: "API" },
      { from: "Slow checkout", to: "oncall-pages", says: "Alert page", over: "API" },
    ],
  },
} satisfies Fixture
