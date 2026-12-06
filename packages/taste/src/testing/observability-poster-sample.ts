import type { Sample } from "./fixture-variants.js"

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
  elements: [
    part("Web pods", "Source", "Logs", ["", "Kubernetes"], "Checkout front end", "aws/eks"),
    part("Checkout", "Source", "Metrics", ["", "Kubernetes"], "Order API", "aws/eks"),
    part("Payments", "Source", "Traces", ["", "Kubernetes"], "Card service", "aws/eks"),
    part("Log agent", "Collect", "Logs", ["", "OpenTelemetry"], "Parses log lines", "tech/opentelemetry"),
    part("Scraper", "Collect", "Metrics", ["", "OpenTelemetry"], "15-second pulls", "tech/opentelemetry"),
    part("Trace agent", "Collect", "Traces", ["", "OpenTelemetry"], "Samples 10%", "tech/opentelemetry"),
    part("CloudWatch", "Store", "Logs", ["Backend", ""], "Keeps 30 days", "aws/cloudwatch"),
    part("Prometheus", "Store", "Metrics", ["Backend", ""], "Keeps 15 days", "tech/prometheus"),
    part("X-Ray", "Store", "Traces", ["Backend", ""], "Indexes traces", "aws/x-ray"),
    part("Errors", "Read", "Logs", ["", "Logs Insights"], "Error log search", "aws/cloudwatch"),
    part("Grafana", "Read", "Metrics", ["Alert rule", "Grafana"], "Over 0.8 seconds", "tech/grafana"),
    part("oncall-pages", "Respond", "Metrics", ["Destination", "EventBridge"], "Pages on-call", "aws/eventbridge"),
    part("Trace view", "Read", "Traces", ["Dashboard", "Grafana"], "", "tech/grafana"),
  ],
  links: [
    { from: "Web pods", to: "Log agent", says: "Writes log lines", over: "push" },
    { from: "Checkout", to: "Scraper", says: "Exposes latency", over: "pull" },
    { from: "Payments", to: "Trace agent", says: "Emits spans", over: "push" },
    { from: "Log agent", to: "CloudWatch", says: "Writes logs", over: "write" },
    { from: "Scraper", to: "Prometheus", says: "Writes series", over: "write" },
    { from: "Trace agent", to: "X-Ray", says: "Writes traces", over: "write" },
    { from: "CloudWatch", to: "Errors", says: "Finds failures", over: "query" },
    { from: "Prometheus", to: "Grafana", says: "Checks tail latency", over: "query" },
    { from: "Prometheus", to: "Trace view", says: "Overlays latency", over: "query" },
    { from: "Grafana", to: "oncall-pages", says: "Sends firing alert", over: "webhook" },
    { from: "X-Ray", to: "Trace view", says: "Shows slow traces", over: "query" },
  ],
}
