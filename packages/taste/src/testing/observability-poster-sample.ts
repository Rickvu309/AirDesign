import type { Sample } from "./fixture.js"

const part = (
  name: string,
  layer: string,
  lane: string,
  [type, technology]: readonly [string, string],
  does: string,
  icon: string,
) => ({ name, layer, lane, type, technology, does, icon })

export const observabilityPoster: Sample = {
  size: "poster",
  title: "Checkout latency pages on-call while logs and traces show where it starts",
  path: ["Prometheus", "Grafana", "oncall-pages"],
  elements: [
    part("Web pods", "Source", "Logs", ["", "Kubernetes"], "Shop front end", "aws/eks"),
    part("Checkout", "Source", "Metrics", ["", "Kubernetes"], "Order API", "aws/eks"),
    part("Payments", "Source", "Traces", ["", "Kubernetes"], "Card service", "aws/eks"),
    part("Log agent", "Collect", "Logs", ["", "OpenTelemetry"], "Parses log lines", "tech/opentelemetry"),
    part("Scraper", "Collect", "Metrics", ["", "OpenTelemetry"], "15-second pulls", "tech/opentelemetry"),
    part("Trace agent", "Collect", "Traces", ["", "OpenTelemetry"], "Samples 10%", "tech/opentelemetry"),
    part("CloudWatch", "Store", "Logs", ["Backend", ""], "Keeps 30 days", "aws/cloudwatch"),
    part("Prometheus", "Store", "Metrics", ["Backend", ""], "Keeps 15 days", "tech/prometheus"),
    part("X-Ray", "Store", "Traces", ["Backend", ""], "Indexes traces", "aws/x-ray"),
    part("Errors", "Read", "Logs", ["", "Logs Insights"], "Log search", "aws/cloudwatch"),
    part("Grafana", "Read", "Metrics", ["Alert rule", "Grafana"], "Over 0.8 seconds", "tech/grafana"),
    part("oncall-pages", "Respond", "Metrics", ["", "EventBridge"], "Pages on-call", "aws/eventbridge"),
    part("Trace view", "Read", "Traces", ["Dashboard", "Grafana"], "", "tech/grafana"),
  ],
  links: [
    { from: "Web pods", to: "Log agent", says: "Log lines", over: "push" },
    { from: "Checkout", to: "Scraper", says: "Latency samples", over: "pull" },
    { from: "Payments", to: "Trace agent", says: "All spans", over: "push" },
    { from: "Log agent", to: "CloudWatch", says: "Parsed logs", over: "write" },
    { from: "Scraper", to: "Prometheus", says: "Time series", over: "write" },
    { from: "Trace agent", to: "X-Ray", says: "Sampled traces", over: "write" },
    { from: "CloudWatch", to: "Errors", says: "Error lines", over: "query" },
    { from: "Prometheus", to: "Grafana", says: "Slow calls", over: "query" },
    { from: "Prometheus", to: "Trace view", says: "Latency map", over: "query" },
    { from: "Grafana", to: "oncall-pages", says: "Alert page", over: "webhook" },
    { from: "X-Ray", to: "Trace view", says: "Slow traces", over: "query" },
  ],
}
